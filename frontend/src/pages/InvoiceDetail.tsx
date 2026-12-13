import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Err, Field, Modal, Spinner, StatusBadge } from "../components/ui";

/** Invoice detail + printable document (SRS 17.2). Issued invoices are locked. */
export default function InvoiceDetail() {
  const { id } = useParams(); const t = useT(); const { can } = useAuth();
  const [inv, setInv] = useState<any>(null); const [err, setErr] = useState<any>(null);
  const [payModal, setPayModal] = useState(false);
  const load = () => api.get(`/invoices/${id}`).then(setInv).catch(setErr);
  useEffect(() => { load(); }, [id]);
  if (err) return <Err e={err} />;
  if (!inv) return <Spinner />;
  const biz = inv.business || {};

  return (
    <div>
      <div className="page-title">
        <h1 className="num">{inv.invoice_number}</h1>
        <StatusBadge code={inv.status} label={t(inv.status as any)} />
        <div className="spacer" />
        {inv.status === "draft" && can("invoices.issue") && (
          <button className="btn primary" onClick={async () => { await api.post(`/invoices/${inv.id}/issue`); load(); }}>{t("issue")}</button>)}
        {inv.status === "issued" && can("payments.create") && (
          <button className="btn primary" onClick={() => setPayModal(true)}>+ {t("addPayment")}</button>)}
        {can("invoices.print") && <button className="btn" onClick={() => window.print()}>🖨 {t("print")}</button>}
        {inv.status !== "cancelled" && can("invoices.cancel") && (
          <button className="btn danger" onClick={async () => {
            const reason = prompt(t("reason")); if (!reason) return;
            await api.post(`/invoices/${inv.id}/cancel`, { reason }); load();
          }}>{t("cancel")}</button>)}
        <Link to="/invoices" className="btn sm">←</Link>
      </div>

      <div className="card" id="invoice-print">
        <div className="flex" style={{ justifyContent: "space-between" }}>
          <div><h2 style={{ margin: 0 }}>{biz.display_name || biz.name}</h2>
            <div className="muted">{biz.phone}{biz.address ? ` · ${biz.address}` : ""}</div></div>
          <div style={{ textAlign: "end" }}>
            <div className="num"><b>{inv.invoice_number}</b></div>
            <div className="muted num">{inv.issue_date || String(inv.created_at).slice(0, 10)}{inv.due_date ? ` · ${t("dueDate")}: ${inv.due_date}` : ""}</div>
          </div>
        </div>
        <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "14px 0" }} />
        <dl className="kv">
          <dt>{t("customer")}</dt><dd>{inv.customer?.name} · <span className="num">{inv.customer?.phone}</span></dd>
          {inv.repair_order && <><dt>{t("repair")}</dt><dd className="num"><Link to={`/repairs/${inv.repair_order.id}`}>{inv.repair_order.order_number}</Link></dd></>}
        </dl>
        <table className="grid mt">
          <thead><tr><th>#</th><th>{t("description")}</th><th>{t("quantity")}</th><th>{t("unitPrice")}</th><th>{t("discount")}</th><th>{t("tax")}</th><th>{t("total")}</th></tr></thead>
          <tbody>{inv.items.map((i: any, n: number) => (
            <tr key={i.id}><td className="num">{n + 1}</td><td>{i.description} <span className="muted">({i.kind})</span></td>
              <td className="num">{i.quantity}</td><td className="num">{i.unit_price}</td>
              <td className="num">{i.discount}</td><td className="num">{i.tax_percent}%</td>
              <td className="num"><b>{i.line_total}</b></td></tr>))}
          </tbody>
        </table>
        <dl className="kv mt" style={{ maxWidth: 340, marginInlineStart: "auto" }}>
          <dt>{t("subtotal")}</dt><dd className="num">{inv.subtotal}</dd>
          <dt>{t("discount")}</dt><dd className="num">{inv.invoice_discount}</dd>
          <dt>{t("tax")}</dt><dd className="num">{inv.tax_total}</dd>
          <dt><b>{t("total")}</b></dt><dd className="num"><b>{inv.grand_total} {inv.currency}</b></dd>
          <dt>{t("paid")}</dt><dd className="num">{inv.amount_paid} {inv.currency}</dd>
          <dt><b>{t("balance")}</b></dt><dd className="num"><b style={{ color: Number(inv.balance_due) > 0 ? "var(--danger)" : "var(--success)" }}>{inv.balance_due} {inv.currency}</b></dd>
        </dl>
        {inv.notes && <p className="muted">{inv.notes}</p>}
      </div>

      <div className="card"><h3>{t("payments")}</h3>
        <table className="grid"><thead><tr><th>{t("date")}</th><th>{t("amount")}</th><th>{t("paymentMethod")}</th><th>{t("reference")}</th><th>By</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>
            {inv.payments.map((p: any) => (
              <tr key={p.id}>
                <td className="num">{String(p.paid_at).slice(0, 10)}</td>
                <td className="num">{p.amount} {p.currency}</td>
                <td>{p.method?.label_en || "—"}</td><td className="num">{p.reference || "—"}</td>
                <td>{p.received_by_name || "—"}</td>
                <td><StatusBadge code={p.status} label={t(p.status as any)} /></td>
                <td>{p.status === "posted" && can("payments.reverse") && (
                  <button className="btn sm danger" onClick={async () => {
                    const reason = prompt(t("reason")); if (!reason) return;
                    await api.post(`/payments/${p.id}/reverse`, { reason }); load();
                  }}>{t("reverse")}</button>)}</td>
              </tr>))}
            {inv.payments.length === 0 && <tr><td colSpan={7} className="muted">{t("empty")}</td></tr>}
          </tbody></table>
      </div>

      {payModal && <PaymentModal inv={inv} onClose={() => setPayModal(false)} onSaved={() => { setPayModal(false); load(); }} />}
    </div>
  );
}

function PaymentModal({ inv, onClose, onSaved }: any) {
  const t = useT();
  const [methods, setMethods] = useState<any[]>([]);
  const [f, setF] = useState({ amount: inv.balance_due, payment_method_id: "", reference: "", notes: "" });
  const [err, setErr] = useState<any>(null);
  useEffect(() => { api.get("/master-data/payment-methods").then((r) => setMethods(r.items)).catch(() => {}); }, []);
  return <Modal title={t("addPayment")} onClose={onClose}>
    {err && <Err e={err} />}
    <p className="muted">{t("balance")}: <b className="num">{inv.balance_due} {inv.currency}</b></p>
    <div className="form-grid">
      <Field label={`${t("amount")} (${inv.currency})`} required>
        <input type="number" min={0.01} step="any" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></Field>
      <Field label={t("paymentMethod")}>
        <select value={f.payment_method_id} onChange={(e) => setF({ ...f, payment_method_id: e.target.value })}>
          <option value="">—</option>{methods.map((m) => <option key={m.id} value={m.id}>{m.label_en}</option>)}</select></Field>
      <Field label={t("reference")}><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      <Field label={t("notes")}><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          await api.post("/payments", {
            invoice_id: inv.id, amount: f.amount, currency: inv.currency,
            payment_method_id: f.payment_method_id ? Number(f.payment_method_id) : null,
            reference: f.reference || null, notes: f.notes || null,
            idempotency_key: crypto.randomUUID() });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

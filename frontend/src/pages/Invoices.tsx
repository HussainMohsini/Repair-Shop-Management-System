import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal, Pager, Spinner, StatusBadge, usePagedList } from "../components/ui";

export default function Invoices() {
  const t = useT(); const nav = useNavigate(); const { can } = useAuth();
  const { data, loading, error, params, setParams } = usePagedList("/invoices");
  const [creating, setCreating] = useState(false);
  return (
    <div>
      <div className="page-title"><h1>{t("invoices")}</h1><div className="spacer" />
        {can("invoices.create") && <button className="btn primary" onClick={() => setCreating(true)}>+ {t("invoice")}</button>}
      </div>
      <div className="toolbar">
        <select value={params.status || ""} onChange={(e) => setParams({ ...params, status: e.target.value || undefined, page: 1 })}>
          <option value="">{t("status")}: all</option>
          {["draft", "issued", "cancelled"].map((s) => <option key={s}>{t(s as any)}</option>)}
        </select>
      </div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("invoiceNumber")}</th><th>{t("customer")}</th><th>{t("status")}</th><th>{t("total")}</th><th>{t("paid")}</th><th>{t("balance")}</th><th>{t("date")}</th></tr></thead>
            <tbody>{data.items.map((i) => (
              <tr key={i.id} style={{ cursor: "pointer" }} onClick={() => nav(`/invoices/${i.id}`)}>
                <td className="num"><b>{i.invoice_number}</b></td><td>{i.customer_name}</td>
                <td><StatusBadge code={i.status} label={t(i.status as any)} /></td>
                <td className="num">{i.grand_total} {i.currency}</td>
                <td className="num">{i.amount_paid}</td>
                <td className="num"><b>{i.balance_due}</b></td>
                <td className="num">{String(i.created_at).slice(0, 10)}</td></tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {creating && <InvoiceModal onClose={() => setCreating(false)} onSaved={(id: number) => { setCreating(false); nav(`/invoices/${id}`); }} />}
    </div>
  );
}

function InvoiceModal({ onClose, onSaved }: any) {
  const t = useT();
  const [customers, setCustomers] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [f, setF] = useState({ customer_id: "", repair_order_id: "", currency: "AFN", due_date: "", discount: "0", notes: "" });
  const [items, setItems] = useState<any[]>([{ kind: "service", ref_id: "", description: "", quantity: 1, unit_price: "", discount: 0, tax_percent: 0 }]);
  const [orders, setOrders] = useState<any[]>([]);
  const [err, setErr] = useState<any>(null);

  useEffect(() => {
    api.get("/customers?page_size=200").then((r) => setCustomers(r.items)).catch(() => {});
    api.get("/services?page_size=200").then((r) => setServices(r.items)).catch(() => {});
    api.get("/products?page_size=200").then((r) => setProducts(r.items)).catch(() => {});
  }, []);
  useEffect(() => {
    if (f.customer_id) api.get(`/repair-orders?customer_id=${f.customer_id}`).then((r) => setOrders(r.items)).catch(() => {});
  }, [f.customer_id]);

  const setItem = (i: number, k: string, v: any) => setItems(items.map((it, j) => j === i ? { ...it, [k]: v } : it));
  const pickRef = (i: number, v: string) => {
    const it = items[i];
    const src = it.kind === "service" ? services : products;
    const r = src.find((x: any) => x.id === Number(v));
    setItems(items.map((x, j) => j === i ? { ...x, ref_id: v, description: r?.name ?? x.description, unit_price: (r?.default_price ?? r?.selling_price) ?? x.unit_price } : x));
  };

  return <Modal title={`+ ${t("invoice")}`} onClose={onClose} lg>
    {err && <Err e={err} />}
    <div className="form-grid">
      <Field label={t("customer")} required>
        <select value={f.customer_id} onChange={(e) => setF({ ...f, customer_id: e.target.value, repair_order_id: "" })} required>
          <option value="">—</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label={t("repair")}>
        <select value={f.repair_order_id} onChange={(e) => setF({ ...f, repair_order_id: e.target.value })} disabled={!f.customer_id}>
          <option value="">—</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.order_number}</option>)}</select></Field>
      <Field label={t("currency")} required><select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option>AFN</option><option>USD</option><option>EUR</option></select></Field>
      <Field label={t("dueDate")}><input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
      <Field label={t("discount")}><input type="number" min={0} step="any" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
    </div>
    <h3 className="mt">{t("lineItems")}</h3>
    {items.map((it, i) => (
      <div className="flex mb" key={i} style={{ flexWrap: "wrap" }}>
        <select style={{ width: 110 }} value={it.kind} onChange={(e) => setItem(i, "kind", e.target.value)}>
          <option value="service">{t("services")}</option><option value="product">{t("products")}</option>
          <option value="labor">labor</option><option value="other">other</option></select>
        {(it.kind === "service" || it.kind === "product") && (
          <select style={{ width: 160 }} value={it.ref_id} onChange={(e) => pickRef(i, e.target.value)}>
            <option value="">—</option>
            {(it.kind === "service" ? services : products).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>)}
        <input style={{ flex: 1, minWidth: 140 }} placeholder={t("description")} value={it.description} onChange={(e) => setItem(i, "description", e.target.value)} required />
        <input style={{ width: 70 }} type="number" min={0.01} step="any" title={t("quantity")} value={it.quantity} onChange={(e) => setItem(i, "quantity", e.target.value)} />
        <input style={{ width: 110 }} type="number" min={0} step="any" title={t("unitPrice")} placeholder={t("unitPrice")} value={it.unit_price} onChange={(e) => setItem(i, "unit_price", e.target.value)} />
        <input style={{ width: 80 }} type="number" min={0} title={t("tax")} placeholder="%tax" value={it.tax_percent} onChange={(e) => setItem(i, "tax_percent", e.target.value)} />
        {items.length > 1 && <button type="button" className="btn sm danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>}
      </div>))}
    <button type="button" className="btn sm" onClick={() => setItems([...items, { kind: "service", ref_id: "", description: "", quantity: 1, unit_price: "", discount: 0, tax_percent: 0 }])}>+ {t("lineItems")}</button>
    <div className="mt"><Field label={t("notes")}><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          const inv = await api.post("/invoices", {
            customer_id: Number(f.customer_id), repair_order_id: f.repair_order_id ? Number(f.repair_order_id) : null,
            currency: f.currency, due_date: f.due_date || null, discount: f.discount, notes: f.notes || null,
            items: items.map((i) => ({ kind: i.kind, ref_id: i.ref_id ? Number(i.ref_id) : null, description: i.description, quantity: Number(i.quantity), unit_price: Number(i.unit_price || 0), discount: Number(i.discount || 0), tax_percent: Number(i.tax_percent || 0) })),
          });
          onSaved(inv.id);
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

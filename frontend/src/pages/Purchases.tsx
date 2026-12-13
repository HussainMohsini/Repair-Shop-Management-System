import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal, Pager, Spinner, StatusBadge, usePagedList } from "../components/ui";

export default function Purchases() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/purchases");
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<any | null>(null);

  return (
    <div>
      <div className="page-title"><h1>{t("purchases")}</h1><div className="spacer" />
        {can("purchases.create") && <button className="btn primary" onClick={() => setCreating(true)}>+ {t("purchase")}</button>}
      </div>
      <div className="toolbar">
        <select value={params.status || ""} onChange={(e) => setParams({ ...params, status: e.target.value || undefined, page: 1 })}>
          <option value="">{t("status")}: all</option>
          {["draft", "received", "cancelled"].map((s) => <option key={s}>{t(s as any)}</option>)}
        </select>
      </div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>No.</th><th>{t("supplier")}</th><th>{t("date")}</th><th>{t("total")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{data.items.map((p) => (
              <tr key={p.id} style={{ cursor: "pointer" }} onClick={() => setViewing(p)}>
                <td className="num"><b>{p.purchase_number}</b></td><td>{p.supplier_name}</td>
                <td className="num">{p.purchase_date}</td>
                <td className="num">{p.grand_total} {p.currency}</td>
                <td><StatusBadge code={p.status} label={t(p.status as any)} /></td>
                <td onClick={(e) => e.stopPropagation()}>
                  {p.status === "draft" && can("purchases.receive") && (
                    <button className="btn sm primary" onClick={async () => { await api.post(`/purchases/${p.id}/receive`, { idempotency_key: crypto.randomUUID() }); reload(); }}>{t("receive")}</button>)}
                  {p.status !== "cancelled" && can("purchases.cancel") && (
                    <button className="btn sm danger" onClick={async () => {
                      const reason = prompt(t("reason")); if (!reason) return;
                      await api.post(`/purchases/${p.id}/cancel`, { reason }); reload();
                    }}>{t("cancel")}</button>)}
                </td></tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {creating && <PurchaseModal onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload(); }} />}
      {viewing && <PurchaseView p={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

function PurchaseView({ p, onClose }: any) {
  const t = useT();
  return <Modal title={p.purchase_number} onClose={onClose} lg>
    <dl className="kv">
      <dt>{t("supplier")}</dt><dd>{p.supplier_name}</dd>
      <dt>{t("status")}</dt><dd><StatusBadge code={p.status} label={t(p.status as any)} /></dd>
      <dt>{t("date")}</dt><dd className="num">{p.purchase_date}</dd>
      {p.received_at && <><dt>{t("received")}</dt><dd className="num">{String(p.received_at).replace("T", " ").slice(0, 16)}</dd></>}
      {p.notes && <><dt>{t("notes")}</dt><dd>{p.notes}</dd></>}
    </dl>
    <table className="grid mt"><thead><tr><th>{t("products")}</th><th>{t("quantity")}</th><th>{t("unitPrice")}</th><th>{t("total")}</th></tr></thead>
      <tbody>{p.items.map((i: any) => <tr key={i.id}><td>{i.product_name}</td><td className="num">{i.quantity}</td><td className="num">{i.unit_cost}</td><td className="num">{i.line_total}</td></tr>)}</tbody></table>
    <dl className="kv mt"><dt>{t("subtotal")}</dt><dd className="num">{p.subtotal}</dd><dt>{t("total")}</dt><dd className="num"><b>{p.grand_total} {p.currency}</b></dd></dl>
  </Modal>;
}

function PurchaseModal({ onClose, onSaved }: any) {
  const t = useT();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [f, setF] = useState({ supplier_id: "", currency: "AFN", notes: "", other_charges: "0", discount: "0" });
  const [items, setItems] = useState<any[]>([{ product_id: "", quantity: 1, unit_cost: "" }]);
  const [err, setErr] = useState<any>(null);
  useEffect(() => {
    api.get("/suppliers?page_size=200").then((r) => setSuppliers(r.items)).catch(() => {});
    api.get("/products?page_size=200").then((r) => setProducts(r.items)).catch(() => {});
  }, []);
  const setItem = (i: number, k: string, v: any) => setItems(items.map((it, j) => j === i ? { ...it, [k]: v } : it));
  const pickProduct = (i: number, v: string) => {
    const p = products.find((x) => x.id === Number(v));
    setItems(items.map((it, j) => j === i ? { ...it, product_id: v, unit_cost: p?.purchase_cost ?? it.unit_cost } : it));
  };
  return <Modal title={`+ ${t("purchase")}`} onClose={onClose} lg>
    {err && <Err e={err} />}
    <div className="form-grid">
      <Field label={t("supplier")} required>
        <select value={f.supplier_id} onChange={(e) => setF({ ...f, supplier_id: e.target.value })} required>
          <option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label={t("currency")}><select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option>AFN</option><option>USD</option><option>EUR</option></select></Field>
      <Field label="Other charges"><input type="number" min={0} step="any" value={f.other_charges} onChange={(e) => setF({ ...f, other_charges: e.target.value })} /></Field>
      <Field label={t("discount")}><input type="number" min={0} step="any" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
    </div>
    <h3 className="mt">{t("lineItems")}</h3>
    {items.map((it, i) => (
      <div className="flex mb" key={i}>
        <select style={{ flex: 2 }} value={it.product_id} onChange={(e) => pickProduct(i, e.target.value)} required>
          <option value="">—</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <input style={{ width: 80 }} type="number" min={1} value={it.quantity} onChange={(e) => setItem(i, "quantity", Number(e.target.value))} />
        <input style={{ width: 120 }} type="number" min={0} step="any" placeholder={t("purchaseCost")} value={it.unit_cost} onChange={(e) => setItem(i, "unit_cost", e.target.value)} />
        {items.length > 1 && <button type="button" className="btn sm danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>}
      </div>))}
    <button type="button" className="btn sm" onClick={() => setItems([...items, { product_id: "", quantity: 1, unit_cost: "" }])}>+ {t("lineItems")}</button>
    <div className="mt"><Field label={t("notes")}><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          await api.post("/purchases", { ...f, supplier_id: Number(f.supplier_id), items: items.filter((i) => i.product_id).map((i) => ({ product_id: Number(i.product_id), quantity: Number(i.quantity), unit_cost: i.unit_cost || "0" })) });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

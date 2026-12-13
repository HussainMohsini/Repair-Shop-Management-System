import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import DynamicFields from "../components/DynamicFields";
import { Empty, Err, Field, MdSelect, Modal, Pager, Spinner, usePagedList } from "../components/ui";

export default function Products() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/products");
  const [editing, setEditing] = useState<any | null>(null);
  return (
    <div>
      <div className="page-title"><h1>{t("products")}</h1><div className="spacer" />
        <label className="flex" style={{ fontWeight: 400 }}><input type="checkbox" style={{ width: "auto" }} checked={!!params.low_stock} onChange={(e) => setParams({ ...params, low_stock: e.target.checked || undefined, page: 1 })} /> {t("lowStock")}</label>
        {can("products.manage") && <button className="btn primary" onClick={() => setEditing({})}>+ {t("products")}</button>}
      </div>
      <div className="toolbar"><input type="search" placeholder={`${t("search")}…`} value={params.search} onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} /></div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("name")}</th><th>{t("sku")}</th><th>{t("category")}</th><th>{t("stock")}</th><th>{t("purchaseCost")}</th><th>{t("sellingPrice")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{data.items.map((p) => (
              <tr key={p.id}>
                <td><b>{p.name}</b>{p.low_stock && <span className="badge red" style={{ marginInlineStart: 6 }}>⚠</span>}</td>
                <td className="num">{p.sku || "—"}</td><td>{p.category?.label_en || "—"}</td>
                <td className="num"><b>{p.stock}</b>{p.min_stock ? <span className="muted"> / {p.min_stock}</span> : ""}</td>
                <td className="num">{p.purchase_cost} {p.currency}</td>
                <td className="num">{p.selling_price} {p.currency}</td>
                <td>{p.is_active ? <span className="badge green">active</span> : <span className="badge gray">inactive</span>}</td>
                <td>{can("products.manage") && <>
                  <button className="btn sm" onClick={() => setEditing(p)}>{t("edit")}</button>
                  {p.is_active && <button className="btn sm danger" onClick={async () => { await api.post(`/products/${p.id}/deactivate`); reload(); }}>{t("deactivate")}</button>}
                </>}</td>
              </tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {editing && <ProductModal p={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function ProductModal({ p, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!p.id;
  const [f, setF] = useState<any>({ name: p.name || "", sku: p.sku || "", barcode: p.barcode || "", category_id: p.category_id, description: p.description || "", unit: p.unit || "piece", purchase_cost: p.purchase_cost || "0", selling_price: p.selling_price || "0", currency: p.currency || "AFN", min_stock: p.min_stock || 0, brand: p.brand || "", compatibility_notes: p.compatibility_notes || "", supplier_id: p.supplier_id });
  const [cf, setCf] = useState<Record<string, any>>({});
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [err, setErr] = useState<any>(null);
  useState(() => { api.get("/suppliers?page_size=200").then((r) => setSuppliers(r.items)).catch(() => {}); });
  return <Modal title={isEdit ? t("edit") : `+ ${t("products")}`} onClose={onClose} lg>
    {err && <Err e={err} />}
    <form onSubmit={async (e) => {
      e.preventDefault();
      try {
        const b = { ...f, custom_fields: Object.keys(cf).length ? cf : undefined };
        if (isEdit) await api.put(`/products/${p.id}`, b); else await api.post("/products", b);
        onSaved();
      } catch (e) { setErr(e); }
    }}>
      <div className="form-grid">
        <Field label={t("name")} required><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label={t("sku")}><input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
        <Field label={t("barcode")}><input value={f.barcode} onChange={(e) => setF({ ...f, barcode: e.target.value })} /></Field>
        <Field label={t("category")}><MdSelect resource="product-categories" value={f.category_id} onChange={(v) => setF({ ...f, category_id: v })} /></Field>
        <Field label={t("unit")}><input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label={t("purchaseCost")}><input type="number" min={0} step="any" value={f.purchase_cost} onChange={(e) => setF({ ...f, purchase_cost: e.target.value })} /></Field>
        <Field label={t("sellingPrice")}><input type="number" min={0} step="any" value={f.selling_price} onChange={(e) => setF({ ...f, selling_price: e.target.value })} /></Field>
        <Field label={t("currency")}><select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option>AFN</option><option>USD</option><option>EUR</option></select></Field>
        <Field label={t("minStock")}><input type="number" min={0} value={f.min_stock} onChange={(e) => setF({ ...f, min_stock: Number(e.target.value) })} /></Field>
        <Field label={t("brand")}><input value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></Field>
        <Field label={t("supplier")}><select value={f.supplier_id ?? ""} onChange={(e) => setF({ ...f, supplier_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <div className="full"><Field label={t("description")}><textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
        <div className="full"><Field label="Compatibility"><input value={f.compatibility_notes} onChange={(e) => setF({ ...f, compatibility_notes: e.target.value })} /></Field></div>
        <DynamicFields entityType="product" values={cf} onChange={setCf} />
      </div>
      <div className="form-actions"><button className="btn primary">{t("save")}</button><button type="button" className="btn" onClick={onClose}>{t("cancel")}</button></div>
    </form>
  </Modal>;
}

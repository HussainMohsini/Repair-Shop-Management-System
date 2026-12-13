import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal, Pager, Spinner, usePagedList } from "../components/ui";

export default function Inventory() {
  const t = useT(); const { can } = useAuth();
  const [tab, setTab] = useState<"stock" | "movements">("stock");
  const [stock, setStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<any>(null);
  const mv = usePagedList("/inventory/movements");
  const [adjust, setAdjust] = useState(false);

  const loadStock = () => api.get("/inventory").then((r) => { setStock(r.items); setLoading(false); }).catch((e) => { setErr(e); setLoading(false); });
  useEffect(() => { loadStock(); }, []);

  return (
    <div>
      <div className="page-title"><h1>{t("inventory")}</h1><div className="spacer" />
        {can("inventory.adjust") && <button className="btn primary" onClick={() => setAdjust(true)}>± {t("adjustment")}</button>}
      </div>
      <div className="chips mb">
        <button className={`chip ${tab === "stock" ? "on" : ""}`} onClick={() => setTab("stock")}>{t("stock")}</button>
        <button className={`chip ${tab === "movements" ? "on" : ""}`} onClick={() => setTab("movements")}>{t("movements")}</button>
      </div>
      {tab === "stock" && (
        <div className="card table-wrap">
          {loading ? <Spinner /> : err ? <Err e={err} /> : stock.length === 0 ? <Empty /> : (
            <table className="grid">
              <thead><tr><th>{t("name")}</th><th>{t("sku")}</th><th>{t("unit")}</th><th>{t("stock")}</th><th>{t("minStock")}</th><th>{t("status")}</th></tr></thead>
              <tbody>{stock.map((p) => (
                <tr key={p.product_id}><td><b>{p.name}</b></td><td className="num">{p.sku || "—"}</td><td>{p.unit}</td>
                  <td className="num"><b>{p.stock}</b></td><td className="num">{p.min_stock}</td>
                  <td>{p.low_stock ? <span className="badge red">{t("lowStock")}</span> : <span className="badge green">ok</span>}</td></tr>))}
              </tbody></table>)}
        </div>)}
      {tab === "movements" && (
        <div className="card table-wrap">
          {mv.loading ? <Spinner /> : mv.data.items.length === 0 ? <Empty /> : (
            <table className="grid">
              <thead><tr><th>{t("date")}</th><th>{t("products")}</th><th>Type</th><th>{t("quantity")}</th><th>{t("reason")}</th><th>By</th><th>{can("inventory.manage") && t("actions")}</th></tr></thead>
              <tbody>{mv.data.items.map((m) => (
                <tr key={m.id}>
                  <td className="num">{String(m.created_at).replace("T", " ").slice(0, 16)}</td>
                  <td>{m.product_name}</td><td><span className="badge gray">{m.movement_type}</span></td>
                  <td className="num"><b style={{ color: m.quantity > 0 ? "var(--success)" : "var(--danger)" }}>{m.quantity > 0 ? "+" : ""}{m.quantity}</b></td>
                  <td>{m.reason || m.ref_type || "—"}</td><td>{m.actor_name}</td>
                  <td>{can("inventory.manage") && m.movement_type !== "reversal" && (
                    <button className="btn sm danger" onClick={async () => {
                      const reason = prompt(t("reason")); if (!reason) return;
                      await api.post(`/inventory/movements/${m.id}/reverse`, { reason }); mv.reload(); loadStock();
                    }}>{t("reverse")}</button>)}</td>
                </tr>))}
              </tbody></table>)}
          <Pager page={mv.params.page} total={mv.data.total} pageSize={mv.params.page_size} onPage={(p) => mv.setParams({ ...mv.params, page: p })} />
        </div>)}
      {adjust && <AdjustModal products={stock} onClose={() => setAdjust(false)} onSaved={() => { setAdjust(false); loadStock(); mv.reload(); }} />}
    </div>
  );
}

function AdjustModal({ products, onClose, onSaved }: any) {
  const t = useT();
  const [f, setF] = useState({ product_id: "", quantity: 1, reason: "" });
  const [err, setErr] = useState<any>(null);
  return <Modal title={t("adjustment")} onClose={onClose}>
    {err && <Err e={err} />}
    <Field label={t("products")} required>
      <select value={f.product_id} onChange={(e) => setF({ ...f, product_id: e.target.value })} required>
        <option value="">—</option>
        {products.map((p: any) => <option key={p.product_id} value={p.product_id}>{p.name} ({t("stock")}: {p.stock})</option>)}
      </select></Field>
    <div className="form-grid mt">
      <Field label={`${t("quantity")} (+/-)`} required>
        <input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: Number(e.target.value) })} required /></Field>
      <Field label={t("reason")} required>
        <input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} required /></Field>
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          await api.post("/inventory/adjustments", { ...f, product_id: Number(f.product_id), idempotency_key: crypto.randomUUID() });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

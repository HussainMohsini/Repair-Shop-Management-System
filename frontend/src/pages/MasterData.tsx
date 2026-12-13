import { useEffect, useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal } from "../components/ui";

const RESOURCES: { key: string; label: string; hasParent?: string }[] = [
  { key: "device-categories", label: "Device categories" },
  { key: "device-brands", label: "Device brands" },
  { key: "device-models", label: "Device models", hasParent: "device-brands" },
  { key: "repair-statuses", label: "Repair statuses" },
  { key: "service-categories", label: "Service categories" },
  { key: "product-categories", label: "Product categories" },
  { key: "payment-methods", label: "Payment methods" },
  { key: "currencies", label: "Currencies" },
  { key: "expense-categories", label: "Expense categories" },
];

/** Manager CRUD for business-managed dropdown options (SRS 9). */
export default function MasterData() {
  const t = useT();
  const [res, setRes] = useState("device-categories");
  const [items, setItems] = useState<any[]>([]);
  const [parents, setParents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const meta = RESOURCES.find((r) => r.key === res)!;

  const load = () => {
    setLoading(true);
    api.get(`/master-data/${res}?include_inactive=true`).then((r) => { setItems(r.items); setLoading(false); }).catch(() => setLoading(false));
    if (meta.hasParent) api.get(`/master-data/${meta.hasParent}`).then((r) => setParents(r.items)).catch(() => {});
  };
  useEffect(load, [res]);

  return (
    <div>
      <div className="page-title"><h1>{t("masterData")}</h1></div>
      <div className="chips mb">
        {RESOURCES.map((r) => <button key={r.key} className={`chip ${res === r.key ? "on" : ""}`} onClick={() => setRes(r.key)}>{r.label}</button>)}
      </div>
      <div className="card table-wrap">
        <div className="mb"><button className="btn primary" onClick={() => setEditing({})}>+ {t("option")}</button></div>
        {loading ? <div className="spinner">{t("loading")}</div> : items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("code")}</th><th>{t("labelEn")}</th><th>{t("labelFa")}</th>{meta.hasParent && <th>{t("parent")}</th>}<th>{t("sortOrder")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{items.map((o) => (
              <tr key={o.id}>
                <td className="num">{o.code}</td><td><b>{o.label_en}</b></td><td>{o.label_fa || "—"}</td>
                {meta.hasParent && <td>{parents.find((p) => p.id === o.parent_id)?.label_en || o.parent_id || "—"}</td>}
                <td className="num">{o.sort_order}</td>
                <td>{o.is_active ? <span className="badge green">active</span> : <span className="badge gray">inactive</span>}</td>
                <td>
                  <button className="btn sm" onClick={() => setEditing(o)}>{t("edit")}</button>
                  {o.is_active
                    ? <button className="btn sm danger" onClick={async () => { await api.post(`/master-data/${res}/${o.id}/deactivate`); load(); }}>{t("deactivate")}</button>
                    : <button className="btn sm" onClick={async () => { await api.post(`/master-data/${res}/${o.id}/activate`); load(); }}>{t("activate")}</button>}
                  <button className="btn sm danger" onClick={async () => { try { await api.del(`/master-data/${res}/${o.id}`); load(); } catch (e) { alert((e as any).message); } }}>{t("delete")}</button>
                </td>
              </tr>))}
            </tbody></table>)}
      </div>
      {editing && <OptionModal res={res} item={editing} parents={parents} hasParent={!!meta.hasParent} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function OptionModal({ res, item, parents, hasParent, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!item.id;
  const [f, setF] = useState<any>({ code: item.code || "", label_en: item.label_en || "", label_fa: item.label_fa || "", sort_order: item.sort_order || 0, parent_id: item.parent_id });
  const [err, setErr] = useState<any>(null);
  const isStatus = res === "repair-statuses";
  const [nexts, setNexts] = useState<string>((item.extra?.next || []).join(","));
  return <Modal title={isEdit ? t("edit") : `+ ${t("option")}`} onClose={onClose}>
    {err && <Err e={err} />}
    <div className="form-grid">
      {!isEdit && <Field label={t("code")}><input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="auto" /></Field>}
      <Field label={t("labelEn")} required><input value={f.label_en} onChange={(e) => setF({ ...f, label_en: e.target.value })} required /></Field>
      <Field label={t("labelFa")}><input value={f.label_fa} onChange={(e) => setF({ ...f, label_fa: e.target.value })} dir="rtl" /></Field>
      <Field label={t("sortOrder")}><input type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) })} /></Field>
      {hasParent && <Field label={t("parent")} required>
        <select value={f.parent_id ?? ""} onChange={(e) => setF({ ...f, parent_id: Number(e.target.value) })} required>
          <option value="">—</option>{parents.map((p: any) => <option key={p.id} value={p.id}>{p.label_en}</option>)}</select></Field>}
      {isStatus && <Field label="Allowed next status codes (comma separated)">
        <input value={nexts} onChange={(e) => setNexts(e.target.value)} placeholder="in_progress,cancelled" dir="ltr" /></Field>}
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          const body: any = { ...f };
          if (isStatus) body.extra = { ...(item.extra || {}), next: nexts.split(",").map((s: string) => s.trim()).filter(Boolean) };
          if (isEdit) await api.put(`/master-data/${res}/${item.id}`, body);
          else await api.post(`/master-data/${res}`, body);
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, MdSelect, Modal, Pager, Spinner, usePagedList } from "../components/ui";

export default function Services() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/services");
  const [editing, setEditing] = useState<any | null>(null);
  return (
    <div>
      <div className="page-title"><h1>{t("services")}</h1><div className="spacer" />
        {can("services.manage") && <button className="btn primary" onClick={() => setEditing({})}>+ {t("services")}</button>}
      </div>
      <div className="toolbar"><input type="search" placeholder={`${t("search")}…`} value={params.search} onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} /></div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("name")}</th><th>{t("code")}</th><th>{t("category")}</th><th>{t("price")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{data.items.map((s) => (
              <tr key={s.id}><td><b>{s.name}</b></td><td className="num">{s.code || "—"}</td>
                <td>{s.category?.label_en || "—"}</td>
                <td className="num">{s.default_price} {s.currency}</td>
                <td>{s.is_active ? <span className="badge green">active</span> : <span className="badge gray">inactive</span>}</td>
                <td>{can("services.manage") && <>
                  <button className="btn sm" onClick={() => setEditing(s)}>{t("edit")}</button>
                  {s.is_active && <button className="btn sm danger" onClick={async () => { await api.post(`/services/${s.id}/deactivate`); reload(); }}>{t("deactivate")}</button>}
                </>}</td></tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {editing && <ServiceModal s={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function ServiceModal({ s, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!s.id;
  const [f, setF] = useState<any>({ name: s.name || "", code: s.code || "", description: s.description || "", category_id: s.category_id, default_price: s.default_price || "0", currency: s.currency || "AFN", estimated_minutes: s.estimated_minutes || "" });
  const [err, setErr] = useState<any>(null);
  return <Modal title={isEdit ? t("edit") : `+ ${t("services")}`} onClose={onClose}>
    {err && <Err e={err} />}
    <form onSubmit={async (e) => {
      e.preventDefault();
      try {
        const b = { ...f, default_price: f.default_price || "0", estimated_minutes: f.estimated_minutes || null };
        if (isEdit) await api.put(`/services/${s.id}`, b); else await api.post("/services", b);
        onSaved();
      } catch (e) { setErr(e); }
    }}>
      <div className="form-grid">
        <Field label={t("name")} required><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label={t("code")}><input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label={t("category")}><MdSelect resource="service-categories" value={f.category_id} onChange={(v) => setF({ ...f, category_id: v })} /></Field>
        <Field label={t("price")} required><input type="number" min={0} step="any" value={f.default_price} onChange={(e) => setF({ ...f, default_price: e.target.value })} required /></Field>
        <Field label={t("currency")}><select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}><option>AFN</option><option>USD</option><option>EUR</option></select></Field>
        <Field label="Est. minutes"><input type="number" min={0} value={f.estimated_minutes} onChange={(e) => setF({ ...f, estimated_minutes: e.target.value })} /></Field>
        <div className="full"><Field label={t("description")}><textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
      </div>
      <div className="form-actions"><button className="btn primary">{t("save")}</button><button type="button" className="btn" onClick={onClose}>{t("cancel")}</button></div>
    </form>
  </Modal>;
}

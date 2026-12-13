import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal, Pager, Spinner, usePagedList } from "../components/ui";

export default function Suppliers() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/suppliers");
  const [editing, setEditing] = useState<any | null>(null);
  return (
    <div>
      <div className="page-title"><h1>{t("suppliers")}</h1><div className="spacer" />
        {can("suppliers.manage") && <button className="btn primary" onClick={() => setEditing({})}>+ {t("supplier")}</button>}
      </div>
      <div className="toolbar"><input type="search" placeholder={`${t("search")}…`} value={params.search} onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} /></div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("name")}</th><th>{t("phone")}</th><th>{t("email")}</th><th>{t("referenceCode")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{data.items.map((s) => (
              <tr key={s.id}><td><b>{s.name}</b></td><td className="num">{s.phone || "—"}</td><td>{s.email || "—"}</td><td>{s.reference_code || "—"}</td>
                <td>{s.is_active ? <span className="badge green">active</span> : <span className="badge gray">inactive</span>}</td>
                <td>{can("suppliers.manage") && <>
                  <button className="btn sm" onClick={() => setEditing(s)}>{t("edit")}</button>
                  {s.is_active && <button className="btn sm danger" onClick={async () => { await api.post(`/suppliers/${s.id}/deactivate`); reload(); }}>{t("deactivate")}</button>}
                </>}</td></tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {editing && <SupplierModal s={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function SupplierModal({ s, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!s.id;
  const [f, setF] = useState({ name: s.name || "", phone: s.phone || "", email: s.email || "", address: s.address || "", reference_code: s.reference_code || "", notes: s.notes || "" });
  const [err, setErr] = useState<any>(null);
  return <Modal title={isEdit ? t("edit") : `+ ${t("supplier")}`} onClose={onClose}>
    {err && <Err e={err} />}
    <form onSubmit={async (e) => {
      e.preventDefault();
      try { if (isEdit) await api.put(`/suppliers/${s.id}`, f); else await api.post("/suppliers", f); onSaved(); }
      catch (e) { setErr(e); }
    }}>
      <div className="form-grid">
        <Field label={t("name")} required><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label={t("phone")}><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t("email")}><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t("referenceCode")}><input value={f.reference_code} onChange={(e) => setF({ ...f, reference_code: e.target.value })} /></Field>
        <div className="full"><Field label={t("address")}><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
        <div className="full"><Field label={t("notes")}><textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
      </div>
      <div className="form-actions"><button className="btn primary">{t("save")}</button><button type="button" className="btn" onClick={onClose}>{t("cancel")}</button></div>
    </form>
  </Modal>;
}

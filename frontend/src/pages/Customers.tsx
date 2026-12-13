import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import DynamicFields from "../components/DynamicFields";
import { Empty, Err, Field, Modal, Pager, Spinner, usePagedList } from "../components/ui";

export default function Customers() {
  const t = useT(); const nav = useNavigate(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/customers");
  const [editing, setEditing] = useState<any | null>(null);

  return (
    <div>
      <div className="page-title"><h1>{t("customers")}</h1><div className="spacer" />
        {can("customers.create") && <button className="btn primary" onClick={() => setEditing({})}>+ {t("newCustomer")}</button>}
      </div>
      <div className="toolbar">
        <input type="search" placeholder={`${t("search")}…`} value={params.search}
          onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} />
      </div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>ID</th><th>{t("name")}</th><th>{t("phone")}</th><th>{t("email")}</th><th>{t("date")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id} style={{ cursor: "pointer" }} onClick={() => nav(`/customers/${c.id}`)}>
                  <td className="num">{c.id}</td><td><b>{c.name}</b></td><td className="num">{c.phone}</td>
                  <td>{c.email || "—"}</td><td className="num">{String(c.created_at).slice(0, 10)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {can("customers.update") && <button className="btn sm" onClick={() => setEditing(c)}>{t("edit")}</button>}
                    {can("customers.archive") && <button className="btn sm danger" onClick={async () => {
                      if (confirm(t("confirmArchive"))) { await api.post(`/customers/${c.id}/archive`); reload(); }
                    }}>{t("archive")}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {editing && <CustomerModal customer={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

export function CustomerModal({ customer, onClose, onSaved }: { customer: any; onClose(): void; onSaved(): void }) {
  const t = useT();
  const isEdit = !!customer.id;
  const [f, setF] = useState({
    name: customer.name || "", phone: customer.phone || "", alt_phone: customer.alt_phone || "",
    email: customer.email || "", reference_code: customer.reference_code || "", notes: customer.notes || "",
    address: customer.addresses?.[0]?.line1 || "",
  });
  const [cf, setCf] = useState<Record<string, any>>({});
  const [err, setErr] = useState<any>(null);
  const [warn, setWarn] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const body: any = { ...f, custom_fields: Object.keys(cf).length ? cf : undefined };
      if (f.address) body.addresses = [{ address_type: "main", line1: f.address }];
      delete body.address;
      const r = isEdit
        ? await api.put(`/customers/${customer.id}`, body)
        : await api.post("/customers", body);
      if (r.warnings?.length) setWarn(r.warnings[0].message);
      else onSaved();
    } catch (e) { setErr(e); }
    setBusy(false);
  }

  return (
    <Modal title={isEdit ? t("edit") : t("newCustomer")} onClose={onClose}>
      {err && <Err e={err} />}
      {warn && <div className="form-ok">{warn}</div>}
      <form onSubmit={save}>
        <div className="form-grid">
          <Field label={t("name")} required><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label={t("phone")} required><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required minLength={3} /></Field>
          <Field label={t("altPhone")}><input value={f.alt_phone} onChange={(e) => setF({ ...f, alt_phone: e.target.value })} /></Field>
          <Field label={t("email")}><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label={t("address")}><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
          <Field label={t("referenceCode")}><input value={f.reference_code} onChange={(e) => setF({ ...f, reference_code: e.target.value })} /></Field>
          <div className="full"><Field label={t("notes")}><textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
          <DynamicFields entityType="customer" values={cf} onChange={setCf} />
        </div>
        <div className="form-actions">
          <button className="btn primary" disabled={busy}>{t("save")}</button>
          <button type="button" className="btn" onClick={onClose}>{t("cancel")}</button>
        </div>
      </form>
    </Modal>
  );
}

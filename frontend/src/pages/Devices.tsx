import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import DynamicFields from "../components/DynamicFields";
import { Empty, Err, Field, MdSelect, Modal, Pager, Spinner, usePagedList } from "../components/ui";

export default function Devices() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/devices");
  const [editing, setEditing] = useState<any | null>(null);
  return (
    <div>
      <div className="page-title"><h1>{t("devices")}</h1><div className="spacer" />
        {can("devices.create") && <button className="btn primary" onClick={() => setEditing({})}>+ {t("newDevice")}</button>}
      </div>
      <div className="toolbar">
        <input type="search" placeholder={`${t("search")}…`} value={params.search}
          onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} />
      </div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>ID</th><th>{t("customer")}</th><th>{t("category")}</th><th>{t("brand")}</th><th>{t("model")}</th><th>{t("serial")}</th><th>{t("imei")}</th><th>{t("color")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>
              {data.items.map((d) => (
                <tr key={d.id}>
                  <td className="num">{d.id}</td><td>{d.customer?.name}</td>
                  <td>{d.category?.label_en || "—"}</td><td>{d.brand?.label_en || "—"}</td>
                  <td>{d.model?.label_en || "—"}</td>
                  <td className="num">{d.serial_number || "—"}</td>
                  <td className="num">{d.imei || "—"}</td><td>{d.color || "—"}</td>
                  <td>{can("devices.update") && <button className="btn sm" onClick={() => setEditing(d)}>{t("edit")}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
      {editing && <DeviceModal device={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

export function DeviceModal({ device, customerId, onClose, onSaved }: { device: any; customerId?: number; onClose(): void; onSaved(): void }) {
  const t = useT();
  const isEdit = !!device.id;
  const [f, setF] = useState<any>({
    customer_id: device.customer_id || customerId || null,
    category_id: device.category_id, brand_id: device.brand_id, model_id: device.model_id,
    serial_number: device.serial_number || "", imei: device.imei || "",
    color: device.color || "", condition: device.condition || "",
    accessories: device.accessories || "", description: device.description || "",
    notes: device.notes || "",
  });
  const [customers, setCustomers] = useState<any[]>([]);
  const [cf, setCf] = useState<Record<string, any>>({});
  const [err, setErr] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useState(() => { api.get("/customers?page_size=200").then((r) => setCustomers(r.items)).catch(() => {}); });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const body = { ...f, custom_fields: Object.keys(cf).length ? cf : undefined };
      if (isEdit) await api.put(`/devices/${device.id}`, body);
      else await api.post("/devices", body);
      onSaved();
    } catch (e) { setErr(e); }
    setBusy(false);
  }

  return (
    <Modal title={isEdit ? t("edit") : t("newDevice")} onClose={onClose} lg>
      {err && <Err e={err} />}
      <form onSubmit={save}>
        <div className="form-grid">
          {!customerId && !isEdit && (
            <Field label={t("customer")} required>
              <select value={f.customer_id ?? ""} onChange={(e) => setF({ ...f, customer_id: Number(e.target.value) })} required>
                <option value="">—</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
              </select>
            </Field>)}
          <Field label={t("category")}><MdSelect resource="device-categories" value={f.category_id} onChange={(v) => setF({ ...f, category_id: v })} /></Field>
          <Field label={t("brand")}><MdSelect resource="device-brands" value={f.brand_id} onChange={(v) => setF({ ...f, brand_id: v, model_id: null })} /></Field>
          {/* dependent dropdown: models filtered by selected brand (SRS 6.3/12.2) */}
          <Field label={t("model")}><MdSelect resource="device-models" value={f.model_id} onChange={(v) => setF({ ...f, model_id: v })} parentId={f.brand_id} /></Field>
          <Field label={t("serial")}><input value={f.serial_number} onChange={(e) => setF({ ...f, serial_number: e.target.value })} /></Field>
          <Field label={t("imei")}><input value={f.imei} onChange={(e) => setF({ ...f, imei: e.target.value })} /></Field>
          <Field label={t("color")}><input value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
          <Field label={t("condition")}><input value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })} /></Field>
          <Field label={t("accessories")}><input value={f.accessories} onChange={(e) => setF({ ...f, accessories: e.target.value })} /></Field>
          <div className="full"><Field label={t("description")}><textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
          <div className="full"><Field label={t("notes")}><textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
          <DynamicFields entityType="device" values={cf} onChange={setCf} />
        </div>
        <div className="form-actions">
          <button className="btn primary" disabled={busy}>{t("save")}</button>
          <button type="button" className="btn" onClick={onClose}>{t("cancel")}</button>
        </div>
      </form>
    </Modal>
  );
}

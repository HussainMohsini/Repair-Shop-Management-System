import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useT } from "../i18n";
import DynamicFields from "../components/DynamicFields";
import { Err, Field, MdSelect } from "../components/ui";

/** Repair intake workflow C.1: pick/create customer → pick/create device → problem. */
export default function RepairNew() {
  const t = useT(); const nav = useNavigate();
  const [customers, setCustomers] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [custMode, setCustMode] = useState<"existing" | "new">("existing");
  const [devMode, setDevMode] = useState<"existing" | "new">("existing");
  const [f, setF] = useState<any>({
    customer_id: "", device_id: "", reported_problem: "",
    intake_condition: "", accessories: "", intake_notes: "",
    expected_completion: "", estimated_cost: "", assigned_to: "",
    nc_name: "", nc_phone: "", nc_email: "",
    nd_category_id: null, nd_brand_id: null, nd_model_id: null,
    nd_serial: "", nd_imei: "", nd_color: "",
  });
  const [cf, setCf] = useState<Record<string, any>>({});
  const [err, setErr] = useState<any>(null); const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/customers?page_size=200").then((r) => setCustomers(r.items)).catch(() => {});
    api.get("/businesses/current/members").then((r) => setMembers(r.items.filter((m: any) => m.status === "active"))).catch(() => {});
  }, []);
  useEffect(() => {
    if (f.customer_id) api.get(`/devices?customer_id=${f.customer_id}`).then((r) => setDevices(r.items)).catch(() => {});
  }, [f.customer_id]);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const body: any = {
      reported_problem: f.reported_problem, intake_condition: f.intake_condition || null,
      accessories: f.accessories || null, intake_notes: f.intake_notes || null,
      expected_completion: f.expected_completion || null,
      estimated_cost: f.estimated_cost || null, assigned_to: f.assigned_to || null,
      custom_fields: Object.keys(cf).length ? cf : undefined,
    };
    if (custMode === "existing") body.customer_id = Number(f.customer_id);
    else body.new_customer = { name: f.nc_name, phone: f.nc_phone, email: f.nc_email || null };
    if (devMode === "existing") body.device_id = Number(f.device_id);
    else body.new_device = {
      customer_id: null, category_id: f.nd_category_id, brand_id: f.nd_brand_id,
      model_id: f.nd_model_id, serial_number: f.nd_serial || null,
      imei: f.nd_imei || null, color: f.nd_color || null,
    };
    try {
      const o = await api.post("/repair-orders", body);
      nav(`/repairs/${o.id}`);
    } catch (e) { setErr(e); setBusy(false); }
  }

  return (
    <div>
      <div className="page-title"><h1>+ {t("repair")}</h1></div>
      <form onSubmit={save} className="card">
        {err && <Err e={err} />}
        <div className="form-grid">
          <div className="full flex">
            <b>{t("customer")}:</b>
            <button type="button" className={`chip ${custMode === "existing" ? "on" : ""}`} onClick={() => setCustMode("existing")}>{t("customer")}</button>
            <button type="button" className={`chip ${custMode === "new" ? "on" : ""}`} onClick={() => setCustMode("new")}>{t("newCustomer")}</button>
          </div>
          {custMode === "existing" ? (
            <Field label={t("customer")} required>
              <select value={f.customer_id} onChange={(e) => setF({ ...f, customer_id: e.target.value, device_id: "" })} required>
                <option value="">—</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
              </select>
            </Field>
          ) : (<>
            <Field label={t("name")} required><input value={f.nc_name} onChange={(e) => setF({ ...f, nc_name: e.target.value })} required /></Field>
            <Field label={t("phone")} required><input value={f.nc_phone} onChange={(e) => setF({ ...f, nc_phone: e.target.value })} required minLength={3} /></Field>
            <Field label={t("email")}><input value={f.nc_email} onChange={(e) => setF({ ...f, nc_email: e.target.value })} /></Field>
          </>)}

          <div className="full flex">
            <b>{t("device")}:</b>
            <button type="button" className={`chip ${devMode === "existing" ? "on" : ""}`} onClick={() => setDevMode("existing")}>{t("device")}</button>
            <button type="button" className={`chip ${devMode === "new" ? "on" : ""}`} onClick={() => setDevMode("new")}>{t("newDevice")}</button>
          </div>
          {devMode === "existing" ? (
            <Field label={t("device")} required>
              <select value={f.device_id} onChange={(e) => setF({ ...f, device_id: e.target.value })} required disabled={custMode === "new"}>
                <option value="">—</option>
                {devices.map((d) => <option key={d.id} value={d.id}>#{d.id} {[d.brand?.label_en, d.model?.label_en, d.color].filter(Boolean).join(" ")} {d.serial_number || ""}</option>)}
              </select>
            </Field>
          ) : (<>
            <Field label={t("category")}><MdSelect resource="device-categories" value={f.nd_category_id} onChange={(v) => setF({ ...f, nd_category_id: v })} /></Field>
            <Field label={t("brand")}><MdSelect resource="device-brands" value={f.nd_brand_id} onChange={(v) => setF({ ...f, nd_brand_id: v, nd_model_id: null })} /></Field>
            <Field label={t("model")}><MdSelect resource="device-models" value={f.nd_model_id} onChange={(v) => setF({ ...f, nd_model_id: v })} parentId={f.nd_brand_id} /></Field>
            <Field label={t("serial")}><input value={f.nd_serial} onChange={(e) => setF({ ...f, nd_serial: e.target.value })} /></Field>
            <Field label={t("imei")}><input value={f.nd_imei} onChange={(e) => setF({ ...f, nd_imei: e.target.value })} /></Field>
            <Field label={t("color")}><input value={f.nd_color} onChange={(e) => setF({ ...f, nd_color: e.target.value })} /></Field>
          </>)}

          <div className="full"><Field label={t("reportedProblem")} required>
            <textarea rows={3} value={f.reported_problem} onChange={(e) => setF({ ...f, reported_problem: e.target.value })} required />
          </Field></div>
          <Field label={t("condition")}><input value={f.intake_condition} onChange={(e) => setF({ ...f, intake_condition: e.target.value })} /></Field>
          <Field label={t("accessories")}><input value={f.accessories} onChange={(e) => setF({ ...f, accessories: e.target.value })} /></Field>
          <Field label={t("expectedCompletion")}><input type="date" value={f.expected_completion} onChange={(e) => setF({ ...f, expected_completion: e.target.value })} /></Field>
          <Field label={t("estimatedCost")}><input type="number" step="any" min={0} value={f.estimated_cost} onChange={(e) => setF({ ...f, estimated_cost: e.target.value })} /></Field>
          <Field label={t("assignedTo")}>
            <select value={f.assigned_to} onChange={(e) => setF({ ...f, assigned_to: e.target.value ? Number(e.target.value) : null })}>
              <option value="">—</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.user_name}</option>)}
            </select>
          </Field>
          <div className="full"><Field label={t("notes")}><textarea rows={2} value={f.intake_notes} onChange={(e) => setF({ ...f, intake_notes: e.target.value })} /></Field></div>
          <DynamicFields entityType="repair_order" values={cf} onChange={setCf} />
        </div>
        <div className="form-actions">
          <button className="btn primary" disabled={busy}>{t("save")}</button>
          <button type="button" className="btn" onClick={() => nav("/repairs")}>{t("cancel")}</button>
        </div>
      </form>
    </div>
  );
}

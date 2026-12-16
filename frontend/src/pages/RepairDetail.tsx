import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Err, Field, Modal, Spinner, StatusBadge } from "../components/ui";

/** Repair order detail: identity, device, diagnosis, assignment, immutable
 *  status timeline, services, parts, invoice links, attachments (SRS 13.5). */
export default function RepairDetail() {
  const { id } = useParams(); const t = useT(); const { can } = useAuth();
  const [o, setO] = useState<any>(null); const [err, setErr] = useState<any>(null);
  const [modal, setModal] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);

  const load = () => api.get(`/repair-orders/${id}`).then(setO).catch(setErr);
  useEffect(() => {
    load();
    api.get("/master-data/repair-statuses?include_inactive=true").then((r) => setStatuses(r.items)).catch(() => {});
    api.get("/businesses/current/members").then((r) => setMembers(r.items.filter((m: any) => m.status === "active"))).catch(() => {});
    api.get("/services?page_size=200").then((r) => setServices(r.items)).catch(() => {});
    api.get("/products?page_size=200").then((r) => setProducts(r.items)).catch(() => {});
  }, [id]);

  if (err) return <Err e={err} />;
  if (!o) return <Spinner />;
  const statusCode = o.status?.code;
  const terminal = ["delivered", "cancelled"].includes(statusCode);

  const kv = (l: string, v: any) => v ? <><dt>{l}</dt><dd>{v}</dd></> : null;

  return (
    <div>
      <div className="page-title">
        <h1 className="num">{o.order_number}</h1>
        <StatusBadge code={statusCode} label={o.status?.label_en} />
        <div className="spacer" />
        {can("repairs.change_status") && !terminal && <button className="btn" onClick={() => setModal("status")}>{t("changeStatus")}</button>}
        {can("repairs.assign") && !terminal && <button className="btn" onClick={() => setModal("assign")}>{t("assign")}</button>}
        {can("repairs.deliver") && statusCode === "completed" && <button className="btn primary" onClick={() => setModal("deliver")}>{t("deliver")}</button>}
        {can("repairs.change_status") && !terminal && <button className="btn danger" onClick={() => setModal("cancel")}>{t("cancel")}</button>}
        <Link to="/repairs" className="btn sm">←</Link>
      </div>

      <div className="card"><h3>{t("overview")}</h3>
        <dl className="kv">
          <dt>{t("customer")}</dt><dd><Link to={`/customers/${o.customer?.id}`}>{o.customer?.name}</Link> · <span className="num">{o.customer?.phone}</span></dd>
          <dt>{t("device")}</dt><dd>{[o.device?.category?.label_en, o.device?.brand?.label_en, o.device?.model?.label_en, o.device?.color].filter(Boolean).join(" · ") || `#${o.device_id}`}
            {o.device?.serial_number && <span className="num"> · SN: {o.device.serial_number}</span>}
            {o.device?.imei && <span className="num"> · IMEI: {o.device.imei}</span>}</dd>
          {kv(t("condition"), o.intake_condition)}{kv(t("accessories"), o.accessories)}
          <dt>{t("assignedTo")}</dt><dd>{o.assignee?.name || "—"}</dd>
          <dt>{t("receivedAt")}</dt><dd className="num">{String(o.received_at).replace("T", " ").slice(0, 16)}</dd>
          {kv(t("expectedCompletion"), o.expected_completion)}
          {o.estimated_cost && <><dt>{t("estimatedCost")}</dt><dd className="num">{o.estimated_cost} {o.estimate_currency || ""}{o.estimate_approved != null ? (o.estimate_approved ? " ✓" : " ✗") : ""}</dd></>}
          {Object.entries(o.custom_fields || {}).map(([k, v]: any) => (<span key={k} style={{ display: "contents" }}><dt>{v.label}</dt><dd>{String(v.value)}</dd></span>))}
        </dl>
      </div>

      <div className="card"><h3>{t("reportedProblem")}</h3><p>{o.reported_problem}</p>
        {o.intake_notes && <p className="muted">{o.intake_notes}</p>}
        {can("repairs.update") && !terminal && <button className="btn sm" onClick={() => setEdit({
          diagnosis: o.diagnosis || "", technical_notes: o.technical_notes || "",
          work_performed: o.work_performed || "", testing_result: o.testing_result || "",
          warranty_note: o.warranty_note || "", estimate_approved: o.estimate_approved,
        })}>{t("edit")}</button>}
        {(o.diagnosis || o.work_performed || o.testing_result || o.warranty_note) && (
          <dl className="kv mt">
            {kv(t("diagnosis"), o.diagnosis)}{kv(t("technicalNotes"), o.technical_notes)}
            {kv(t("workPerformed"), o.work_performed)}{kv(t("testingResult"), o.testing_result)}
            {kv(t("warranty"), o.warranty_note)}
          </dl>)}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        <div className="card"><h3>{t("services")}</h3>
          <table className="grid"><tbody>
            {o.services.map((s: any) => <tr key={s.id}><td>{s.description}</td>
              <td className="num">{s.quantity} × {s.unit_price}</td>
              <td className="num"><b>{Number(s.line_total).toLocaleString()}</b></td>
              <td>{!terminal && <button className="btn sm danger" onClick={async () => { await api.del(`/repair-orders/${o.id}/services/${s.id}`); load(); }}>✕</button>}</td></tr>)}
            {o.services.length === 0 && <tr><td className="muted">{t("empty")}</td></tr>}
          </tbody></table>
          {can("repairs.update") && !terminal && <button className="btn sm mt" onClick={() => setModal("service")}>+ {t("addService")}</button>}
        </div>

        <div className="card"><h3>{t("parts")}</h3>
          <table className="grid"><tbody>
            {o.parts.map((p: any) => <tr key={p.id}><td>{p.product_name}</td>
              <td className="num">× {p.quantity}</td>
              <td className="num"><b>{Number(p.line_total).toLocaleString()}</b></td>
              <td>{!terminal && <button className="btn sm danger" onClick={async () => { await api.del(`/repair-orders/${o.id}/parts/${p.id}`); load(); }}>✕</button>}</td></tr>)}
            {o.parts.length === 0 && <tr><td className="muted">{t("empty")}</td></tr>}
          </tbody></table>
          {(can("repairs.update") || can("inventory.manage")) && !terminal &&
            <button className="btn sm mt" onClick={() => setModal("part")}>+ {t("addPart")}</button>}
        </div>
      </div>

      <div className="card"><h3>{t("timeline")}</h3>
        <div className="timeline">
          {o.history.map((h: any) => (
            <div className="ti" key={h.id}>
              <div><StatusBadge code={h.to_status?.code} label={h.to_status?.label_en} /> <span className="muted">{h.actor_name} · {String(h.created_at).replace("T", " ").slice(0, 16)}</span></div>
              {h.note && <div className="muted" style={{ fontSize: 12 }}>{h.note}</div>}
            </div>))}
        </div>
        {can("repairs.add_notes") && <button className="btn sm" onClick={() => setModal("note")}>+ {t("addNote")}</button>}
        {o.notes.map((n: any) => <p key={n.id} className="muted" style={{ fontSize: 13 }}>📝 {n.note}</p>)}
      </div>

      <div className="card"><h3>{t("invoices")}</h3>
        {o.invoices.length === 0 ? <p className="muted">{t("empty")}</p> : (
          <table className="grid"><tbody>
            {o.invoices.map((i: any) => <tr key={i.id}>
              <td><Link to={`/invoices/${i.id}`} className="num">{i.invoice_number}</Link></td>
              <td><StatusBadge code={i.status} /></td>
              <td className="num">{i.grand_total} {i.currency}</td></tr>)}
          </tbody></table>)}
      </div>

      <div className="card"><h3>{t("uploadFile")}</h3>
        <div className="flex">
          <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" style={{ width: "auto" }} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <button className="btn sm" disabled={!file} onClick={async () => {
            if (!file) return;
            const fd = new FormData();
            fd.append("entity_type", "repair_order"); fd.append("entity_id", String(o.id)); fd.append("file", file);
            await api.post("/files/upload", fd); setFile(null); load();
          }}>{t("uploadFile")}</button>
        </div>
        {o.attachments.map((a: any) => (
          <div key={a.id} className="flex mt">
            <a href="#" onClick={(e) => { e.preventDefault(); api.download(`/files/${a.id}`, a.original_name); }}>📎 {a.original_name}</a>
            <span className="muted">({Math.round(a.size / 1024)} KB)</span>
          </div>))}
      </div>

      {modal === "status" && <StatusModal statuses={statuses} onDone={async (sid: number, note: string) => { await api.post(`/repair-orders/${o.id}/status`, { status_id: sid, note }); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {modal === "assign" && <AssignModal members={members} onDone={async (mid: number, note: string) => { await api.post(`/repair-orders/${o.id}/assign`, { member_id: mid, note }); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {modal === "note" && <NoteModal onDone={async (note: string) => { await api.post(`/repair-orders/${o.id}/notes`, { note }); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {modal === "deliver" && <NoteModal title={t("deliver")} onDone={async (note: string) => { await api.post(`/repair-orders/${o.id}/deliver`, { note }); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {modal === "cancel" && <NoteModal title={t("cancel")} danger onDone={async (note: string) => { await api.post(`/repair-orders/${o.id}/cancel`, { note }); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {modal === "service" && <ServiceModal services={services} onDone={async (b: any) => { await api.post(`/repair-orders/${o.id}/services`, b); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {modal === "part" && <PartModal products={products} onDone={async (b: any) => { await api.post(`/repair-orders/${o.id}/parts`, b); setModal(null); load(); }} onClose={() => setModal(null)} />}
      {edit && <EditTechModal initial={edit} onDone={async (b: any) => { await api.put(`/repair-orders/${o.id}`, b); setEdit(null); load(); }} onClose={() => setEdit(null)} />}
    </div>
  );
}

function StatusModal({ statuses, onDone, onClose }: any) {
  const t = useT(); const [sid, setSid] = useState(""); const [note, setNote] = useState("");
  const [err, setErr] = useState<any>(null);
  return <Modal title={t("changeStatus")} onClose={onClose}>
    {err && <Err e={err} />}
    <Field label={t("status")} required>
      <select value={sid} onChange={(e) => setSid(e.target.value)} required>
        <option value="">—</option>
        {statuses.filter((s: any) => s.is_active).map((s: any) => <option key={s.id} value={s.id}>{s.label_en}</option>)}
      </select></Field>
    <div className="mt"><Field label={t("notes")}><input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
    <div className="form-actions"><button className="btn primary" onClick={async () => { try { await onDone(Number(sid), note); } catch (e) { setErr(e); } }}>{t("save")}</button></div>
  </Modal>;
}
function AssignModal({ members, onDone, onClose }: any) {
  const t = useT(); const [mid, setMid] = useState(""); const [note, setNote] = useState("");
  const [err, setErr] = useState<any>(null);
  return <Modal title={t("assign")} onClose={onClose}>
    {err && <Err e={err} />}
    <Field label={t("assignedTo")} required>
      <select value={mid} onChange={(e) => setMid(e.target.value)} required>
        <option value="">—</option>
        {members.map((m: any) => <option key={m.id} value={m.id}>{m.user_name}</option>)}
      </select></Field>
    <div className="mt"><Field label={t("notes")}><input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
    <div className="form-actions"><button className="btn primary" onClick={async () => { try { await onDone(Number(mid), note); } catch (e) { setErr(e); } }}>{t("save")}</button></div>
  </Modal>;
}
function NoteModal({ onDone, onClose, title, danger }: any) {
  const t = useT(); const [note, setNote] = useState(""); const [err, setErr] = useState<any>(null);
  return <Modal title={title || t("addNote")} onClose={onClose}>
    {err && <Err e={err} />}
    <Field label={t("notes")} required><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} required /></Field>
    <div className="form-actions"><button className={`btn ${danger ? "danger" : "primary"}`} onClick={async () => { try { await onDone(note); } catch (e) { setErr(e); } }}>{t("save")}</button></div>
  </Modal>;
}
function ServiceModal({ services, onDone, onClose }: any) {
  const t = useT();
  const [f, setF] = useState<any>({ service_id: "", description: "", quantity: 1, unit_price: "", discount: 0, tax_percent: 0 });
  const [err, setErr] = useState<any>(null);
  const pick = (v: string) => {
    const s = services.find((x: any) => x.id === Number(v));
    setF({ ...f, service_id: v, unit_price: s?.default_price ?? f.unit_price, description: s?.name ?? f.description });
  };
  return <Modal title={t("addService")} onClose={onClose}>
    {err && <Err e={err} />}
    <div className="form-grid">
      <Field label={t("services")}><select value={f.service_id} onChange={(e) => pick(e.target.value)}>
        <option value="">— custom —</option>
        {services.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label={t("description")} required><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required /></Field>
      <Field label={t("quantity")}><input type="number" min={0.01} step="any" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
      <Field label={t("unitPrice")} required><input type="number" min={0} step="any" value={f.unit_price} onChange={(e) => setF({ ...f, unit_price: e.target.value })} required /></Field>
      <Field label={t("discount")}><input type="number" min={0} step="any" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
      <Field label={`${t("tax")} %`}><input type="number" min={0} max={100} step="any" value={f.tax_percent} onChange={(e) => setF({ ...f, tax_percent: e.target.value })} /></Field>
    </div>
    <div className="form-actions"><button className="btn primary" onClick={async () => {
      try { await onDone({ service_id: f.service_id || null, description: f.description, quantity: Number(f.quantity), unit_price: Number(f.unit_price), discount: Number(f.discount), tax_percent: Number(f.tax_percent) }); } catch (e) { setErr(e); }
    }}>{t("save")}</button></div>
  </Modal>;
}
function PartModal({ products, onDone, onClose }: any) {
  const t = useT();
  const [f, setF] = useState<any>({ product_id: "", quantity: 1 });
  const [err, setErr] = useState<any>(null);
  const sel = products.find((p: any) => p.id === Number(f.product_id));
  return <Modal title={t("addPart")} onClose={onClose}>
    {err && <Err e={err} />}
    <Field label={t("products")} required>
      <select value={f.product_id} onChange={(e) => setF({ ...f, product_id: e.target.value })} required>
        <option value="">—</option>
        {products.filter((p: any) => p.is_active).map((p: any) => (
          <option key={p.id} value={p.id}>{p.name} ({t("stock")}: {p.stock})</option>))}
      </select></Field>
    {sel && <p className="muted">{t("sellingPrice")}: {sel.selling_price} {sel.currency}</p>}
    <div className="mt"><Field label={t("quantity")} required>
      <input type="number" min={1} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} required /></Field></div>
    <div className="form-actions"><button className="btn primary" onClick={async () => {
      try { await onDone({ product_id: Number(f.product_id), quantity: Number(f.quantity), idempotency_key: crypto.randomUUID() }); } catch (e) { setErr(e); }
    }}>{t("save")}</button></div>
  </Modal>;
}
function EditTechModal({ initial, onDone, onClose }: any) {
  const t = useT(); const [f, setF] = useState(initial); const [err, setErr] = useState<any>(null);
  return <Modal title={t("edit")} onClose={onClose} lg>
    {err && <Err e={err} />}
    <div className="form-grid">
      <div className="full"><Field label={t("diagnosis")}><textarea rows={2} value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} /></Field></div>
      <div className="full"><Field label={t("technicalNotes")}><textarea rows={2} value={f.technical_notes} onChange={(e) => setF({ ...f, technical_notes: e.target.value })} /></Field></div>
      <div className="full"><Field label={t("workPerformed")}><textarea rows={2} value={f.work_performed} onChange={(e) => setF({ ...f, work_performed: e.target.value })} /></Field></div>
      <Field label={t("testingResult")}><input value={f.testing_result} onChange={(e) => setF({ ...f, testing_result: e.target.value })} /></Field>
      <Field label={t("warranty")}><input value={f.warranty_note} onChange={(e) => setF({ ...f, warranty_note: e.target.value })} /></Field>
      <Field label="Estimate approved">
        <select value={f.estimate_approved === null || f.estimate_approved === undefined ? "" : String(f.estimate_approved)} onChange={(e) => setF({ ...f, estimate_approved: e.target.value === "" ? null : e.target.value === "true" })}>
          <option value="">—</option><option value="true">✓</option><option value="false">✗</option>
        </select></Field>
    </div>
    <div className="form-actions"><button className="btn primary" onClick={async () => { try { await onDone(f); } catch (e) { setErr(e); } }}>{t("save")}</button></div>
  </Modal>;
}

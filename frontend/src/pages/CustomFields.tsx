import { useEffect, useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal } from "../components/ui";

const ENTITIES = ["customer", "device", "repair_order", "product"];
const TYPES = ["text", "textarea", "number", "date", "boolean", "select"];

/** Manager-defined dynamic fields (SRS 20). */
export default function CustomFields() {
  const t = useT();
  const [entity, setEntity] = useState("customer");
  const [fields, setFields] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);

  const load = () => api.get("/custom-fields").then((r) => setFields(r.items)).catch(() => {});
  useEffect(() => { load(); }, []);
  const shown = fields.filter((f) => f.entity_type === entity);

  return (
    <div>
      <div className="page-title"><h1>{t("customFields")}</h1><div className="spacer" />
        <button className="btn primary" onClick={() => setEditing({ entity_type: entity })}>+ {t("customFields")}</button>
      </div>
      <div className="chips mb">
        {ENTITIES.map((e) => <button key={e} className={`chip ${entity === e ? "on" : ""}`} onClick={() => setEntity(e)}>{e}</button>)}
      </div>
      <div className="card table-wrap">
        {shown.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("fieldKey")}</th><th>{t("label")}</th><th>{t("fieldType")}</th><th>{t("required")}</th><th>{t("options")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{shown.map((f) => (
              <tr key={f.id}>
                <td className="num">{f.field_key}</td><td><b>{f.label}</b></td><td><span className="badge gray">{f.field_type}</span></td>
                <td>{f.required ? "✓" : "—"}</td>
                <td>{f.options?.map((o: any) => o.label).join(", ") || "—"}</td>
                <td>{f.is_active ? <span className="badge green">active</span> : <span className="badge gray">inactive</span>}</td>
                <td>
                  <button className="btn sm" onClick={() => setEditing(f)}>{t("edit")}</button>
                  {f.is_active && <button className="btn sm danger" onClick={async () => { await api.post(`/custom-fields/${f.id}/deactivate`); load(); }}>{t("deactivate")}</button>}
                  <button className="btn sm danger" onClick={async () => { try { await api.del(`/custom-fields/${f.id}`); load(); } catch (e) { alert((e as any).message); } }}>{t("delete")}</button>
                </td>
              </tr>))}
            </tbody></table>)}
      </div>
      {editing && <FieldModal f={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function FieldModal({ f, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!f.id;
  const [v, setV] = useState<any>({
    entity_type: f.entity_type, field_key: f.field_key || "", label: f.label || "",
    label_fa: f.label_fa || "", field_type: f.field_type || "text",
    required: f.required || false, sort_order: f.sort_order || 0,
    help_text: f.help_text || "", placeholder: f.placeholder || "",
    optionsText: (f.options || []).map((o: any) => o.label).join("\n"),
    max_length: f.validation?.max_length || "", min: f.validation?.min ?? "", max: f.validation?.max ?? "",
  });
  const [err, setErr] = useState<any>(null);
  return <Modal title={isEdit ? t("edit") : `+ ${t("customFields")}`} onClose={onClose} lg>
    {err && <Err e={err} />}
    <div className="form-grid">
      <Field label={t("entityType")} required>
        <select value={v.entity_type} disabled={isEdit} onChange={(e) => setV({ ...v, entity_type: e.target.value })}>
          {ENTITIES.map((e) => <option key={e}>{e}</option>)}</select></Field>
      <Field label={`${t("fieldKey")} (a-z0-9_)`} required>
        <input value={v.field_key} disabled={isEdit} pattern="[a-z][a-z0-9_]*" dir="ltr"
          onChange={(e) => setV({ ...v, field_key: e.target.value })} required /></Field>
      <Field label={t("label")} required><input value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} required /></Field>
      <Field label={t("labelFa")}><input value={v.label_fa} onChange={(e) => setV({ ...v, label_fa: e.target.value })} dir="rtl" /></Field>
      <Field label={t("fieldType")} required>
        <select value={v.field_type} onChange={(e) => setV({ ...v, field_type: e.target.value })}>
          {TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
      <Field label={t("sortOrder")}><input type="number" value={v.sort_order} onChange={(e) => setV({ ...v, sort_order: Number(e.target.value) })} /></Field>
      <Field label={t("required")}>
        <input type="checkbox" style={{ width: "auto" }} checked={v.required} onChange={(e) => setV({ ...v, required: e.target.checked })} /></Field>
      <Field label={t("placeholder")}><input value={v.placeholder} onChange={(e) => setV({ ...v, placeholder: e.target.value })} /></Field>
      <div className="full"><Field label={t("notes")}><input value={v.help_text} onChange={(e) => setV({ ...v, help_text: e.target.value })} /></Field></div>
      {(v.field_type === "text" || v.field_type === "textarea") && (
        <Field label="Max length"><input type="number" min={1} value={v.max_length} onChange={(e) => setV({ ...v, max_length: e.target.value })} /></Field>)}
      {v.field_type === "number" && (<>
        <Field label="Min"><input type="number" step="any" value={v.min} onChange={(e) => setV({ ...v, min: e.target.value })} /></Field>
        <Field label="Max"><input type="number" step="any" value={v.max} onChange={(e) => setV({ ...v, max: e.target.value })} /></Field>
      </>)}
      {v.field_type === "select" && (
        <div className="full"><Field label={`${t("options")} (one per line)`} required>
          <textarea rows={4} value={v.optionsText} onChange={(e) => setV({ ...v, optionsText: e.target.value })} required /></Field></div>)}
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        const validation: any = {};
        if (v.max_length !== "") validation.max_length = Number(v.max_length);
        if (v.min !== "") validation.min = Number(v.min);
        if (v.max !== "") validation.max = Number(v.max);
        const body: any = {
          label: v.label, label_fa: v.label_fa || null, field_type: v.field_type,
          required: v.required, sort_order: v.sort_order,
          help_text: v.help_text || null, placeholder: v.placeholder || null,
          validation: Object.keys(validation).length ? validation : null,
        };
        try {
          if (isEdit) {
            await api.put(`/custom-fields/${f.id}`, body);
            // reconcile select options: deactivate removed, add new
            if (v.field_type === "select") {
              const wanted = v.optionsText.split("\n").map((s: string) => s.trim()).filter(Boolean);
              const existing = f.options || [];
              for (const o of existing)
                if (o.is_active && !wanted.includes(o.label))
                  await api.post(`/custom-fields/${f.id}/options/${o.id}/deactivate`);
              for (const [i, label] of wanted.entries())
                if (!existing.some((o: any) => o.label === label))
                  await api.post(`/custom-fields/${f.id}/options`, { label, sort_order: i });
            }
          }
          else await api.post("/custom-fields", {
            ...body, entity_type: v.entity_type, field_key: v.field_key,
            options: v.field_type === "select"
              ? v.optionsText.split("\n").map((s: string, i: number) => ({ label: s.trim(), sort_order: i })).filter((o: any) => o.label)
              : [] });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

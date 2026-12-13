import { useEffect, useState } from "react";
import { api } from "../api";
import { Field } from "./ui";

/**
 * Renders manager-defined custom fields (SRS 20). Definitions come from the
 * API per entity type; controls render by field_type; values submit as
 * {field_key: value} which the backend validates independently.
 */
export default function DynamicFields({ entityType, values, onChange }: {
  entityType: string;
  values: Record<string, any>;
  onChange: (v: Record<string, any>) => void;
}) {
  const [defs, setDefs] = useState<any[]>([]);
  useEffect(() => {
    api.get(`/custom-fields/for-entity/${entityType}`)
      .then((r) => setDefs(r.definitions)).catch(() => setDefs([]));
  }, [entityType]);

  if (!defs.length) return null;
  const set = (k: string, v: any) => onChange({ ...values, [k]: v });

  return (
    <>
      {defs.map((d) => (
        <Field key={d.field_key} label={d.label} required={d.required}>
          {d.field_type === "textarea" ? (
            <textarea rows={3} placeholder={d.placeholder || ""}
              value={values[d.field_key] ?? ""}
              onChange={(e) => set(d.field_key, e.target.value)} />
          ) : d.field_type === "boolean" ? (
            <input type="checkbox" style={{ width: "auto" }}
              checked={!!values[d.field_key]}
              onChange={(e) => set(d.field_key, e.target.checked)} />
          ) : d.field_type === "select" ? (
            <select value={values[d.field_key] ?? ""}
              onChange={(e) => set(d.field_key, e.target.value ? Number(e.target.value) : null)}>
              <option value="">—</option>
              {d.options.map((o: any) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          ) : d.field_type === "number" ? (
            <input type="number" step="any" placeholder={d.placeholder || ""}
              value={values[d.field_key] ?? ""}
              onChange={(e) => set(d.field_key, e.target.value === "" ? null : Number(e.target.value))} />
          ) : d.field_type === "date" ? (
            <input type="date" value={values[d.field_key] ?? ""}
              onChange={(e) => set(d.field_key, e.target.value)} />
          ) : (
            <input placeholder={d.placeholder || ""}
              value={values[d.field_key] ?? ""}
              onChange={(e) => set(d.field_key, e.target.value)} />
          )}
        </Field>
      ))}
    </>
  );
}

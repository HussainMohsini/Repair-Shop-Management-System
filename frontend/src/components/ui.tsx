import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { api, qs } from "../api";
import { useT } from "../i18n";

export function Spinner() { const t = useT(); return <div className="spinner">{t("loading")}</div>; }
export function Empty() { const t = useT(); return <div className="empty">{t("empty")}</div>; }
export function Err({ e }: { e: any }) { const t = useT(); return <div className="form-error">{e?.message || t("error")}</div>; }

export function Badge({ color, children }: { color?: string; children: ReactNode }) {
  return <span className={`badge ${color || "gray"}`}>{children}</span>;
}

const statusColors: Record<string, string> = {
  received: "gray", waiting_diagnosis: "amber", diagnosing: "amber",
  waiting_parts: "amber", in_progress: "blue", testing: "purple",
  completed: "green", delivered: "green", cancelled: "red",
  draft: "gray", issued: "blue", received_s: "green", posted: "green",
  reversed: "red", ordered: "amber",
};
export function StatusBadge({ code, label }: { code?: string; label?: string }) {
  const t = useT();
  const c = code || "";
  return <Badge color={statusColors[c] || "gray"}>{label || t(c as any) || c}</Badge>;
}

export function Modal({ title, onClose, children, lg }: { title: string; onClose(): void; children: ReactNode; lg?: boolean }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${lg ? "lg" : ""}`}>
        <div className="flex mb"><h2 style={{ margin: 0, flex: 1 }}>{title}</h2>
          <button className="btn sm" onClick={onClose}>✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, error, required, children }: { label: string; error?: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label>{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="field-error">{error}</div>}
    </div>
  );
}

/** Generic list-page hook: server-side search/filter/sort/paginate (SRS 6.4). */
export function usePagedList(path: string, extraParams: Record<string, any> = {}) {
  const [sp] = useSearchParams();
  const urlSearch = sp.get("search") || "";
  const [data, setData] = useState<{ items: any[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [params, setParams] = useState<Record<string, any>>({
    page: 1, page_size: 15, search: urlSearch, ...extraParams });
  const reload = () => {
    setLoading(true); setError(null);
    api.get(path + qs(params))
      .then(setData).catch(setError).finally(() => setLoading(false));
  };
  useEffect(reload, [JSON.stringify(params)]);
  // global topbar search navigates with ?search= — keep the list in sync
  useEffect(() => {
    setParams((p) => p.search === urlSearch ? p : { ...p, search: urlSearch, page: 1 });
  }, [urlSearch]);
  return { data, loading, error, params, setParams, reload };
}

export function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage(p: number): void }) {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <span>{t("page")} {page} {t("of")} {pages} · {total}</span>
      <button className="btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t("previous")}</button>
      <button className="btn sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>{t("next")}</button>
    </div>
  );
}

/** Master-data driven select — options always come from the API (SRS 9). */
export function MdSelect({ resource, value, onChange, parentId, allowEmpty }: {
  resource: string; value: any; onChange(v: any): void; parentId?: number | null; allowEmpty?: boolean;
}) {
  const [opts, setOpts] = useState<any[]>([]);
  useEffect(() => {
    api.get(`/master-data/${resource}?include_inactive=false`)
      .then((r) => setOpts(r.items.filter((o: any) =>
        parentId === undefined || parentId === null || o.parent_id === parentId)))
      .catch(() => setOpts([]));
  }, [resource, parentId]);
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      {allowEmpty !== false && <option value="">—</option>}
      {opts.map((o) => <option key={o.id} value={o.id}>{o.label_en}{o.label_fa ? ` / ${o.label_fa}` : ""}</option>)}
    </select>
  );
}

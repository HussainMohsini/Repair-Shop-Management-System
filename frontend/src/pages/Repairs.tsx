import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Pager, Spinner, StatusBadge, usePagedList } from "../components/ui";

export default function Repairs() {
  const t = useT(); const nav = useNavigate(); const { can } = useAuth();
  const { data, loading, error, params, setParams } = usePagedList("/repair-orders");
  const [statuses, setStatuses] = useState<any[]>([]);
  useEffect(() => { api.get("/master-data/repair-statuses").then((r) => setStatuses(r.items)).catch(() => {}); }, []);

  return (
    <div>
      <div className="page-title"><h1>{t("repairs")}</h1><div className="spacer" />
        {can("repairs.create") && <button className="btn primary" onClick={() => nav("/repairs/new")}>+ {t("repair")}</button>}
      </div>
      <div className="toolbar">
        <input type="search" placeholder={`${t("search")}…`} value={params.search}
          onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} />
        <select value={params.status || ""} onChange={(e) => setParams({ ...params, status: e.target.value || undefined, page: 1 })}>
          <option value="">{t("status")}: all</option>
          {statuses.map((s) => <option key={s.id} value={s.code}>{s.label_en}</option>)}
        </select>
      </div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("orderNumber")}</th><th>{t("customer")}</th><th>{t("device")}</th><th>{t("status")}</th><th>{t("assignedTo")}</th><th>{t("receivedAt")}</th><th>{t("expectedCompletion")}</th></tr></thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.id} style={{ cursor: "pointer" }} onClick={() => nav(`/repairs/${o.id}`)}>
                  <td className="num"><b>{o.order_number}</b></td>
                  <td>{o.customer_name}</td><td>{o.device_label || "—"}</td>
                  <td><StatusBadge code={o.status?.code} label={o.status?.label_en} /></td>
                  <td>{o.assignee?.name || "—"}</td>
                  <td className="num">{String(o.received_at).slice(0, 10)}</td>
                  <td className="num">{o.expected_completion || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
    </div>
  );
}

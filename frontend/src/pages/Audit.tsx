import { useT } from "../i18n";
import { Empty, Err, Pager, Spinner, usePagedList } from "../components/ui";

export default function Audit() {
  const t = useT();
  const { data, loading, error, params, setParams } = usePagedList("/audit-logs", { page_size: 30 });
  return (
    <div>
      <div className="page-title"><h1>{t("auditLog")}</h1></div>
      <div className="toolbar">
        <input type="search" placeholder={t("search")} value={params.search} onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} />
      </div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("date")}</th><th>Actor</th><th>Action</th><th>Entity</th><th>ID</th><th>Summary</th></tr></thead>
            <tbody>{data.items.map((a) => (
              <tr key={a.id}>
                <td className="num">{String(a.created_at).replace("T", " ").slice(0, 19)}</td>
                <td>{a.actor_name}</td><td><span className="badge gray">{a.action}</span></td>
                <td>{a.entity_type}</td><td className="num">{a.entity_id}</td>
                <td className="muted" style={{ maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }}>{JSON.stringify(a.summary)}</td>
              </tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
    </div>
  );
}

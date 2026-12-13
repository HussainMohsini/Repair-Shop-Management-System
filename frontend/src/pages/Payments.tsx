import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Pager, Spinner, StatusBadge, usePagedList } from "../components/ui";

export default function Payments() {
  const t = useT(); const { can } = useAuth();
  const { data, loading, error, params, setParams, reload } = usePagedList("/payments");
  return (
    <div>
      <div className="page-title"><h1>{t("payments")}</h1></div>
      <div className="card table-wrap">
        {loading ? <Spinner /> : error ? <Err e={error} /> : data.items.length === 0 ? <Empty /> : (
          <table className="grid">
            <thead><tr><th>{t("date")}</th><th>{t("invoiceNumber")}</th><th>{t("amount")}</th><th>{t("paymentMethod")}</th><th>{t("reference")}</th><th>By</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{data.items.map((p) => (
              <tr key={p.id}>
                <td className="num">{String(p.paid_at).slice(0, 10)}</td>
                <td className="num">{p.invoice_number}</td>
                <td className="num"><b>{p.amount} {p.currency}</b></td>
                <td>{p.method?.label_en || "—"}</td><td className="num">{p.reference || "—"}</td>
                <td>{p.received_by_name || "—"}</td>
                <td><StatusBadge code={p.status} label={t(p.status as any)} /></td>
                <td>{p.status === "posted" && can("payments.reverse") && (
                  <button className="btn sm danger" onClick={async () => {
                    const reason = prompt(t("reason")); if (!reason) return;
                    await api.post(`/payments/${p.id}/reverse`, { reason }); reload();
                  }}>{t("reverse")}</button>)}</td>
              </tr>))}
            </tbody></table>)}
        <Pager page={params.page} total={data.total} pageSize={params.page_size} onPage={(p) => setParams({ ...params, page: p })} />
      </div>
    </div>
  );
}

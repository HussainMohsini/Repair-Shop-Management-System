import { useEffect, useState } from "react";
import { api, qs } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Spinner } from "../components/ui";

function CurrTable({ data, title }: { data: Record<string, string>; title: string }) {
  const entries = Object.entries(data || {});
  return (
    <div className="card"><h3>{title}</h3>
      {entries.length === 0 ? <Empty /> : (
        <table className="grid"><tbody>
          {entries.map(([c, v]) => <tr key={c}><td>{c}</td><td className="num"><b>{Number(v).toLocaleString()}</b></td></tr>)}
        </tbody></table>)}
    </div>);
}

export default function Reports() {
  const t = useT(); const { can } = useAuth();
  const tabs = [
    { k: "financial", l: t("financialReport"), perm: "reports.financial" },
    { k: "repairs", l: t("repairsReport"), perm: "reports.operational" },
    { k: "inventory", l: t("inventoryReport"), perm: "reports.view" },
    { k: "customers", l: t("customersReport"), perm: "reports.view" },
  ].filter((x) => can(x.perm));
  const [tab, setTab] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [d, setD] = useState<any>(null); const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<any>(null);

  // default to the first report the user is allowed to see
  useEffect(() => { if (!tab && tabs.length) setTab(tabs[0].k); }, [tabs.length]);

  const q = qs({ date_from: range.from || undefined, date_to: range.to || undefined });
  useEffect(() => {
    if (!tab) return;
    setLoading(true); setD(null); setErr(null);
    api.get(`/reports/${tab}` + q).then(setD).catch(setErr).finally(() => setLoading(false));
  }, [tab, range]);

  return (
    <div>
      <div className="page-title"><h1>{t("reports")}</h1><div className="spacer" />
        <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} style={{ width: "auto" }} />
        <span className="muted">→</span>
        <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} style={{ width: "auto" }} />
      </div>
      <div className="chips mb">
        {tabs.map((x) => <button key={x.k} className={`chip ${tab === x.k ? "on" : ""}`} onClick={() => setTab(x.k)}>{x.l}</button>)}
      </div>
      {err && <Err e={err} />}
      {!err && (loading || !d) ? <Spinner /> : !err && (
        <div>
          {tab === "financial" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
              <CurrTable title={t("invoiced")} data={d.invoiced_totals} />
              <CurrTable title={t("paymentsReceived")} data={d.payments_received} />
              <CurrTable title={t("expensesRecorded")} data={d.expenses_recorded} />
              <CurrTable title={t("outstandingBalances")} data={d.outstanding_balances} />
              <CurrTable title={t("revenueLessExpenses")} data={d.revenue_less_recorded_expenses} />
              <div className="card"><p className="muted" style={{ fontSize: 12.5 }}>⚠ {d.limitation}</p></div>
            </div>)}
          {tab === "repairs" && (
            <>
              <div className="stat-grid">
                <div className="stat"><div className="v">{d.total_orders}</div><div className="l">{t("totalRepairs")}</div></div>
                <div className="stat"><div className="v">{d.completed}</div><div className="l">{t("completed")}</div></div>
                <div className="stat"><div className="v">{d.delivered}</div><div className="l">{t("delivered")}</div></div>
                <div className="stat"><div className="v">{d.overdue_orders.length}</div><div className="l">Overdue</div></div>
              </div>
              <div className="card"><h3>{t("byStatus")}</h3>
                <div className="chips">{Object.entries(d.by_status).map(([s, n]) => <span key={s} className="chip">{s}: <b>{n as number}</b></span>)}</div></div>
              {d.overdue_orders.length > 0 && (
                <div className="card"><h3>Overdue</h3>
                  <table className="grid"><tbody>{d.overdue_orders.map((o: any) => <tr key={o.id}><td className="num">{o.order_number}</td><td className="num">{o.expected_completion}</td></tr>)}</tbody></table></div>)}
            </>)}
          {tab === "inventory" && (
            <>
              <div className="card"><h3>{t("stock")}</h3>
                <div className="table-wrap"><table className="grid">
                  <thead><tr><th>{t("name")}</th><th>{t("sku")}</th><th>{t("stock")}</th><th>{t("minStock")}</th><th>{t("status")}</th></tr></thead>
                  <tbody>{d.stock.map((p: any) => <tr key={p.product_id}><td>{p.name}</td><td className="num">{p.sku || "—"}</td>
                    <td className="num"><b>{p.stock}</b></td><td className="num">{p.min_stock}</td>
                    <td>{p.low_stock ? <span className="badge red">{t("lowStock")}</span> : <span className="badge green">ok</span>}</td></tr>)}
                  </tbody></table></div></div>
              <CurrTable title={t("movements")} data={Object.fromEntries(Object.entries(d.movements_by_type).map(([k, v]: any) => [k, `${v.count} (qty ${v.quantity})`]))} />
            </>)}
          {tab === "customers" && (
            <div className="card table-wrap">
              <p className="muted">{t("totalCustomers")}: {d.total} · Repeat: {d.repeat_customers}</p>
              <table className="grid">
                <thead><tr><th>{t("name")}</th><th>{t("phone")}</th><th>{t("repairs")}</th><th>{t("outstanding")}</th></tr></thead>
                <tbody>{d.items.map((c: any) => <tr key={c.id}><td><b>{c.name}</b></td><td className="num">{c.phone}</td>
                  <td className="num">{c.orders}</td>
                  <td className="num">{Object.entries(c.outstanding).map(([cur, v]: any) => <div key={cur}>{v} {cur}</div>)}</td></tr>)}
                </tbody></table></div>)}
        </div>)}
    </div>
  );
}

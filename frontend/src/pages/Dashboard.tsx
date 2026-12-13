import { useEffect, useState } from "react";
import { api, qs } from "../api";
import { useT } from "../i18n";
import { useAuth } from "../auth";
import { Spinner, Err } from "../components/ui";

function MoneyMap({ m }: { m: Record<string, string> }) {
  const entries = Object.entries(m || {});
  if (!entries.length) return <span className="muted">0</span>;
  return <>{entries.map(([c, v]) => <div key={c} className="num">{Number(v).toLocaleString()} <b>{c}</b></div>)}</>;
}

export default function Dashboard() {
  const t = useT();
  const { can } = useAuth();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<any>(null);
  const [range, setRange] = useState<{ from: string; to: string }>({ from: "", to: "" });

  useEffect(() => {
    api.get("/reports/dashboard" + qs({ date_from: range.from || undefined, date_to: range.to || undefined }))
      .then(setD).catch(setErr);
  }, [range]);

  const preset = (days: number) => {
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    setRange({ from, to });
  };

  if (err) return <Err e={err} />;
  if (!d) return <Spinner />;
  return (
    <div>
      <div className="page-title">
        <h1>{t("dashboard")}</h1>
        <div className="spacer" />
        <div className="chips">
          <button className="chip" onClick={() => preset(0)}>Today</button>
          <button className="chip" onClick={() => preset(7)}>7d</button>
          <button className="chip" onClick={() => preset(30)}>30d</button>
          <button className="chip" onClick={() => preset(365)}>1y</button>
        </div>
      </div>
      <div className="stat-grid">
        <div className="stat"><div className="v">{d.totals.customers}</div><div className="l">{t("totalCustomers")}</div></div>
        <div className="stat"><div className="v">{d.totals.devices}</div><div className="l">{t("totalDevices")}</div></div>
        <div className="stat"><div className="v">{d.totals.repair_orders}</div><div className="l">{t("totalRepairs")}</div></div>
        <div className="stat"><div className="v">{d.totals.open_orders}</div><div className="l">{t("openOrders")}</div></div>
        <div className="stat"><div className="v">{d.orders_received_today}</div><div className="l">{t("ordersToday")}</div></div>
        {can("payments.view") && <div className="stat"><div className="v"><MoneyMap m={d.payments_received} /></div><div className="l">{t("paymentsReceived")}</div></div>}
        {can("payments.view") && <div className="stat"><div className="v"><MoneyMap m={d.outstanding_balances} /></div><div className="l">{t("outstandingBalances")}</div></div>}
        {can("expenses.view") && <div className="stat"><div className="v"><MoneyMap m={d.expenses_in_range} /></div><div className="l">{t("expensesRecorded")}</div></div>}
      </div>

      <div className="card">
        <h3>{t("openOrders")} — {t("byStatus")}</h3>
        <div className="chips">
          {Object.entries(d.open_orders_by_status).map(([s, n]) => (
            <span key={s} className="chip">{s}: <b>{n as number}</b></span>
          ))}
          {Object.keys(d.open_orders_by_status).length === 0 && <span className="muted">{t("empty")}</span>}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        {d.low_stock.length > 0 && (
          <div className="card">
            <h3>⚠ {t("lowStock")}</h3>
            <table className="grid"><thead><tr><th>{t("name")}</th><th>{t("stock")}</th><th>{t("minStock")}</th></tr></thead>
              <tbody>{d.low_stock.map((p: any) => <tr key={p.product_id}><td>{p.name}</td><td className="num">{p.stock}</td><td className="num">{p.min_stock}</td></tr>)}</tbody></table>
          </div>)}
        <div className="card">
          <h3>{t("topServices")}</h3>
          <table className="grid"><tbody>
            {d.top_services.map((s: any) => <tr key={s.name}><td>{s.name}</td><td className="num">{s.quantity}</td></tr>)}
            {d.top_services.length === 0 && <tr><td className="muted">{t("empty")}</td></tr>}
          </tbody></table>
        </div>
        <div className="card">
          <h3>{t("topParts")}</h3>
          <table className="grid"><tbody>
            {d.top_parts.map((p: any) => <tr key={p.product_id}><td>{p.name}</td><td className="num">{p.quantity}</td></tr>)}
            {d.top_parts.length === 0 && <tr><td className="muted">{t("empty")}</td></tr>}
          </tbody></table>
        </div>
        {Object.keys(d.technician_workload).length > 0 && (
          <div className="card">
            <h3>{t("technicianWorkload")}</h3>
            <table className="grid"><tbody>
              {Object.entries(d.technician_workload).map(([n, c]) => <tr key={n}><td>{n}</td><td className="num">{c as number}</td></tr>)}
            </tbody></table>
          </div>)}
      </div>
      <p className="muted mt" style={{ fontSize: 12 }}>{d.note}</p>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, qs } from "../api";
import { useT } from "../i18n";
import { useAuth } from "../auth";
import { Spinner, Err, StatusBadge } from "../components/ui";

function MoneyMap({ m }: { m: Record<string, string> }) {
  const entries = Object.entries(m || {});
  if (!entries.length) return <span className="muted">0</span>;
  return <>{entries.map(([c, v]) => <div key={c} className="num">{Number(v).toLocaleString()} <b>{c}</b></div>)}</>;
}

const SPARK = [5, 9, 7, 11, 8, 13, 10, 16];
const SVC_COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#14b8a6", "#ec4899"];
const SVC_ICONS = ["📱", "🔋", "🔌", "⚙️", "🛠"];

export default function Dashboard() {
  const t = useT();
  const nav = useNavigate();
  const { user, can } = useAuth();
  const [d, setD] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [err, setErr] = useState<any>(null);
  const [range, setRange] = useState<{ from: string; to: string; days: number }>({ from: "", to: "", days: 30 });

  useEffect(() => {
    api.get("/reports/dashboard" + qs({ date_from: range.from || undefined, date_to: range.to || undefined }))
      .then(setD).catch(setErr);
  }, [range]);
  useEffect(() => {
    api.get("/repair-orders?page=1&page_size=6&sort_by=created_at&sort_order=desc")
      .then((r) => setOrders(r.items)).catch(() => {});
  }, []);

  const preset = (days: number) => {
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    setRange({ from, to, days });
  };

  const chart = useMemo(() => {
    const rows: { date: string; v: number }[] = (d?.revenue_chart || []).map((r: any) => ({
      date: r.date, v: Object.values(r.amounts as Record<string, string>).reduce((a, b) => a + Number(b), 0),
    }));
    const days = range.days || 30;
    const out: { date: string; v: number }[] = [];
    const byDate = Object.fromEntries(rows.map((r) => [r.date, r.v]));
    for (let i = days - 1; i >= 0; i--) {
      const dt = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
      out.push({ date: dt, v: byDate[dt] || 0 });
    }
    return out;
  }, [d, range.days]);

  const path = useMemo(() => {
    const W = 640, H = 210, P = 28;
    if (!chart.length) return { line: "", area: "", pts: [] as { x: number; y: number; date: string; v: number }[] };
    const max = Math.max(1, ...chart.map((c) => c.v));
    const pts = chart.map((c, i) => ({
      x: P + (i * (W - P * 2)) / Math.max(1, chart.length - 1),
      y: H - P - (c.v / max) * (H - P * 2),
      date: c.date, v: c.v,
    }));
    const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    return { line, area: `${line} L${pts[pts.length - 1].x},${H - P} L${pts[0].x},${H - P} Z`, pts };
  }, [chart]);

  if (err) return <Err e={err} />;
  if (!d) return <Spinner />;

  const completed = d.totals.repair_orders - d.totals.open_orders;
  const first = (user?.full_name || "").split(" ")[0];
  const now = new Date();
  const upcoming = orders.filter((o) => o.expected_completion && !o.status?.extra?.terminal).slice(0, 3);
  const maxSvc = Math.max(1, ...d.top_services.map((s: any) => Number(s.quantity)));

  return (
    <div>
      <div className="hero">
        <div className="art"><span className="tag">Repair Today…<br />Connect Tomorrow…</span><span className="ph">📱</span></div>
        <h1>{t("welcomeBack")}, <span className="hi">{first}!</span> 🚀</h1>
        <p>{t("welcomeSub")}</p>
        <div className="meta">
          <span>📅 {now.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</span>
          <span>🕒 {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi"><div className="ic blue">🔧</div>
          <div><div className="l">{t("totalRepairs")}</div><div className="v num">{d.totals.repair_orders}</div>
            <div className="tr up">↑ {d.orders_received_today} {t("ordersToday").toLowerCase()}</div></div>
          <div className="spark blue">{SPARK.map((h, i) => <i key={i} style={{ height: h * 2 }} />)}</div></div>
        <div className="kpi"><div className="ic green">👥</div>
          <div><div className="l">{t("totalCustomers")}</div><div className="v num">{d.totals.customers}</div>
            <div className="tr up">↑ {d.totals.devices} {t("totalDevices").toLowerCase()}</div></div>
          <div className="spark green">{SPARK.map((h, i) => <i key={i} style={{ height: h * 2 }} />)}</div></div>
        <div className="kpi"><div className="ic amber">✅</div>
          <div><div className="l">{t("completed")}</div><div className="v num">{completed}</div>
            <div className="tr up">↑ {d.orders_delivered_in_range} {t("delivered").toLowerCase()}</div></div>
          <div className="spark amber">{SPARK.map((h, i) => <i key={i} style={{ height: h * 2 }} />)}</div></div>
        <div className="kpi"><div className="ic purple">🕒</div>
          <div><div className="l">{t("pending")}</div><div className="v num">{d.totals.open_orders}</div>
            <div className="tr dn">↓ {Object.keys(d.open_orders_by_status).length} {t("byStatus").toLowerCase()}</div></div>
          <div className="spark purple">{SPARK.map((h, i) => <i key={i} style={{ height: h * 2 }} />)}</div></div>
      </div>

      <div className="dash-mid">
        <div className="card">
          <div className="card-head"><h3>📊 {t("salesOverview")}</h3>
            <div className="seg">
              {([7, 30, 90, 365] as const).map((n) => (
                <button key={n} className={range.days === n ? "on" : ""} onClick={() => preset(n)}>
                  {n === 365 ? "1 Year" : n === 90 ? "3 Months" : `${n} Days`}
                </button>))}
            </div></div>
          <div className="legend mb"><span><i style={{ background: "#3b82f6" }} />{t("sales")}</span>
            <span><i style={{ background: "#a78bfa" }} />{t("orders")}</span></div>
          <div className="chart-wrap">
            <svg viewBox="0 0 640 210" preserveAspectRatio="none">
              <defs><linearGradient id="gfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#3b82f6" stopOpacity=".25" /><stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
              </linearGradient></defs>
              {[0, 1, 2, 3].map((i) => <line key={i} x1="28" x2="612" y1={40 + i * 48} y2={40 + i * 48} stroke="#eef1f8" />)}
              {path.area && <path d={path.area} fill="url(#gfill)" />}
              {path.line && <path d={path.line} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinejoin="round" />}
              {path.pts.filter((_, i) => i % Math.ceil(path.pts.length / 8) === 0).map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke="#3b82f6" strokeWidth="2" />))}
            </svg>
          </div>
          <div className="flex" style={{ justifyContent: "space-between", fontSize: 11, color: "var(--muted)", padding: "0 20px" }}>
            <span>{chart[0]?.date}</span><span>{chart[chart.length - 1]?.date}</span>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3>⭐ {t("topServices")}</h3>
            {can("services.view") && <a className="lnk" href="/services">{t("viewAll")} →</a>}</div>
          {d.top_services.length === 0 && <div className="empty">{t("empty")}</div>}
          {d.top_services.map((s: any, i: number) => {
            const pct = Math.round((Number(s.quantity) / maxSvc) * 100);
            return (
              <div className="svc-row" key={s.name}>
                <div className="si" style={{ background: `linear-gradient(145deg, ${SVC_COLORS[i % 5]}, ${SVC_COLORS[i % 5]}cc)` }}>{SVC_ICONS[i % 5]}</div>
                <div className="sn">{s.name}</div>
                <div className="bar"><i style={{ width: `${pct}%`, background: SVC_COLORS[i % 5] }} /></div>
                <div className="pct num">{pct}%</div>
              </div>);
          })}
          <div className="card" style={{ marginTop: 12, padding: 12 }}>
            <div className="l" style={{ color: "var(--muted)", fontSize: 12 }}>{t("paymentsReceived")}</div>
            <div className="v" style={{ fontSize: 18, fontWeight: 800 }}><MoneyMap m={d.payments_received} /></div>
          </div>
        </div>
      </div>

      <div className="dash-bot">
        <div className="card">
          <div className="card-head"><h3>🔧 {t("recentRepairs")}</h3>
            <a className="lnk" href="/repairs">{t("viewAll")} →</a></div>
          <div className="table-wrap"><table className="grid">
            <thead><tr><th>#</th><th>{t("customer")}</th><th>{t("device")}</th><th>{t("status")}</th><th>{t("date")}</th><th></th></tr></thead>
            <tbody>
              {orders.slice(0, 5).map((o) => (
                <tr key={o.id}>
                  <td className="num"><b>{o.order_number}</b></td><td>{o.customer_name}</td>
                  <td>{o.device_label || "—"}</td>
                  <td><StatusBadge code={o.status?.code} label={o.status?.label_en} /></td>
                  <td className="num">{String(o.received_at).slice(0, 10)}</td>
                  <td><button className="btn sm primary" onClick={() => nav(`/repairs/${o.id}`)}>{t("view")}</button></td>
                </tr>))}
              {orders.length === 0 && <tr><td colSpan={6} className="muted">{t("empty")}</td></tr>}
            </tbody></table></div>
        </div>

        <div className="card">
          <div className="card-head"><h3>📅 {t("upcoming")}</h3>
            <a className="lnk" href="/repairs">{t("viewAll")} →</a></div>
          {upcoming.length === 0 && <div className="empty">{t("empty")}</div>}
          {upcoming.map((o) => {
            const dt = new Date(o.expected_completion);
            return (
              <div className="appt" key={o.id} style={{ cursor: "pointer" }} onClick={() => nav(`/repairs/${o.id}`)}>
                <div className="d">{dt.getDate()}<small>{dt.toLocaleDateString(undefined, { month: "short" })}</small></div>
                <div><div className="a-t">{o.order_number} — {o.customer_name}</div>
                  <div className="a-s">{o.device_label || o.reported_problem}</div></div>
              </div>);
          })}
          {d.low_stock.length > 0 && (
            <div className="mt">
              <h3 style={{ fontSize: 14 }}>⚠ {t("lowStock")}</h3>
              {d.low_stock.slice(0, 3).map((p: any) => (
                <div key={p.product_id} className="flex" style={{ justifyContent: "space-between", fontSize: 12.5, padding: "4px 0" }}>
                  <span>{p.name}</span><span className="badge red num">{p.stock}/{p.min_stock}</span>
                </div>))}
            </div>)}
        </div>

        <div className="card">
          <div className="card-head"><h3>⚡ {t("quickActions")}</h3></div>
          <div className="qa-grid">
            {can("repairs.create") && <button className="qa b" onClick={() => nav("/repairs/new")}>⚡ {t("newRepair")}</button>}
            {can("customers.create") && <button className="qa v" onClick={() => nav("/customers")}>👥 {t("addCustomer")}</button>}
            {can("products.create") && <button className="qa g" onClick={() => nav("/products")}>📦 {t("addProduct")}</button>}
            {can("reports.view") && <button className="qa o" onClick={() => nav("/reports")}>📊 {t("viewReports")}</button>}
          </div>
          <div className="sys-pill"><div className="ok">✓</div>
            <div><b>{t("systemOnline")}</b><small>{t("allRunning")}</small></div></div>
          {can("payments.view") && (
            <div className="card mt" style={{ padding: 12 }}>
              <div className="l" style={{ color: "var(--muted)", fontSize: 12 }}>{t("outstandingBalances")}</div>
              <div className="v" style={{ fontSize: 18, fontWeight: 800 }}><MoneyMap m={d.outstanding_balances} /></div>
            </div>)}
        </div>
      </div>

      <div className="card mt">
        <h3>{t("openOrders")} — {t("byStatus")}</h3>
        <div className="chips">
          {Object.entries(d.open_orders_by_status).map(([s, n]) => (
            <span key={s} className="chip">{s}: <b>{n as number}</b></span>))}
          {Object.keys(d.open_orders_by_status).length === 0 && <span className="muted">{t("empty")}</span>}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }} className="mt">
        <div className="card" style={{ marginTop: 0 }}>
          <h3>{t("topParts")}</h3>
          <table className="grid"><tbody>
            {d.top_parts.map((p: any) => <tr key={p.product_id}><td>{p.name}</td><td className="num">{p.quantity}</td></tr>)}
            {d.top_parts.length === 0 && <tr><td className="muted">{t("empty")}</td></tr>}
          </tbody></table>
        </div>
        {Object.keys(d.technician_workload).length > 0 && (
          <div className="card" style={{ marginTop: 0 }}>
            <h3>{t("technicianWorkload")}</h3>
            <table className="grid"><tbody>
              {Object.entries(d.technician_workload).map(([n, c]) => <tr key={n}><td>{n}</td><td className="num">{c as number}</td></tr>)}
            </tbody></table>
          </div>)}
        {can("expenses.view") && (
          <div className="card" style={{ marginTop: 0 }}>
            <h3>{t("expensesRecorded")}</h3>
            <div className="v" style={{ fontSize: 22, fontWeight: 800 }}><MoneyMap m={d.expenses_in_range} /></div>
          </div>)}
      </div>
      <p className="muted mt" style={{ fontSize: 12 }}>{d.note}</p>
    </div>
  );
}

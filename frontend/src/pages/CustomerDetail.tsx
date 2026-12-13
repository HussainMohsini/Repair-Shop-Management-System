import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useT } from "../i18n";
import { Err, Spinner, StatusBadge } from "../components/ui";

export default function CustomerDetail() {
  const { id } = useParams(); const t = useT();
  const [c, setC] = useState<any>(null); const [err, setErr] = useState<any>(null);
  useEffect(() => { api.get(`/customers/${id}`).then(setC).catch(setErr); }, [id]);
  if (err) return <Err e={err} />;
  if (!c) return <Spinner />;
  return (
    <div>
      <div className="page-title"><h1>👤 {c.name}</h1><div className="spacer" />
        <Link to="/customers" className="btn sm">← {t("customers")}</Link></div>
      <div className="card">
        <dl className="kv">
          <dt>{t("phone")}</dt><dd className="num">{c.phone}{c.alt_phone ? ` / ${c.alt_phone}` : ""}</dd>
          <dt>{t("email")}</dt><dd>{c.email || "—"}</dd>
          <dt>{t("address")}</dt><dd>{c.addresses.map((a: any) => a.line1).join(" | ") || "—"}</dd>
          <dt>{t("referenceCode")}</dt><dd>{c.reference_code || "—"}</dd>
          <dt>{t("customerSince")}</dt><dd className="num">{String(c.created_at).slice(0, 10)}</dd>
          {Object.entries(c.custom_fields || {}).map(([k, v]: any) => (<span key={k} style={{ display: "contents" }}><dt>{v.label}</dt><dd>{String(v.value)}</dd></span>))}
          {Object.entries(c.outstanding || {}).map(([cur, v]: any) => (<span key={cur} style={{ display: "contents" }}><dt>{t("outstanding")} ({cur})</dt><dd className="num"><b>{v}</b></dd></span>))}
        </dl>
      </div>
      <div className="card"><h3>{t("devices")} ({c.devices.length})</h3>
        <table className="grid"><thead><tr><th>ID</th><th>{t("brand")}</th><th>{t("model")}</th><th>{t("serial")}</th><th>{t("color")}</th></tr></thead>
          <tbody>{c.devices.map((d: any) => <tr key={d.id}><td className="num">{d.id}</td>
            <td>{d.brand_id || "—"}</td><td>{d.model_id || "—"}</td><td className="num">{d.serial_number || "—"}</td><td>{d.color || "—"}</td></tr>)}
          {c.devices.length === 0 && <tr><td colSpan={5} className="muted">{t("empty")}</td></tr>}</tbody></table></div>
      <div className="card"><h3>{t("repairs")} ({c.repair_orders.length})</h3>
        <table className="grid"><thead><tr><th>{t("orderNumber")}</th><th>{t("status")}</th><th>{t("date")}</th></tr></thead>
          <tbody>{c.repair_orders.map((o: any) => <tr key={o.id}>
            <td><Link to={`/repairs/${o.id}`} className="num">{o.order_number}</Link></td>
            <td><StatusBadge code={undefined} label={`#${o.status_id}`} /></td>
            <td className="num">{String(o.created_at).slice(0, 10)}</td></tr>)}
          {c.repair_orders.length === 0 && <tr><td colSpan={3} className="muted">{t("empty")}</td></tr>}</tbody></table></div>
      <div className="card"><h3>{t("invoices")} ({c.invoices.length})</h3>
        <table className="grid"><thead><tr><th>{t("invoiceNumber")}</th><th>{t("status")}</th><th>{t("total")}</th><th>{t("balance")}</th></tr></thead>
          <tbody>{c.invoices.map((i: any) => <tr key={i.id}>
            <td><Link to={`/invoices/${i.id}`} className="num">{i.invoice_number}</Link></td>
            <td><StatusBadge code={i.status} /></td>
            <td className="num">{i.grand_total} {i.currency}</td>
            <td className="num">{i.balance_due} {i.currency}</td></tr>)}
          {c.invoices.length === 0 && <tr><td colSpan={4} className="muted">{t("empty")}</td></tr>}</tbody></table></div>
    </div>
  );
}

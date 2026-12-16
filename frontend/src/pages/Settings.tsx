import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Err, Field, Spinner } from "../components/ui";

export default function Settings() {
  const t = useT(); const { business, can, refreshBusiness, logout } = useAuth();
  const [b, setB] = useState<any>({});
  const [s, setS] = useState<any>({});
  const [msg, setMsg] = useState(""); const [err, setErr] = useState<any>(null);
  const [pw, setPw] = useState({ current_password: "", new_password: "" });

  useEffect(() => {
    setB({ name: business?.name, display_name: business?.display_name, phone: business?.phone, email: business?.email, address: business?.address, timezone: business?.timezone, currency: business?.currency, language: business?.language });
    setS(business?.settings || {});
  }, [business]);

  if (!business) return <Spinner />;
  const canManage = can("settings.manage");
  const save = async (fn: () => Promise<any>) => {
    setErr(null); setMsg("");
    try { await fn(); await refreshBusiness(); setMsg(t("saveSuccess")); } catch (e) { setErr(e); }
  };

  return (
    <div>
      <div className="page-title"><h1>{t("settings")}</h1></div>
      {err && <Err e={err} />}{msg && <div className="form-ok">{msg}</div>}

      <div className="card"><h3>{t("businessName")}</h3>
        <div className="form-grid">
          <Field label={t("businessName")}><input value={b.name || ""} onChange={(e) => setB({ ...b, name: e.target.value })} disabled={!canManage} /></Field>
          <Field label={t("name") + " (display)"}><input value={b.display_name || ""} onChange={(e) => setB({ ...b, display_name: e.target.value })} disabled={!canManage} /></Field>
          <Field label={t("phone")}><input value={b.phone || ""} onChange={(e) => setB({ ...b, phone: e.target.value })} disabled={!canManage} /></Field>
          <Field label={t("email")}><input value={b.email || ""} onChange={(e) => setB({ ...b, email: e.target.value })} disabled={!canManage} /></Field>
          <Field label={t("address")}><input value={b.address || ""} onChange={(e) => setB({ ...b, address: e.target.value })} disabled={!canManage} /></Field>
          <Field label={t("timezone")}><input value={b.timezone || ""} onChange={(e) => setB({ ...b, timezone: e.target.value })} disabled={!canManage} /></Field>
          <Field label={t("defaultCurrency")}><select value={b.currency || "AFN"} onChange={(e) => setB({ ...b, currency: e.target.value })} disabled={!canManage}><option>AFN</option><option>USD</option><option>EUR</option></select></Field>
          <Field label={t("language")}><select value={b.language || "en"} onChange={(e) => setB({ ...b, language: e.target.value })} disabled={!canManage}><option value="en">English</option><option value="fa">دری</option></select></Field>
        </div>
        {canManage && <div className="form-actions"><button className="btn primary" onClick={() => save(() => api.put("/businesses/current", b))}>{t("save")}</button></div>}
      </div>

      <div className="card"><h3>{t("numbering")} &amp; {t("inventory")}</h3>
        <div className="form-grid">
          <Field label="Repair prefix"><input value={s.repair_number_prefix || ""} onChange={(e) => setS({ ...s, repair_number_prefix: e.target.value })} disabled={!canManage} dir="ltr" /></Field>
          <Field label="Invoice prefix"><input value={s.invoice_number_prefix || ""} onChange={(e) => setS({ ...s, invoice_number_prefix: e.target.value })} disabled={!canManage} dir="ltr" /></Field>
          <Field label="Purchase prefix"><input value={s.purchase_number_prefix || ""} onChange={(e) => setS({ ...s, purchase_number_prefix: e.target.value })} disabled={!canManage} dir="ltr" /></Field>
          <Field label={t("defaultTax")}><input type="number" min={0} max={100} step="any" value={s.default_tax_percent ?? 0} onChange={(e) => setS({ ...s, default_tax_percent: Number(e.target.value) })} disabled={!canManage} /></Field>
          <Field label={t("allowNegativeStock")}><input type="checkbox" style={{ width: "auto" }} checked={!!s.allow_negative_stock} onChange={(e) => setS({ ...s, allow_negative_stock: e.target.checked })} disabled={!canManage} /></Field>
          <Field label={t("enforceSerial")}><input type="checkbox" style={{ width: "auto" }} checked={!!s.enforce_unique_serial} onChange={(e) => setF_(s, setS, "enforce_unique_serial", e.target.checked)} disabled={!canManage} /></Field>
          <Field label={t("enforceImei")}><input type="checkbox" style={{ width: "auto" }} checked={!!s.enforce_unique_imei} onChange={(e) => setF_(s, setS, "enforce_unique_imei", e.target.checked)} disabled={!canManage} /></Field>
          <Field label="Estimates enabled"><input type="checkbox" style={{ width: "auto" }} checked={!!s.enable_estimates} onChange={(e) => setF_(s, setS, "enable_estimates", e.target.checked)} disabled={!canManage} /></Field>
        </div>
        {canManage && <div className="form-actions"><button className="btn primary" onClick={() => save(() => api.put("/businesses/current/settings", s))}>{t("save")}</button></div>}
      </div>

      <div className="card"><h3>{t("changePassword")}</h3>
        <div className="form-grid" style={{ maxWidth: 480 }}>
          <Field label={t("currentPassword")}><input type="password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
          <Field label={t("newPassword")}><input type="password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} minLength={8} /></Field>
        </div>
        <div className="form-actions"><button className="btn" onClick={async () => {
          try {
            await api.post("/auth/change-password", pw);
            alert(t("saveSuccess") + " — please sign in again.");
            await logout();
          }
          catch (e) { alert((e as any).message); }
        }}>{t("changePassword")}</button></div>
      </div>
    </div>
  );
}

function setF_(s: any, setS: any, k: string, v: boolean) { setS({ ...s, [k]: v }); }

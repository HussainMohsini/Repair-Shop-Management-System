import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { Err, Field, Spinner } from "../components/ui";

export default function BusinessSelect() {
  const { t } = useI18n();
  const { user, memberships, selectBusiness, logout } = useAuth();
  const nav = useNavigate();
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ name: "", phone: "", email: "", address: "", timezone: "Asia/Kabul", currency: "AFN", language: "en" });
  const [err, setErr] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return <Spinner />;

  async function pick(id: number, roleId: number | null = null) {
    await selectBusiness(id, roleId); nav("/");
  }
  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const b = await api.post("/businesses", f);
      await selectBusiness(b.id); nav("/");
    } catch (e) { setErr(e); }
    setBusy(false);
  }

  return (
    <div className="auth-page">
      <div className="card" style={{ width: "100%", maxWidth: 640 }}>
        <h1>{t("selectBusiness")}</h1>
        {memberships.length === 0 && <p className="muted">{t("empty")}</p>}
        {memberships.map((m) => (
          <div key={m.business_id} className="card" style={{ marginBottom: 8, padding: 12 }}>
            <div className="flex">
              <b style={{ flex: 1 }}>{m.business_name}</b>
              <span className="badge gray">{m.status}</span>
              {m.is_owner && <span className="badge blue">{t("owner")}</span>}
              {m.custom_access && <span className="badge purple">{t("customAccess")}</span>}
            </div>
            {m.status === "active" && (
              <div className="flex" style={{ marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
                <span className="muted" style={{ fontSize: 12 }}>{t("signInAs")}</span>
                {m.roles.length > 0 ? m.roles.map((r) => (
                  <button key={r.id} className="btn primary sm" onClick={() => pick(m.business_id, r.id)}>{r.name}</button>
                )) : (
                  <button className="btn primary sm" onClick={() => pick(m.business_id)}>{t("confirm")}</button>
                )}
              </div>
            )}
          </div>
        ))}
        <hr style={{ margin: "18px 0", border: "none", borderTop: "1px solid var(--border)" }} />
        {!creating ? (
          <div className="flex">
            <button className="btn primary" onClick={() => setCreating(true)}>+ {t("createBusiness")}</button>
            <button className="btn" onClick={logout}>{t("logout")}</button>
          </div>
        ) : (
          <form onSubmit={create}>
            <h3>{t("createBusiness")}</h3>
            {err && <Err e={err} />}
            <div className="form-grid">
              <Field label={t("businessName")} required>
                <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
              </Field>
              <Field label={t("phone")}><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
              <Field label={t("email")}><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
              <Field label={t("address")}><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
              <Field label={t("timezone")}>
                <select value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>
                  {["Asia/Kabul", "Asia/Tehran", "UTC", "Asia/Dubai", "Europe/London"].map((z) => <option key={z}>{z}</option>)}
                </select>
              </Field>
              <Field label={t("defaultCurrency")}>
                <select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
                  <option>AFN</option><option>USD</option><option>EUR</option>
                </select>
              </Field>
              <Field label={t("language")}>
                <select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>
                  <option value="en">English</option><option value="fa">دری</option>
                </select>
              </Field>
            </div>
            <div className="form-actions">
              <button className="btn primary" disabled={busy}>{t("save")}</button>
              <button type="button" className="btn" onClick={() => setCreating(false)}>{t("cancel")}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

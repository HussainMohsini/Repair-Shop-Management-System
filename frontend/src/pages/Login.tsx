import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { Err, Field } from "../components/ui";
import heroPhones from "../assets/hero-phones.png";

export default function Login() {
  const { t, lang, setLang } = useI18n();
  const { login, register } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">("login");
  const [f, setF] = useState({ email: "", password: "", name: "", token: "", newpw: "" });
  const [err, setErr] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      if (mode === "login") { await login(f.email, f.password); nav("/"); }
      else if (mode === "register") { await register(f.email, f.password, f.name); nav("/businesses"); }
      else if (mode === "forgot") {
        const r = await api.post("/auth/forgot-password", { email: f.email });
        setMode("reset");
        if (r.reset_token_dev_only) set("token", r.reset_token_dev_only);
        setMsg("Reset token issued (dev mode returns it directly).");
      } else {
        await api.post("/auth/reset-password", { token: f.token, new_password: f.newpw });
        setMode("login"); setMsg(t("saveSuccess"));
      }
    } catch (e) { setErr(e); }
    setBusy(false);
  }

  return (
    <div className="auth-split">
      <div className="auth-side">
        <div className="glow1" /><div className="glow2" />
        <div className="lp-logo" style={{ position: "relative" }}>
          <span className="lp-logo-ic">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z" /></svg>
          </span>
          <span><b>Repair Shop</b><small>{t("lpTagline")}</small></span>
        </div>
        <h2>{t("lpHero1")}<br /><span className="grad">{t("lpHero2")}</span></h2>
        <p>{t("lpHeroSub")}</p>
        <img src={heroPhones} alt="" />
        <div className="pts">
          <span><i>✓</i>{t("f1t")} — {t("f1d").split("—")[0]}</span>
          <span><i>✓</i>{t("f4t")} — {t("f4d").split(",")[0]}</span>
          <span><i>✓</i>{t("f6t")}</span>
        </div>
      </div>

      <div className="auth-form-side">
        <div className="card auth-card">
          <div className="flex mb" style={{ justifyContent: "space-between" }}>
            <h1 style={{ margin: 0 }}>🔧 {t("appName")}</h1>
            <select value={lang} onChange={(e) => setLang(e.target.value as any)} style={{ width: "auto" }}>
              <option value="en">English</option><option value="fa">دری</option>
            </select>
          </div>
          {err && <Err e={err} />}
          {msg && <div className="form-ok">{msg}</div>}
          <form onSubmit={submit}>
            {mode === "register" && (
              <Field label={t("fullName")} required>
                <input value={f.name} onChange={(e) => set("name", e.target.value)} required />
              </Field>)}
            <Field label={t("email")} required>
              <input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required />
            </Field>
            {mode === "reset" && (
              <Field label={t("resetPassword")} required>
                <input value={f.token} onChange={(e) => set("token", e.target.value)} required />
              </Field>)}
            {(mode === "login" || mode === "register") && (
              <Field label={t("password")} required>
                <input type="password" value={f.password} onChange={(e) => set("password", e.target.value)} required minLength={8} />
              </Field>)}
            {mode === "reset" && (
              <Field label={t("newPassword")} required>
                <input type="password" value={f.newpw} onChange={(e) => set("newpw", e.target.value)} required minLength={8} />
              </Field>)}
            <div className="form-actions">
              <button className="btn primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy}>
                {mode === "login" ? t("login") : mode === "register" ? t("register") : mode === "forgot" ? t("send") : t("resetPassword")}
              </button>
            </div>
          </form>
          <div className="mt flex" style={{ fontSize: 13 }}>
            {mode !== "login" && <a href="#" onClick={(e) => { e.preventDefault(); setMode("login"); }}>{t("login")}</a>}
            {mode === "login" && <>
              <a href="#" onClick={(e) => { e.preventDefault(); setMode("register"); }}>{t("register")}</a>
              <a href="#" onClick={(e) => { e.preventDefault(); setMode("forgot"); }}>{t("forgotPassword")}</a>
            </>}
          </div>
          <div className="mt" style={{ textAlign: "center", fontSize: 12.5 }}>
            <Link to="/welcome" className="muted">← Repair Shop</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

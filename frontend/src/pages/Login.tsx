import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { Err, Field } from "../components/ui";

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
    <div className="auth-page">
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
            <button className="btn primary" disabled={busy}>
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
      </div>
    </div>
  );
}

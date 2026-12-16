import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useI18n, type TKey } from "../i18n";
import { useAuth } from "../auth";
import heroPhones from "../assets/hero-phones.png";

const FEATURES: { t: TKey; d: TKey; ic: string; c: string }[] = [
  { t: "f1t", d: "f1d", ic: "🔧", c: "#3b82f6" },
  { t: "f2t", d: "f2d", ic: "👥", c: "#22c55e" },
  { t: "f3t", d: "f3d", ic: "📦", c: "#f59e0b" },
  { t: "f4t", d: "f4d", ic: "🧾", c: "#8b5cf6" },
  { t: "f5t", d: "f5d", ic: "📊", c: "#ec4899" },
  { t: "f6t", d: "f6d", ic: "🛡", c: "#14b8a6" },
];

const PLANS: { name: TKey; price: string; feat: string[]; hot?: boolean; c: string }[] = [
  { name: "planStarter", price: "$9", c: "#3b82f6",
    feat: ["1 user", "Repair orders", "Customers & devices", "Basic reports"] },
  { name: "planPro", price: "$19", c: "#8b5cf6", hot: true,
    feat: ["Up to 5 users", "Everything in Starter", "Inventory & purchases", "Invoices & payments", "Custom fields"] },
  { name: "planBusiness", price: "$39", c: "#f59e0b",
    feat: ["Unlimited users", "Everything in Pro", "Multi-business", "Audit log", "Priority support"] },
];

export default function Landing() {
  const { t, lang, setLang } = useI18n();
  const nav = useNavigate();
  const { user } = useAuth();
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setDeferredPrompt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const install = async () => {
    if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; setDeferredPrompt(null); }
    else nav("/login");
  };

  if (user) return <Navigate to="/" />;
  return (
    <div className="lp">
      <div className="lp-blob b1" /><div className="lp-blob b2" /><div className="lp-blob b3" />

      <header className="lp-nav">
        <div className="lp-logo">
          <span className="lp-logo-ic">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z" /></svg>
          </span>
          <span><b>Repair Shop</b><small>{t("lpTagline")}</small></span>
        </div>
        <div className="flex">
          <select value={lang} onChange={(e) => setLang(e.target.value as any)} style={{ width: "auto" }}>
            <option value="en">EN</option><option value="fa">دری</option>
          </select>
          <button className="btn" onClick={install}>⬇ {t("lpInstall")}</button>
          <Link className="btn lp-cta" to="/login">{t("lpSignIn")}</Link>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-hero-txt">
          <h1>{t("lpHero1")}<br /><span className="grad">{t("lpHero2")}</span></h1>
          <p>{t("lpHeroSub")}</p>
          <div className="flex">
            <Link className="btn lp-cta lg" to="/login">🚀 {t("lpStartFree")}</Link>
            <button className="btn lp-ghost lg" onClick={install}>⬇ {t("lpInstall")}</button>
          </div>
          <div className="lp-stats">
            <div><b>17+</b><span>{t("lpStat1")}</span></div>
            <div><b>2</b><span>{t("lpStat2")}</span></div>
            <div><b>99%</b><span>{t("lpStat3")}</span></div>
            <div><b>5 min</b><span>{t("lpStat4")}</span></div>
          </div>
        </div>
        <div className="lp-hero-img"><img src={heroPhones} alt="" /></div>
      </section>

      <section className="lp-sec">
        <h2>{t("lpFeatTitle")}</h2>
        <p className="lp-sub">{t("lpFeatSub")}</p>
        <div className="lp-feats">
          {FEATURES.map((f) => (
            <div className="lp-feat" key={f.t}>
              <div className="ic" style={{ background: `linear-gradient(145deg, ${f.c}, ${f.c}bb)` }}>{f.ic}</div>
              <h3>{t(f.t)}</h3><p>{t(f.d)}</p>
            </div>))}
        </div>
      </section>

      <section className="lp-sec">
        <h2>{t("lpPriceTitle")}</h2>
        <p className="lp-sub">{t("lpPriceSub")}</p>
        <div className="lp-plans">
          {PLANS.map((p) => (
            <div className={`lp-plan ${p.hot ? "hot" : ""}`} key={p.name}>
              {p.hot && <div className="hot-tag">{t("lpPopular")} ⭐</div>}
              <div className="plan-ic" style={{ background: `linear-gradient(145deg, ${p.c}, ${p.c}bb)` }}>🔧</div>
              <h3>{t(p.name)}</h3>
              <div className="price"><b className="num">{p.price}</b><span>{t("perMonth")}</span></div>
              <ul>{p.feat.map((x) => <li key={x}>✓ {x}</li>)}</ul>
              <Link className={`btn ${p.hot ? "lp-cta" : ""}`} style={{ width: "100%", justifyContent: "center" }} to="/login">{t("lpChoose")}</Link>
            </div>))}
        </div>
      </section>

      <footer className="lp-foot">
        <span>🔧 Repair Shop — {t("lpFoot")}</span>
        <Link to="/login">{t("lpSignIn")} →</Link>
      </footer>
    </div>
  );
}

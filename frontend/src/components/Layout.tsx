import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api, session } from "../api";
import { useAuth } from "../auth";
import { useI18n, type TKey } from "../i18n";

function I({ d, extra }: { d: string; extra?: string }) {
  return (
    <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />{extra && <path d={extra} />}
    </svg>
  );
}
const icon = (d: string, extra?: string) => <I d={d} extra={extra} />;

export const NAV: { to: string; key: TKey; perm: string; ic: any }[] = [
  { to: "/", key: "dashboard", perm: "dashboard.view", ic: icon("M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10") },
  { to: "/repairs/new", key: "newRepair", perm: "repairs.create", ic: icon("M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z") },
  { to: "/repairs", key: "repairs", perm: "repairs.view", ic: icon("M4 4h16v16H4z", "M4 9h16M9 9v11") },
  { to: "/customers", key: "customers", perm: "customers.view", ic: icon("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8") },
  { to: "/devices", key: "devices", perm: "devices.view", ic: icon("M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z", "M10 5h4M12 18h.01") },
  { to: "/employees", key: "employees", perm: "employees.view", ic: icon("M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8") },
  { to: "/inventory", key: "inventory", perm: "inventory.view", ic: icon("M21 8l-9-5-9 5v8l9 5 9-5V8z", "M3 8l9 5 9-5M12 13v8") },
  { to: "/products", key: "products", perm: "products.view", ic: icon("M20 7h-9M14 17H5", "M17 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6M7 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6") },
  { to: "/services", key: "services", perm: "services.view", ic: icon("M12 2l2.4 4.9L20 8l-4 3.9.9 5.6L12 15l-4.9 2.5L8 11.9 4 8l5.6-1.1z") },
  { to: "/suppliers", key: "suppliers", perm: "suppliers.view", ic: icon("M3 7h11v10H3zM14 10h4l3 3v4h-7z", "M6.5 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M17.5 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3") },
  { to: "/purchases", key: "purchases", perm: "purchases.view", ic: icon("M6 6h15l-1.5 9H8L6 3H3", "M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2M18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2") },
  { to: "/invoices", key: "invoices", perm: "invoices.view", ic: icon("M6 2h12v20l-3-2-3 2-3-2-3 2z", "M9 7h6M9 11h6M9 15h4") },
  { to: "/payments", key: "payments", perm: "payments.view", ic: icon("M2 6h20v12H2z", "M2 10h20M6 15h4") },
  { to: "/expenses", key: "expenses", perm: "expenses.view", ic: icon("M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6") },
  { to: "/reports", key: "reports", perm: "reports.view", ic: icon("M3 3v18h18", "M7 15l4-6 4 3 5-8") },
  { to: "/master-data", key: "masterData", perm: "master_data.manage", ic: icon("M4 7h16M4 12h16M4 17h10") },
  { to: "/custom-fields", key: "customFields", perm: "custom_fields.manage", ic: icon("M4 6h16v4H4zM4 14h10v4H4z") },
  { to: "/audit", key: "auditLog", perm: "audit_logs.view", ic: icon("M12 8v5l3 2", "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20") },
  { to: "/settings", key: "settings", perm: "settings.view", ic: icon("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6", "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1z") },
];

export default function Layout() {
  const { user, business, memberships, selectBusiness, logout, can } = useAuth();
  const { t, lang, setLang } = useI18n();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<{ items: any[]; unread_count: number }>({ items: [], unread_count: 0 });
  const [q, setQ] = useState("");
  const popRef = useRef<HTMLDivElement>(null);

  const loadNotifs = () => api.get("/notifications").then(setNotifs).catch(() => {});
  useEffect(() => {
    loadNotifs();
    const iv = setInterval(loadNotifs, 30000);
    const onDoc = (e: MouseEvent) => { if (popRef.current && !popRef.current.contains(e.target as Node)) setNotifOpen(false); };
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("topsearch")?.focus(); } };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { clearInterval(iv); document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, []);

  const initials = (user?.full_name || "?").split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase();
  const myRole = memberships.find((m) => m.business_id === business?.id);
  const activeRole = myRole?.roles?.find((r) => r.id === session.roleId) || myRole?.roles?.[0];
  const roleLabel = myRole ? (myRole.is_owner ? t("owner") : activeRole?.name || myRole.status) : "";

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z" />
            </svg>
          </div>
          <div className="bname">{t("appName").replace(" Management", "").replace("سیستم مدیریت ", "")}</div>
          <div className="bsub">Smart Repair Management</div>
        </div>
        <nav onClick={() => setMenuOpen(false)}>
          {NAV.filter((n) => can(n.perm)).map((n) => (
            <NavLink key={n.to + n.key} to={n.to} end={n.to === "/"}>
              {n.ic}{t(n.key)}
            </NavLink>
          ))}
        </nav>
        <div className="side-pro">
          <div className="crown">👑</div>
          <div className="p-t">{t("upgradeToPro")}</div>
          <div className="p-b">{t("upgradeSub")}</div>
          <button onClick={() => nav("/settings")}>{t("goPro")} →</button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <button className="btn sm" onClick={() => setMenuOpen(!menuOpen)} style={{ display: "none" }} id="hamburger">☰</button>
          <div className="searchbox">
            <span className="si">🔍</span>
            <input id="topsearch" placeholder={t("searchHint")} value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) nav(`/repairs?search=${encodeURIComponent(q.trim())}`); }} />
            <span className="kbd">Ctrl K</span>
          </div>
          <select value={business?.id || ""} onChange={(e) => selectBusiness(Number(e.target.value))}>
            {memberships.filter((m) => m.status === "active").map((m) => (
              <option key={m.business_id} value={m.business_id}>{m.business_name}</option>
            ))}
          </select>
          <div className="spacer" />
          <button className="btn sm" onClick={() => nav("/businesses/new")}>+ {t("createBusiness")}</button>
          <select value={lang} onChange={(e) => setLang(e.target.value as any)}>
            <option value="en">EN</option>
            <option value="fa">دری</option>
          </select>
          <div style={{ position: "relative" }} ref={popRef}>
            <button className="icon-btn" onClick={() => { setNotifOpen(!notifOpen); loadNotifs(); }}>
              🔔{notifs.unread_count > 0 && <span className="dot">{notifs.unread_count}</span>}
            </button>
            {notifOpen && (
              <div className="notif-pop">
                <div className="flex" style={{ justifyContent: "space-between", padding: "4px 8px" }}>
                  <b>{t("notifications")}</b>
                  <button className="btn sm" onClick={async () => { await api.post("/notifications/read-all"); loadNotifs(); }}>{t("markAllRead")}</button>
                </div>
                {notifs.items.length === 0 && <div className="empty">{t("empty")}</div>}
                {notifs.items.map((n) => (
                  <div key={n.id} className={`notif-item ${n.is_read ? "" : "unread"}`}
                    onClick={async () => { await api.post(`/notifications/${n.id}/read`); setNotifOpen(false); if (n.entity_type === "repair_order") nav(`/repairs/${n.entity_id}`); }}>
                    <div className="t">{n.title}</div>
                    <div className="b">{n.body}</div>
                    <div className="b">{String(n.created_at).replace("T", " ").slice(0, 16)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="userchip">
            <div className="avatar">{initials}</div>
            <div>
              <div className="un">{user?.full_name}</div>
              <div className="ur">{roleLabel}</div>
            </div>
          </div>
          <button className="btn sm" onClick={logout}>{t("logout")}</button>
        </div>
        {/* remount pages on tenant switch — never show another business's data */}
        <div className="content" key={business?.id}><Outlet /></div>
      </div>
    </div>
  );
}

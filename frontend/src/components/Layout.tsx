import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { useI18n, type TKey } from "../i18n";

const NAV: { to: string; key: TKey; perm: string }[] = [
  { to: "/", key: "dashboard", perm: "dashboard.view" },
  { to: "/customers", key: "customers", perm: "customers.view" },
  { to: "/devices", key: "devices", perm: "devices.view" },
  { to: "/repairs", key: "repairs", perm: "repairs.view" },
  { to: "/services", key: "services", perm: "services.view" },
  { to: "/products", key: "products", perm: "products.view" },
  { to: "/inventory", key: "inventory", perm: "inventory.view" },
  { to: "/suppliers", key: "suppliers", perm: "suppliers.view" },
  { to: "/purchases", key: "purchases", perm: "purchases.view" },
  { to: "/invoices", key: "invoices", perm: "invoices.view" },
  { to: "/payments", key: "payments", perm: "payments.view" },
  { to: "/expenses", key: "expenses", perm: "expenses.view" },
  { to: "/reports", key: "reports", perm: "reports.view" },
  { to: "/employees", key: "employees", perm: "employees.view" },
  { to: "/master-data", key: "masterData", perm: "master_data.manage" },
  { to: "/custom-fields", key: "customFields", perm: "custom_fields.manage" },
  { to: "/settings", key: "settings", perm: "settings.view" },
  { to: "/audit", key: "auditLog", perm: "audit_logs.view" },
];

export default function Layout() {
  const { user, business, memberships, selectBusiness, logout, can } = useAuth();
  const { t, lang, setLang } = useI18n();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<{ items: any[]; unread_count: number }>({ items: [], unread_count: 0 });
  const popRef = useRef<HTMLDivElement>(null);

  const loadNotifs = () => api.get("/notifications").then(setNotifs).catch(() => {});
  useEffect(() => {
    loadNotifs();
    const iv = setInterval(loadNotifs, 30000);
    const onDoc = (e: MouseEvent) => { if (popRef.current && !popRef.current.contains(e.target as Node)) setNotifOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => { clearInterval(iv); document.removeEventListener("mousedown", onDoc); };
  }, []);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">🔧 {t("appName")}</div>
        <nav onClick={() => setMenuOpen(false)}>
          {NAV.filter((n) => can(n.perm)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"}>{t(n.key)}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="main">
        <div className="topbar">
          <button className="btn sm" onClick={() => setMenuOpen(!menuOpen)} style={{ display: "none" }} id="hamburger">☰</button>
          <select value={business?.id || ""} onChange={(e) => selectBusiness(Number(e.target.value))} style={{ width: "auto" }}>
            {memberships.filter((m) => m.status === "active").map((m) => (
              <option key={m.business_id} value={m.business_id}>{m.business_name}</option>
            ))}
          </select>
          <button className="btn sm" onClick={() => nav("/businesses/new")}>+ {t("createBusiness")}</button>
          <div className="spacer" />
          <select value={lang} onChange={(e) => setLang(e.target.value as any)} style={{ width: "auto" }}>
            <option value="en">English</option>
            <option value="fa">دری</option>
          </select>
          <div style={{ position: "relative" }} ref={popRef}>
            <button className="btn sm" onClick={() => { setNotifOpen(!notifOpen); loadNotifs(); }}>
              🔔{notifs.unread_count > 0 && <Badge_ n={notifs.unread_count} />}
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
          <span className="muted">{user?.full_name}</span>
          <button className="btn sm" onClick={logout}>{t("logout")}</button>
        </div>
        <div className="content"><Outlet /></div>
      </div>
    </div>
  );
}

function Badge_({ n }: { n: number }) {
  return <span style={{ background: "#dc2626", color: "#fff", borderRadius: 999, padding: "0 6px", fontSize: 11, marginInlineStart: 4 }}>{n}</span>;
}

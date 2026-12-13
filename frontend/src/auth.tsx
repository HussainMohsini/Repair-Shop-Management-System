import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, session } from "./api";

export interface Membership { member_id: number; business_id: number; business_name: string; status: string; is_owner: boolean; }
export interface User { id: number; email: string; full_name: string; language?: string; }

interface AuthCtx {
  user: User | null; memberships: Membership[];
  business: any | null; permissions: Set<string>;
  loading: boolean;
  login(e: string, p: string): Promise<void>;
  register(e: string, p: string, n: string): Promise<void>;
  logout(): Promise<void>;
  selectBusiness(id: number): Promise<void>;
  refreshBusiness(): Promise<void>;
  can(perm: string): boolean;
}

const Ctx = createContext<AuthCtx>(null as any);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [business, setBusiness] = useState<any | null>(null);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(!!session.token);

  async function loadMe() {
    try {
      const r = await api.get("/auth/me");
      setUser(r.user); setMemberships(r.businesses);
      if (session.businessId && r.businesses.some((m: Membership) => m.business_id === session.businessId && m.status === "active"))
        await loadBusiness();
      else session.setBusiness(null);
    } catch { session.clear(); }
    setLoading(false);
  }

  async function loadBusiness() {
    const b = await api.get("/businesses/current");
    setBusiness(b); setPermissions(new Set(b.permissions || []));
  }

  useEffect(() => { if (session.token) loadMe(); else setLoading(false); }, []);

  const value: AuthCtx = {
    user, memberships, business, permissions, loading,
    async login(email, password) {
      const r = await api.post("/auth/login", { email, password });
      session.setTokens(r.access_token, r.refresh_token);
      setUser(r.user); setMemberships(r.businesses);
      if (r.businesses.length === 1 && r.businesses[0].status === "active") {
        session.setBusiness(r.businesses[0].business_id); await loadBusiness();
      }
    },
    async register(email, password, full_name) {
      const r = await api.post("/auth/register", { email, password, full_name });
      session.setTokens(r.access_token, r.refresh_token);
      setUser(r.user); setMemberships([]);
    },
    async logout() {
      try { await api.post("/auth/logout", { refresh_token: localStorage.getItem("rms.rt") }); } catch {}
      session.clear(); setUser(null); setBusiness(null); setMemberships([]);
      window.location.href = "/login";
    },
    async selectBusiness(id) {
      session.setBusiness(id); await loadBusiness();
    },
    refreshBusiness: loadBusiness,
    can: (p) => permissions.has(p),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

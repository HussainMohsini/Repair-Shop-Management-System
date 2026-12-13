// API client — versioned /api/v1, bearer auth, X-Business-Id tenant header.
const BASE = "/api/v1";

let accessToken: string | null = localStorage.getItem("rms.at");
let refreshToken: string | null = localStorage.getItem("rms.rt");
let businessId: number | null = JSON.parse(localStorage.getItem("rms.bid") || "null");

export const session = {
  get token() { return accessToken; },
  get businessId() { return businessId; },
  setTokens(at: string | null, rt: string | null) {
    accessToken = at; refreshToken = rt;
    if (at) localStorage.setItem("rms.at", at); else localStorage.removeItem("rms.at");
    if (rt) localStorage.setItem("rms.rt", rt); else localStorage.removeItem("rms.rt");
  },
  setBusiness(id: number | null) {
    businessId = id;
    if (id) localStorage.setItem("rms.bid", String(id));
    else localStorage.removeItem("rms.bid");
  },
  clear() { this.setTokens(null, null); this.setBusiness(null); },
};

export class ApiError extends Error {
  status: number; code: string; details: { field: string; message: string }[];
  constructor(status: number, body: any) {
    super(body?.error?.message || `Request failed (${status})`);
    this.status = status; this.code = body?.error?.code || "ERROR";
    this.details = body?.error?.details || [];
  }
}

async function raw(path: string, opts: RequestInit = {}, retry = true): Promise<any> {
  const headers: Record<string, string> = {
    ...(opts.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(opts.headers as any || {}),
  };
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  if (businessId) headers["X-Business-Id"] = String(businessId);
  const res = await fetch(BASE + path, { ...opts, headers });
  if (res.status === 401 && retry && refreshToken) {
    const ok = await tryRefresh();
    if (ok) return raw(path, opts, false);
    session.clear();
    window.location.href = "/login";
    throw new ApiError(401, { error: { message: "Session expired." } });
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body);
  return body;
}

async function tryRefresh(): Promise<boolean> {
  const res = await fetch(`${BASE}/auth/refresh`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) return false;
  const b = await res.json();
  session.setTokens(b.access_token, b.refresh_token);
  return true;
}

export const api = {
  get: (p: string) => raw(p),
  post: (p: string, body?: any) =>
    raw(p, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  put: (p: string, body?: any) => raw(p, { method: "PUT", body: JSON.stringify(body ?? {}) }),
  del: (p: string) => raw(p, { method: "DELETE" }),
};

export function qs(params: Record<string, any>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Empty, Err, Field, Modal, Spinner } from "../components/ui";

export default function Employees() {
  const t = useT(); const { can } = useAuth();
  const [tab, setTab] = useState<"members" | "roles">("members");
  const [members, setMembers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<any>(null);
  const [invite, setInvite] = useState(false);
  const [roleModal, setRoleModal] = useState<any | null>(null);
  const [assignModal, setAssignModal] = useState<any | null>(null);
  const [accessModal, setAccessModal] = useState<any | null>(null);

  const load = () => {
    api.get("/businesses/current/members").then((r) => { setMembers(r.items); setLoading(false); }).catch((e) => { setErr(e); setLoading(false); });
    api.get("/roles").then((r) => setRoles(r.items)).catch(() => {});
    if (can("roles.manage")) api.get("/permissions").then(setCatalog).catch(() => {});
  };
  useEffect(load, []);

  return (
    <div>
      <div className="page-title"><h1>{t("employees")}</h1><div className="spacer" />
        {can("employees.manage") && <button className="btn primary" onClick={() => setInvite(true)}>+ {t("inviteMember")}</button>}
      </div>
      <div className="chips mb">
        <button className={`chip ${tab === "members" ? "on" : ""}`} onClick={() => setTab("members")}>{t("employees")}</button>
        <button className={`chip ${tab === "roles" ? "on" : ""}`} onClick={() => setTab("roles")}>{t("roles")}</button>
      </div>

      {tab === "members" && (
        <div className="card table-wrap">
          {loading ? <Spinner /> : err ? <Err e={err} /> : members.length === 0 ? <Empty /> : (
            <table className="grid">
              <thead><tr><th>{t("name")}</th><th>{t("email")}</th><th>{t("roles")}</th><th>{t("memberStatus")}</th><th>{t("actions")}</th></tr></thead>
              <tbody>{members.map((m) => (
                <tr key={m.id}>
                  <td><b>{m.user_name}</b>{m.is_owner && <span className="badge blue" style={{ marginInlineStart: 6 }}>{t("owner")}</span>}</td>
                  <td>{m.user_email}</td>
                  <td>{m.roles.map((r: any) => r.name).join(", ") || "—"}
                    {m.custom_permissions && <span className="badge purple" style={{ marginInlineStart: 6 }}>{t("customAccess")}</span>}</td>
                  <td><span className={`badge ${m.status === "active" ? "green" : "red"}`}>{m.status}</span></td>
                  <td>{can("employees.manage") && <>
                    <button className="btn sm" onClick={() => setAssignModal(m)}>{t("roles")}</button>
                    {!m.is_owner && <button className="btn sm" onClick={() => setAccessModal(m)}>{t("access")}</button>}
                    {m.status === "active" && <button className="btn sm danger" onClick={async () => {
                      try { await api.post(`/businesses/current/members/${m.id}/deactivate`); load(); }
                      catch (e) { alert((e as any).message); }
                    }}>{t("deactivate")}</button>}
                    {m.status !== "active" && <button className="btn sm" onClick={async () => {
                      try { await api.put(`/businesses/current/members/${m.id}`, { status: "active" }); load(); }
                      catch (e) { alert((e as any).message); }
                    }}>{t("activate")}</button>}
                  </>}</td>
                </tr>))}
              </tbody></table>)}
        </div>)}

      {tab === "roles" && (
        <div className="card table-wrap">
          {can("roles.manage") && <div className="mb"><button className="btn primary" onClick={() => setRoleModal({})}>+ {t("role")}</button></div>}
          <table className="grid">
            <thead><tr><th>{t("name")}</th><th>{t("permissions")}</th><th>{t("actions")}</th></tr></thead>
            <tbody>{roles.map((r) => (
              <tr key={r.id}><td><b>{r.name}</b>{r.is_system && <span className="badge gray" style={{ marginInlineStart: 6 }}>default</span>}</td>
                <td><div className="chips" style={{ maxWidth: 600 }}>{r.permissions.map((p: string) => <span key={p} className="chip" style={{ fontSize: 10.5 }}>{p}</span>)}</div></td>
                <td>{can("roles.manage") && <>
                  <button className="btn sm" onClick={() => setRoleModal(r)}>{t("edit")}</button>
                  <button className="btn sm danger" onClick={async () => { try { await api.del(`/roles/${r.id}`); load(); } catch (e) { alert((e as any).message); } }}>{t("delete")}</button>
                </>}</td>
              </tr>))}
            </tbody></table>
        </div>)}

      {invite && <InviteModal roles={roles} onClose={() => setInvite(false)} onSaved={() => { setInvite(false); load(); }} />}
      {roleModal && <RoleModal role={roleModal} catalog={catalog} onClose={() => setRoleModal(null)} onSaved={() => { setRoleModal(null); load(); }} />}
      {assignModal && <AssignRolesModal member={assignModal} roles={roles} onClose={() => setAssignModal(null)} onSaved={() => { setAssignModal(null); load(); }} />}
      {accessModal && <AccessModal member={accessModal} catalog={catalog} onClose={() => setAccessModal(null)} onSaved={() => { setAccessModal(null); load(); }} />}
    </div>
  );
}

function InviteModal({ roles, onClose, onSaved }: any) {
  const t = useT();
  const [f, setF] = useState({ email: "", full_name: "", temporary_password: "", role_ids: [] as number[] });
  const [err, setErr] = useState<any>(null);
  return <Modal title={t("inviteMember")} onClose={onClose}>
    {err && <Err e={err} />}
    <div className="form-grid">
      <Field label={t("email")} required><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
      <Field label={t("fullName")}><input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
      <Field label={`${t("temporaryPassword")} (if new account)`}><input value={f.temporary_password} onChange={(e) => setF({ ...f, temporary_password: e.target.value })} minLength={8} /></Field>
      <div className="full"><p className="muted" style={{ fontSize: 12, margin: 0 }}>{t("tempPwHint")}</p></div>
      <Field label={t("roles")}>
        <div className="chips">{roles.map((r: any) => (
          <button type="button" key={r.id} className={`chip ${f.role_ids.includes(r.id) ? "on" : ""}`}
            onClick={() => setF({ ...f, role_ids: f.role_ids.includes(r.id) ? f.role_ids.filter((x) => x !== r.id) : [...f.role_ids, r.id] })}>{r.name}</button>))}
        </div></Field>
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          await api.post("/businesses/current/members", { ...f, temporary_password: f.temporary_password || undefined });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

function RoleModal({ role, catalog, onClose, onSaved }: any) {
  const t = useT(); const isEdit = !!role.id;
  const [name, setName] = useState(role.name || "");
  const [perms, setPerms] = useState<Set<string>>(new Set(role.permissions || []));
  const [err, setErr] = useState<any>(null);
  const toggle = (p: string) => setPerms(new Set(perms.has(p) ? [...perms].filter((x) => x !== p) : [...perms, p]));
  return <Modal title={isEdit ? t("edit") : `+ ${t("role")}`} onClose={onClose} lg>
    {err && <Err e={err} />}
    <Field label={t("name")} required><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
    <div className="mt">
      {(catalog?.groups ? Object.entries(catalog.groups) : []).map(([g, ps]: any) => (
        <div key={g} className="mb">
          <b style={{ fontSize: 12.5 }}>{g}</b>
          <div className="chips mt">{ps.map((p: string) => (
            <button type="button" key={p} className={`chip ${perms.has(p) ? "on" : ""}`} onClick={() => toggle(p)}>{p}</button>))}
          </div>
        </div>))}
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          if (isEdit) await api.put(`/roles/${role.id}`, { name, permissions: [...perms] });
          else await api.post("/roles", { name, permissions: [...perms] });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

function AccessModal({ member, catalog: initialCatalog, onClose, onSaved }: any) {
  const t = useT();
  const [catalog, setCatalog] = useState<any>(initialCatalog);
  const [custom, setCustom] = useState(member.custom_permissions !== null && member.custom_permissions !== undefined);
  const [perms, setPerms] = useState<Set<string>>(new Set(member.custom_permissions ?? member.permissions ?? []));
  const [err, setErr] = useState<any>(null);
  useEffect(() => { if (!catalog) api.get("/permissions").then(setCatalog).catch(setErr); }, []);
  const toggle = (p: string) => setPerms(new Set(perms.has(p) ? [...perms].filter((x) => x !== p) : [...perms, p]));
  return <Modal title={`${member.user_name} — ${t("access")}`} onClose={onClose} lg>
    {err && <Err e={err} />}
    <div className="chips mb">
      <button type="button" className={`chip ${!custom ? "on" : ""}`} onClick={() => setCustom(false)}>{t("useRolePerms")}</button>
      <button type="button" className={`chip ${custom ? "on" : ""}`} onClick={() => setCustom(true)}>{t("customAccess")}</button>
    </div>
    {custom && <>
      <p className="muted" style={{ fontSize: 12.5 }}>{t("customAccessDesc")}</p>
      {!catalog ? <p className="muted">…</p> :
        (catalog.groups ? Object.entries(catalog.groups) : []).map(([g, ps]: any) => (
          <div key={g} className="mb">
            <b style={{ fontSize: 12.5 }}>{g}</b>
            <div className="chips mt">{ps.map((p: string) => (
              <button type="button" key={p} className={`chip ${perms.has(p) ? "on" : ""}`} onClick={() => toggle(p)}>{p}</button>))}
            </div>
          </div>))}
    </>}
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try {
          await api.put(`/businesses/current/members/${member.id}`, { custom_permissions: custom ? [...perms] : null });
          onSaved();
        } catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

function AssignRolesModal({ member, roles, onClose, onSaved }: any) {
  const t = useT();
  const [sel, setSel] = useState<number[]>(member.roles.map((r: any) => r.id));
  const [err, setErr] = useState<any>(null);
  return <Modal title={`${member.user_name} — ${t("roles")}`} onClose={onClose}>
    {err && <Err e={err} />}
    <div className="chips">{roles.map((r: any) => (
      <button type="button" key={r.id} className={`chip ${sel.includes(r.id) ? "on" : ""}`}
        onClick={() => setSel(sel.includes(r.id) ? sel.filter((x) => x !== r.id) : [...sel, r.id])}>{r.name}</button>))}
    </div>
    <div className="form-actions">
      <button className="btn primary" onClick={async () => {
        try { await api.put(`/businesses/current/members/${member.id}`, { role_ids: sel }); onSaved(); }
        catch (e) { setErr(e); }
      }}>{t("save")}</button>
      <button className="btn" onClick={onClose}>{t("cancel")}</button>
    </div>
  </Modal>;
}

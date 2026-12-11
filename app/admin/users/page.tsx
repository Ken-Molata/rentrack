// Users-Audit.dc.html, screen F (03 6.1, 6.2, 6.5). System Administrator only. The audit log is read-only for everyone.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { Live } from "@/components/Live";
import { requirePage } from "@/lib/guard";
import { ROLE_LABEL, type Role } from "@/lib/rbac";
import { ACTION_GROUPS, STAFF_ROLES, auditSearch, listUsers } from "@/lib/users-admin";
import { AddUser, UserActions } from "./UsersClient";

export const metadata = { title: "RentTrack — Users & Audit" };

const STATUS_BADGE: Record<string, string> = { active: "b-green", locked: "b-orange", deactivated: "b-gray", banned: "b-gray" };
const MATRIX: [string, string[]][] = [
  ["Space Allocation", ["—", "Edit", "Edit", "View", "View", "Edit"]], ["Leases", ["—", "Edit", "Edit", "View", "—", "Edit"]],
  ["Ledger and payments", ["Own", "View", "—", "Edit", "—", "Edit"]], ["Permits", ["Own", "View", "—", "—", "Edit", "Edit"]],
  ["Violations", ["Own", "Edit", "—", "—", "Record", "Edit"]], ["Users and settings", ["—", "—", "—", "—", "—", "Edit"]],
];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; aq?: string; group?: string; date?: string; page?: string }> }) {
  const user = await requirePage("/admin/users");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [users, log] = await Promise.all([listUsers(sp.q ?? "", sp.role ?? ""), auditSearch({ q: sp.aq ?? "", group: sp.group ?? "", date: sp.date ?? "", page })]);
  const qs = (p: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(p) })}#audit`;
  return (
    <AppShell user={user} active="/admin/users">
      <div className="ph"><div><h1>Users &amp; Roles</h1><p>Only the System Administrator creates, deactivates and reactivates accounts. Every change is logged.</p></div></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(320px,100%),1fr))", gap: 24, alignItems: "start" }}>
        <section className="card" style={{ overflow: "hidden", gridColumn: "span 2" }}>
          <form method="get" className="card-b" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder="Search name or email" aria-label="Search users" style={{ flex: "1 1 220px" }} />
            <AutoSubmitSelect className="input" name="role" defaultValue={sp.role ?? ""} aria-label="Role filter" style={{ width: 200 }}>
              <option value="">All roles</option>{[...STAFF_ROLES, ["vendor", "Vendor"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</AutoSubmitSelect>
          </form>
          <div className="tw"><table className="t" style={{ minWidth: 640 }}><thead><tr><th>User</th><th>Role</th><th>Last login</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            {users.map((u) => <tr key={u.id} data-user={u.email}><td><b style={{ color: "#1E293B" }}>{u.full_name}</b><div className="small muted">{u.email}</div></td>
              <td>{ROLE_LABEL[u.role as Role] ?? u.role}</td><td className="small">{u.last_login ? <Live kind="audit" value={u.last_login} /> : "Never"}</td>
              <td><span className={`badge ${STATUS_BADGE[u.status] ?? "b-gray"}`}>{u.status[0].toUpperCase() + u.status.slice(1)}</span></td>
              <td><UserActions u={{ ...u, roleLabel: "", lastLogin: "", self: u.id === user.userId }} /></td></tr>)}
          </tbody></table></div>
        </section>
        <AddUser roles={STAFF_ROLES.map(([v, l]) => [v, l])} />
      </div>
      <section className="card" style={{ overflow: "hidden" }}><div className="card-h"><h2>Role permissions (RBAC)</h2></div>
        <div className="tw"><table className="t" style={{ minWidth: 640 }}><thead><tr><th>Module</th><th>Vendor</th><th>Property Mgr</th><th>Leasing</th><th>Finance</th><th>Compliance</th><th>Sys Admin</th></tr></thead>
          <tbody>{MATRIX.map(([m, cells]) => <tr key={m}><td><b style={{ color: "#1E293B" }}>{m}</b></td>{cells.map((c, i) => <td key={i} className="small">{c}</td>)}</tr>)}</tbody></table></div></section>
      <section className="card" id="audit" style={{ overflow: "hidden" }}><div className="card-h"><h2>Audit Logs</h2><span className="small muted">Read-only. Entries can't be edited or deleted.</span></div>
        <form method="get" action="#audit" className="card-b" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <input className="input" name="aq" defaultValue={sp.aq ?? ""} placeholder="Search actor, action or entity" aria-label="Search audit log" style={{ flex: "1 1 220px" }} />
          <AutoSubmitSelect className="input" name="group" defaultValue={sp.group ?? ""} aria-label="Action type" style={{ width: 170 }}>
            <option value="">All actions</option>{Object.keys(ACTION_GROUPS).map((k) => <option key={k}>{k}</option>)}</AutoSubmitSelect>
          <input className="input" type="date" name="date" defaultValue={sp.date ?? ""} aria-label="Date" style={{ width: 170 }} />
          <button className="btn btn-secondary" type="submit">Filter</button>
        </form>
        <div className="tw"><table className="t" style={{ minWidth: 860 }}><thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Entity</th><th>IP address</th><th>Result</th></tr></thead><tbody>
          {log.rows.length === 0 && <tr><td colSpan={6} className="muted">No entries match.</td></tr>}
          {log.rows.map((a) => <tr key={a.id} data-audit={a.action}><td className="small"><Live kind="audit" value={a.created_at} /></td><td>{a.actor ?? "System"}</td>
            <td><b style={{ color: "#1E293B", fontSize: 13 }}>{a.action}</b></td><td className="small">{a.entity ?? "—"}</td><td className="small">{a.ip_address ?? "—"}</td>
            <td><span className={`badge ${a.result === "success" ? "b-green" : "b-red"}`}>{a.result}</span></td></tr>)}
        </tbody></table></div>
        <div className="card-b" style={{ display: "flex", justifyContent: "space-between" }}>
          {page > 1 ? <Link className="btn btn-secondary btn-sm" href={qs(page - 1)}>Previous</Link> : <span />}
          {log.more ? <Link className="btn btn-secondary btn-sm" href={qs(page + 1)}>Next</Link> : <span />}</div>
      </section>
    </AppShell>
  );
}

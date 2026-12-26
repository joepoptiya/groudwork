import { getLocalAdminDatabase } from "../../server/data/admin";
import Link from "next/link";
import { redirect } from "next/navigation";
import ThemeToggle from "../../components/theme-toggle";
import AdminDeleteButton from "./delete-button";
import ClerkAdminSignOut from "./clerk-sign-out";

export const dynamic = "force-dynamic";

type Space = { id: string; name: string; created_at: string; members: number; properties: number; contacts: number; tasks: number };
type Account = { id: string; email: string; name: string; is_system_admin: number; must_change_password: number; role: string | null; status: string | null; workspace: string | null; active_admins: number; owned_projects: number };
type RecordRow = { id: string; workspace: string | null; address?: string; city?: string; state?: string; stage?: string; asking_price?: number | null; arv?: number | null; name?: string; role?: string; email?: string | null; title?: string; notes?: string | null; status?: string; due_date?: string | null };
type ImportRow = { property_id: string; address: string | null; workspace: string | null; status: string; fetched_at: string | null; data_json: string | null };
type AnalysisRow = { id: string; address: string; workspace: string | null; purchase_price: number | null; arv: number | null; closing_costs: number; holding_costs: number; selling_cost_percent: number; financing_costs: number; other_costs: number };
type CostRow = { id: string; address: string; workspace: string | null; category: string; description: string; quantity: number; unit_cost: number };

const money = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const prettyJson = (value: string | null) => { if (!value) return "No imported data"; try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return "Imported data could not be displayed."; } };

type Snapshot = {
  spaces: Space[]; accounts: Account[]; properties: RecordRow[]; contacts: RecordRow[];
  tasks: RecordRow[]; analysis: AnalysisRow[]; costs: CostRow[]; imports: ImportRow[];
};

export default async function AdminPage() {
  const local = await getLocalAdminDatabase();
  if (local.status === 401) redirect("/");
  if (local.status === 200 && process.env.CLERK_PUBLISHABLE_KEY) {
    const { sql, context } = local;
    let snapshot: Snapshot | undefined;
    try {
      const [, , rows] = await sql.transaction([...context(),
        sql`SELECT public.gw_crm_admin_snapshot(${crypto.randomUUID()}, ${new Date().toISOString()}) AS snapshot`,
      ]);
      snapshot = rows[0].snapshot as Snapshot;
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== "42501") throw error;
    }
    if (snapshot) return renderAdmin(snapshot, <ClerkAdminSignOut publishableKey={process.env.CLERK_PUBLISHABLE_KEY} />);
  }
  return <main className="management-page"><div className="management-card"><h1>System admin access required</h1><Link href="/">Back to workspace</Link></div></main>;
}

function renderAdmin({ spaces, accounts, properties, contacts, tasks, analysis, costs, imports }: Snapshot,
  signOut: React.ReactNode) {
  return <main className="management-page system-admin-page"><div className="management-content">
    <div className="management-top-actions">
      <Link className="management-back" href="/">Back to workspace</Link>
      {signOut}
      <ThemeToggle />
    </div>
    <div className="management-heading"><div><div className="section-kicker">SYSTEM ADMIN</div><h1>All workspace data</h1><p>Accounts, projects, tasks, flip analyses, costing, contacts, and property imports across Groundwork.</p></div></div>

    <section className="management-card"><h2>Workspaces</h2><p className="admin-section-note">Deleting a workspace also removes all of its users, deals, contacts, tasks, imported property data, integration settings, and sessions.</p>
      <div className="table-wrap"><table><thead><tr><th>WORKSPACE</th><th>MEMBERS</th><th>DEALS</th><th>CONTACTS</th><th>TASKS</th><th>CREATED</th><th>ACTION</th></tr></thead><tbody>
        {spaces.map(space => <tr key={space.id}><td><strong>{space.name}</strong></td><td>{space.members}</td><td>{space.properties}</td><td>{space.contacts}</td><td>{space.tasks}</td><td>{new Date(space.created_at).toLocaleDateString()}</td><td className="admin-action-cell"><AdminDeleteButton kind="workspace" id={space.id} label={space.name} /></td></tr>)}
      </tbody></table></div>
    </section>

    <section className="management-card"><h2>Users</h2><p className="admin-section-note">A workspace&apos;s last admin is removed by deleting the workspace.</p>
      <div className="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>WORKSPACE</th><th>ROLE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
        {accounts.map((account, index) => <tr key={`${account.id}-${index}`}><td><strong>{account.name}</strong></td><td>{account.email}</td><td>{account.workspace || "System"}</td><td>{account.is_system_admin ? "System admin" : account.role}</td><td>{account.must_change_password ? "Password change required" : account.status || "Active"}</td><td className="admin-action-cell">{account.is_system_admin ? <span className="admin-protected">Protected</span> : (account.role === "owner" || account.owned_projects > 0 || account.role === "admin" && account.active_admins <= 1) ? <span className="admin-protected">Transfer ownership first</span> : <AdminDeleteButton kind="user" id={account.id} label={account.email} />}</td></tr>)}
      </tbody></table></div>
    </section>

    <section className="management-card"><h2>All deals</h2><div className="table-wrap"><table><thead><tr><th>WORKSPACE</th><th>PROPERTY</th><th>STAGE</th><th>ASKING</th><th>ARV</th><th>ACTION</th></tr></thead><tbody>
      {properties.map(row => <tr key={row.id}><td>{row.workspace || "Legacy data"}</td><td><strong>{row.address}</strong><small>{row.city}, {row.state}</small></td><td>{row.stage}</td><td>{money(row.asking_price)}</td><td>{money(row.arv)}</td><td className="admin-action-cell"><AdminDeleteButton kind="property" id={row.id} label={row.address || "Unnamed deal"} /></td></tr>)}
    </tbody></table></div></section>

    <section className="management-card"><h2>All contacts</h2><div className="table-wrap"><table><thead><tr><th>WORKSPACE</th><th>NAME</th><th>ROLE</th><th>EMAIL</th><th>ACTION</th></tr></thead><tbody>
      {contacts.map(row => <tr key={row.id}><td>{row.workspace || "Legacy data"}</td><td><strong>{row.name}</strong></td><td>{row.role}</td><td>{row.email || "—"}</td><td className="admin-action-cell"><AdminDeleteButton kind="contact" id={row.id} label={row.name || "Unnamed contact"} /></td></tr>)}
    </tbody></table></div></section>

    <section className="management-card"><h2>All tasks</h2><div className="table-wrap"><table><thead><tr><th>WORKSPACE</th><th>ID</th><th>TASK</th><th>DESCRIPTION</th><th>STATUS</th><th>DUE</th><th>ACTION</th></tr></thead><tbody>
      {tasks.map(row => <tr key={row.id}><td>{row.workspace || "Legacy data"}</td><td>{row.id}</td><td><strong>{row.title}</strong></td><td>{row.notes || "—"}</td><td>{row.status}</td><td>{row.due_date || "—"}</td><td className="admin-action-cell"><AdminDeleteButton kind="task" id={row.id} label={row.title || "Untitled task"} /></td></tr>)}
    </tbody></table></div></section>

    <section className="management-card"><h2>Flip analyses</h2><div className="table-wrap"><table><thead><tr><th>WORKSPACE</th><th>PROJECT</th><th>PURCHASE</th><th>ARV</th><th>CLOSING</th><th>HOLDING</th><th>SELLING %</th><th>FINANCING</th><th>OTHER</th><th>ACTION</th></tr></thead><tbody>
      {analysis.map(row => <tr key={row.id}><td>{row.workspace || "Legacy data"}</td><td><strong>{row.address}</strong></td><td>{money(row.purchase_price)}</td><td>{money(row.arv)}</td><td>{money(row.closing_costs)}</td><td>{money(row.holding_costs)}</td><td>{row.selling_cost_percent}%</td><td>{money(row.financing_costs)}</td><td>{money(row.other_costs)}</td><td className="admin-action-cell"><AdminDeleteButton kind="analysis" id={row.id} label={row.address} /></td></tr>)}
    </tbody></table></div></section>

    <section className="management-card"><h2>Project costing</h2><div className="table-wrap"><table><thead><tr><th>WORKSPACE</th><th>PROJECT</th><th>CATEGORY</th><th>DESCRIPTION</th><th>QUANTITY</th><th>UNIT COST</th><th>TOTAL</th><th>ACTION</th></tr></thead><tbody>
      {costs.map(row => <tr key={row.id}><td>{row.workspace || "Legacy data"}</td><td>{row.address}</td><td>{row.category}</td><td><strong>{row.description}</strong></td><td>{row.quantity}</td><td>{money(row.unit_cost)}</td><td>{money(row.quantity * row.unit_cost)}</td><td className="admin-action-cell"><AdminDeleteButton kind="cost_item" id={row.id} label={row.description} /></td></tr>)}
    </tbody></table></div></section>

    <section className="management-card"><h2>Property imports and comps</h2>
      {imports.map(row => <div className="management-import admin-import-row" key={row.property_id}><details><summary>{row.workspace || "Legacy data"} · {row.address || row.property_id} · {row.status} · {row.fetched_at || "Not fetched"}</summary><pre>{prettyJson(row.data_json)}</pre></details><AdminDeleteButton kind="import" id={row.property_id} label={row.address || row.property_id} /></div>)}
    </section>
  </div></main>;
}

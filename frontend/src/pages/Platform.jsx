import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import {
  Store,
  Plus,
  Ban,
  CheckCircle2,
  LogOut,
  Users,
  ShoppingBag,
  DollarSign,
  Building2,
  Home,
  BadgeCheck,
  RefreshCw,
} from "lucide-react";
import { api, errMsg, money } from "../services/api";
import { useAuth } from "../store/auth";
import { toast } from "../store/ui";
import { Toaster, Spinner, Modal } from "../components/ui";
import { StatCard } from "../components/Page";
import { DonutChart, SimpleBar } from "../components/charts";

export default function Platform() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [restaurants, setRestaurants] = useState([]);
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("restaurants");
  const [subs, setSubs] = useState(null);
  const { register, handleSubmit, reset } = useForm();

  const load = () =>
    Promise.all([
      api.get("/platform/restaurants"),
      api.get("/platform/stats"),
      api.get("/platform/audit-logs"),
      api.get("/subscription/analytics").catch(() => ({ data: null })),
    ])
      .then(([r, s, l, a]) => {
        setRestaurants(r.data.restaurants);
        setStats(s.data.stats);
        setLogs(l.data.logs);
        setSubs(a.data);
      })
      .finally(() => setLoading(false));
  useEffect(() => {
    load();
  }, []);

  const create = async (v) => {
    try {
      await api.post("/platform/restaurants", v);
      toast.success("Restaurant created");
      setAdding(false);
      reset();
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const toggle = async (r) => {
    try {
      await api.patch(`/platform/restaurants/${r.id}`, {
        isSuspended: !r.isSuspended,
      });
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="min-h-screen bg-ink-900">
      <header className="border-b border-white/10 bg-ink-800">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-amber-500 text-white">
              <Building2 size={20} />
            </span>
            <div>
              <h1 className="font-display text-lg font-bold">Platform Admin</h1>
              <p className="text-[10px] text-neutral-500">
                Super Admin Console
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              to="/"
              className="rounded-lg border border-white/10 p-2 text-neutral-300 hover:bg-white/5"
            >
              <Home size={16} />
            </Link>
            <button
              onClick={async () => {
                await logout();
                nav("/login");
              }}
              className="rounded-lg p-2 text-red-300 hover:bg-red-500/10"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {loading ? (
          <div className="flex justify-center py-20">
            <Spinner className="text-brand-500" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              {[
                [Store, "Restaurants", stats?.restaurants],
                [ShoppingBag, "Orders", stats?.orders],
                [Users, "Users", stats?.users],
                [DollarSign, "Revenue", money(stats?.revenue || 0)],
              ].map(([Icon, l, v]) => (
                <div key={l} className="card p-5">
                  <Icon size={18} className="text-brand-400" />
                  <p className="mt-3 text-xs uppercase text-neutral-500">{l}</p>
                  <p className="font-display text-2xl font-bold">{v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                ["restaurants", "Restaurants"],
                ["subscriptions", "Subscriptions"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium ${tab === k ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}
                >
                  {l}
                </button>
              ))}
            </div>

            {tab === "subscriptions" && subs ? (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard icon={BadgeCheck} label="MRR" value={money(subs.mrr)} />
                  <StatCard icon={DollarSign} accent="emerald" label="ARR" value={money(subs.arr)} />
                  <StatCard icon={Store} accent="sky" label="Subscriptions" value={subs.subscriptions} />
                  <StatCard icon={DollarSign} accent="violet" label="Lifetime billed" value={money(subs.lifetimeInvoiceRevenue)} hint={`${subs.paidInvoiceCount} paid invoices`} />
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="card p-4">
                    <h3 className="mb-2 font-semibold">Subscriptions by status</h3>
                    <DonutChart data={Object.entries(subs.byStatus).map(([name, value]) => ({ name, value }))} nameKey="name" valueKey="value" />
                  </div>
                  <div className="card p-4">
                    <h3 className="mb-2 font-semibold">Accounts by plan</h3>
                    <SimpleBar data={subs.byPlan} xKey="plan" yKey="count" height={240} color="#a855f7" />
                  </div>
                </div>
                <div className="card overflow-x-auto">
                  <table className="table-base">
                    <thead><tr><th>Restaurant</th><th>Plan</th><th>Status</th><th>Period ends</th><th className="text-right">Action</th></tr></thead>
                    <tbody>
                      {subs.list.map((s) => (
                        <tr key={s.restaurantId}>
                          <td className="font-medium">{s.restaurant}</td>
                          <td className="text-neutral-400">{s.plan}</td>
                          <td><span className="badge bg-white/10">{s.status}</span></td>
                          <td className="text-neutral-500">{new Date(s.currentPeriodEnd).toLocaleDateString()}</td>
                          <td className="text-right">
                            <select
                              defaultValue=""
                              onChange={async (e) => {
                                if (!e.target.value) return;
                                try {
                                  await api.patch(`/subscription/${s.restaurantId}/status`, { status: e.target.value });
                                  toast.success("Status updated");
                                  load();
                                } catch (err) {
                                  toast.error(errMsg(err));
                                }
                                e.target.value = "";
                              }}
                              className="rounded-lg border border-white/10 bg-ink-800 px-2 py-1 text-xs"
                            >
                              <option value="">Change…</option>
                              {["ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED", "TRIALING"].map((st) => (
                                <option key={st} value={st}>{st}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                      {subs.list.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-neutral-500">No subscriptions.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
            <>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Restaurants</h2>
              <button onClick={() => setAdding(true)} className="btn-primary">
                <Plus size={16} /> New Restaurant
              </button>
            </div>
            <div className="card overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th>Products</th>
                    <th>Orders</th>
                    <th>Users</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {restaurants.map((r) => (
                    <tr key={r.id}>
                      <td className="font-medium">{r.name}</td>
                      <td className="text-neutral-400">{r.slug}</td>
                      <td>{r._count.products}</td>
                      <td>{r._count.orders}</td>
                      <td>{r._count.users}</td>
                      <td>
                        {r.isSuspended ? (
                          <span className="badge bg-red-500/15 text-red-300">
                            Suspended
                          </span>
                        ) : (
                          <span className="badge bg-emerald-500/15 text-emerald-300">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="text-right">
                        <button
                          onClick={() => toggle(r)}
                          className="btn-ghost px-3 py-1.5 text-xs"
                        >
                          {r.isSuspended ? (
                            <>
                              <CheckCircle2 size={13} /> Activate
                            </>
                          ) : (
                            <>
                              <Ban size={13} /> Suspend
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card overflow-hidden">
              <div className="p-4">
                <h3 className="font-semibold">Audit Log</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>User</th>
                      <th>Action</th>
                      <th>Entity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.slice(0, 20).map((l) => (
                      <tr key={l.id}>
                        <td className="text-neutral-500">
                          {new Date(l.createdAt).toLocaleString()}
                        </td>
                        <td>{l.user?.name || "system"}</td>
                        <td>{l.action}</td>
                        <td className="text-neutral-400">{l.entity || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </>
            )}
          </>
        )}
      </div>
      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Create Restaurant"
      >
        <form onSubmit={handleSubmit(create)} className="space-y-3">
          <div>
            <label className="label">Restaurant name</label>
            <input
              {...register("name", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Slug (URL)</label>
            <input
              {...register("slug", { required: true, pattern: /^[a-z0-9-]+$/ })}
              className="input"
              placeholder="my-restaurant"
            />
          </div>
          <div>
            <label className="label">Owner name</label>
            <input
              {...register("ownerName", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Owner email</label>
            <input
              type="email"
              {...register("ownerEmail", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Owner password</label>
            <input
              type="password"
              {...register("ownerPassword", { required: true, minLength: 8 })}
              className="input"
            />
          </div>
          <button className="btn-primary w-full">Create restaurant</button>
        </form>
      </Modal>
      <Toaster />
    </div>
  );
}

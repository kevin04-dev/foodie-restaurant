import { useEffect, useState } from "react";
import {
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Users,
  Percent,
  Download,
  RefreshCw,
  Clock,
  Building2,
  Package,
} from "lucide-react";
import { api, money, errMsg, API_URL } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, EmptyState } from "../../components/ui";
import { PageHeader, StatCard, Tabs } from "../../components/Page";
import {
  RevenueArea,
  SimpleBar,
  MultiLine,
  DonutChart,
} from "../../components/charts";

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
];

export default function Analytics() {
  const [tab, setTab] = useState("overview");
  const [days, setDays] = useState(30);
  const [branchId, setBranchId] = useState("");
  const [overview, setOverview] = useState(null);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branchList, setBranchList] = useState([]);
  const [loading, setLoading] = useState(true);

  const qs = () => {
    const p = new URLSearchParams({ days: String(days) });
    if (branchId) p.set("branchId", branchId);
    return p.toString();
  };

  const load = async () => {
    setLoading(true);
    try {
      if (tab === "overview") {
        const [o, b] = await Promise.all([
          api.get(`/analytics/overview?${qs()}`),
          api.get("/admin/branches"),
        ]);
        setOverview(o.data);
        setBranchList(b.data.branches);
      } else if (tab === "products") {
        const [p, br] = await Promise.all([
          api.get(`/analytics/products?${qs()}`),
          api.get("/admin/branches"),
        ]);
        setProducts(p.data.products);
        setBranchList(br.data.branches);
      } else if (tab === "customers") {
        const c = await api.get(`/analytics/customers?${qs()}`);
        setCustomers(c.data);
      } else if (tab === "branches") {
        const b = await api.get(`/analytics/branches?${qs()}`);
        setBranches(b.data.branches);
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, [tab, days, branchId]); // eslint-disable-line

  const exportCsv = () => {
    const w = window.open(`${API_URL}/analytics/export?${qs()}`, "_blank");
    if (!w) toast.error("Pop-up blocked — allow pop-ups to export");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Advanced Analytics"
        subtitle="Revenue, estimated profit, retention and branch performance — computed live from your database."
        actions={
          <>
            <button onClick={exportCsv} className="btn-ghost">
              <Download size={15} /> Export CSV
            </button>
            <button onClick={load} className="btn-ghost">
              <RefreshCw size={15} /> Refresh
            </button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { key: "overview", label: "Overview" },
            { key: "products", label: "Products" },
            { key: "customers", label: "Retention" },
            { key: "branches", label: "Branches" },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab !== "branches" && tab !== "customers" && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="input w-44"
            >
              <option value="">All branches</option>
              {branchList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex overflow-hidden rounded-xl border border-white/10">
            {RANGES.map((r) => (
              <button
                key={r.days}
                onClick={() => setDays(r.days)}
                className={`px-3 py-2 text-xs font-medium ${days === r.days ? "bg-brand-500 text-white" : "text-neutral-300 hover:bg-white/5"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : tab === "overview" && overview ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={DollarSign}
              label="Revenue"
              value={money(overview.revenue)}
              trend={overview.revenueGrowth ?? undefined}
              hint={`vs ${money(overview.previousRevenue)} prior`}
            />
            <StatCard
              icon={TrendingUp}
              accent="emerald"
              label="Estimated profit"
              value={money(overview.estimatedProfit)}
              hint={`${overview.margin}% margin · cost ${money(overview.cogs)}`}
            />
            <StatCard
              icon={ShoppingBag}
              accent="sky"
              label="Orders"
              value={overview.orderCount}
              hint={`Avg ${money(overview.avgOrderValue)}`}
            />
            <StatCard
              icon={Percent}
              accent="violet"
              label="Discounts given"
              value={money(overview.discounts)}
              hint={`Delivery fees ${money(overview.deliveryFees)}`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-4 lg:col-span-2">
              <h3 className="mb-3 font-semibold">Revenue &amp; profit</h3>
              <MultiLine
                data={overview.daily}
                xKey="date"
                lines={[
                  { key: "revenue", name: "Revenue" },
                  { key: "profit", name: "Profit" },
                ]}
              />
            </div>
            <div className="card p-4">
              <h3 className="mb-3 font-semibold">Orders by hour</h3>
              <SimpleBar
                data={overview.peakHours.filter(
                  (h) => h.hour >= 6 && h.hour <= 23,
                )}
                xKey="hour"
                yKey="orders"
                color="#3b82f6"
                height={260}
              />
            </div>
          </div>

          <div className="card p-4">
            <div className="mb-3 flex items-center gap-2">
              <Clock size={16} className="text-brand-400" />
              <h3 className="font-semibold">Peak hours</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {[...overview.peakHours]
                .filter((h) => h.orders > 0)
                .sort((a, b) => b.orders - a.orders)
                .slice(0, 5)
                .map((h, i) => (
                  <span
                    key={h.hour}
                    className="badge bg-brand-500/10 text-brand-300"
                  >
                    #{i + 1} {String(h.hour).padStart(2, "0")}:00 — {h.orders}{" "}
                    orders
                  </span>
                ))}
              {overview.peakHours.every((h) => h.orders === 0) && (
                <p className="text-sm text-neutral-500">
                  No orders in this period.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : tab === "products" ? (
        products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No product sales"
            subtitle="No sales in the selected period."
          />
        ) : (
          <>
            <div className="card p-4">
              <h3 className="mb-3 font-semibold">Top products by revenue</h3>
              <SimpleBar
                data={products.slice(0, 10)}
                xKey="name"
                yKey="revenue"
                height={300}
              />
            </div>
            <div className="card overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Qty sold</th>
                    <th>Revenue</th>
                    <th>Est. profit</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.productId}>
                      <td className="font-medium">{p.name}</td>
                      <td className="text-neutral-400">{p.category}</td>
                      <td>{p.qty}</td>
                      <td className="font-semibold text-brand-400">
                        {money(p.revenue)}
                      </td>
                      <td className="text-emerald-400">{money(p.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      ) : tab === "customers" && customers ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Users}
              label="Active customers"
              value={customers.totalCustomers}
            />
            <StatCard
              icon={TrendingUp}
              accent="emerald"
              label="Returning"
              value={customers.returningCustomers}
            />
            <StatCard
              icon={Users}
              accent="sky"
              label="New"
              value={customers.newCustomers}
            />
            <StatCard
              icon={Percent}
              accent="violet"
              label="Retention"
              value={`${customers.retentionRate}%`}
              hint={`Repeat rate ${customers.repeatRate}%`}
            />
          </div>
          <div className="card p-4">
            <h3 className="mb-3 font-semibold">Top customers by spend</h3>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Orders</th>
                  <th>Spend</th>
                </tr>
              </thead>
              <tbody>
                {customers.topCustomers.map((c) => (
                  <tr key={c.customerId}>
                    <td className="text-neutral-400">
                      #{c.customerId.slice(0, 8)}
                    </td>
                    <td>{c.orders}</td>
                    <td className="font-semibold text-brand-400">
                      {money(c.spend)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "branches" ? (
        <div className="space-y-5">
          <div className="card p-4">
            <h3 className="mb-3 font-semibold">Revenue by branch</h3>
            {branches.length ? (
              <SimpleBar
                data={branches}
                xKey="name"
                yKey="revenue"
                height={280}
                color="#22c55e"
              />
            ) : (
              <p className="text-sm text-neutral-500">
                No branches configured.
              </p>
            )}
          </div>
          <div className="card overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Code</th>
                  <th>Orders</th>
                  <th>Revenue</th>
                  <th>Avg order</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => (
                  <tr key={b.branchId}>
                    <td className="font-medium">
                      {b.name}{" "}
                      {b.isMain && (
                        <span className="badge ml-2 bg-brand-500/10 text-brand-300">
                          Main
                        </span>
                      )}
                    </td>
                    <td className="text-neutral-400">{b.code}</td>
                    <td>{b.orders}</td>
                    <td className="font-semibold text-brand-400">
                      {money(b.revenue)}
                    </td>
                    <td>{money(b.avgOrderValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

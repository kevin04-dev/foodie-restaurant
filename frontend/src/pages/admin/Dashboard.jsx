import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  DollarSign,
  ShoppingBag,
  Clock,
  Users,
  Package,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { api, money } from "../../services/api";
import { StatusBadge, Spinner } from "../../components/ui";

// Static class map: Tailwind purges dynamically-built class names
// (e.g. `bg-${tone}-500/15`), which left the icon tiles unstyled in a
// production build. Literal classes are always generated.
const TONES = {
  brand: "bg-brand-500/15 text-brand-400",
  sky: "bg-sky-500/15 text-sky-400",
  violet: "bg-violet-500/15 text-violet-400",
  amber: "bg-amber-500/15 text-amber-400",
  emerald: "bg-emerald-500/15 text-emerald-400",
  red: "bg-red-500/15 text-red-400",
};

const Stat = ({ icon: Icon, label, value, sub, tone = "brand" }) => (
  <div className="card p-5">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
          {label}
        </p>
        <p className="mt-2 font-display text-2xl font-bold">{value}</p>
        {sub && <p className="mt-1 text-xs text-neutral-500">{sub}</p>}
      </div>
      <span
        className={`grid h-11 w-11 place-items-center rounded-xl ${TONES[tone] || TONES.brand}`}
      >
        <Icon size={20} />
      </span>
    </div>
  </div>
);

export default function Dashboard() {
  const [data, setData] = useState(null);
  useEffect(() => {
    api
      .get("/admin/dashboard")
      .then((r) => setData(r.data))
      .catch(() => setData(null));
  }, []);
  if (!data)
    return (
      <div className="flex justify-center py-20">
        <Spinner className="text-brand-500" />
      </div>
    );
  const s = data.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Overview</h2>
          <p className="text-sm text-neutral-500">
            Live business metrics from your database.
          </p>
        </div>
        <Link to="/admin/reports" className="btn-ghost">
          <TrendingUp size={15} /> Full reports
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={DollarSign}
          label="Total Revenue"
          value={money(s.revenue)}
          sub={`Today: ${money(s.todayRevenue)}`}
        />
        <Stat
          icon={ShoppingBag}
          label="Total Orders"
          value={s.totalOrders}
          sub={`${s.pending} pending`}
          tone="sky"
        />
        <Stat
          icon={Users}
          label="Customers"
          value={s.customers}
          tone="violet"
        />
        <Stat
          icon={Package}
          label="Products"
          value={s.products}
          sub={`${s.lowStockCount} low stock`}
          tone="amber"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          icon={Clock}
          label="Pending Orders"
          value={s.pending}
          tone="amber"
        />
        <Stat
          icon={CheckCircle2}
          label="Completed"
          value={s.completed}
          tone="emerald"
        />
        <Stat
          icon={AlertTriangle}
          label="Cancelled"
          value={s.cancelled}
          tone="red"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h3 className="font-semibold">Revenue (last 14 days)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.dailySales.map((d) => ({
                  ...d,
                  day: new Date(d.day).toLocaleDateString("en-KE", {
                    month: "short",
                    day: "numeric",
                  }),
                }))}
              >
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" />
                <XAxis dataKey="day" tick={{ fill: "#71717a", fontSize: 11 }} />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: "#1a1a1f",
                    border: "1px solid #ffffff20",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#f97316"
                  strokeWidth={2}
                  fill="url(#rev)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold">Best Sellers</h3>
          <div className="mt-4 h-64">
            {data.bestSellers.length === 0 ? (
              <p className="text-sm text-neutral-500">No sales yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.bestSellers.map((b) => ({
                    name: b.name.slice(0, 12),
                    qty: b.qty,
                  }))}
                  layout="vertical"
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={90}
                    tick={{ fill: "#a1a1aa", fontSize: 10 }}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#1a1a1f",
                      border: "1px solid #ffffff20",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="qty" fill="#f97316" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between p-5">
          <h3 className="font-semibold">Recent Orders</h3>
          <Link to="/admin/orders" className="text-xs text-brand-400">
            View all
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Order</th>
                <th>Items</th>
                <th>Status</th>
                <th>Payment</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((o) => (
                <tr key={o.id} className="hover:bg-white/[0.02]">
                  <td className="font-medium">{o.orderNumber}</td>
                  <td className="text-neutral-400">{o.items.length} items</td>
                  <td>
                    <StatusBadge status={o.status} />
                  </td>
                  <td>
                    <StatusBadge status={o.paymentStatus} />
                  </td>
                  <td className="text-right font-semibold">
                    {money(o.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

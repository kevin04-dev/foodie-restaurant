import { useEffect, useState } from "react";
import { Download, BarChart3 } from "lucide-react";
import { api, money, API_URL } from "../../services/api";
import { Spinner } from "../../components/ui";
import { toast } from "../../store/ui";

const TABS = [
  {
    key: "sales",
    label: "Sales",
    cols: [
      ["period", "Date"],
      ["orders", "Orders"],
      ["revenue", "Revenue"],
    ],
  },
  {
    key: "products",
    label: "Products",
    cols: [
      ["product", "Product"],
      ["quantity", "Qty Sold"],
      ["revenue", "Revenue"],
    ],
  },
  {
    key: "categories",
    label: "Categories",
    cols: [
      ["category", "Category"],
      ["orders", "Qty"],
      ["revenue", "Revenue"],
    ],
  },
  {
    key: "payments",
    label: "Payments",
    cols: [
      ["order", "Order"],
      ["method", "Method"],
      ["status", "Status"],
      ["amount", "Amount"],
    ],
  },
];

export default function Reports() {
  const [tab, setTab] = useState("sales");
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (tab === "sales") {
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
    }
    api
      .get(`/reports/${tab}?${qs}`)
      .then((r) => setData(r.data.report))
      .catch(() => setData([]))
      .finally(() => setLoading(false));
  }, [tab, from, to]);

  const exportCsv = () => {
    const qs = new URLSearchParams({ format: "csv" });
    if (tab === "sales") {
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
    }
    const w = window.open(`${API_URL}/reports/${tab}?${qs}`, "_blank");
    if (!w) toast.error("Pop-up blocked");
  };

  const cols = TABS.find((t) => t.key === tab).cols;
  const totalRevenue = data.reduce(
    (s, r) => s + Number(r.revenue || r.amount || 0),
    0,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">
            Reports & Analytics
          </h2>
          <p className="text-sm text-neutral-500">
            Real data from your PostgreSQL database.
          </p>
        </div>
        <button onClick={exportCsv} className="btn-ghost">
          <Download size={15} /> Export CSV
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${tab === t.key ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "sales" && (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <div>
            <label className="label">From</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="input"
            />
          </div>
          <div>
            <label className="label">To</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="input"
            />
          </div>
          <div className="ml-auto rounded-xl bg-brand-500/10 px-4 py-2 text-right">
            <p className="text-xs text-neutral-400">Total Revenue</p>
            <p className="font-display text-xl font-bold text-brand-400">
              {money(totalRevenue)}
            </p>
          </div>
        </div>
      )}
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                {cols.map(([k, l]) => (
                  <th key={k}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr>
                  <td
                    colSpan={cols.length}
                    className="py-10 text-center text-neutral-500"
                  >
                    <BarChart3 className="mx-auto mb-2" /> No data for this
                    period.
                  </td>
                </tr>
              ) : (
                data.map((r, i) => (
                  <tr key={i}>
                    {cols.map(([k], j) => (
                      <td
                        key={k}
                        className={
                          j === cols.length - 1 &&
                          (k === "revenue" || k === "amount")
                            ? "font-semibold text-brand-400"
                            : ""
                        }
                      >
                        {k === "period"
                          ? new Date(r[k]).toLocaleDateString()
                          : k === "revenue" || k === "amount"
                            ? money(r[k])
                            : String(r[k] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

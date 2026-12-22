import { useEffect, useState } from "react";
import { Search, Download, Truck, Eye } from "lucide-react";
import { api, errMsg, money } from "../../services/api";
import { Spinner, StatusBadge, Modal, EmptyState } from "../../components/ui";
import { toast } from "../../store/ui";

const STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState(null);
  const [drivers, setDrivers] = useState([]);

  const load = () => {
    setLoading(true);
    const qs = new URLSearchParams({ pageSize: "100" });
    if (status) qs.set("status", status);
    if (search) qs.set("search", search);
    api
      .get(`/admin/orders?${qs}`)
      .then((r) => setOrders(r.data.orders))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [status, search]);
  useEffect(() => {
    api
      .get("/admin/delivery/staff")
      .then((r) => setDrivers(r.data.staff))
      .catch(() => {});
  }, []);

  const update = async (order, newStatus) => {
    try {
      await api.patch(`/admin/orders/${order.id}/status`, {
        status: newStatus,
      });
      toast.success(`Order ${newStatus.replaceAll("_", " ")}`);
      load();
      if (detail?.id === order.id) setDetail({ ...detail, status: newStatus });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const assign = async (order, staffId) => {
    try {
      await api.post(`/admin/orders/${order.id}/assign`, { staffId });
      toast.success("Delivery assigned");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const receipt = async (o) => {
    const res = await api.get(`/orders/${o.id}/receipt`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-${o.orderNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Orders</h2>
          <p className="text-sm text-neutral-500">
            Manage and track all incoming orders.
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #"
              className="input w-48 pl-9"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="input w-44"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : orders.length === 0 ? (
        <EmptyState title="No orders found" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Status</th>
                <th>Payment</th>
                <th>Total</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-white/[0.02]">
                  <td>
                    <p className="font-medium">{o.orderNumber}</p>
                    <p className="text-xs text-neutral-500">
                      {new Date(o.createdAt).toLocaleString()}
                    </p>
                  </td>
                  <td className="text-neutral-300">
                    {o.customer?.user?.name || "Guest"}
                    <p className="text-xs text-neutral-500">
                      {o.customer?.user?.phone}
                    </p>
                  </td>
                  <td className="text-neutral-400">{o.items.length}</td>
                  <td>
                    <select
                      value={o.status}
                      onChange={(e) => update(o, e.target.value)}
                      className="rounded-lg border border-white/10 bg-ink-700 px-2 py-1 text-xs"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <StatusBadge status={o.paymentStatus} />
                  </td>
                  <td className="font-semibold">{money(o.totalAmount)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => setDetail(o)}
                        className="rounded-lg p-2 text-neutral-400 hover:bg-white/5"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        onClick={() => receipt(o)}
                        className="rounded-lg p-2 text-neutral-400 hover:bg-white/5"
                      >
                        <Download size={15} />
                      </button>
                      {drivers.length > 0 &&
                        o.status !== "DELIVERED" &&
                        o.status !== "CANCELLED" && (
                          <select
                            onChange={(e) => assign(o, e.target.value)}
                            defaultValue=""
                            className="rounded-lg border border-white/10 bg-ink-700 px-1 text-xs"
                          >
                            <option value="" disabled>
                              Assign
                            </option>
                            {drivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.user?.name}
                              </option>
                            ))}
                          </select>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={`Order ${detail?.orderNumber}`}
        wide
      >
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-xs text-neutral-500">Customer</p>
                <p className="font-medium">
                  {detail.customer?.user?.name || "Guest"}
                </p>
                <p className="text-xs text-neutral-500">
                  {detail.customer?.user?.phone}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-xs text-neutral-500">Status</p>
                <StatusBadge status={detail.status} />
                <p className="mt-1 text-xs text-neutral-500">
                  Payment: {detail.paymentMethod?.replaceAll("_", " ")} ·{" "}
                  <StatusBadge status={detail.paymentStatus} />
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <p className="text-xs text-neutral-500">Delivery address</p>
              <p>{detail.deliveryAddress}</p>
              {detail.deliveryInstructions && (
                <p className="text-xs text-neutral-500">
                  Note: {detail.deliveryInstructions}
                </p>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs uppercase text-neutral-500">Items</p>
              {detail.items.map((it) => (
                <div
                  key={it.id}
                  className="flex justify-between border-b border-white/5 py-1"
                >
                  <span>
                    {it.quantity}× {it.productName}
                  </span>
                  <span>{money(it.lineTotal)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between font-bold">
                <span>Total</span>
                <span className="text-brand-400">
                  {money(detail.totalAmount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

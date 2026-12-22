import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import {
  Download,
  Clock,
  ChefHat,
  CheckCircle2,
  Truck,
  XCircle,
  Package,
  ArrowLeft,
  RefreshCw,
  RotateCcw,
  MessageSquarePlus,
  Star,
} from "lucide-react";
import { api, money, errMsg, SOCKET_URL } from "../services/api";
import { StatusBadge, EmptyState, Confirm, Spinner } from "../components/ui";
import WriteReviewDialog from "../components/WriteReviewDialog";
import { toast } from "../store/ui";
import { useAuth } from "../store/auth";
import { useCart } from "../store/cart";

const FLOW = [
  "PENDING",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export function OrdersList() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reordering, setReordering] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const loadCart = useCart((s) => s.load);
  useEffect(() => {
    api
      .get("/orders/mine")
      .then((r) => setOrders(r.data.orders))
      .finally(() => setLoading(false));
  }, []);

  // Reorder: puts a past order's items back into the cart.
  const reorder = async (orderId) => {
    setReordering(orderId);
    try {
      const { data } = await api.post("/personalization/reorder", { orderId });
      await loadCart();
      toast.success(
        data.skipped?.length
          ? `Added ${data.added.length} items (${data.skipped.length} unavailable)`
          : "Items added back to your cart",
      );
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setReordering(null);
    }
  };
  if (loading)
    return (
      <div className="container-x py-20 flex justify-center">
        <Spinner className="text-brand-500" />
      </div>
    );
  return (
    <div className="container-x py-10">
      <h1 className="font-display text-3xl font-bold">My Orders</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Track your orders, view receipts and rate the dishes you received.
      </p>
      {orders.some((o) => o.status === "DELIVERED") && (
        <button
          onClick={() => setReviewing(true)}
          className="btn-primary mt-4"
        >
          <MessageSquarePlus size={16} /> Write a review
        </button>
      )}
      {orders.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={Package}
            title="No orders yet"
            subtitle="Your order history will show up here."
            action={
              <Link to="/menu" className="btn-primary">
                Start ordering
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {orders.map((o) => (
            <Link
              to={`/orders/${o.id}`}
              key={o.id}
              className="card flex flex-col gap-3 p-4 hover:border-brand-500/40 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{o.orderNumber}</p>
                  <StatusBadge status={o.status} />
                  <StatusBadge status={o.paymentStatus} />
                </div>
                <p className="mt-1 text-sm text-neutral-400">
                  {o.items
                    .map((i) => `${i.quantity}× ${i.productName}`)
                    .join(", ")}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  {new Date(o.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-brand-400">
                  {money(o.totalAmount)}
                </p>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    reorder(o.id);
                  }}
                  disabled={reordering === o.id}
                  className="mt-1 inline-flex items-center gap-1 rounded-lg border border-brand-500/40 px-2.5 py-1 text-xs font-semibold text-brand-300 transition hover:bg-brand-500/10 disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  {reordering === o.id ? "Adding…" : "Reorder"}
                </button>
                {o.status === "DELIVERED" && (
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      setReviewing(true);
                    }}
                    className="mt-1 ml-2 inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/10"
                  >
                    <Star size={12} /> Review
                  </button>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
      <WriteReviewDialog open={reviewing} onClose={() => setReviewing(false)} />
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [paying, setPaying] = useState(false);
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);

  const fetchOrder = () =>
    api
      .get(`/orders/${id}`)
      .then((r) => setOrder(r.data.order))
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => setLoading(false));
  useEffect(() => {
    fetchOrder();
  }, [id]);

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on("order:status", (p) => {
      if (p.orderId === id) {
        toast.info(`Order status: ${p.status.replaceAll("_", " ")}`);
        fetchOrder();
      }
    });
    return () => socket.disconnect();
  }, [id, token]);

  // Poll payment status while pending M-Pesa (until callback arrives)
  useEffect(() => {
    if (
      !order ||
      order.paymentMethod !== "MPESA" ||
      order.paymentStatus !== "PENDING"
    )
      return;
    const t = setInterval(
      () =>
        api
          .get(`/payments/status/${id}`)
          .then((r) => {
            if (r.data.paymentStatus !== "PENDING") fetchOrder();
          })
          .catch(() => {}),
      4000,
    );
    return () => clearInterval(t);
  }, [order?.paymentStatus]);

  if (loading)
    return (
      <div className="container-x py-20 flex justify-center">
        <Spinner className="text-brand-500" />
      </div>
    );
  if (!order)
    return (
      <div className="container-x py-20">
        <EmptyState title="Order not found" />
      </div>
    );

  const idx = FLOW.indexOf(order.status);
  const receipt = async () => {
    const res = await api.get(`/orders/${id}/receipt`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-${order.orderNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const cancel = async () => {
    try {
      await api.post(`/orders/${id}/cancel`);
      toast.success("Order cancelled");
      setConfirmCancel(false);
      fetchOrder();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const retryStk = async () => {
    setPaying(true);
    try {
      const { data } = await api.post(`/payments/mpesa/stk/${id}`, {
        phone: user?.phone,
      });
      toast.info(data.message);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setPaying(false);
    }
  };
  const canCancel = ["PENDING", "CONFIRMED"].includes(order.status);
  const cancelled = order.status === "CANCELLED";

  return (
    <div className="container-x py-10">
      <Link
        to="/account/orders"
        className="mb-4 inline-flex items-center gap-1 text-sm text-neutral-400 hover:text-white"
      >
        <ArrowLeft size={14} /> My orders
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">
            {order.orderNumber}
          </h1>
          <p className="text-sm text-neutral-500">
            {new Date(order.createdAt).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={receipt} className="btn-ghost">
            <Download size={15} /> Receipt
          </button>
          {canCancel && (
            <button
              onClick={() => setConfirmCancel(true)}
              className="btn-danger"
            >
              <XCircle size={15} /> Cancel
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Live tracking summary */}
          <div className="card grid gap-3 p-5 sm:grid-cols-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/10 text-brand-400"><Clock size={18} /></span>
              <div>
                <p className="text-[11px] uppercase text-neutral-500">Estimated</p>
                <p className="text-sm font-semibold">{order.estimatedDeliveryMinutes ? `~${order.estimatedDeliveryMinutes} min` : "ASAP"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/10 text-brand-400"><Truck size={18} /></span>
              <div>
                <p className="text-[11px] uppercase text-neutral-500">Order type</p>
                <p className="text-sm font-semibold">{order.table ? `Dine-in · ${order.table.label}` : String(order.orderType || "DELIVERY").replaceAll("_", " ")}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/10 text-brand-400"><ChefHat size={18} /></span>
              <div>
                <p className="text-[11px] uppercase text-neutral-500">Assigned to</p>
                <p className="text-sm font-semibold">{order.deliveryAssignments?.[0]?.staff?.user?.name || (order.status === "OUT_FOR_DELIVERY" ? "On the way" : "Team")}</p>
              </div>
            </div>
          </div>
          {/* Tracking timeline */}
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Order Tracking</h3>
              <StatusBadge status={order.status} />
            </div>
            {cancelled ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">
                <XCircle size={16} /> Order cancelled
                {order.cancelReason ? ` · ${order.cancelReason}` : ""}
              </div>
            ) : (
              <div className="mt-6 flex items-center">
                {FLOW.map((s, i) => {
                  const done = i <= idx;
                  const active = i === idx;
                  return (
                    <div
                      key={s}
                      className="flex flex-1 flex-col items-center text-center"
                    >
                      <div className="flex w-full items-center">
                        <div
                          className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : done ? "bg-brand-500" : "bg-white/10"}`}
                        />
                        <div
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 ${done ? "border-brand-500 bg-brand-500 text-white" : "border-white/15 bg-ink-800 text-neutral-600"} ${active ? "ring-4 ring-brand-500/20" : ""}`}
                        >
                          {done ? (
                            <CheckCircle2 size={14} />
                          ) : (
                            <span className="text-[11px]">{i + 1}</span>
                          )}
                        </div>
                        <div
                          className={`h-0.5 flex-1 ${i === FLOW.length - 1 ? "bg-transparent" : done && i < idx ? "bg-brand-500" : "bg-white/10"}`}
                        />
                      </div>
                      <p
                        className={`mt-2 text-[10px] font-medium sm:text-xs ${done ? "text-neutral-200" : "text-neutral-600"}`}
                      >
                        {s.replaceAll("_", " ")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h3 className="font-semibold">Items</h3>
            <div className="mt-3 space-y-3">
              {order.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between border-b border-white/5 pb-2 last:border-0"
                >
                  <div>
                    <p className="text-sm">
                      {it.quantity}× {it.productName}
                      {it.variantName ? ` (${it.variantName})` : ""}
                    </p>
                    {it.extrasNames?.length > 0 && (
                      <p className="text-xs text-neutral-500">
                        + {it.extrasNames.join(", ")}
                      </p>
                    )}
                  </div>
                  <span className="text-sm">{money(it.lineTotal)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-400">Subtotal</span>
                <span>{money(order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Delivery</span>
                <span>{money(order.deliveryFee)}</span>
              </div>
              {Number(order.discountAmount) > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>
                    Discount {order.couponCode && `(${order.couponCode})`}
                  </span>
                  <span>-{money(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 text-base font-bold">
                <span>Total</span>
                <span className="text-brand-400">
                  {money(order.totalAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="font-semibold">Payment</h3>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-neutral-400">
                {order.paymentMethod.replaceAll("_", " ")}
              </span>
              <StatusBadge status={order.paymentStatus} />
            </div>
            {order.payments?.[0]?.mpesaReceiptNumber && (
              <p className="mt-2 text-xs text-neutral-500">
                Receipt: {order.payments[0].mpesaReceiptNumber}
              </p>
            )}
            {order.paymentMethod === "MPESA" &&
              order.paymentStatus === "PENDING" && (
                <button
                  onClick={retryStk}
                  disabled={paying}
                  className="btn-primary mt-3 w-full"
                >
                  {paying ? "Sending…" : "Pay with M-Pesa"}
                </button>
              )}
          </div>
          <div className="card p-5">
            <h3 className="font-semibold">Delivery</h3>
            <p className="mt-2 flex gap-2 text-sm text-neutral-400">
              <Truck size={15} className="mt-0.5 shrink-0 text-brand-400" />{" "}
              {order.deliveryAddress}
            </p>
            {order.deliveryInstructions && (
              <p className="mt-2 text-xs text-neutral-500">
                Note: {order.deliveryInstructions}
              </p>
            )}
            <p className="mt-2 flex gap-2 text-sm text-neutral-400">
              <Clock size={15} className="mt-0.5 shrink-0 text-brand-400" />{" "}
              Est. {order.estimatedDeliveryMinutes || 40} min
            </p>
          </div>
          <div className="card p-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <ChefHat size={16} className="text-brand-400" /> Status History
            </h3>
            <ul className="mt-3 space-y-2">
              {(order.statusHistory || [])
                .slice()
                .reverse()
                .map((h) => (
                  <li
                    key={h.id}
                    className="flex items-center justify-between text-xs"
                  >
                    <StatusBadge status={h.status} />
                    <span className="text-neutral-500">
                      {new Date(h.createdAt).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </div>
      <Confirm
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={cancel}
        title="Cancel this order?"
        message="This action cannot be undone. If you already paid, a refund will be recorded."
        confirmLabel="Yes, cancel order"
      />
    </div>
  );
}

export function TrackOrder() {
  const [num, setNum] = useState("");
  return (
    <div className="container-x py-16 text-center">
      <h1 className="font-display text-3xl font-bold">Track Your Order</h1>
      <p className="mt-2 text-neutral-500">
        Sign in to view live order tracking.
      </p>
      <div className="mx-auto mt-6 flex max-w-md gap-2">
        <input
          value={num}
          onChange={(e) => setNum(e.target.value)}
          placeholder="Order number"
          className="input"
        />
        <Link to="/account/orders" className="btn-primary whitespace-nowrap">
          My Orders
        </Link>
      </div>
    </div>
  );
}

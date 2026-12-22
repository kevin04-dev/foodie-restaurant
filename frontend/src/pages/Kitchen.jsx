import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import {
  ChefHat,
  Clock,
  RefreshCw,
  LogOut,
  Flame,
  CheckCircle2,
  ArrowRight,
  Home,
} from "lucide-react";
import { api, errMsg, SOCKET_URL } from "../services/api";
import { useAuth } from "../store/auth";
import { toast } from "../store/ui";
import { Toaster, Spinner, EmptyState } from "../components/ui";

const COLUMNS = [
  {
    status: "CONFIRMED",
    label: "New Orders",
    next: "PREPARING",
    nextLabel: "Start",
    color: "sky",
  },
  {
    status: "PREPARING",
    label: "Preparing",
    next: "READY_FOR_PICKUP",
    nextLabel: "Mark Ready",
    color: "violet",
  },
  {
    status: "READY_FOR_PICKUP",
    label: "Ready",
    next: "OUT_FOR_DELIVERY",
    nextLabel: "Hand Over",
    color: "emerald",
  },
];

export default function Kitchen() {
  const { user, logout, token } = useAuth();
  const nav = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () =>
    api
      .get("/kitchen/orders")
      .then((r) => setOrders(r.data.orders))
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => setLoading(false));
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on("order:new", (o) => {
      if (o.status === "CONFIRMED") toast.info(`New order ${o.orderNumber}`);
      load();
    });
    socket.on("order:update", () => load());
    return () => socket.disconnect();
  }, [token]);

  const advance = async (o, status) => {
    try {
      await api.patch(`/kitchen/orders/${o.id}/status`, { status });
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const elapsed = (d) => {
    const m = Math.max(
      0,
      Math.floor((Date.now() - new Date(d).getTime()) / 60000),
    );
    return `${m} min`;
  };

  return (
    <div className="min-h-screen bg-ink-900">
      <header className="border-b border-white/10 bg-ink-800">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-white">
              <ChefHat size={20} />
            </span>
            <div>
              <h1 className="font-display text-lg font-bold">
                Kitchen Display
              </h1>
              <p className="text-[10px] text-neutral-500">
                {user?.name} ·{" "}
                {user?.restaurantId ? "Live orders" : "No restaurant"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300 sm:flex">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />{" "}
              Live
            </span>
            <button
              onClick={load}
              className="rounded-lg border border-white/10 p-2 text-neutral-300 hover:bg-white/5"
            >
              <RefreshCw size={16} />
            </button>
            <Link
              to="/"
              className="hidden rounded-lg border border-white/10 p-2 text-neutral-300 hover:bg-white/5 sm:block"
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

      {loading ? (
        <div className="flex justify-center py-24">
          <Spinner className="text-brand-500" />
        </div>
      ) : (
        <div className="grid gap-4 p-4 sm:grid-cols-3">
          {COLUMNS.map((col) => {
            const items = orders.filter((o) => o.status === col.status);
            return (
              <div
                key={col.status}
                className="rounded-2xl border border-white/10 bg-white/[0.02] p-3"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-neutral-300">
                    {col.label}
                  </h2>
                  <span className="badge bg-white/10 text-neutral-300">
                    {items.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {items.length === 0 && (
                    <p className="py-8 text-center text-xs text-neutral-600">
                      No orders
                    </p>
                  )}
                  {items.map((o) => (
                    <div
                      key={o.id}
                      className={`rounded-xl border-l-4 bg-ink-800 p-3 shadow-card border-l-${col.color}-500`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-bold">{o.orderNumber}</p>
                        <span
                          className={`flex items-center gap-1 text-xs ${Date.now() - new Date(o.createdAt).getTime() > 15 * 60000 ? "text-red-400" : "text-neutral-400"}`}
                        >
                          <Clock size={12} /> {elapsed(o.createdAt)}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {o.items.map((it) => (
                          <li
                            key={it.id}
                            className="flex items-start gap-2 text-sm"
                          >
                            <span className="grid h-5 min-w-5 place-items-center rounded bg-brand-500/20 text-[11px] font-bold text-brand-300">
                              {it.quantity}
                            </span>
                            <span>
                              {it.productName}
                              {it.variantName ? ` (${it.variantName})` : ""}
                              {it.extrasNames?.length ? (
                                <span className="block text-[11px] text-neutral-500">
                                  + {it.extrasNames.join(", ")}
                                </span>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {o.notes && (
                        <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-300">
                          <Flame size={11} className="mr-1 inline" />
                          {o.notes}
                        </p>
                      )}
                      <button
                        onClick={() => advance(o, col.next)}
                        className="btn-primary mt-3 w-full py-2 text-xs"
                      >
                        {col.nextLabel} <ArrowRight size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Toaster />
    </div>
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Truck,
  MapPin,
  Phone,
  CheckCircle2,
  LogOut,
  Home,
  Navigation,
} from "lucide-react";
import { api, errMsg, money } from "../services/api";
import { useAuth } from "../store/auth";
import { toast } from "../store/ui";
import { Toaster, Spinner, EmptyState, StatusBadge } from "../components/ui";

export default function Delivery() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = () =>
    api
      .get("/delivery/mine")
      .then((r) => setDeliveries(r.data.deliveries))
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => setLoading(false));
  useEffect(() => {
    load();
  }, []);
  const mark = async (o, status) => {
    try {
      await api.patch(`/delivery/${o.id}/status`, { status });
      toast.success("Delivery updated");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="min-h-screen bg-ink-900">
      <header className="border-b border-white/10 bg-ink-800">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-white">
              <Truck size={20} />
            </span>
            <div>
              <h1 className="font-display text-lg font-bold">My Deliveries</h1>
              <p className="text-[10px] text-neutral-500">{user?.name}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => nav("/")}
              className="rounded-lg border border-white/10 p-2 text-neutral-300 hover:bg-white/5"
            >
              <Home size={16} />
            </button>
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
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        {loading ? (
          <div className="flex justify-center py-20">
            <Spinner className="text-brand-500" />
          </div>
        ) : deliveries.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No deliveries assigned"
            subtitle="Assigned deliveries will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {deliveries.map((o) => (
              <div key={o.id} className="card p-4">
                <div className="flex items-center justify-between">
                  <p className="font-bold">{o.orderNumber}</p>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-2 flex items-start gap-2 text-sm text-neutral-300">
                  <MapPin
                    size={15}
                    className="mt-0.5 shrink-0 text-brand-400"
                  />{" "}
                  {o.deliveryAddress}
                </p>
                {o.deliveryInstructions && (
                  <p className="text-xs text-neutral-500">
                    Note: {o.deliveryInstructions}
                  </p>
                )}
                <p className="mt-2 flex items-center gap-2 text-sm text-neutral-300">
                  <Phone size={15} className="text-brand-400" />{" "}
                  {o.customer?.user?.phone || "—"}
                </p>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-neutral-400">
                    {o.items?.length} items
                  </span>
                  <span className="font-bold text-brand-400">
                    {money(o.totalAmount)}
                  </span>
                </div>
                <div className="mt-3 flex gap-2">
                  {o.status === "READY_FOR_PICKUP" ||
                  o.status === "OUT_FOR_DELIVERY" ? (
                    <button
                      onClick={() => mark(o, "DELIVERED")}
                      className="btn-primary w-full py-2 text-xs"
                    >
                      <CheckCircle2 size={13} /> Mark Delivered
                    </button>
                  ) : (
                    <span className="text-xs text-emerald-400">Delivered</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Toaster />
    </div>
  );
}

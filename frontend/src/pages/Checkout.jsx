import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Check,
  MapPin,
  Phone,
  Truck,
  Wallet,
  Smartphone,
  ShoppingBag,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Plus,
  Gem,
  QrCode,
  Utensils,
  AlertTriangle,
} from "lucide-react";
import { api, errMsg, money } from "../services/api";
import { DEFAULT_SLUG } from "../services/store";
import { useCart } from "../store/cart";
import { usePublicStore } from "../services/store";
import { toast } from "../store/ui";
import { EmptyState, FoodImage } from "../components/ui";

const STEPS = ["Review", "Delivery", "Payment", "Confirm"];

export default function Checkout() {
  const nav = useNavigate();
  const cart = useCart((s) => s.cart);
  const clear = useCart((s) => s.clear);
  const load = useCart((s) => s.load);
  const { restaurant } = usePublicStore();
  const [step, setStep] = useState(0);
  const [addresses, setAddresses] = useState([]);
  const [code, setCode] = useState(cart.couponCode || "");
  const [discount, setDiscount] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [newAddr, setNewAddr] = useState(false);
  const [table, setTable] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("fp_table"));
    } catch {
      return null;
    }
  });
  const [loyalty, setLoyalty] = useState(null);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [orderType, setOrderType] = useState("DELIVERY");
  const [zones, setZones] = useState([]);
  const [zoneId, setZoneId] = useState("");
  const currency = restaurant?.currency || "KES";
  const items = cart.items || [];
  const subtotal = items.reduce(
    (s, i) =>
      s +
      (i.lineTotal != null
        ? Number(i.lineTotal)
        : Number(i.product.discountedPrice ?? i.product.price) * i.quantity),
    0,
  );
  // Table orders are dine-in: no delivery fee.
  const isDineIn = Boolean(table && cart.restaurantId === table.restaurantId);
  const isPickup = !isDineIn && orderType === "PICKUP";
  const zone = zones.find((z) => z.id === zoneId);
  const deliveryFee = isDineIn || isPickup ? 0 : zone ? Number(zone.fee) : Number(restaurant?.deliveryFee ?? 0);
  const loyaltyValue = loyalty ? Math.min(redeemPoints * loyalty.pointValue, subtotal + deliveryFee - discount) : 0;
  const total = Math.max(0, subtotal + deliveryFee - discount - loyaltyValue);

  // Minimum order is a real server-side rule. Surface it here so the customer is
  // told before they submit (and before any payment is initiated) rather than
  // receiving a rejection after pressing "Place order".
  const minOrder = Number(restaurant?.minOrderAmount ?? 0);
  const belowMinimum = orderType === "DELIVERY" && !isDineIn && subtotal < minOrder;
  const shortfall = Math.max(0, minOrder - subtotal);

  const schema = z.object({
    deliveryAddress: z.string().min(3, "Delivery address required"),
    phone: z.string().regex(/^\+?\d{9,15}$/, "Valid phone required"),
    paymentMethod: z.enum(["MPESA", "CASH_ON_DELIVERY"]),
    deliveryInstructions: z.string().optional(),
    notes: z.string().optional(),
  });

  // Pickup orders skip the address fields.
  if (isPickup) {
    schema.shape.deliveryAddress = z.string().optional();
  }
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { paymentMethod: "MPESA", phone: "" },
  });

  useEffect(() => {
    if (items.length === 0) load();
    api
      .get(`/public/store/${DEFAULT_SLUG}/zones`)
      .then((r) => setZones(r.data.zones || []))
      .catch(() => {});
    api
      .get("/auth/addresses")
      .then((r) => {
        setAddresses(r.data.addresses);
        const def =
          r.data.addresses.find((a) => a.isDefault) || r.data.addresses[0];
        if (def)
          setValue(
            "deliveryAddress",
            `${def.line1}${def.line2 ? ", " + def.line2 : ""}, ${def.city}`,
          );
      })
      .catch(() => {});
    // Load the customer's loyalty balance for redemption.
    api
      .get("/loyalty")
      .then((r) => setLoyalty({ points: r.data.account.points, pointValue: r.data.program.pointValue, minRedeemPoints: r.data.program.minRedeemPoints }))
      .catch(() => {});
  }, []);

  const applyCode = async () => {
    try {
      const { data } = await api.post("/cart/coupon", {
        code: code.trim().toUpperCase(),
      });
      setDiscount(data.discount);
      toast.success("Coupon applied");
    } catch (e) {
      toast.error(errMsg(e));
      setDiscount(0);
    }
  };

  const addAddress = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const { data } = await api.post("/auth/addresses", {
        label: f.get("label"),
        line1: f.get("line1"),
        city: f.get("city"),
        isDefault: true,
      });
      setAddresses((a) => [...a, data.address]);
      setValue(
        "deliveryAddress",
        `${data.address.line1}, ${data.address.city}`,
      );
      setNewAddr(false);
      toast.success("Address saved");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const submit = async (values) => {
    if (items.length === 0) return;
    setPlacing(true);
    try {
      const { data } = await api.post("/orders/checkout", {
        restaurantId: cart.restaurantId,
        ...values,
        deliveryAddress: isPickup ? "Pickup at restaurant" : values.deliveryAddress,
        orderType: isPickup ? "PICKUP" : undefined,
        deliveryZoneId: !isDineIn && !isPickup && zoneId ? zoneId : undefined,
        couponCode: code || null,
        tableToken: isDineIn ? table.token : null,
        redeemLoyaltyPoints: redeemPoints || 0,
      });
      await clear();
      if (isDineIn) localStorage.removeItem("fp_table");
      if (values.paymentMethod === "MPESA") {
        try {
          const stk = await api.post(`/payments/mpesa/stk/${data.orderId}`, {
            phone: values.phone,
          });
          toast.info(stk.data.message || "STK push sent");
        } catch (e) {
          toast.error(errMsg(e));
        }
      } else {
        toast.success("Order placed! Pay on delivery.");
      }
      nav(`/orders/${data.orderId}`, { replace: true });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setPlacing(false);
    }
  };

  if (items.length === 0 && !placing) {
    return (
      <div className="container-x py-20">
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          subtitle="Add some delicious dishes before checking out."
          action={
            <Link to="/menu" className="btn-primary">
              Browse Menu
            </Link>
          }
        />
      </div>
    );
  }

  const method = watch("paymentMethod");

  return (
    <div className="container-x py-10">
      <h1 className="font-display text-3xl font-bold">Checkout</h1>
      {/* Steps */}
      <div className="mt-6 flex items-center gap-2 overflow-x-auto">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${i <= step ? "bg-brand-500/15 text-brand-300" : "bg-white/5 text-neutral-500"}`}
            >
              <span
                className={`grid h-5 w-5 place-items-center rounded-full text-[10px] ${i < step ? "bg-brand-500 text-white" : i === step ? "bg-brand-500/30 text-brand-300" : "bg-white/10 text-neutral-500"}`}
              >
                {i < step ? <Check size={11} /> : i + 1}
              </span>
              {s}
            </div>
            {i < STEPS.length - 1 && <div className="h-px w-6 bg-white/10" />}
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmit(submit)}
        className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]"
      >
        <div className="space-y-6">
          {isDineIn && (
            <div className="card flex items-center gap-3 border-brand-500/40 bg-brand-500/10 p-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/20 text-brand-300"><QrCode size={18} /></span>
              <div>
                <p className="font-semibold">Dine-in order · Table {table.label}</p>
                <p className="text-xs text-neutral-400">Your order will be served at the table. No delivery fee.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTable(null);
                  localStorage.removeItem("fp_table");
                }}
                className="ml-auto text-xs text-neutral-400 hover:text-white"
              >
                Switch to delivery
              </button>
            </div>
          )}
          {/* Delivery */}
          <div className="card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              {isDineIn ? <Utensils size={18} className="text-brand-400" /> : <MapPin size={18} className="text-brand-400" />}{" "}
              {isDineIn ? "Contact Details" : "Delivery Details"}
            </h2>
            {addresses.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {addresses.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() =>
                      setValue(
                        "deliveryAddress",
                        `${a.line1}${a.line2 ? ", " + a.line2 : ""}, ${a.city}`,
                      )
                    }
                    className="rounded-xl border border-white/10 px-3 py-2 text-left text-sm hover:border-brand-500/50"
                  >
                    <span className="block text-xs text-neutral-500">
                      {a.label}
                    </span>
                    {a.line1}, {a.city}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setNewAddr((v) => !v)}
                  className="flex items-center gap-1 rounded-xl border border-dashed border-white/20 px-3 py-2 text-sm text-neutral-400 hover:text-white"
                >
                  <Plus size={14} /> New
                </button>
              </div>
            )}
            {newAddr && (
              <div className="mt-3 grid gap-2 rounded-xl bg-white/[0.03] p-3 sm:grid-cols-2">
                <input
                  name="label"
                  placeholder="Label (Home)"
                  className="input"
                />
                <input
                  name="city"
                  placeholder="City / Town"
                  className="input"
                />
                <input
                  name="line1"
                  placeholder="Street, building"
                  className="input sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={addAddress}
                  className="btn-dark sm:col-span-2"
                >
                  Save address
                </button>
              </div>
            )}
            {!isDineIn && (
              <div className="mt-4">
                <label className="label">Fulfilment</label>
                <div className="flex gap-2">
                  {[
                    { v: "DELIVERY", l: "Delivery", d: "To your address" },
                    { v: "PICKUP", l: "Pickup", d: "Collect at the restaurant" },
                  ].map((t) => (
                    <button
                      key={t.v}
                      type="button"
                      onClick={() => setOrderType(t.v)}
                      className={`flex-1 rounded-xl border p-3 text-left transition ${orderType === t.v ? "border-brand-500 bg-brand-500/10" : "border-white/10 hover:border-white/30"}`}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        {t.v === "DELIVERY" ? <Truck size={15} /> : <ShoppingBag size={15} />} {t.l}
                      </span>
                      <span className="text-[11px] text-neutral-500">{t.d}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!isDineIn && orderType === "DELIVERY" && zones.length > 0 && (
              <div className="mt-4">
                <label className="label">Delivery zone</label>
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="input"
                >
                  <option value="">Standard ({money(restaurant?.deliveryFee ?? 0, currency)})</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} — {money(z.fee, currency)} · ~{z.estimatedMinutes} min
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!isDineIn && (
              <div className="mt-4">
                <label className="label">Delivery address *</label>
                <textarea
                  {...register("deliveryAddress")}
                  rows={2}
                  className="input"
                  placeholder="Street, building, area…"
                />
                {errors.deliveryAddress && (
                  <p className="mt-1 text-xs text-red-400">
                    {errors.deliveryAddress.message}
                  </p>
                )}
              </div>
            )}
            {isDineIn && <input type="hidden" {...register("deliveryAddress")} value="Dine-in" />}
            {isPickup && <input type="hidden" {...register("deliveryAddress")} value="Pickup" />}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">
                  <Phone size={12} className="inline" /> Phone number *
                </label>
                <input
                  {...register("phone")}
                  className="input"
                  placeholder="07XXXXXXXX"
                />
                {errors.phone && (
                  <p className="mt-1 text-xs text-red-400">
                    {errors.phone.message}
                  </p>
                )}
              </div>
              <div>
                <label className="label">Delivery instructions</label>
                <input
                  {...register("deliveryInstructions")}
                  className="input"
                  placeholder="e.g. Gate code 1234"
                />
              </div>
            </div>
            <div className="mt-4">
              <label className="label">Order notes</label>
              <input
                {...register("notes")}
                className="input"
                placeholder="Any special requests"
              />
            </div>
          </div>

          {/* Payment */}
          <div className="card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Wallet size={18} className="text-brand-400" /> Payment Method
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label
                className={`cursor-pointer rounded-xl border p-4 transition ${method === "MPESA" ? "border-brand-500 bg-brand-500/10" : "border-white/10 hover:border-white/30"}`}
              >
                <input
                  type="radio"
                  value="MPESA"
                  {...register("paymentMethod")}
                  className="sr-only"
                />
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Smartphone size={20} />
                  </span>
                  <div>
                    <p className="font-semibold">M-Pesa</p>
                    <p className="text-xs text-neutral-500">
                      Pay securely via STK push
                    </p>
                  </div>
                </div>
              </label>
              <label
                className={`cursor-pointer rounded-xl border p-4 transition ${method === "CASH_ON_DELIVERY" ? "border-brand-500 bg-brand-500/10" : "border-white/10 hover:border-white/30"}`}
              >
                <input
                  type="radio"
                  value="CASH_ON_DELIVERY"
                  {...register("paymentMethod")}
                  className="sr-only"
                />
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-amber-500/15 text-amber-400">
                    <Truck size={20} />
                  </span>
                  <div>
                    <p className="font-semibold">Cash on Delivery</p>
                    <p className="text-xs text-neutral-500">
                      Pay when your food arrives
                    </p>
                  </div>
                </div>
              </label>
            </div>
            <p className="mt-3 flex items-center gap-1 text-xs text-neutral-500">
              <ShieldCheck size={13} /> Payments are verified by the server.
              Your order is only marked paid once confirmed.
            </p>
          </div>
        </div>

        {/* Summary */}
        <div className="lg:sticky lg:top-24 h-fit">
          <div className="card p-5">
            <h2 className="font-semibold">Order Summary</h2>
            <div className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
              {items.map((it) => (
                <div key={it.id} className="flex items-center gap-3">
                  <FoodImage
                    src={it.product.imageUrl}
                    alt={it.product.name}
                    className="h-12 w-12 shrink-0 rounded-lg"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{it.product.name}</p>
                    <p className="text-xs text-neutral-500">× {it.quantity}</p>
                    {(it.variantName || it.selectedOptions?.length || it.selectedExtras?.length) && (
                      <p className="text-[11px] text-neutral-500">
                        {it.variantName || ""}
                        {it.selectedOptions?.length ? ` · ${it.selectedOptions.map((o) => o.name).join(", ")}` : ""}
                        {it.selectedExtras?.length ? ` · +${it.selectedExtras.map((e) => e.name).join(", ")}` : ""}
                      </p>
                    )}
                  </div>
                  <span className="text-sm">
                    {money(
                      it.lineTotal != null
                        ? Number(it.lineTotal)
                        : Number(it.product.discountedPrice ?? it.product.price) * it.quantity,
                      currency,
                    )}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Promo code"
                className="input uppercase"
              />
              <button type="button" onClick={applyCode} className="btn-dark">
                Apply
              </button>
            </div>
            <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
              {loyalty && loyalty.points >= loyalty.minRedeemPoints && (
                <div className="mb-3 rounded-xl border border-brand-500/30 bg-brand-500/10 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-xs font-semibold text-brand-300">
                      <Gem size={13} /> Redeem rewards ({loyalty.points} pts)
                    </span>
                    <span className="text-xs text-neutral-400">= {money(loyaltyValue, currency)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={loyalty.points}
                    step={loyalty.minRedeemPoints}
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(Number(e.target.value))}
                    className="mt-2 w-full accent-brand-500"
                  />
                  <div className="flex justify-between text-[11px] text-neutral-500">
                    <span>{redeemPoints > 0 ? `Using ${redeemPoints} pts` : "Slide to redeem"}</span>
                    <Link to="/account/loyalty" className="text-brand-400">Manage</Link>
                  </div>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-400">Subtotal</span>
                <span>{money(subtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Delivery fee</span>
                <span>{money(deliveryFee, currency)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount</span>
                  <span>-{money(discount, currency)}</span>
                </div>
              )}
              {loyaltyValue > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Loyalty ({redeemPoints} pts)</span>
                  <span>-{money(loyaltyValue, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold">
                <span>Total</span>
                <span className="text-brand-400">{money(total, currency)}</span>
              </div>
            </div>
            {belowMinimum && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200"
              >
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>
                  Minimum delivery order is <b>{money(minOrder, currency)}</b>. Add{" "}
                  <b>{money(shortfall, currency)}</b> more to check out, or choose{" "}
                  <b>Pickup</b> to collect at the restaurant.
                </span>
              </div>
            )}
            <button
              type="submit"
              disabled={placing || belowMinimum}
              className="btn-primary mt-5 w-full py-3 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {placing ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Placing order…
                </>
              ) : (
                <>
                  Place Order <ArrowRight size={16} />
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[11px] text-neutral-500">
              Totals are recalculated securely on the server.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}

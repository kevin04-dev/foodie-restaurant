import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Banknote,
  Smartphone,
  Lock,
  Unlock,
  Printer,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { api, money, errMsg, API_URL } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, Modal, FoodImage } from "../../components/ui";
import { PageHeader } from "../../components/Page";

// POS walk-in ordering: pick products, customise, take cash or M-Pesa payment,
// and reconcile the cashier's drawer. Prices are re-computed server-side.
export default function POS() {
  const [session, setSession] = useState(null);
  const [catalog, setCatalog] = useState({ products: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [cart, setCart] = useState([]); // { key, product, qty, variantId, extraIds, notes, removed }
  const [customizing, setCustomizing] = useState(null);
  const [payOpen, setPayOpen] = useState(false);
  const [openFloat, setOpenFloat] = useState(2000);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closingCount, setClosingCount] = useState("");
  const [receipt, setReceipt] = useState(null); // last paid order
  const [tables, setTables] = useState([]);
  const [orderType, setOrderType] = useState("DINE_IN");
  const [tableId, setTableId] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [s, c, t] = await Promise.all([
        api.get("/pos/session"),
        api.get("/pos/catalog"),
        api.get("/admin/tables").catch(() => ({ data: { tables: [] } })),
      ]);
      setSession(s.data.session);
      setCatalog(c.data);
      setTables(t.data.tables || []);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return catalog.products.filter(
      (p) =>
        (activeCat === "all" || p.categoryId === activeCat) &&
        (!q || p.name.toLowerCase().includes(q)),
    );
  }, [catalog.products, search, activeCat]);

  const subtotal = cart.reduce((s, it) => {
    const variable = it.variantId
      ? it.product.variants.find((v) => v.id === it.variantId)
      : null;
    const base = Number(
      variable
        ? Number(it.product.price) + Number(variable.extraPrice)
        : (it.product.discountedPrice ?? it.product.price),
    );
    const extras = it.extraIds.reduce(
      (x, id) =>
        x + Number(it.product.extras.find((e) => e.id === id)?.extraPrice || 0),
      0,
    );
    return s + (base + extras) * it.qty;
  }, 0);

  const addProduct = (product) => {
    // Products with customization open a modal; simple ones add directly.
    if (
      product.variants.length ||
      product.extras.length ||
      product.removableIngredients?.length
    ) {
      setCustomizing({
        product,
        qty: 1,
        variantId: product.variants[0]?.id || null,
        extraIds: [],
        notes: "",
        removed: [],
      });
    } else {
      pushLine(product, { qty: 1 });
    }
  };

  const customKey = ({ product, qty, variantId, extraIds, notes, removed }) =>
    `${product.id}|${variantId || ""}|${[...extraIds].sort().join(",")}|${[...removed].sort().join(",")}|${notes || ""}|${qty}`;

  const pushLine = (product, cfg) => {
    const line = { product, ...cfg, key: customKey({ product, ...cfg }) };
    setCart((c) => {
      const idx = c.findIndex((x) => x.key === line.key);
      if (idx >= 0) {
        const copy = [...c];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + line.qty };
        return copy;
      }
      return [...c, line];
    });
  };

  const setQty = (key, qty) =>
    setCart((c) =>
      qty <= 0
        ? c.filter((x) => x.key !== key)
        : c.map((x) => (x.key === key ? { ...x, qty } : x)),
    );

  const openSession = async () => {
    try {
      await api.post("/pos/session/open", {
        openingFloat: Number(openFloat) || 0,
      });
      toast.success("Session opened");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const closeSession = async () => {
    try {
      const { data } = await api.post(`/pos/session/${session.id}/close`, {
        closingCount: Number(closingCount),
      });
      toast.success(`Session closed. Variance ${money(data.variance)}`);
      setCloseOpen(false);
      setClosingCount("");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const placeOrder = async (paymentMethod, mpesaPhone) => {
    if (!cart.length) return toast.error("Add items first");
    setBusy(true);
    try {
      const { data } = await api.post("/pos/orders", {
        items: cart.map((it) => ({
          productId: it.product.id,
          quantity: it.qty,
          variantId: it.variantId || null,
          extraIds: it.extraIds || [],
          notes: it.notes || null,
          removedIngredients: it.removed || [],
        })),
        paymentMethod,
        orderType,
        tableId: orderType === "DINE_IN" ? tableId || null : null,
        mpesaPhone: mpesaPhone || null,
      });
      toast.success(
        paymentMethod === "MPESA"
          ? data.payment?.status === "AWAITING_CALLBACK"
            ? "STK push sent — waiting for M-Pesa"
            : "Order created (M-Pesa pending)"
          : "Paid — receipt ready",
      );
      setCart([]);
      setPayOpen(false);
      setReceipt(data.order);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const printReceipt = (order) => {
    const w = window.open(
      `${API_URL}/pos/orders/${order.id}/receipt`,
      "_blank",
    );
    if (!w) toast.error("Pop-up blocked — allow pop-ups to print receipts");
  };

  if (loading)
    return (
      <div className="flex justify-center py-24">
        <Spinner className="text-brand-500" />
      </div>
    );

  if (!session)
    return (
      <div className="space-y-5">
        <PageHeader
          title="Point of Sale"
          subtitle="Open a cashier session to start taking orders."
        />
        <div className="card mx-auto max-w-md p-6 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-500/10 text-brand-400">
            <Lock size={24} />
          </div>
          <h3 className="mt-4 text-lg font-semibold">Open your drawer</h3>
          <p className="mt-1 text-sm text-neutral-500">
            Enter your opening cash float. All cash and M-Pesa collected during
            this session is reconciled at close.
          </p>
          <label className="label mt-5 text-left">Opening float (KES)</label>
          <input
            type="number"
            value={openFloat}
            onChange={(e) => setOpenFloat(e.target.value)}
            className="input"
          />
          <button onClick={openSession} className="btn-primary mt-4 w-full">
            <Unlock size={16} /> Open session
          </button>
        </div>
      </div>
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Point of Sale"
        subtitle={`Session open since ${new Date(session.openedAt).toLocaleTimeString()} · float ${money(session.openingFloat)}`}
        actions={
          <>
            <button onClick={load} className="btn-ghost">
              <RefreshCw size={15} /> Refresh
            </button>
            <button onClick={() => setCloseOpen(true)} className="btn-ghost">
              <Lock size={15} /> Close session
            </button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Catalogue */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products"
                className="input w-full pl-9"
              />
            </div>
            <span className="self-center whitespace-nowrap text-xs text-neutral-500">
              {filtered.length} / {catalog.products.length} items
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveCat("all")}
              className={`badge ${activeCat === "all" ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300"}`}
            >
              All
            </button>
            {catalog.categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCat(c.id)}
                className={`badge ${activeCat === c.id ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filtered.map((p) => (
              <button
                key={p.id}
                onClick={() => addProduct(p)}
                className="card group overflow-hidden p-0 text-left transition hover:border-brand-500/40"
              >
                <div className="aspect-[4/3] overflow-hidden bg-ink-700">
                  <FoodImage
                    src={p.imageUrl}
                    alt={p.name}
                    className="h-full w-full"
                    imgClassName="transition group-hover:scale-105"
                  />
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-1 text-sm font-semibold">{p.name}</p>
                  <p className="mt-0.5 text-xs font-bold text-brand-400">
                    {money(p.discountedPrice ?? p.price)}
                  </p>
                  {p.isCombo && (
                    <span className="badge mt-1 inline-block bg-brand-500/15 text-[9px] text-brand-300">
                      Combo
                    </span>
                  )}
                </div>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-neutral-500">
                No products match.
              </p>
            )}
          </div>
        </div>

        {/* Cart */}
        <div className="card flex flex-col p-4">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            <ShoppingCart size={18} className="text-brand-400" />
            <h3 className="font-semibold">Current order</h3>
            <span className="badge ml-auto bg-white/10">
              {cart.reduce((s, x) => s + x.qty, 0)}
            </span>
          </div>

          <div className="mt-2 flex gap-2">
            <select
              value={orderType}
              onChange={(e) => setOrderType(e.target.value)}
              className="input flex-1 text-sm"
            >
              <option value="DINE_IN">Dine-in</option>
              <option value="PICKUP">Walk-in pickup</option>
              <option value="DELIVERY">Delivery</option>
            </select>
            {orderType === "DINE_IN" && (
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                className="input flex-1 text-sm"
              >
                <option value="">No table</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            className="mt-3 flex-1 space-y-2 overflow-y-auto"
            style={{ maxHeight: 320 }}
          >
            {cart.length === 0 && (
              <div className="py-10 text-center text-sm text-neutral-500">
                <ShoppingCart className="mx-auto mb-2 opacity-40" />
                Tap products to add
              </div>
            )}
            {cart.map((it) => {
              const variant = it.variantId
                ? it.product.variants.find((v) => v.id === it.variantId)
                : null;
              return (
                <div
                  key={it.key}
                  className="flex items-start gap-2 rounded-xl bg-white/[0.02] p-2"
                >
                  <div className="flex-1">
                    <p className="text-sm font-medium">{it.product.name}</p>
                    <p className="text-[11px] text-neutral-500">
                      {variant ? `${variant.name} · ` : ""}
                      {it.extraIds
                        .map(
                          (id) =>
                            it.product.extras.find((e) => e.id === id)?.name,
                        )
                        .filter(Boolean)
                        .join(", ")}
                      {it.removed?.length
                        ? ` · no ${it.removed.join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setQty(it.key, it.qty - 1)}
                      className="rounded-md bg-white/5 p-1 hover:bg-white/10"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-5 text-center text-sm font-semibold">
                      {it.qty}
                    </span>
                    <button
                      onClick={() => setQty(it.key, it.qty + 1)}
                      className="rounded-md bg-white/5 p-1 hover:bg-white/10"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                  <button
                    onClick={() => setQty(it.key, 0)}
                    className="rounded-md p-1 text-red-300 hover:bg-red-500/10"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-400">Subtotal</span>
              <span className="font-display text-lg font-bold text-brand-400">
                {money(subtotal)}
              </span>
            </div>
            <button
              disabled={!cart.length}
              onClick={() => setPayOpen(true)}
              className="btn-primary mt-3 w-full"
            >
              <Banknote size={16} /> Take payment
            </button>
          </div>
        </div>
      </div>

      {/* Customize modal */}
      {customizing && (
        <CustomizeModal
          cfg={customizing}
          onClose={() => setCustomizing(null)}
          onAdd={(cfg) => {
            pushLine(cfg.product, cfg);
            setCustomizing(null);
          }}
        />
      )}

      {/* Payment modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Take payment"
      >
        <p className="text-sm text-neutral-400">
          Total due:{" "}
          <span className="font-bold text-brand-400">{money(subtotal)}</span>
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            disabled={busy}
            onClick={() => placeOrder("CASH")}
            className="btn-primary flex-col gap-1 py-4"
          >
            <Banknote size={22} /> Cash
          </button>
          <MpesaButton
            disabled={busy}
            onPay={(phone) => placeOrder("MPESA", phone)}
          />
        </div>
      </Modal>

      {/* Close session modal */}
      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Close cashier session"
      >
        <p className="text-sm text-neutral-400">
          Count the cash in your drawer and enter the total. The system compares
          it with the expected cash (opening float + cash collected) and records
          any variance.
        </p>
        <label className="label mt-4">Cash counted (KES)</label>
        <input
          type="number"
          value={closingCount}
          onChange={(e) => setClosingCount(e.target.value)}
          className="input"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => setCloseOpen(false)} className="btn-ghost">
            Cancel
          </button>
          <button
            onClick={closeSession}
            disabled={closingCount === ""}
            className="btn-primary"
          >
            Close &amp; reconcile
          </button>
        </div>
      </Modal>

      {/* Receipt after payment */}
      <Modal
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title="Order complete"
      >
        {receipt && (
          <div className="text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 size={24} />
            </div>
            <p className="mt-3 font-display text-xl font-bold">
              {receipt.orderNumber}
            </p>
            <p className="text-sm text-neutral-500">
              {money(receipt.totalAmount)} · {receipt.paymentMethod}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                onClick={() => printReceipt(receipt)}
                className="btn-primary"
              >
                <Printer size={16} /> Print receipt
              </button>
              <button onClick={() => setReceipt(null)} className="btn-ghost">
                New order
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function MpesaButton({ onPay, disabled }) {
  const [phone, setPhone] = useState("");
  const [show, setShow] = useState(false);
  if (!show)
    return (
      <button
        disabled={disabled}
        onClick={() => setShow(true)}
        className="btn-ghost flex-col gap-1 py-4"
      >
        <Smartphone size={22} /> M-Pesa
      </button>
    );
  return (
    <div className="col-span-2 rounded-xl border border-white/10 p-3">
      <label className="label">Customer M-Pesa phone</label>
      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="07XXXXXXXX"
        className="input"
      />
      <div className="mt-2 flex justify-end gap-2">
        <button
          onClick={() => setShow(false)}
          className="btn-ghost px-3 py-1.5 text-xs"
        >
          Cancel
        </button>
        <button
          disabled={disabled || phone.length < 9}
          onClick={() => onPay(phone)}
          className="btn-primary px-3 py-1.5 text-xs"
        >
          Send STK push
        </button>
      </div>
    </div>
  );
}

function CustomizeModal({ cfg, onClose, onAdd }) {
  const [qty, setQty] = useState(cfg.qty);
  const [variantId, setVariantId] = useState(cfg.variantId);
  const [extraIds, setExtraIds] = useState(cfg.extraIds);
  const [removed, setRemoved] = useState(cfg.removed);
  const [notes, setNotes] = useState(cfg.notes);
  const p = cfg.product;

  const toggle = (arr, setArr, id) =>
    setArr(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const unit =
    Number(
      variantId
        ? Number(p.price) +
            Number(p.variants.find((v) => v.id === variantId)?.extraPrice || 0)
        : (p.discountedPrice ?? p.price),
    ) +
    extraIds.reduce(
      (s, id) => s + Number(p.extras.find((e) => e.id === id)?.extraPrice || 0),
      0,
    );

  const submit = () => {
    // Each configuration becomes its own line unless it matches an existing one.
    onAdd({
      product: p,
      qty,
      variantId,
      extraIds,
      removed,
      notes,
      key: `${p.id}|${variantId}|${[...extraIds].sort().join(",")}|${[...removed].sort().join(",")}|${notes}`,
    });
  };

  return (
    <Modal open onClose={onClose} title={p.name}>
      {p.variants.length > 0 && (
        <div className="mb-4">
          <label className="label">Size / variant</label>
          <div className="flex flex-wrap gap-2">
            {p.variants.map((v) => (
              <button
                key={v.id}
                onClick={() => setVariantId(v.id)}
                className={`badge ${variantId === v.id ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300"}`}
              >
                {v.name} {Number(v.extraPrice) > 0 && `+${money(v.extraPrice)}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {p.extras.length > 0 && (
        <div className="mb-4">
          <label className="label">Extras</label>
          <div className="flex flex-wrap gap-2">
            {p.extras.map((e) => (
              <button
                key={e.id}
                onClick={() => toggle(extraIds, setExtraIds, e.id)}
                className={`badge ${extraIds.includes(e.id) ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300"}`}
              >
                {e.name} +{money(e.extraPrice)}
              </button>
            ))}
          </div>
        </div>
      )}
      {p.removableIngredients?.length > 0 && (
        <div className="mb-4">
          <label className="label">Remove ingredients</label>
          <div className="flex flex-wrap gap-2">
            {p.removableIngredients.map((ing) => (
              <button
                key={ing}
                onClick={() => toggle(removed, setRemoved, ing)}
                className={`badge ${removed.includes(ing) ? "bg-red-500/20 text-red-300" : "bg-white/5 text-neutral-300"}`}
              >
                {removed.includes(ing) ? "✕ " : ""}
                {ing}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mb-4">
        <label className="label">Notes (kitchen)</label>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="input"
          placeholder="e.g. no onions, extra hot"
        />
      </div>
      <div className="flex items-center justify-between border-t border-white/10 pt-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setQty(Math.max(1, qty - 1))}
            className="rounded-lg bg-white/5 p-2"
          >
            <Minus size={14} />
          </button>
          <span className="w-6 text-center font-semibold">{qty}</span>
          <button
            onClick={() => setQty(qty + 1)}
            className="rounded-lg bg-white/5 p-2"
          >
            <Plus size={14} />
          </button>
        </div>
        <button onClick={submit} className="btn-primary">
          Add · {money(unit * qty)}
        </button>
      </div>
    </Modal>
  );
}

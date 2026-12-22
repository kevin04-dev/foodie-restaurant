import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, Trash2, ShoppingBag, X, Tag } from "lucide-react";
import { useCart } from "../store/cart";
import { useCartDrawer, toast } from "../store/ui";
import { money, errMsg } from "../services/api";
import { FoodImage } from "./ui";

export default function CartDrawer() {
  const { open, setOpen } = useCartDrawer();
  const cart = useCart((s) => s.cart);
  const { updateQty, remove, applyCoupon } = useCart();
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState(0);
  const nav = useNavigate();
  const items = cart.items || [];
  const subtotal = items.reduce(
    (s, i) => s + (i.lineTotal != null ? Number(i.lineTotal) : Number(i.product.discountedPrice ?? i.product.price) * i.quantity),
    0,
  );

  useEffect(() => {
    if (open) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const apply = async () => {
    if (!code.trim()) return;
    try {
      const res = await applyCoupon(code.trim().toUpperCase());
      setDiscount(res.discount);
      toast.success(`Coupon applied: -${money(res.discount)}`);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const change = async (id, q) => {
    try {
      await updateQty(id, q);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const del = async (id) => {
    try {
      await remove(id);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed right-0 top-0 z-[95] flex h-full w-full max-w-md flex-col border-l border-white/10 bg-ink-800 transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold">
            <ShoppingBag size={20} className="text-brand-400" /> Your Cart
          </h3>
          <button
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag size={40} className="text-neutral-600" />
              <p className="mt-3 text-neutral-400">Your cart is empty</p>
              <Link
                to="/menu"
                onClick={() => setOpen(false)}
                className="btn-primary mt-4"
              >
                Browse Menu
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3"
                >
                  <FoodImage
                    src={it.product.imageUrl}
                    alt={it.product.name}
                    className="h-16 w-16 shrink-0 rounded-lg"
                  />
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <p className="text-sm font-semibold">{it.product.name}</p>
                      <button
                        onClick={() => del(it.id)}
                        className="text-neutral-500 hover:text-red-400"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="text-xs text-neutral-500">
                      {money(it.lineTotal != null ? Number(it.lineTotal) : Number(it.product.discountedPrice ?? it.product.price) * it.quantity)}
                    </p>
                    {(it.variantName || it.selectedExtras?.length || it.selectedOptions?.length || it.removedIngredients?.length) && (
                      <p className="text-[11px] text-neutral-500">
                        {it.variantName ? it.variantName : ""}
                        {it.selectedOptions?.length ? ` · ${it.selectedOptions.map((o) => o.name).join(", ")}` : ""}
                        {it.selectedExtras?.length ? ` · +${it.selectedExtras.map((e) => e.name).join(", ")}` : ""}
                        {it.removedIngredients?.length ? ` · no ${it.removedIngredients.join(", ")}` : ""}
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        onClick={() => change(it.id, it.quantity - 1)}
                        className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 hover:bg-white/10"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-6 text-center text-sm">
                        {it.quantity}
                      </span>
                      <button
                        onClick={() => change(it.id, it.quantity + 1)}
                        className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 hover:bg-white/10"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-white/10 p-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
                />
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Promo code"
                  className="input pl-9 uppercase"
                />
              </div>
              <button onClick={apply} className="btn-dark">
                Apply
              </button>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-neutral-400">Subtotal</span>
              <span className="font-semibold">{money(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm text-emerald-400">
                <span>Discount</span>
                <span>-{money(discount)}</span>
              </div>
            )}
            <button
              onClick={() => {
                setOpen(false);
                nav("/checkout");
              }}
              className="btn-primary w-full"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </>
  );
}

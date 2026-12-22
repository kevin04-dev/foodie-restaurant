import { useState } from "react";
import { Plus, Clock, Flame, Star, Layers, Heart } from "lucide-react";
import { Rating, FoodImage } from "./ui";
import { money, errMsg } from "../services/api";
import { useCart } from "../store/cart";
import { useAuth } from "../store/auth";
import { usePersonal } from "../store/personal";
import { toast } from "../store/ui";
import { useNavigate } from "react-router-dom";

const SPICE_LABEL = { MILD: "Mild", MEDIUM: "Medium", HOT: "Hot", EXTRA_HOT: "Extra Hot" };

export default function ProductCard({ product, currency = "KES" }) {
  const [adding, setAdding] = useState(false);
  const add = useCart((s) => s.add);
  const user = useAuth((s) => s.user);
  const favorite = usePersonal((s) => s.favoriteIds.includes(product.id));
  const toggleFavorite = usePersonal((s) => s.toggleFavorite);

  const handleFav = async (e) => {
    e.stopPropagation();
    if (!user) return nav("/login", { state: { from: "/" } });
    try {
      const on = await toggleFavorite(product.id);
      toast.success(on ? "Added to favourites" : "Removed from favourites");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const nav = useNavigate();
  const price = Number(product.discountedPrice ?? product.price);
  const hasDiscount =
    product.discountedPrice != null &&
    Number(product.discountedPrice) < Number(product.price);
  const pct = hasDiscount
    ? Math.round(
        (1 - Number(product.discountedPrice) / Number(product.price)) * 100,
      )
    : 0;
  const isCombo = Boolean(product.isCombo);
  const hasOptions =
    (product.optionGroups?.length || 0) > 0 ||
    (product.variants?.length || 0) > 1 ||
    (product.extras?.length || 0) > 0;

  const handleAdd = async (e) => {
    e.stopPropagation();
    if (!user) return nav("/login", { state: { from: "/" } });
    if (user.role !== "CUSTOMER")
      return toast.error("Only customers can add items to cart");
    try {
      setAdding(true);
      await add({ productId: product.id, quantity: 1 });
      toast.success(`${product.name} added to cart`);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div
      className="card-hover group overflow-hidden cursor-pointer"
      onClick={() => nav(`/menu?product=${product.id}`)}
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <FoodImage
          src={product.imageUrl}
          alt={product.name}
          className="absolute inset-0 h-full w-full"
          imgClassName="transition-transform duration-500 group-hover:scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-transparent to-transparent" />
        {hasDiscount && (
          <span className="absolute left-3 top-3 badge bg-red-500 text-white">
            -{pct}% OFF
          </span>
        )}
        {product.isBestSeller && !hasDiscount && (
          <span className="absolute left-3 top-3 badge bg-amber-500/90 text-white">
            <Star size={11} fill="currentColor" /> Best Seller
          </span>
        )}
        {isCombo && (
          <span className="absolute right-3 top-3 badge bg-brand-500/90 text-white">
            <Layers size={11} /> Combo
          </span>
        )}
        {!product.isAvailable && (
          <div className="absolute inset-0 grid place-items-center bg-black/60 text-sm font-semibold uppercase tracking-wider text-white">
            Sold Out
          </div>
        )}
        <button
          onClick={handleFav}
          className={`absolute right-2.5 bottom-2.5 grid h-9 w-9 place-items-center rounded-full backdrop-blur transition ${favorite ? "bg-red-500 text-white" : "bg-black/40 text-white hover:bg-black/60"}`}
          aria-label={favorite ? "Remove from favourites" : "Add to favourites"}
        >
          <Heart size={16} fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-tight text-neutral-100">
            {product.name}
          </h3>
          <Rating value={product.rating || 0} />
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-neutral-500">
          {product.description}
        </p>
        <div className="mt-2 flex items-center gap-3 text-xs text-neutral-500">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} /> {product.prepTimeMinutes || 15} min
          </span>
          {product.calories && (
            <span className="inline-flex items-center gap-1">
              <Flame size={12} /> {product.calories} cal
            </span>
          )}
          {product.spiceLevel && (product.spiceLevel === "HOT" || product.spiceLevel === "EXTRA_HOT") && (
            <span className="inline-flex items-center gap-1 text-red-400">
              <Flame size={12} /> {SPICE_LABEL[product.spiceLevel]}
            </span>
          )}
          {hasOptions && (
            <span className="inline-flex items-center gap-1 text-brand-400">
              Customizable
            </span>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div>
            <span className="text-lg font-bold text-brand-400">
              {money(price, currency)}
            </span>
            {hasDiscount && (
              <span className="ml-2 text-sm text-neutral-500 line-through">
                {money(product.price, currency)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {hasOptions && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  nav(`/menu?product=${product.id}`);
                }}
                className="rounded-xl border border-brand-500/40 px-3 py-2 text-xs font-semibold text-brand-300 transition hover:bg-brand-500/10"
              >
                Customize
              </button>
            )}
            <button
              onClick={handleAdd}
              disabled={adding || !product.isAvailable}
              className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500 text-white transition hover:bg-brand-600 active:scale-95 disabled:opacity-40"
              aria-label={`Add ${product.name} to cart`}
            >
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

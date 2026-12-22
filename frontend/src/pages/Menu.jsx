import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, X, Timer, Plus, Minus, ArrowLeft, Flame, Layers, Heart } from "lucide-react";
import { api, money } from "../services/api";
import { usePublicStore, DEFAULT_SLUG } from "../services/store";
import ProductCard from "../components/ProductCard";
import { SkeletonCard, EmptyState, Rating, FoodImage } from "../components/ui";
import { useCart } from "../store/cart";
import { useAuth } from "../store/auth";
import { usePersonal } from "../store/personal";
import { toast } from "../store/ui";

const SORTS = [
  { v: "name", l: "Name A-Z" },
  { v: "popular", l: "Most Popular" },
  { v: "rating", l: "Top Rated" },
  { v: "price_asc", l: "Price: Low to High" },
  { v: "price_desc", l: "Price: High to Low" },
  { v: "newest", l: "Newest" },
];

const DIETARY = [
  { v: "VEGETARIAN", l: "Vegetarian" },
  { v: "VEGAN", l: "Vegan" },
  { v: "HALAL", l: "Halal" },
  { v: "GLUTEN_FREE", l: "Gluten Free" },
];

export default function Menu() {
  const [params, setParams] = useSearchParams();
  const { restaurant, categories } = usePublicStore();
  const [data, setData] = useState({ products: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [categoryId, setCategoryId] = useState(params.get("category") || "");
  const [search, setSearch] = useState(params.get("search") || "");
  const [sort, setSort] = useState("name");
  const [maxPrice, setMaxPrice] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [dietary, setDietary] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [page, setPage] = useState(1);
  const [meal, setMeal] = useState(params.get("meal") || "");
  const [discounted, setDiscounted] = useState(params.get("discounted") === "true");
  const productId = params.get("product");
  const closeProduct = () => { const next = new URLSearchParams(params); next.delete("product"); setParams(next); };
  const currency = restaurant?.currency || "KES";

  // Keep the filter state in sync with the URL so nav links like
  // /menu?category=Pizza or /menu?meal=lunch always land on the right slice.
  useEffect(() => {
    setCategoryId(params.get("category") || "");
    setMeal(params.get("meal") || "");
    setDiscounted(params.get("discounted") === "true");
    setSearch(params.get("search") || "");
    setPage(1);
  }, [params.toString()]);

  // "?category=Pizza" from the nav is a category NAME. Resolve it to the real id
  // as soon as categories arrive, so the filter targets the right slice.
  const byName = useMemo(() => {
    const map = {};
    for (const c of categories || []) map[c.name.toLowerCase()] = c.id;
    return map;
  }, [categories]);
  const urlCategory = params.get("category") || "";
  const resolvedCategory =
    categoryId && byName[categoryId.toLowerCase()]
      ? byName[categoryId.toLowerCase()]
      : categoryId;

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "12",
      sort,
    });
    if (resolvedCategory) qs.set("categoryId", resolvedCategory);
    if (search) qs.set("search", search);
    if (maxPrice) qs.set("maxPrice", maxPrice);
    if (minPrice) qs.set("minPrice", minPrice);
    if (dietary.length) qs.set("dietary", dietary.join(","));
    if (meal) qs.set("meal", meal);
    if (discounted) qs.set("discounted", "true");
    const bestSeller = params.get("bestSeller") === "true";
    const combo = params.get("combo") === "true";
    const collectionSlug = params.get("collection");
    if (bestSeller) qs.set("bestSeller", "true");
    if (combo) qs.set("combo", "true");
    if (collectionSlug) qs.set("collection", collectionSlug);
    api
      .get(`/public/store/${DEFAULT_SLUG}/products?${qs}`)
      .then((r) => setData(r.data))
      .finally(() => setLoading(false));
  }, [resolvedCategory, search, sort, maxPrice, minPrice, dietary, page, meal, discounted, params.toString()]);

  // Instant search suggestions (debounced, ≥2 chars).
  useEffect(() => {
    if (search.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      api
        .get(`/public/store/${DEFAULT_SLUG}/search-suggestions?q=${encodeURIComponent(search.trim())}`)
        .then((r) => setSuggestions(r.data.suggestions || []))
        .catch(() => setSuggestions([]));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const clear = () => {
    setCategoryId("");
    setSearch("");
    setSort("name");
    setMaxPrice("");
    setMinPrice("");
    setDietary([]);
    setMeal("");
    setDiscounted(false);
    setPage(1);
    setParams({});
  };

  const MEALS = [
    { v: "breakfast", l: "Breakfast" },
    { v: "lunch", l: "Lunch" },
    { v: "dinner", l: "Dinner" },
  ];
  const activeLabel = discounted
    ? "Special Offers"
    : meal
      ? `${MEALS.find((m) => m.v === meal)?.l || meal} menu`
      : categories.find((c) => c.id === resolvedCategory)?.name || "Our Menu";

  return (
    <div className="container-x py-10">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          {activeLabel}
        </h1>
        <p className="mt-1 text-neutral-500">
          Explore {data.total} dishes, freshly prepared and delivered hot.
        </p>
      </div>

      {/* Filters */}
      <div className="card sticky top-16 z-30 mb-8 p-3 sm:p-4">
        <div className="relative flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search burgers, pizza, biriyani…"
                className="input pl-10"
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="input sm:w-52"
            >
              {SORTS.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.l}
                </option>
              ))}
            </select>
            <input
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              type="number"
              placeholder="Max price"
              className="input sm:w-32"
            />
            <input
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
              }}
              type="number"
              placeholder="Min price"
              className="input sm:w-32"
            />
          </div>
          {suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-white/10 bg-ink-800 shadow-2xl">
              {suggestions.map((s) => (
                <button
                  key={`${s.type}-${s.id}`}
                  onClick={() => {
                    if (s.type === "category") {
                      setCategoryId(s.id);
                      setSearch("");
                      setParams({ category: s.id });
                    } else {
                      setParams({ product: s.id });
                    }
                    setSuggestions([]);
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-white/5"
                >
                  {s.imageUrl && (
                    <FoodImage
                      src={s.imageUrl}
                      alt={s.name}
                      className="h-8 w-8 rounded"
                      imgClassName="object-cover"
                    />
                  )}
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="text-[10px] uppercase text-neutral-500">{s.type}</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {DIETARY.map((d) => (
              <button
                key={d.v}
                onClick={() => {
                  setDietary((cur) =>
                    cur.includes(d.v) ? cur.filter((x) => x !== d.v) : [...cur, d.v],
                  );
                  setPage(1);
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${dietary.includes(d.v) ? "border-emerald-500 bg-emerald-500/15 text-emerald-300" : "border-white/10 text-neutral-400 hover:border-white/30"}`}
              >
                {d.l}
              </button>
            ))}
            <button
              onClick={() => {
                setCategoryId("");
                setMeal("");
                setDiscounted(false);
                setDietary([]);
                setPage(1);
                setParams({});
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${!categoryId && !meal && !discounted && dietary.length === 0 ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}
            >
              All
            </button>
            {MEALS.map((m) => (
              <button
                key={m.v}
                onClick={() => {
                  setMeal(m.v);
                  setCategoryId("");
                  setDiscounted(false);
                  setPage(1);
                  setParams({ meal: m.v });
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${meal === m.v ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}
              >
                {m.l}
              </button>
            ))}
            <button
              onClick={() => {
                setDiscounted(true);
                setCategoryId("");
                setMeal("");
                setPage(1);
                setParams({ discounted: "true" });
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${discounted ? "bg-red-500 text-white" : "bg-red-500/10 text-red-300 hover:bg-red-500/20"}`}
            >
              Special Offers
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setCategoryId(c.id);
                  setMeal("");
                  setDiscounted(false);
                  setPage(1);
                  setParams({ category: c.id });
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${categoryId === c.id ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}
              >
                {c.name}
              </button>
            ))}
            {(search || maxPrice || categoryId || meal || discounted) && (
              <button
                onClick={clear}
                className="ml-auto flex shrink-0 items-center gap-1 text-xs text-neutral-400 hover:text-white"
              >
                <X size={12} /> Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : data.products.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No dishes found"
          subtitle="Try a different search or category."
          action={
            <button onClick={clear} className="btn-primary">
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.products.map((p) => (
            <ProductCard key={p.id} product={p} currency={currency} />
          ))}
        </div>
      )}

      {data.pages > 1 && (
        <div className="mt-10 flex justify-center gap-2">
          {[...Array(data.pages)].map((_, i) => (
            <button
              key={i}
              onClick={() => setPage(i + 1)}
              className={`h-9 w-9 rounded-lg text-sm ${page === i + 1 ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}

      <RecentlyViewedRail currency={currency} />

      {productId && (
        <ProductModal
          id={productId}
          onClose={closeProduct}
          currency={currency}
        />
      )}
    </div>
  );
}

function RecentlyViewedRail({ currency = "KES" }) {
  const recent = usePersonal((s) => s.recent);
  if (!recent.length) return null;
  return (
    <section className="mt-10">
      <h2 className="font-display text-xl font-bold">Recently viewed</h2>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {recent.slice(0, 4).map((p) => (
          <ProductCard key={p.id} product={p} currency={currency} />
        ))}
      </div>
    </section>
  );
}



function ProductModal({ id, onClose, currency }) {
  const [product, setProduct] = useState(null);
  const [qty, setQty] = useState(1);
  const [variantId, setVariantId] = useState(null);
  const [extras, setExtras] = useState([]);
  const [optionIds, setOptionIds] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [notes, setNotes] = useState("");
  const [zoom, setZoom] = useState(false);
  const [activeImg, setActiveImg] = useState(0);
  const add = useCart((s) => s.add);
  const user = useAuth((s) => s.user);
  const favorite = usePersonal((s) => (product ? s.favoriteIds.includes(product.id) : false));
  const toggleFavorite = usePersonal((s) => s.toggleFavorite);
  const trackView = usePersonal((s) => s.trackView);
  const loadPersonal = usePersonal((s) => s.load);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get(`/public/store/${DEFAULT_SLUG}/products/${id}`)
      .then((r) => {
        setProduct(r.data.product);
        // Pre-select defaults (first variant + required SELECT group defaults).
        const p = r.data.product;
        if (p.variants?.length) setVariantId(p.variants[0].id);
        const defaults = [];
        for (const g of p.optionGroups || []) {
          if (g.type === "SELECT") {
            const chosen = g.options.find((o) => o.isDefault) || g.options[0];
            if (chosen) defaults.push(chosen.id);
          }
        }
        setOptionIds(defaults);
        trackView(p.id);
        loadPersonal();
      })
      .catch(onClose);
  }, [id]);

  if (!product) return null;
  const gallery = [product.imageUrl, ...(product.galleryImages || [])].filter(Boolean);
  const base = Number(product.discountedPrice ?? product.price);
  const variant = product.variants?.find((v) => v.id === variantId);
  const extrasTotal = (product.extras || [])
    .filter((e) => extras.includes(e.id))
    .reduce((s, e) => s + Number(e.extraPrice), 0);
  const allOptions = (product.optionGroups || []).flatMap((g) => g.options.map((o) => ({ ...o, groupType: g.type })));
  const optionsTotal = allOptions
    .filter((o) => optionIds.includes(o.id))
    .reduce((s, o) => s + Number(o.extraPrice), 0);
  const unit = base + (variant ? Number(variant.extraPrice) : 0) + extrasTotal + optionsTotal;
  const rating = product.reviews?.length
    ? product.reviews.reduce((s, r) => s + r.rating, 0) / product.reviews.length
    : 0;

  const toggleOption = (group, opt) => {
    setOptionIds((cur) => {
      if (group.type === "MULTI") {
        const picked = cur.filter((id) => group.options.some((o) => o.id === id));
        if (cur.includes(opt.id)) return cur.filter((x) => x !== opt.id);
        if (group.maxSelect && picked.length >= group.maxSelect) return cur;
        return [...cur, opt.id];
      }
      // SELECT: exactly one value in the group.
      const withoutGroup = cur.filter((id) => !group.options.some((o) => o.id === id));
      return [...withoutGroup, opt.id];
    });
  };

  // Validate required SELECT groups before adding.
  const missingRequired = (product.optionGroups || []).find((g) => {
    if (!g.required || g.type !== "SELECT") return false;
    return !g.options.some((o) => optionIds.includes(o.id));
  });

  const addToCart = async () => {
    if (!user) return (window.location.href = "/login");
    if (missingRequired) return toast.error(`Please choose ${missingRequired.name}`);
    setBusy(true);
    try {
      await add({
        productId: product.id,
        quantity: qty,
        variantId,
        extraIds: extras,
        optionIds,
        removedIngredients: removed,
        notes: notes || undefined,
      });
      toast.success(`${product.name} added to cart`);
      onClose();
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to add");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center p-0 sm:p-6">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-2xl overflow-hidden rounded-t-3xl sm:rounded-3xl border border-white/10 bg-ink-800 shadow-2xl animate-fade-up max-h-[92vh] overflow-y-auto">
        <div className="relative h-56 sm:h-64">
          <div className="h-full w-full cursor-zoom-in" onClick={() => setZoom(true)}>
            <FoodImage
              src={gallery[activeImg] || product.imageUrl}
              alt={product.name}
              className="h-full w-full"
              eager
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-ink-800 to-transparent" />
          <button
            onClick={onClose}
            className="absolute right-3 top-3 rounded-lg bg-black/50 p-2 text-white hover:bg-black/70"
          >
            <X size={18} />
          </button>
          <button
            onClick={async () => {
              if (!user) return (window.location.href = "/login");
              try {
                await toggleFavorite(product.id);
              } catch {
                /* ignore */
              }
            }}
            className={`absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full backdrop-blur ${favorite ? "bg-red-500 text-white" : "bg-black/50 text-white hover:bg-black/70"}`}
            aria-label="Toggle favourite"
          >
            <Heart size={16} fill={favorite ? "currentColor" : "none"} />
          </button>
          {gallery.length > 1 && (
            <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
              {gallery.map((g, i) => (
                <button
                  key={i}
                  onClick={() => setActiveImg(i)}
                  className={`h-1.5 rounded-full transition-all ${i === activeImg ? "w-6 bg-brand-500" : "w-2 bg-white/50"}`}
                  aria-label={`Image ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>
        {zoom && (
          <div
            className="fixed inset-0 z-[110] grid cursor-zoom-out place-items-center bg-black/90 p-8"
            onClick={() => setZoom(false)}
          >
            <img
              src={gallery[activeImg] || product.imageUrl}
              alt={product.name}
              className="max-h-full max-w-full rounded-xl object-contain"
            />
          </div>
        )}
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold">
                {product.name}
              </h2>
              <p className="mt-1 text-sm text-neutral-400">
                {product.description}
              </p>
            </div>
            <Rating value={rating} count={product.reviews?.length} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-neutral-400">
            <span className="inline-flex items-center gap-1">
              <Timer size={13} className="text-brand-400" />{" "}
              {product.prepTimeMinutes} min prep
            </span>
            {product.calories && <span>{product.calories} calories</span>}
            <span
              className={
                product.isAvailable ? "text-emerald-400" : "text-red-400"
              }
            >
              {product.isAvailable ? "Available" : "Sold out"}
            </span>
          </div>

          {/* Approved reviews for this dish. Empty here means nobody has reviewed
              it yet — we say so plainly rather than hiding the section. */}
          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Reviews{product.reviews?.length ? ` (${product.reviews.length})` : ""}
              </h3>
              <Link
                to="/reviews"
                className="text-xs font-semibold text-brand-400 hover:text-brand-300"
              >
                See all reviews
              </Link>
            </div>
            {product.reviews?.length ? (
              <ul className="max-h-48 space-y-3 overflow-y-auto pr-1">
                {product.reviews.map((r) => (
                  <li key={r.id} className="rounded-lg bg-white/[0.03] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-neutral-300">
                        {r.user?.name || "Customer"}
                      </span>
                      <span className="text-amber-400 text-xs">
                        {"★".repeat(r.rating)}
                        <span className="text-neutral-600">
                          {"★".repeat(5 - r.rating)}
                        </span>
                      </span>
                    </div>
                    {r.comment && (
                      <p className="mt-1 text-xs text-neutral-400">{r.comment}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-neutral-500">
                No reviews for this dish yet. Ordered it before? Rate it from{" "}
                <Link to="/account/orders" className="text-brand-400">
                  My Orders
                </Link>
                .
              </p>
            )}
          </div>

          {/* Detail chips: spice, portion, calories, allergens, ingredients */}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {product.spiceLevel && product.spiceLevel !== "NONE" && (
              <span className={`badge ${product.spiceLevel === "HOT" || product.spiceLevel === "EXTRA_HOT" ? "bg-red-500/15 text-red-300" : "bg-amber-500/15 text-amber-300"}`}>
                <Flame size={11} /> {String(product.spiceLevel).replace("_", " ").toLowerCase()}
              </span>
            )}
            {product.portion && (
              <span className="badge bg-white/5 text-neutral-300">Portion: {String(product.portion).toLowerCase()}</span>
            )}
            {product.calories && (
              <span className="badge bg-white/5 text-neutral-300">{product.calories} kcal</span>
            )}
            {product.allergens?.length > 0 && (
              <span className="badge bg-orange-500/15 text-orange-300">Allergens: {product.allergens.join(", ")}</span>
            )}
          </div>
          {product.ingredientsList && (
            <p className="mt-2 text-xs text-neutral-500"><b className="text-neutral-400">Ingredients:</b> {product.ingredientsList}</p>
          )}

          {/* Combo contents */}
          {product.isCombo && (product.comboItems?.length > 0 || product.comboContents?.length > 0) && (
            <div className="mt-4 rounded-xl border border-brand-500/30 bg-brand-500/10 p-3">
              <p className="flex items-center gap-1 text-xs font-semibold text-brand-300"><Layers size={13} /> What's in this combo</p>
              <ul className="mt-1.5 space-y-0.5 text-sm text-neutral-300">
                {(product.comboItems?.length ? product.comboItems.map((c) => ({ name: c.itemName, quantity: c.quantity })) : product.comboContents)
                  .map((c, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="grid h-5 min-w-5 place-items-center rounded bg-brand-500/20 text-[11px] font-bold text-brand-300">{c.quantity || 1}</span>
                      {c.name}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Grouped customization options (crust, sauce, ice, sugar...) */}
          {(product.optionGroups || []).map((g) => (
            <div className="mt-4" key={g.id}>
              <p className="label flex items-center justify-between">
                <span>{g.name} {g.required && <span className="text-red-400">*</span>}</span>
                <span className="text-[10px] normal-case text-neutral-500">{g.type === "MULTI" ? (g.maxSelect ? `Choose up to ${g.maxSelect}` : "Optional") : "Choose one"}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {g.options.map((o) => {
                  const on = optionIds.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => toggleOption(g, o)}
                      className={`rounded-xl border px-3 py-2 text-sm ${on ? "border-brand-500 bg-brand-500/10 text-brand-300" : "border-white/10 text-neutral-300 hover:border-white/30"}`}
                    >
                      {o.name}{" "}
                      {Number(o.extraPrice) > 0 && (
                        <span className="text-xs text-neutral-500">+{money(o.extraPrice, currency)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {product.variants?.length > 0 && (
            <div className="mt-5">
              <p className="label">Choose size</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVariantId(v.id)}
                    className={`rounded-xl border px-3 py-2 text-sm ${variantId === v.id ? "border-brand-500 bg-brand-500/10 text-brand-300" : "border-white/10 text-neutral-300 hover:border-white/30"}`}
                  >
                    {v.name}{" "}
                    {Number(v.extraPrice) > 0 && (
                      <span className="text-xs text-neutral-500">
                        +{money(v.extraPrice, currency)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.extras?.length > 0 && (
            <div className="mt-4">
              <p className="label">Add extras</p>
              <div className="flex flex-wrap gap-2">
                {product.extras.map((e) => (
                  <button
                    key={e.id}
                    onClick={() =>
                      setExtras((x) =>
                        x.includes(e.id)
                          ? x.filter((i) => i !== e.id)
                          : [...x, e.id],
                      )
                    }
                    className={`rounded-xl border px-3 py-2 text-sm ${extras.includes(e.id) ? "border-brand-500 bg-brand-500/10 text-brand-300" : "border-white/10 text-neutral-300 hover:border-white/30"}`}
                  >
                    {e.name}{" "}
                    <span className="text-xs text-neutral-500">
                      +{money(e.extraPrice, currency)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.removableIngredients?.length > 0 && (
            <div className="mt-4">
              <p className="label">Remove ingredients</p>
              <div className="flex flex-wrap gap-2">
                {product.removableIngredients.map((ing) => {
                  const on = removed.includes(ing);
                  return (
                    <button
                      key={ing}
                      type="button"
                      onClick={() =>
                        setRemoved((r) => (on ? r.filter((x) => x !== ing) : [...r, ing]))
                      }
                      className={`badge ${on ? "bg-red-500/20 text-red-300" : "bg-white/5 text-neutral-300"}`}
                    >
                      {on ? "✕ " : ""}{ing}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4">
            <p className="label">Special instructions</p>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="input"
              placeholder="e.g. no onions, extra spicy…"
            />
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/10 pt-5">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-ink-700 p-1">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10"
              >
                <Minus size={15} />
              </button>
              <span className="w-8 text-center font-semibold">{qty}</span>
              <button
                onClick={() => setQty((q) => q + 1)}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10"
              >
                <Plus size={15} />
              </button>
            </div>
            <button
              onClick={addToCart}
              disabled={busy || !product.isAvailable}
              className="btn-primary flex-1 justify-center py-3"
            >
              Add to cart · {money(unit * qty, currency)}
            </button>
          </div>
          <button
            onClick={onClose}
            className="mt-3 flex w-full items-center justify-center gap-1 text-xs text-neutral-500 hover:text-white"
          >
            <ArrowLeft size={12} /> Back to menu
          </button>
        </div>
      </div>
    </div>
  );
}

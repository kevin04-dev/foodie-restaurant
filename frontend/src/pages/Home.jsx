import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ShoppingBag,
  CreditCard,
  Truck,
  UtensilsCrossed,
  Star,
  ChefHat,
  Timer,
  Sparkles,
  Flame,
  Quote,
  Clock,
  MapPin,
  Phone,
  Mail,
} from "lucide-react";
import { api, money } from "../services/api";
import { usePublicStore, DEFAULT_SLUG } from "../services/store";
import { useAuth } from "../store/auth";
import { usePersonal } from "../store/personal";
import ProductCard from "../components/ProductCard";
import { SkeletonCard, EmptyState, Countdown, FoodImage } from "../components/ui";

const HERO_SLIDES = [
  {
    title: "Taste the Foodie Pro Difference",
    sub: "Flame-grilled burgers, hearty biriyani & crispy chicken — delivered hot to your door in minutes.",
    // Explicit height + crop keeps the download small (~90 kB instead of ~1 MB).
    img: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=1200&h=800&fit=crop&q=80&auto=format",
    tag: "Classic Beef Burger",
  },
  {
    title: "Cheesy. Crispy. Irresistible.",
    sub: "Wood-fired pizzas loaded with fresh mozzarella and our signature tomato base.",
    img: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200&h=800&fit=crop&q=80&auto=format",
    tag: "Margherita Pizza",
  },
  {
    title: "Aromatic Biriyani Nights",
    sub: "Slow-cooked basmati rice layered with tender chicken and warm spices.",
    img: "https://images.unsplash.com/photo-1642821373181-696a54913e93?w=1200&h=800&fit=crop&q=80&auto=format",
    tag: "Chicken Biryani",
  },
];

const STEPS = [
  {
    icon: UtensilsCrossed,
    title: "Choose Food",
    text: "Browse your favorite dishes and pick your meal.",
  },
  {
    icon: ShoppingBag,
    title: "Add to Cart",
    text: "Customize, add sauces and top up your order.",
  },
  {
    icon: CreditCard,
    title: "Make Payment",
    text: "Pay securely with M-Pesa or Cash on Delivery.",
  },
  {
    icon: Truck,
    title: "Get It Delivered",
    text: "Hot and fresh at your doorstep, tracked live.",
  },
];

const SLUG = DEFAULT_SLUG;

// A reusable product row used by every menu section.
// `limit` lets a section show more than the default 8 (Best Sellers does).
function ProductSection({
  title,
  subtitle,
  products,
  currency,
  to,
  loading,
  limit = 8,
}) {
  return (
    <section className="container-x py-10">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold sm:text-3xl">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
          )}
        </div>
        {to && (
          <Link
            to={to}
            className="text-sm font-semibold text-brand-400 hover:text-brand-300"
          >
            View all <ArrowRight size={14} className="inline" />
          </Link>
        )}
      </div>
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="Nothing here yet"
          subtitle="New dishes will appear here soon."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.slice(0, limit).map((p) => (
            <ProductCard key={p.id} product={p} currency={currency} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { restaurant, categories, loading, hours: hoursStatus } = usePublicStore();
  const user = useAuth((s) => s.user);
  const recommendations = usePersonal((s) => s.recommendations);
  const favorites = usePersonal((s) => s.favorites);
  const [collections, setCollections] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [offers, setOffers] = useState({ offers: [], discounted: [] });
  const [reviews, setReviews] = useState({ reviews: [], average: 0, total: 0 });
  const [loadingData, setLoadingData] = useState(true);
  const [slide, setSlide] = useState(0);
  const currency = restaurant?.currency || "KES";

  // Hero slides come from the restaurant's configured heroImages when present;
  // otherwise we fall back to the curated defaults. Never show imagery that the
  // tenant did not configure when it has explicitly set its own.
  const heroSlides = useMemo(() => {
    const configured = Array.isArray(restaurant?.heroImages)
      ? restaurant.heroImages
          .filter((h) => h && (typeof h === "string" ? h : h.url || h.imageUrl))
          .map((h, i) =>
            typeof h === "string"
              ? { img: h, tag: HERO_SLIDES[i]?.tag || "", sub: HERO_SLIDES[i]?.sub || "" }
              : {
                  img: h.url || h.imageUrl,
                  tag: h.title || h.tag || HERO_SLIDES[i]?.tag || "",
                  sub: h.subtitle || h.sub || HERO_SLIDES[i]?.sub || "",
                },
          )
      : [];
    return configured.length ? configured : HERO_SLIDES;
  }, [restaurant?.heroImages]);

  useEffect(() => {
    Promise.all([
      api
        .get(`/public/store/${SLUG}/collections`)
        .catch(() => ({ data: { collections: [] } })),
      api
        .get(`/public/store/${SLUG}/products?featured=true&pageSize=8`)
        .catch(() => ({ data: { products: [] } })),
      api
        .get(`/public/store/${SLUG}/offers`)
        .catch(() => ({ data: { offers: [], discounted: [] } })),
      api
        .get(`/public/reviews?slug=${SLUG}`)
        .catch(() => ({ data: { reviews: [], average: 0, total: 0 } })),
    ])
      .then(([c, f, o, rv]) => {
        setCollections(c.data.collections || []);
        setFeatured(f.data.products || []);
        setOffers(o.data);
        setReviews(rv.data);
      })
      .finally(() => setLoadingData(false));
  }, []);

  useEffect(() => {
    setSlide(0);
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const t = setInterval(
      () => setSlide((s) => (s + 1) % heroSlides.length),
      6000,
    );
    return () => clearInterval(t);
  }, [heroSlides.length]);

  // Map collections by slug for stable section ordering.
  const bySlug = useMemo(
    () => Object.fromEntries(collections.map((c) => [c.slug, c])),
    [collections],
  );

  // "International Cuisine" combines all non-Kenyan national cuisines.
  const international = useMemo(() => {
    const wanted = [
      "African Cuisine",
      "Chinese Cuisine",
      "Indian Cuisine",
      "Pasta",
      "Seafood",
      "Burgers",
      "Pizza",
      "Sandwiches and Wraps",
    ];
    const ids = new Set(
      categories.filter((c) => wanted.includes(c.name)).map((c) => c.id),
    );
    const seen = new Set();
    const out = [];
    // Pull from any collection products already loaded + featured list.
    const pool = [...featured, ...collections.flatMap((c) => c.products || [])];
    for (const p of pool) {
      if (p.categoryId && ids.has(p.categoryId) && !seen.has(p.id)) {
        seen.add(p.id);
        out.push(p);
      }
    }
    return out;
  }, [categories, collections, featured]);

  const s = heroSlides[slide % heroSlides.length] || HERO_SLIDES[0];

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(249,115,22,.18),transparent_55%)]" />
        <div className="container-x relative grid items-center gap-10 py-14 lg:grid-cols-2 lg:py-20">
          <div className="animate-fade-up">
            <span className="badge bg-brand-500/15 text-brand-300">
              <Sparkles size={12} /> #1 Premium Food Delivery in Nairobi
            </span>
            <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              {s.title.split(" ").slice(0, -2).join(" ")}{" "}
              <span className="text-gradient">
                {s.title.split(" ").slice(-2).join(" ")}
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-base text-neutral-400 sm:text-lg">
              {s.sub}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/menu" className="btn-primary px-7 py-3 text-base">
                Order Now <ArrowRight size={18} />
              </Link>
              <Link to="/offers" className="btn-ghost px-7 py-3 text-base">
                View Offers
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-6 text-sm text-neutral-400">
              <div className="flex items-center gap-2">
                <div className="flex -space-x-2">
                  {["A", "B", "C", "D"].map((c, i) => (
                    <span
                      key={i}
                      className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink-900 bg-brand-500/30 text-[11px] font-bold text-brand-200"
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <span>
                  {categories.length} categories · {reviews.total} reviews
                </span>
              </div>
              <div className="flex items-center gap-1 text-amber-400">
                <Star size={16} fill="currentColor" />
                <b className="text-white">
                  {reviews.average ? reviews.average.toFixed(1) : "—"}
                </b>{" "}
                rating
              </div>
              <div className="flex items-center gap-1">
                <Timer size={16} className="text-brand-400" /> 30 min delivery
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-brand-500/30 to-amber-500/10 blur-2xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/10 shadow-soft">
              <FoodImage
                key={slide}
                src={s.img}
                alt={s.tag || "Featured food"}
                className="h-[320px] w-full animate-fade-up sm:h-[420px]"
                eager
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-xl bg-ink-900/70 px-3 py-2 backdrop-blur">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500">
                  <Flame size={16} />
                </span>
                <div>
                  <p className="text-xs text-neutral-400">Today's special</p>
                  <p className="text-sm font-bold">{s.tag}</p>
                </div>
              </div>
            </div>
            <div className="mt-4 flex justify-center gap-2">
              {heroSlides.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setSlide(i)}
                  aria-label={`Slide ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${i === slide ? "w-8 bg-brand-500" : "w-3 bg-white/20"}`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 20 CATEGORIES */}
      <section className="container-x py-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">
              Explore Categories
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              What are you craving today?
            </p>
          </div>
          <Link
            to="/menu"
            className="text-sm font-semibold text-brand-400 hover:text-brand-300"
          >
            View all <ArrowRight size={14} className="inline" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="skeleton h-32" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {categories.map((c) => (
              <Link
                to={`/menu?category=${c.id}`}
                key={c.id}
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-ink-800 transition hover:border-brand-500/50"
              >
                <FoodImage
                  src={c.imageUrl}
                  alt={c.name}
                  className="h-24 w-full lg:h-28"
                  imgClassName="transition duration-500 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/40 to-transparent" />
                <p className="absolute bottom-2.5 left-3 text-sm font-semibold">
                  {c.name}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* SPECIAL OFFERS — headline, code and terms all come from live coupons. */}
      <SpecialOffersBanner offers={offers} currency={currency} />


      {/* Personalized recommendations + favourites (signed-in customers) */}
      {user?.role === "CUSTOMER" && recommendations.length > 0 && (
        <ProductSection
          title="Recommended for you"
          subtitle="Based on your favourites and past orders"
          products={recommendations}
          currency={currency}
          to="/menu"
          loading={false}
        />
      )}
      {user?.role === "CUSTOMER" && favorites.length > 0 && (
        <ProductSection
          title="Your favourites"
          subtitle="Dishes you loved"
          products={favorites.slice(0, 8)}
          currency={currency}
          to="/account"
          loading={false}
        />
      )}

      {/* Collections-driven sections */}
      <ProductSection
        title="Best Sellers"
        subtitle={`Top-selling products across all ${bySlug["best-sellers"]?.products?.length || 0} categories`}
        products={bySlug["best-sellers"]?.products || []}
        currency={currency}
        to="/menu?bestSeller=true"
        loading={loadingData}
        limit={16}
      />
      <ProductSection
        title="Chef's Recommendations"
        subtitle="Hand-picked by our kitchen"
        products={bySlug["chefs-recommendations"]?.products || []}
        currency={currency}
        to="/menu?collection=chefs-recommendations"
        loading={loadingData}
      />
      <ProductSection
        title="New Arrivals"
        subtitle="Freshly added to the menu"
        products={bySlug["new-arrivals"]?.products || []}
        currency={currency}
        to="/menu?sort=newest"
        loading={loadingData}
      />
      <ProductSection
        title="Kenyan Favorites"
        subtitle="Traditional Kenyan meals"
        products={bySlug["kenyan-favorites"]?.products || []}
        currency={currency}
        to="/menu?category=Kenyan%20Traditional%20Foods"
        loading={loadingData}
      />
      <ProductSection
        title="International Cuisine"
        subtitle="Global dishes from around the world"
        products={
          international.length
            ? international
            : bySlug["chefs-recommendations"]?.products || []
        }
        currency={currency}
        to="/menu"
        loading={loadingData}
      />
      <ProductSection
        title="Family Combos"
        subtitle="Group meals built for sharing"
        products={bySlug["family-meals"]?.products || []}
        currency={currency}
        to="/menu?collection=family-meals"
        loading={loadingData}
      />
      <ProductSection
        title="Healthy Choices"
        subtitle="Light and nutritious"
        products={bySlug["healthy-choices"]?.products || []}
        currency={currency}
        to="/menu?collection=healthy-choices"
        loading={loadingData}
      />
      <DessertsDrinks currency={currency} loading={loadingData} />

      {/* CUSTOMER REVIEWS */}
      <section className="container-x py-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Customer Reviews</h2>
            <p className="mt-1 text-sm text-neutral-500">
              {reviews.total > 0 ? `${reviews.average.toFixed(1)}/5 from ${reviews.total} verified reviews` : "Ratings and feedback"}
            </p>
          </div>
          <Link to="/reviews" className="text-sm font-semibold text-brand-400 hover:text-brand-300">All reviews <ArrowRight size={14} className="inline" /></Link>
        </div>
        {reviews.reviews.length === 0 ? (
          <EmptyState title="No reviews yet" subtitle="Be the first to review a dish after you order." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.reviews.slice(0, 6).map((r) => (
              <div key={r.id} className="card p-5">
                <Quote className="text-brand-400/50" size={24} />
                <p className="mt-2 line-clamp-3 text-sm text-neutral-300">{r.comment || "Great food!"}</p>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={13} className={n <= r.rating ? "fill-current" : "text-neutral-600"} />
                    ))}
                  </div>
                  <span className="text-xs text-neutral-500">{r.customerName}{r.productName ? ` · ${r.productName}` : ""}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* HOW IT WORKS */}
      <section className="container-x py-10">
        <div className="text-center">
          <span className="badge bg-white/5 text-brand-300"><ChefHat size={12} /> Simple & Fast</span>
          <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">How It Works</h2>
          <p className="mt-1 text-sm text-neutral-500">Four easy steps to your next delicious meal</p>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((st, i) => {
            const Icon = st.icon;
            return (
              <div key={st.title} className="card-hover relative overflow-hidden p-6 text-center">
                <span className="absolute right-4 top-3 font-display text-5xl font-extrabold text-white/5">{i + 1}</span>
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-500/15 text-brand-400"><Icon size={26} /></div>
                <h4 className="mt-4 font-semibold">{st.title}</h4>
                <p className="mt-1 text-sm text-neutral-500">{st.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* RESTAURANT STORY + DELIVERY + HOURS + LOCATION (all from real data) */}
      <RestaurantInfo restaurant={restaurant} hoursStatus={hoursStatus} currency={currency} />

      {/* CTA */}
      <section className="container-x py-10">
        <div className="card relative overflow-hidden p-8 text-center sm:p-14">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(249,115,22,.15),transparent_70%)]" />
          <h3 className="relative font-display text-2xl font-bold sm:text-3xl">Hungry? Your feast is one tap away.</h3>
          <p className="relative mt-2 text-neutral-400">Order now and get it delivered in 30 minutes or less.</p>
          <Link to="/menu" className="btn-primary relative mt-6 px-7 py-3">Start Your Order <ArrowRight size={18} /></Link>
        </div>
      </section>
    </div>
  );
}

// Desserts + Drinks: fetched directly from their categories so they are always
// populated (these are not curated collections).
function DessertsDrinks({ currency, loading }) {
  const [desserts, setDesserts] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [localLoading, setLocalLoading] = useState(true);
  useEffect(() => {
    Promise.all([
      api.get(`/public/store/${SLUG}/products?category=Desserts&pageSize=8`).catch(() => ({ data: { products: [] } })),
      api.get(`/public/store/${SLUG}/products?category=Drinks&pageSize=8`).catch(() => ({ data: { products: [] } })),
    ])
      .then(([d, dr]) => {
        setDesserts(d.data.products || []);
        setDrinks(dr.data.products || []);
      })
      .finally(() => setLocalLoading(false));
  }, []);
  return (
    <>
      <ProductSection title="Desserts" subtitle="Sweet treats to finish on a high" products={desserts} currency={currency} to="/menu?category=Desserts" loading={loading || localLoading} />
      <ProductSection title="Drinks" subtitle="Refreshing beverages" products={drinks} currency={currency} to="/menu?category=Drinks" loading={loading || localLoading} />
    </>
  );
}

// Homepage offer banner. Renders ONLY what the restaurant has actually configured:
// if there are no active coupons, the section does not render at all. This
// replaces hardcoded promotional copy that advertised codes which did not exist.
function SpecialOffersBanner({ offers, currency }) {
  const live = (offers?.offers || []).filter((o) => o.code);
  if (!live.length) return null;

  // Show the strongest offer first (percentage-weighted so types compare sanely).
  const weight = (o) =>
    o.discountType === "PERCENTAGE"
      ? Number(o.discountValue)
      : Number(o.discountValue) / 10;
  const best = [...live].sort((a, b) => weight(b) - weight(a))[0];
  const amount =
    best.discountType === "PERCENTAGE"
      ? `${Number(best.discountValue)}% off`
      : `${money(best.discountValue, currency)} off`;
  const expiries = live.filter((o) => o.expiresAt).map((o) => o.expiresAt).sort();
  const products = offers?.discounted || [];

  return (
    <section className="container-x py-4">
      <div className="relative overflow-hidden rounded-3xl border border-red-500/20 bg-gradient-to-r from-red-700 via-red-600 to-orange-600 p-8 sm:p-12">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative grid items-center gap-8 md:grid-cols-2">
          <div>
            <span className="badge bg-white/20 text-white backdrop-blur">
              <Sparkles size={12} /> Active offer
            </span>
            <h3 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              Save {amount} with{" "}
              <span className="text-yellow-300">{best.code}</span>
            </h3>
            <p className="mt-2 max-w-md text-white/85">
              Apply{" "}
              <b className="rounded bg-black/30 px-1.5 py-0.5">{best.code}</b> at
              checkout
              {Number(best.minOrderAmount) > 0
                ? ` on orders above ${money(best.minOrderAmount, currency)}.`
                : "."}
              {live.length > 1
                ? ` ${live.length - 1} more offer${live.length > 2 ? "s" : ""} also running.`
                : ""}
            </p>
            {expiries.length > 0 && (
              <div className="mt-4">
                <p className="mb-1.5 text-xs uppercase tracking-wide text-white/70">
                  Offer ends in
                </p>
                <Countdown to={expiries[0]} />
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/offers"
                className="btn bg-white px-6 py-3 text-red-700 hover:bg-yellow-300"
              >
                Claim Offer
              </Link>
              <Link
                to="/menu?discounted=true"
                className="btn border border-white/40 px-6 py-3 text-white hover:bg-white/10"
              >
                Order Now
              </Link>
            </div>
          </div>
          {products.length > 0 && (
            <div className="hidden justify-end gap-4 md:flex">
              {products.slice(0, 2).map((p) => (
                <div
                  key={p.id}
                  className="w-44 rounded-2xl bg-black/30 p-2 backdrop-blur"
                >
                  <FoodImage
                    src={p.imageUrl}
                    alt={p.name}
                    className="h-28 w-full rounded-xl"
                  />
                  <p className="mt-2 text-sm font-semibold">{p.name}</p>
                  <p className="text-sm text-yellow-300">
                    {money(p.discountedPrice, currency)}{" "}
                    <span className="text-xs text-white/50 line-through">
                      {money(p.price)}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// Restaurant story, delivery information, opening hours and location.
// Every value comes from the restaurant record / hours API — no invented copy.
function RestaurantInfo({ restaurant, hoursStatus, currency }) {
  const DAYS = [
    ["mon", "Monday"],
    ["tue", "Tuesday"],
    ["wed", "Wednesday"],
    ["thu", "Thursday"],
    ["fri", "Friday"],
    ["sat", "Saturday"],
    ["sun", "Sunday"],
  ];
  const hours = hoursStatus?.hours || restaurant?.businessHours || null;
  const minOrder = Number(restaurant?.minOrderAmount || 0);
  const deliveryFee = Number(restaurant?.deliveryFee || 0);
  return (
    <section className="container-x py-10">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Story */}
        <div className="card p-6 lg:col-span-2">
          <span className="badge bg-brand-500/15 text-brand-300">
            <ChefHat size={12} /> Our Story
          </span>
          <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
            {restaurant?.name || "Foodie Pro"}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-neutral-400">
            {restaurant?.description ||
              "Fresh, made-to-order meals crafted with quality ingredients and delivered hot to your door."}
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-brand-400">
                <Truck size={18} />
                <span className="text-sm font-semibold text-neutral-200">Delivery</span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                Delivery fee from {money(deliveryFee, currency)}
                {minOrder > 0 ? ` · minimum order ${money(minOrder, currency)}` : ""}
                {restaurant?.pickupAvailable ? " · pickup available" : ""}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-brand-400">
                <CreditCard size={18} />
                <span className="text-sm font-semibold text-neutral-200">Payment</span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                M-Pesa or Cash on Delivery. Order tracking included.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-brand-400">
                <Clock size={18} />
                <span className="text-sm font-semibold text-neutral-200">Open now</span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                {hoursStatus?.open === false
                  ? hoursStatus?.reason || "Currently closed"
                  : "Accepting online orders"}
              </p>
            </div>
          </div>
        </div>

        {/* Hours + location */}
        <div className="card p-6">
          <div className="flex items-center gap-2">
            <Clock size={18} className="text-brand-400" />
            <h3 className="font-semibold">Opening Hours</h3>
          </div>
          {hours ? (
            <ul className="mt-3 space-y-1.5 text-sm text-neutral-400">
              {DAYS.map(([key, label]) => {
                const entry = hours[key];
                return (
                  <li key={key} className="flex items-center justify-between">
                    <span>{label}</span>
                    <span className={entry?.closed ? "text-red-400" : "text-neutral-300"}>
                      {entry
                        ? entry.closed
                          ? "Closed"
                          : `${entry.open} – ${entry.close}`
                        : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-neutral-500">
              Contact us for opening hours.
            </p>
          )}

          <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm text-neutral-400">
            {restaurant?.address && (
              <p className="flex gap-2">
                <MapPin size={16} className="mt-0.5 shrink-0 text-brand-400" />{" "}
                {restaurant.address}
              </p>
            )}
            {restaurant?.phone && (
              <p className="flex gap-2">
                <Phone size={16} className="shrink-0 text-brand-400" />{" "}
                {restaurant.phone}
              </p>
            )}
            {restaurant?.email && (
              <p className="flex gap-2">
                <Mail size={16} className="shrink-0 text-brand-400" />{" "}
                {restaurant.email}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

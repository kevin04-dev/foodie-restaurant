import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Sparkles,
  Copy,
  ChefHat,
  Truck,
  Leaf,
  Mail,
  Phone,
  MapPin,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { api, money, errMsg } from "../services/api";
import { usePublicStore, DEFAULT_SLUG } from "../services/store";
import ProductCard from "../components/ProductCard";
import { toast } from "../store/ui";
import { EmptyState } from "../components/ui";

const OFFER_FILTERS = [
  { v: "", l: "All Offers" },
  { v: "percentage", l: "Today's Special" },
  { v: "fixed", l: "Discount Deals" },
  { v: "combo", l: "Combo Meals" },
  { v: "limited", l: "Limited-Time Offers" },
  { v: "seasonal", l: "Seasonal Promotions" },
];

export function Offers() {
  const { restaurant, categories } = usePublicStore();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState({ offers: [], discounted: [], buckets: null });
  const [loading, setLoading] = useState(true);
  const currency = restaurant?.currency || "KES";
  const filter = params.get("filter") || "";

  useEffect(() => {
    setLoading(true);
    api
      .get(`/public/store/${DEFAULT_SLUG}/offers`)
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Filter client-side from the real coupon buckets the API returns.
  const offers = useMemo(() => {
    const b = data.buckets || {};
    if (!filter) return data.offers || [];
    if (filter === "percentage") return b.percentage || [];
    if (filter === "fixed") return b.fixed || [];
    if (filter === "combo") return b.combo || [];
    if (filter === "limited") return b.limitedTime || [];
    if (filter === "seasonal") return b.combo || [];
    return data.offers || [];
  }, [data, filter]);

  const copy = (code) => {
    navigator.clipboard?.writeText(code);
    toast.success(`Copied ${code}`);
  };

  const discounted = data.discounted || [];

  return (
    <div className="container-x py-10">
      <div className="text-center">
        <span className="badge bg-brand-500/15 text-brand-300">
          <Sparkles size={12} /> Deals
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
          Offers & Promotions
        </h1>
        <p className="mt-1 text-neutral-500">
          Save big on your favourite meals — every coupon below is live.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {OFFER_FILTERS.map((f) => (
          <button
            key={f.v}
            onClick={() => setParams(f.v ? { filter: f.v } : {})}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              filter === f.v
                ? "bg-brand-500 text-white"
                : "bg-white/5 text-neutral-300 hover:bg-white/10"
            }`}
          >
            {f.l}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {!loading && offers.length === 0 && (
          <div className="col-span-full">
            <EmptyState
              icon={Sparkles}
              title="No active offers"
              subtitle="Check back soon for new deals."
            />
          </div>
        )}
        {offers.map((o) => (
          <div key={o.code} className="card relative overflow-hidden p-6">
            <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-brand-500/10 blur-2xl" />
            <span className="badge bg-red-500/15 text-red-300">
              {o.discountType === "PERCENTAGE"
                ? `${Number(o.discountValue)}% OFF`
                : `${money(o.discountValue, currency)} OFF`}
            </span>
            <h3 className="mt-3 font-display text-2xl font-bold">{o.code}</h3>
            <p className="mt-1 text-sm text-neutral-400">
              Minimum order {money(o.minOrderAmount, currency)}
            </p>
            {o.expiresAt && (
              <p className="text-xs text-neutral-500">
                Expires {new Date(o.expiresAt).toLocaleDateString()}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button onClick={() => copy(o.code)} className="btn-ghost flex-1">
                <Copy size={14} /> Copy code
              </button>
              <Link to="/menu" className="btn-primary flex-1 justify-center">
                Order now
              </Link>
            </div>
          </div>
        ))}
      </div>

      {discounted.length > 0 && (
        <>
          <h2 className="mt-12 font-display text-2xl font-bold">
            Discounted Dishes
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Real reduced prices already applied at checkout.
          </p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {discounted.map((p) => (
              <ProductCard key={p.id} product={p} currency={currency} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function About() {
  const { restaurant } = usePublicStore();
  return (
    <div className="container-x py-10">
      <section id="story" className="grid items-center gap-10 scroll-mt-24 lg:grid-cols-2">
        <div>
          <span className="badge bg-brand-500/15 text-brand-300">
            Our Story
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
            Crafted with passion, served with love.
          </h1>
          <p className="mt-4 text-neutral-400">
            Foodie Pro started with one goal — bring restaurant-quality food to
            your doorstep without compromise. Every dish is prepared fresh with
            locally sourced ingredients, by chefs who care.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4">
            {[
              ["12k+", "Happy Customers"],
              ["40+", "Signature Dishes"],
              ["30min", "Avg Delivery"],
            ].map(([n, l]) => (
              <div key={l} className="card p-4 text-center">
                <p className="font-display text-2xl font-extrabold text-brand-400">
                  {n}
                </p>
                <p className="text-xs text-neutral-500">{l}</p>
              </div>
            ))}
          </div>
        </div>
        <img
          src="https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=1000&q=85"
          alt="Chef"
          className="h-80 w-full rounded-3xl border border-white/10 object-cover"
        />
      </section>

      <section id="mission" className="mt-16 scroll-mt-24">
        <div className="card border-brand-500/25 bg-gradient-to-br from-brand-500/10 to-transparent p-8">
          <span className="badge bg-brand-500/15 text-brand-300">Our Mission</span>
          <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
            Great food, delivered honestly.
          </h2>
          <p className="mt-3 max-w-3xl text-neutral-400">
            We exist to make excellent food convenient without cutting corners —
            transparent pricing, fresh ingredients, and a delivery promise we
            actually keep.
          </p>
        </div>
      </section>

      <section id="why" className="mt-16 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Why Choose Us</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [ChefHat, "Expert Chefs", "Trained in world-class kitchens."],
            [Leaf, "Fresh Ingredients", "Locally sourced, daily."],
            [Truck, "Reliable Delivery", "Tracked from kitchen to door."],
            [ShieldCheck, "Secure Payments", "M-Pesa and cash on delivery."],
          ].map(([Icon, t, d]) => (
            <div key={t} className="card p-6">
              <Icon className="text-brand-400" size={28} />
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-neutral-500">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="quality" className="mt-16 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Our Food Quality</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["Daily sourcing", "Produce is bought fresh every morning from trusted local suppliers."],
            ["Made to order", "Nothing is pre-cooked and held — dishes are prepared when you order."],
            ["Allergen aware", "Special instructions are passed straight to the kitchen with every order."],
          ].map(([t, d]) => (
            <div key={t} className="card p-6">
              <h3 className="font-semibold text-brand-400">{t}</h3>
              <p className="mt-2 text-sm text-neutral-400">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="team" className="mt-16 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Our Team</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            ["Kitchen team", "Our chefs prepare every dish fresh, to order."],
            ["Delivery riders", "Live-tracked couriers who get your food there hot."],
            ["Support crew", "Real people answering your questions and issues."],
          ].map(([t, d]) => (
            <div key={t} className="card p-6">
              <Users className="text-brand-400" size={24} />
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-neutral-500">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16 rounded-3xl border border-white/10 bg-ink-800/60 p-8 text-center">
        <h2 className="font-display text-2xl font-bold">Ready to eat?</h2>
        <p className="mt-2 text-neutral-400">
          {restaurant?.description ||
            "Browse the menu and have your favourites delivered hot."}
        </p>
        <Link to="/menu" className="btn-primary mt-5 inline-flex">
          Browse the menu
        </Link>
      </section>
    </div>
  );
}

export function Contact() {
  const { restaurant } = usePublicStore();
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [sending, setSending] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await api.post("/public/contact", { ...form, source: "contact" });
      toast.success("Thanks! Your message has been sent.");
      setForm({ name: "", email: "", subject: "", message: "" });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="container-x py-10">
      <section id="contact" className="scroll-mt-24">
        <h1 className="font-display text-3xl font-bold">Contact Us</h1>
        <p className="mt-1 text-neutral-500">
          Questions about an order, delivery or the menu? We're here to help.
        </p>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <section id="location" className="scroll-mt-24 space-y-4">
            <h2 className="font-display text-lg font-semibold text-brand-400">
              Location & Directions
            </h2>
            {[
              [MapPin, restaurant?.address || "Nairobi, Kenya", "Our kitchen & pickup point"],
              [Phone, restaurant?.phone || "+254 700 000 000", "Call us during opening hours"],
              [Mail, restaurant?.email || "hello@foodiepro.example", "Email for non-urgent requests"],
            ].map(([Icon, t, d]) => (
              <div key={t} className="card flex items-center gap-3 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-500/15 text-brand-400">
                  <Icon size={18} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm text-neutral-200">{t}</p>
                  <p className="text-xs text-neutral-500">{d}</p>
                </div>
              </div>
            ))}
            {restaurant?.address && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(restaurant.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost w-full justify-center"
              >
                <MapPin size={14} /> Open in Google Maps
              </a>
            )}
          </section>

          <section id="support" className="card scroll-mt-24 p-5">
            <h2 className="font-display text-lg font-semibold text-brand-400">
              Customer Support
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-neutral-400">
              <li>
                <Link to="/account/orders" className="hover:text-brand-300">
                  Track & manage your orders
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-brand-300">
                  Track an order by number
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-brand-300">
                  Frequently asked questions
                </Link>
              </li>
              <li>
                <Link to="/reviews" className="hover:text-brand-300">
                  Feedback & reviews
                </Link>
              </li>
            </ul>
          </section>
        </div>

        <section id="form" className="scroll-mt-24">
          <form onSubmit={send} className="card space-y-3 p-5">
            <h2 className="font-display text-lg font-semibold">Get in Touch</h2>
            <div>
              <label className="label">Name</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                minLength={2}
                required
              />
            </div>
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="label">Subject (optional)</label>
              <input
                className="input"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="e.g. Missing item in order"
              />
            </div>
            <div>
              <label className="label">Message</label>
              <textarea
                rows={4}
                className="input"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                minLength={5}
                required
              />
            </div>
            <button type="submit" disabled={sending} className="btn-primary w-full">
              <Send size={15} /> {sending ? "Sending…" : "Send message"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export function Legal({ type }) {
  const content =
    type === "terms"
      ? [
          [
            "1. Orders",
            "All orders are subject to availability. Prices are as displayed at checkout and confirmed server-side.",
          ],
          [
            "2. Payments",
            "We accept M-Pesa and Cash on Delivery. Orders are only marked paid after verified payment confirmation.",
          ],
          [
            "3. Delivery",
            "Estimated delivery times are indicative. Delivery fees are computed per restaurant settings.",
          ],
          [
            "4. Cancellations",
            "Orders may be cancelled before preparation begins. Paid cancellations are refunded.",
          ],
          [
            "5. Liability",
            "Our liability is limited to the value of your order.",
          ],
        ]
      : [
          [
            "1. Data We Collect",
            "Name, email, phone, delivery addresses, order history and payment references.",
          ],
          [
            "2. How We Use Data",
            "To fulfil orders, provide support, and improve our service.",
          ],
          [
            "3. Payments",
            "We never store card data or M-Pesa PINs. Payment references are stored for reconciliation.",
          ],
          [
            "4. Security",
            "Passwords are hashed with bcrypt. Communication uses encrypted channels in production.",
          ],
          [
            "5. Your Rights",
            "You may request access, correction or deletion of your personal data.",
          ],
        ];
  return (
    <div className="container-x py-10 max-w-3xl">
      <h1 className="font-display text-3xl font-bold">
        {type === "terms" ? "Terms & Conditions" : "Privacy Policy"}
      </h1>
      <div className="mt-6 space-y-6">
        {content.map(([h, p]) => (
          <div key={h}>
            <h2 className="font-semibold text-brand-400">{h}</h2>
            <p className="mt-1 text-sm text-neutral-400">{p}</p>
          </div>
        ))}
      </div>
      <Link to="/" className="btn-ghost mt-8">
        Back to home
      </Link>
    </div>
  );
}

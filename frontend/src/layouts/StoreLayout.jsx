import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  Search,
  ShoppingCart,
  User,
  Menu as MenuIcon,
  X,
  LogOut,
  ChevronDown,
  MapPin,
  Phone,
  Mail,
  Instagram,
  Facebook,
  Twitter,
  MessageCircle,
} from "lucide-react";
import { useAuth } from "../store/auth";
import { useCart } from "../store/cart";
import { useCartDrawer } from "../store/ui";
import { usePublicStore } from "../services/store";
import { api } from "../services/api";
import CartDrawer from "../components/CartDrawer";
import { Toaster } from "../components/ui";
import ThemeToggle from "../components/ThemeToggle";
import NavDropdown from "../components/NavDropdown";
import { NAV_MENUS, isNavActive } from "../components/navMenus";
import ErrorBoundary from "../components/ErrorBoundary";
import Seo from "../components/Seo";

function MobileNavSection({ menu, onNavigate, isOpen, onToggle }) {
  const location = useLocation();
  const active = isNavActive(menu, location.pathname);

  // Collapse when the route changes so the panel never stays open after a tap.
  useEffect(() => {
    if (isOpen) onToggle(null);
  }, [location.pathname, location.search]);

  return (
    <div className="border-b border-white/5 last:border-0">
      <button
        type="button"
        onClick={() => onToggle(isOpen ? null : menu.label)}
        aria-expanded={isOpen}
        className="flex w-full items-center rounded-lg px-3 py-3 text-left text-sm font-medium transition active:bg-white/5 min-h-[48px]"
      >
        <span className={isOpen || active ? "text-brand-400" : "text-neutral-200"}>
          {menu.label}
        </span>
      </button>
      <div
        className={`grid transition-all duration-300 ease-out ${
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="pb-2">
            {menu.groups.map((group, gi) => (
              <div key={group.title || gi}>
                {group.title && (
                  <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    {group.title}
                  </p>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to + item.label}
                      to={item.to}
                      onClick={onNavigate}
                      className="flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm text-neutral-300 transition hover:bg-white/5 hover:text-white min-h-[44px]"
                    >
                      {Icon && <Icon size={16} className="shrink-0 text-brand-400" />}
                      <span className="min-w-0 flex-1">{item.label}</span>
                      {item.badge && (
                        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-red-300">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Logo({ name = "Foodie Pro" }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-amber-500 text-lg font-extrabold text-white shadow-soft">
        F
      </span>
      <span className="font-display text-xl font-extrabold tracking-tight">
        {name}
      </span>
    </Link>
  );
}

const NAV = NAV_MENUS;

export default function StoreLayout() {
  const { user, logout } = useAuth();
  const cartCount = useCart((s) =>
    s.cart.items.reduce((a, i) => a + i.quantity, 0),
  );
  const setOpen = useCartDrawer((s) => s.setOpen);
  const { restaurant, hours: hoursStatus } = usePublicStore();
  const storeClosed = hoursStatus ? !hoursStatus.open : false;
  const [mobile, setMobile] = useState(false);
  // The banner must only advertise a coupon that really exists. Read the live
  // offer list instead of hardcoding a code that may not be valid at checkout.
  const [activeCoupon, setActiveCoupon] = useState(null);
  const currency = restaurant?.currency || "KES";
  useEffect(() => {
    const slug = restaurant?.slug;
    if (!slug) return;
    let alive = true;
    api
      .get(`/public/store/${slug}/offers`)
      .then(({ data }) => {
        if (!alive) return;
        const live = (data.offers || []).filter((o) => o.code);
        live.sort(
          (a, b) =>
            Number(b.discountType === "PERCENTAGE" ? b.discountValue : b.discountValue / 10) -
            Number(a.discountType === "PERCENTAGE" ? a.discountValue : a.discountValue / 10),
        );
        setActiveCoupon(live[0]?.code || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [restaurant?.slug]);
  const [openMobile, setOpenMobile] = useState(null);
  const [openNav, setOpenNav] = useState(null);
  const navCloseTimer = useRef(null);
  // One shared close timer: hovering away starts it, hovering any item cancels
  // it. A per-item timer could fire after a sibling opened and close it again.
  const openNavMenu = (label) => {
    if (navCloseTimer.current) {
      clearTimeout(navCloseTimer.current);
      navCloseTimer.current = null;
    }
    setOpenNav(label);
  };
  const closeNavMenu = () => {
    if (navCloseTimer.current) clearTimeout(navCloseTimer.current);
    navCloseTimer.current = setTimeout(() => setOpenNav(null), 160);
  };
  const cancelNavClose = () => {
    if (navCloseTimer.current) {
      clearTimeout(navCloseTimer.current);
      navCloseTimer.current = null;
    }
  };
  useEffect(() => () => cancelNavClose(), []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const location = useLocation();
  const brand = restaurant?.name || "Foodie Pro";

  const submitSearch = (e) => {
    e.preventDefault();
    nav(`/menu?search=${encodeURIComponent(q)}`);
    setSearchOpen(false);
  };

  return (
    <div className="min-h-screen bg-ink-900">
      <Seo />
      {/* Announcement / open-closed bar */}
      <div className="border-b border-white/5 bg-gradient-to-r from-brand-600/20 via-ink-900 to-ink-900 text-center text-xs text-neutral-300">
        <div className="container-x flex items-center justify-center gap-2 py-2">
          {storeClosed ? (
            <>
              <span className="badge bg-red-500/20 text-red-300">CLOSED</span>
              {hoursStatus?.reason || "Online ordering is currently unavailable."}
              {hoursStatus?.nextOpen && (
                <span className="text-neutral-400">
                  · Opens {hoursStatus.nextOpen.day} {hoursStatus.nextOpen.open}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="badge bg-emerald-500/20 text-emerald-300">OPEN</span>
              {storeClosed ? null : (
                <>
                  Ordering is available
                  {Number(restaurant?.minOrderAmount) > 0 &&
                    ` · Minimum delivery order ${currency} ${Number(
                      restaurant.minOrderAmount,
                    ).toLocaleString()}`}
                  {activeCoupon ? (
                    <>
                      {" · "}Use code{" "}
                      <b className="text-brand-300">{activeCoupon}</b>
                    </>
                  ) : null}
                </>
              )}
            </>
          )}
        </div>
      </div>

      <header className="sticky top-0 z-50 border-b border-white/10 bg-ink-900/80 backdrop-blur-xl">
        <div className="container-x flex h-16 items-center justify-between gap-4">
          <Logo name={brand} />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavDropdown
                key={n.label}
                label={n.label}
                groups={n.groups}
                active={isNavActive(n, location.pathname)}
                openLabel={openNav}
                onOpenLabel={openNavMenu}
                onCloseRequest={closeNavMenu}
                onHoverOpen={cancelNavClose}
              />
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <ThemeToggle className="hidden sm:inline-flex" />
            <div className="hidden items-center md:flex">
              {searchOpen ? (
                <form
                  onSubmit={submitSearch}
                  className="flex items-center gap-1"
                >
                  <input
                    autoFocus
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search dishes…"
                    className="input w-56 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    className="rounded-lg p-2 text-neutral-400 hover:text-white"
                  >
                    <X size={18} />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => setSearchOpen(true)}
                  className="rounded-lg p-2.5 text-neutral-300 hover:bg-white/5 hover:text-white"
                  aria-label="Search"
                >
                  <Search size={20} />
                </button>
              )}
            </div>

            <button
              onClick={() => setOpen(true)}
              className="relative rounded-lg p-2.5 text-neutral-300 hover:bg-white/5 hover:text-white"
              aria-label="Cart"
            >
              <ShoppingCart size={20} />
              {cartCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>

            {user ? (
              <div className="relative group">
                <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-neutral-200 hover:bg-white/5">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-500/20 text-brand-300">
                    <User size={16} />
                  </span>
                  <span className="hidden max-w-[90px] truncate sm:block">
                    {user.name.split(" ")[0]}
                  </span>
                  <ChevronDown size={14} className="hidden sm:block" />
                </button>
                <div className="invisible absolute right-0 mt-1 w-48 rounded-xl border border-white/10 bg-ink-800 p-1 opacity-0 shadow-2xl transition group-hover:visible group-hover:opacity-100">
                  <Link
                    to="/account"
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                  >
                    My Profile
                  </Link>
                  <Link
                    to="/account/orders"
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                  >
                    My Orders
                  </Link>
                  <Link
                    to="/account/loyalty"
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                  >
                    Loyalty &amp; Rewards
                  </Link>
                  {["RESTAURANT_OWNER", "RESTAURANT_ADMIN", "CASHIER"].includes(
                    user.role,
                  ) && (
                    <Link
                      to="/admin"
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                    >
                      Admin Dashboard
                    </Link>
                  )}
                  {user.role === "KITCHEN_STAFF" && (
                    <Link
                      to="/kitchen"
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                    >
                      Kitchen Display
                    </Link>
                  )}
                  {user.role === "DELIVERY_STAFF" && (
                    <Link
                      to="/delivery"
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                    >
                      My Deliveries
                    </Link>
                  )}
                  {user.role === "PLATFORM_SUPER_ADMIN" && (
                    <Link
                      to="/platform"
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                    >
                      Platform Admin
                    </Link>
                  )}
                  <button
                    onClick={async () => {
                      await logout();
                      nav("/");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-300 hover:bg-red-500/10"
                  >
                    <LogOut size={14} /> Logout
                  </button>
                </div>
              </div>
            ) : (
              <Link to="/login" className="btn-primary hidden sm:inline-flex">
                Sign in
              </Link>
            )}

            <button
              onClick={() => setMobile((v) => !v)}
              className="rounded-lg p-2.5 text-neutral-300 hover:bg-white/5 lg:hidden"
              aria-label="Menu"
            >
              {mobile ? <X size={20} /> : <MenuIcon size={20} />}
            </button>
          </div>
        </div>

        {mobile && (
          <div className="border-t border-white/10 bg-ink-900 px-4 py-3 lg:hidden">
            <form onSubmit={submitSearch} className="mb-3 flex gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search dishes…"
                className="input"
              />
              <button className="btn-primary">
                <Search size={16} />
              </button>
            </form>
            <div className="flex flex-col">
              {NAV.map((n) => (
                <MobileNavSection
                  key={n.label}
                  menu={n}
                  isOpen={openMobile === n.label}
                  onToggle={setOpenMobile}
                  onNavigate={() => setMobile(false)}
                />
              ))}
              {!user && (
                <Link
                  to="/login"
                  onClick={() => setMobile(false)}
                  className="btn-primary mt-3"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        <ErrorBoundary resetKey={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="mt-20 border-t border-white/10 bg-ink-800/60">
        <div className="container-x grid gap-10 py-14 md:grid-cols-4">
          <div>
            <Logo name={brand} />
            <p className="mt-4 text-sm text-neutral-400">
              {restaurant?.description ||
                "Premium restaurant online ordering. Fresh food, delivered fast."}
            </p>
            <div className="mt-5 flex gap-3">
              {[
                [Instagram, restaurant?.socialLinks?.instagram, "Instagram"],
                [Facebook, restaurant?.socialLinks?.facebook, "Facebook"],
                [Twitter, restaurant?.socialLinks?.twitter, "Twitter"],
              ]
                .filter(([, href]) => Boolean(href))
                .map(([Icon, href, label]) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                    className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-neutral-300 hover:bg-brand-500 hover:text-white"
                  >
                    <Icon size={16} />
                  </a>
                ))}
            </div>
          </div>
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">
              Quick Links
            </h4>
            <ul className="mt-4 space-y-2 text-sm text-neutral-400">
              {NAV.map((n) => (
                <li key={n.to}>
                  <Link to={n.to} className="hover:text-brand-400">
                    {n.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/track" className="hover:text-brand-400">
                  Track Order
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">
              Customer Support
            </h4>
            <ul className="mt-4 space-y-2 text-sm text-neutral-400">
              <li>
                <Link to="/terms" className="hover:text-brand-400">
                  Terms & Conditions
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-brand-400">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-brand-400">
                  Help Center
                </Link>
              </li>
              <li>
                <Link to="/account/orders" className="hover:text-brand-400">
                  My Orders
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">
              Contact
            </h4>
            <ul className="mt-4 space-y-3 text-sm text-neutral-400">
              {restaurant?.address && (
                <li className="flex gap-2">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-brand-400" />{" "}
                  {restaurant.address}
                </li>
              )}
              {restaurant?.phone && (
                <li className="flex gap-2">
                  <Phone size={16} className="shrink-0 text-brand-400" />{" "}
                  {restaurant.phone}
                </li>
              )}
              {restaurant?.email && (
                <li className="flex gap-2">
                  <Mail size={16} className="shrink-0 text-brand-400" />{" "}
                  {restaurant.email}
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/5">
          <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-xs text-neutral-500 sm:flex-row">
            <p>
              © {new Date().getFullYear()} {brand}. All rights reserved.
            </p>
            <p>
              Powered by Foodie Pro Platform · Currency:{" "}
              {restaurant?.currency || "KES"}
            </p>
          </div>
        </div>
      </footer>

      <CartDrawer />
      <Toaster />

      {/* Floating action buttons: WhatsApp contact (real restaurant number) and
          a mobile cart shortcut. Hidden on the dine-in table page implicitly by
          being part of StoreLayout (TableOrder uses its own layout). */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col gap-3 print:hidden">
        {cartCount > 0 && (
          <button
            onClick={() => setOpen(true)}
            className="relative grid place-items-center rounded-full bg-brand-500 p-4 text-white shadow-soft transition hover:bg-brand-600 sm:hidden"
            aria-label="Open cart"
          >
            <ShoppingCart size={22} />
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[10px] font-bold text-brand-600">
              {cartCount}
            </span>
          </button>
        )}
        {restaurant?.phone && (
          <a
            href={`https://wa.me/${String(restaurant.phone).replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${restaurant.name}, I'd like to place an order.`)}`}
            target="_blank"
            rel="noreferrer"
            className="grid place-items-center rounded-full bg-emerald-500 p-4 text-white shadow-soft transition hover:bg-emerald-600"
            aria-label="Chat on WhatsApp"
            title="Chat with us on WhatsApp"
          >
            <MessageCircle size={22} />
          </a>
        )}
      </div>
    </div>
  );
}

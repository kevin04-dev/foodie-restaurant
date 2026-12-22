import { useState } from "react";
import { NavLink, Outlet, useNavigate, Link } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingBag,
  UtensilsCrossed,
  Tags,
  Users,
  Boxes,
  Percent,
  CreditCard,
  ReceiptText,
  ChefHat,
  Truck,
  Star,
  BarChart3,
  UserCog,
  Settings,
  LogOut,
  Menu as MenuIcon,
  X,
  ArrowUpRight,
  Home,
  MonitorSmartphone,
  Gem,
  QrCode,
  Building2,
  IdCard,
  BadgeCheck,
  Sparkles,
  MessageCircle,
  Layers,
} from "lucide-react";
import { useAuth } from "../store/auth";
import { Toaster } from "../components/ui";
import ThemeToggle from "../components/ThemeToggle";

// `manage: true` marks sections whose mutations are OWNER/ADMIN-only on the
// backend. Cashiers can still read them, but the sidebar hides them to avoid
// sending staff to screens where every action would be rejected (403). The
// backend remains the security boundary — this is convenience only.
const NAV = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { to: "/admin/pos", label: "Point of Sale", icon: MonitorSmartphone },
  { to: "/admin/products", label: "Products", icon: UtensilsCrossed, manage: true },
  { to: "/admin/categories", label: "Categories", icon: Tags, manage: true },
  { to: "/admin/collections", label: "Collections", icon: Layers, manage: true },
  { to: "/admin/inventory", label: "Inventory", icon: Boxes, manage: true },
  { to: "/admin/tables", label: "QR Tables", icon: QrCode },
  { to: "/admin/customers", label: "Customers", icon: Users },
  { to: "/admin/loyalty", label: "Loyalty", icon: Gem },
  { to: "/admin/promotions", label: "Promotions", icon: Percent, manage: true },
  { to: "/admin/payments", label: "Payments", icon: CreditCard },
  { to: "/admin/reports", label: "Reports", icon: BarChart3 },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/assistant", label: "AI Assistant", icon: Sparkles },
  { group: "Management" },
  { to: "/admin/branches", label: "Branches", icon: Building2, manage: true },
  { to: "/admin/employees", label: "Employees", icon: IdCard, manage: true },
  { to: "/admin/reviews", label: "Reviews", icon: Star, manage: true },
  { to: "/admin/whatsapp", label: "WhatsApp", icon: MessageCircle, manage: true },
  { to: "/admin/subscription", label: "Subscription", icon: BadgeCheck, manage: true },
  { to: "/admin/settings", label: "Settings", icon: Settings, manage: true },
];
const MANAGE_ROLES = ["RESTAURANT_OWNER", "RESTAURANT_ADMIN"];

const EXTERNAL = [
  { to: "/kitchen", label: "Kitchen Display", icon: ChefHat },
  { to: "/delivery", label: "Delivery", icon: Truck },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const canManage = MANAGE_ROLES.includes(user?.role);
  const navItems = NAV.filter((n) => !n.manage || canManage);
  const linkCls = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? "bg-brand-500/15 text-brand-300" : "text-neutral-400 hover:bg-white/5 hover:text-white"}`;

  return (
    <div className="min-h-screen bg-ink-900">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-white/10 bg-ink-800 transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link to="/admin" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-amber-500 font-extrabold text-white">
              F
            </span>
            <div>
              <p className="text-sm font-bold leading-none">Foodie Pro</p>
              <p className="text-[10px] text-neutral-500">Admin Console</p>
            </div>
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="lg:hidden text-neutral-400"
          >
            <X size={18} />
          </button>
        </div>
        <nav className="flex h-[calc(100%-4rem)] flex-col gap-1 overflow-y-auto p-3">
          {navItems.map((n, i) =>
            n.group ? (
              <p key={`g-${i}`} className="mt-2 px-3 pb-1 pt-2 text-[10px] uppercase tracking-wider text-neutral-600">
                {n.group}
              </p>
            ) : (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                onClick={() => setOpen(false)}
                className={linkCls}
              >
                <n.icon size={18} /> {n.label}
              </NavLink>
            ),
          )}
          <div className="my-2 border-t border-white/10" />
          <p className="px-3 pb-1 text-[10px] uppercase tracking-wider text-neutral-600">
            Operations
          </p>
          {EXTERNAL.map((n) => (
            <NavLink key={n.to} to={n.to} className={linkCls}>
              <n.icon size={18} /> {n.label}{" "}
              <ArrowUpRight size={12} className="ml-auto" />
            </NavLink>
          ))}
          <div className="mt-auto pt-3">
            <button
              onClick={async () => {
                await logout();
                nav("/login");
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-red-300 hover:bg-red-500/10"
            >
              <LogOut size={18} /> Sign out
            </button>
          </div>
        </nav>
      </aside>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-ink-900/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setOpen(true)}
              className="rounded-lg p-2 text-neutral-400 hover:bg-white/5 lg:hidden"
            >
              <MenuIcon size={20} />
            </button>
            <h1 className="text-sm font-semibold text-neutral-300">
              Restaurant Administration
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-neutral-300 hover:bg-white/5 sm:flex"
            >
              <Home size={13} /> Storefront
            </Link>
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-500/20 text-xs font-bold text-brand-300">
                {user?.name?.[0]}
              </span>
              <div className="hidden sm:block">
                <p className="text-xs font-semibold leading-none">
                  {user?.name}
                </p>
                <p className="text-[10px] text-neutral-500">
                  {user?.role?.replaceAll("_", " ")}
                </p>
              </div>
            </div>
          </div>
        </header>
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  );
}

import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  QrCode,
  Utensils,
  AlertTriangle,
  Search,
  Plus,
  Minus,
} from "lucide-react";
import { api, errMsg, money } from "../services/api";
import { toast } from "../store/ui";
import { Spinner, FoodImage } from "../components/ui";
import { useAuth } from "../store/auth";
import { useCart } from "../store/cart";

// Landing page a guest reaches after scanning a table's QR code.
// Validates the token, shows the storefront, and routes ordering to the menu
// with the table bound to the cart so checkout creates a dine-in order.
export default function TableOrder() {
  const { slug, token } = useParams();
  const nav = useNavigate();
  const user = useAuth((s) => s.user);
  const loadCart = useCart((s) => s.load);
  const [table, setTable] = useState(null);
  const [restaurant, setRestaurant] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/public/tables/${token}`);
        setTable(data.table);
        setRestaurant(data.restaurant);
        const { data: menu } = await api.get(
          `/public/store/${slug}/products?pageSize=60`,
        );
        setProducts(menu.products);
        // Persist the table binding so it survives navigation/login.
        localStorage.setItem(
          "fp_table",
          JSON.stringify({
            token,
            label: data.table.label,
            restaurantId: data.restaurant.id,
          }),
        );
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [token, slug]);

  const add = async (product) => {
    if (!user) {
      toast.info("Sign in to add items");
      return nav("/login", { state: { from: `/t/${slug}/${token}` } });
    }
    if (user.role !== "CUSTOMER")
      return toast.error("Only customers can order");
    try {
      await api.post("/cart/items", {
        productId: product.id,
        quantity: 1,
        tableToken: token,
      });
      await loadCart();
      toast.success(`${product.name} added`);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (loading)
    return (
      <div className="container-x flex justify-center py-20">
        <Spinner className="text-brand-500" />
      </div>
    );
  if (error)
    return (
      <div className="container-x py-16 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-500/10 text-red-300">
          <AlertTriangle size={26} />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold">
          Table not available
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{error}</p>
        <Link to="/menu" className="btn-primary mt-6">
          Browse the full menu
        </Link>
      </div>
    );

  const filtered = products.filter(
    (p) => !search || p.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="container-x py-8">
      <div className="rounded-3xl bg-gradient-to-br from-brand-500 to-amber-500 p-6 text-white shadow-soft">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/20">
            <QrCode size={24} />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
              Welcome to {restaurant.name}
            </p>
            <h1 className="font-display text-2xl font-extrabold">
              You're at Table {table.label}
            </h1>
          </div>
        </div>
        <p className="mt-3 text-sm opacity-90">
          Order right from your phone. Your order will be sent straight to the
          kitchen.
        </p>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search the menu"
            className="input pl-9"
          />
        </div>
        <Link to="/checkout" className="btn-primary whitespace-nowrap">
          <Utensils size={15} /> Checkout
        </Link>
      </div>

      {!user && (
        <div className="mt-4 flex items-center justify-between rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-3 text-sm">
          <span>Sign in to place your order at this table.</span>
          <Link
            to="/login"
            state={{ from: `/t/${slug}/${token}` }}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            Sign in
          </Link>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {filtered.map((p) => (
          <div key={p.id} className="card overflow-hidden">
            <div className="aspect-[4/3] bg-ink-700">
              <FoodImage
                src={p.imageUrl}
                alt={p.name}
                className="h-full w-full"
              />
            </div>
            <div className="p-3">
              <p className="line-clamp-1 text-sm font-semibold">{p.name}</p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-sm font-bold text-brand-400">
                  {money(p.discountedPrice ?? p.price, restaurant.currency)}
                </span>
                <button
                  onClick={() => add(p)}
                  className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-white hover:bg-brand-600"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-neutral-500">
            No dishes match.
          </p>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-neutral-500">
        Your order is linked to Table {table.label}. Need full customisation?{" "}
        <Link to="/menu" className="text-brand-400">
          Open the menu
        </Link>
        .
      </p>
    </div>
  );
}

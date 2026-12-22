import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { User, MapPin, Package, Star, Plus, Trash2, Save, Heart, RotateCcw } from "lucide-react";
import { api, errMsg } from "../services/api";
import { useAuth } from "../store/auth";
import { usePersonal } from "../store/personal";
import { toast } from "../store/ui";
import { EmptyState, Modal } from "../components/ui";
import ProductCard from "../components/ProductCard";
import { usePublicStore } from "../services/store";

export default function Account() {
  const { user } = useAuth();
  const { restaurant } = usePublicStore();
  const favorites = usePersonal((s) => s.favorites);
  const loadPersonal = usePersonal((s) => s.load);
  useEffect(() => {
    loadPersonal();
  }, []);
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
  });
  const [addresses, setAddresses] = useState([]);
  const [newAddr, setNewAddr] = useState({
    label: "Home",
    line1: "",
    city: "",
    isDefault: false,
  });
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    api
      .get("/auth/addresses")
      .then((r) => setAddresses(r.data.addresses))
      .catch(() => {});
    api
      .get("/reviews/mine")
      .then((r) => setReviews(r.data.reviews))
      .catch(() => {});
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.patch("/auth/me", form);
      toast.success("Profile updated");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const addAddr = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post("/auth/addresses", newAddr);
      setAddresses((a) => [...a, data.address]);
      setNewAddr({ label: "Home", line1: "", city: "", isDefault: false });
      toast.success("Address added");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const delAddr = async (id) => {
    try {
      await api.delete(`/auth/addresses/${id}`);
      setAddresses((a) => a.filter((x) => x.id !== id));
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div className="container-x py-10">
      <h1 className="font-display text-3xl font-bold">My Account</h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <form onSubmit={saveProfile} className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <User size={18} className="text-brand-400" /> Profile
          </h3>
          <div className="mt-4 space-y-3">
            <div>
              <label className="label">Full name</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input"
              />
            </div>
            <div>
              <label className="label">Email</label>
              <input
                value={user?.email}
                disabled
                className="input opacity-60"
              />
            </div>
            <div>
              <label className="label">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="input"
              />
            </div>
            <button className="btn-primary w-full">
              <Save size={15} /> Save changes
            </button>
          </div>
          <Link
            to="/account/orders"
            className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-white/10 py-2.5 text-sm text-neutral-300 hover:bg-white/5"
          >
            <Package size={15} /> My orders
          </Link>
        </form>

        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <MapPin size={18} className="text-brand-400" /> Delivery Addresses
          </h3>
          <div className="mt-4 space-y-2">
            {addresses.length === 0 && (
              <p className="text-sm text-neutral-500">No saved addresses.</p>
            )}
            {addresses.map((a) => (
              <div
                key={a.id}
                className="flex items-start justify-between rounded-xl border border-white/10 p-3"
              >
                <div>
                  <p className="text-xs uppercase text-neutral-500">
                    {a.label}
                    {a.isDefault && " · Default"}
                  </p>
                  <p className="text-sm">
                    {a.line1}, {a.city}
                  </p>
                </div>
                <button
                  onClick={() => delAddr(a.id)}
                  className="text-neutral-500 hover:text-red-400"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <form
            onSubmit={addAddr}
            className="mt-4 space-y-2 border-t border-white/10 pt-4"
          >
            <input
              value={newAddr.label}
              onChange={(e) =>
                setNewAddr({ ...newAddr, label: e.target.value })
              }
              placeholder="Label"
              className="input"
            />
            <input
              value={newAddr.line1}
              onChange={(e) =>
                setNewAddr({ ...newAddr, line1: e.target.value })
              }
              placeholder="Street, building"
              className="input"
              required
            />
            <input
              value={newAddr.city}
              onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
              placeholder="City"
              className="input"
              required
            />
            <button className="btn-dark w-full">
              <Plus size={14} /> Add address
            </button>
          </form>
        </div>

        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <Star size={18} className="text-brand-400" /> My Reviews
          </h3>
          <div className="mt-4 space-y-2">
            {reviews.length === 0 ? (
              <EmptyState
                title="No reviews yet"
                subtitle="Review dishes after you receive them."
              />
            ) : (
              reviews.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-white/10 p-3"
                >
                  <p className="text-sm font-medium">{r.product?.name}</p>
                  <p className="text-amber-400">{"★".repeat(r.rating)}</p>
                  {r.comment && (
                    <p className="text-xs text-neutral-400">{r.comment}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Favourites grid */}
      <div className="mt-10">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Heart size={18} className="text-red-400" /> Favourite dishes
        </h2>
        {favorites.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-500">
            Tap the heart on any dish to save it here.
          </p>
        ) : (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {favorites.slice(0, 8).map((p) => (
              <ProductCard key={p.id} product={p} currency={restaurant?.currency || "KES"} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Search,
  Plus,
  Trash2,
  Save,
  Boxes,
  AlertTriangle,
  Check,
  X,
  Download,
} from "lucide-react";
import { api, errMsg, money, API_URL } from "../../services/api";
import { Spinner, EmptyState, Modal } from "../../components/ui";
import { toast } from "../../store/ui";

export function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      api
        .get(`/admin/customers${search ? `?search=${search}` : ""}`)
        .then((r) => setCustomers(r.data.customers))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Customers</h2>
          <p className="text-sm text-neutral-500">
            All registered customers and their spending.
          </p>
        </div>
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers"
            className="input w-56 pl-9"
          />
        </div>
      </div>
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Orders</th>
                <th>Total Spent</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="font-medium">{c.user?.name}</td>
                  <td className="text-neutral-400">{c.user?.email}</td>
                  <td className="text-neutral-400">{c.user?.phone || "—"}</td>
                  <td>{c.orderCount}</td>
                  <td className="font-semibold text-brand-400">
                    {money(c.totalSpent)}
                  </td>
                  <td className="text-neutral-500">
                    {new Date(c.user?.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function Promotions() {
  const [coupons, setCoupons] = useState([]);
  const [editing, setEditing] = useState(null);
  const { register, handleSubmit, reset } = useForm();
  const load = () =>
    api.get("/admin/coupons").then((r) => setCoupons(r.data.coupons));
  useEffect(() => {
    load();
  }, []);
  const open = (c) => {
    setEditing(c || {});
    reset(
      c
        ? { ...c, expiresAt: c.expiresAt ? c.expiresAt.slice(0, 10) : "" }
        : { discountType: "PERCENTAGE", isActive: true, minOrderAmount: 0 },
    );
  };
  const save = async (v) => {
    const payload = {
      code: v.code.toUpperCase(),
      discountType: v.discountType,
      discountValue: Number(v.discountValue),
      minOrderAmount: Number(v.minOrderAmount || 0),
      maxUses: v.maxUses ? Number(v.maxUses) : null,
      expiresAt: v.expiresAt ? new Date(v.expiresAt).toISOString() : null,
      isActive: Boolean(v.isActive),
    };
    try {
      if (editing.id) await api.patch(`/admin/coupons/${editing.id}`, payload);
      else await api.post("/admin/coupons", payload);
      toast.success("Saved");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const del = async (c) => {
    if (!confirm(`Delete ${c.code}?`)) return;
    try {
      await api.delete(`/admin/coupons/${c.id}`);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Promotions</h2>
          <p className="text-sm text-neutral-500">
            Discount codes and promotions.
          </p>
        </div>
        <button onClick={() => open(null)} className="btn-primary">
          <Plus size={16} /> New Code
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {coupons.map((c) => (
          <div key={c.id} className="card p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-xl font-bold">{c.code}</p>
                <p className="text-sm text-brand-400">
                  {c.discountType === "PERCENTAGE"
                    ? `${Number(c.discountValue)}% off`
                    : `${money(c.discountValue)} off`}
                </p>
              </div>
              <span
                className={`badge ${c.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}
              >
                {c.isActive ? "Active" : "Off"}
              </span>
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              Min order {money(c.minOrderAmount)} · Used {c.usedCount}
              {c.maxUses ? `/${c.maxUses}` : ""}
            </p>
            {c.expiresAt && (
              <p className="text-xs text-neutral-500">
                Expires {new Date(c.expiresAt).toLocaleDateString()}
              </p>
            )}
            <div className="mt-3 flex justify-end gap-1">
              <button
                onClick={() => open(c)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                Edit
              </button>
              <button
                onClick={() => del(c)}
                className="rounded-lg p-2 text-neutral-400 hover:text-red-400"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? "Edit Code" : "New Discount Code"}
      >
        <form onSubmit={handleSubmit(save)} className="space-y-3">
          <div>
            <label className="label">Code *</label>
            <input
              {...register("code", { required: true })}
              className="input uppercase"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Type</label>
              <select {...register("discountType")} className="input">
                <option value="PERCENTAGE">Percentage</option>
                <option value="FIXED">Fixed amount</option>
              </select>
            </div>
            <div>
              <label className="label">Value *</label>
              <input
                type="number"
                step="0.01"
                {...register("discountValue", { required: true })}
                className="input"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Min order</label>
              <input
                type="number"
                {...register("minOrderAmount")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Max uses</label>
              <input type="number" {...register("maxUses")} className="input" />
            </div>
          </div>
          <div>
            <label className="label">Expires on</label>
            <input type="date" {...register("expiresAt")} className="input" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              {...register("isActive")}
              className="h-4 w-4 rounded border-white/20 bg-ink-700"
            />{" "}
            Active
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="btn-ghost"
            >
              Cancel
            </button>
            <button className="btn-primary">
              <Save size={15} /> Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function Inventory() {
  const [ingredients, setIngredients] = useState([]);
  const [movements, setMovements] = useState([]);
  const [adding, setAdding] = useState(false);
  const [adjusting, setAdjusting] = useState(null);
  const { register, handleSubmit, reset } = useForm();
  const adjustForm = useForm();
  const load = () =>
    Promise.all([
      api.get("/admin/inventory"),
      api.get("/admin/inventory/movements"),
    ]).then(([i, m]) => {
      setIngredients(i.data.ingredients);
      setMovements(m.data.movements);
    });
  useEffect(() => {
    load();
  }, []);
  const add = async (v) => {
    try {
      await api.post("/admin/inventory", {
        ...v,
        stockQuantity: Number(v.stockQuantity),
        lowStockThreshold: Number(v.lowStockThreshold || 5),
      });
      toast.success("Ingredient added");
      setAdding(false);
      reset();
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const adjust = async (v) => {
    try {
      await api.post(`/admin/inventory/${adjusting.id}/adjust`, {
        type: v.type,
        quantity: Number(v.quantity),
        reason: v.reason,
      });
      toast.success("Stock adjusted");
      setAdjusting(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Inventory</h2>
          <p className="text-sm text-neutral-500">
            Ingredient stock levels and movement history.
          </p>
        </div>
        <button onClick={() => setAdding(true)} className="btn-primary">
          <Plus size={16} /> Add Ingredient
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ingredients.map((i) => {
          const low = Number(i.stockQuantity) <= Number(i.lowStockThreshold);
          return (
            <div
              key={i.id}
              className={`card p-4 ${low ? "border-amber-500/40" : ""}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <Boxes size={16} className="text-brand-400" />
                  <p className="font-semibold">{i.name}</p>
                </div>
                {low && (
                  <span className="badge bg-amber-500/15 text-amber-300">
                    <AlertTriangle size={11} /> Low
                  </span>
                )}
              </div>
              <p className="mt-2 text-2xl font-bold">
                {Number(i.stockQuantity).toFixed(2)}{" "}
                <span className="text-sm font-normal text-neutral-500">
                  {i.unit}
                </span>
              </p>
              <p className="text-xs text-neutral-500">
                Alert below {Number(i.lowStockThreshold)} {i.unit}
              </p>
              <button
                onClick={() => {
                  setAdjusting(i);
                  adjustForm.reset({ type: "RESTOCK", quantity: 10 });
                }}
                className="btn-dark mt-3 w-full py-1.5 text-xs"
              >
                Adjust stock
              </button>
            </div>
          );
        })}
      </div>
      <div className="card overflow-hidden">
        <div className="p-4">
          <h3 className="font-semibold">Recent Movements</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ingredient</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {movements.slice(0, 30).map((m) => (
                <tr key={m.id}>
                  <td className="text-neutral-500">
                    {new Date(m.createdAt).toLocaleString()}
                  </td>
                  <td>{m.ingredient?.name}</td>
                  <td>
                    <span
                      className={`badge ${m.type === "DEDUCT" ? "bg-red-500/15 text-red-300" : "bg-emerald-500/15 text-emerald-300"}`}
                    >
                      {m.type}
                    </span>
                  </td>
                  <td>
                    {Number(m.quantity).toFixed(2)} {m.ingredient?.unit}
                  </td>
                  <td className="text-neutral-400">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Ingredient"
      >
        <form onSubmit={handleSubmit(add)} className="space-y-3">
          <div>
            <label className="label">Name</label>
            <input
              {...register("name", { required: true })}
              className="input"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Unit</label>
              <input
                {...register("unit")}
                defaultValue="kg"
                className="input"
              />
            </div>
            <div>
              <label className="label">Stock</label>
              <input
                type="number"
                step="0.01"
                {...register("stockQuantity", { required: true })}
                className="input"
              />
            </div>
            <div>
              <label className="label">Low alert</label>
              <input
                type="number"
                step="0.01"
                {...register("lowStockThreshold")}
                className="input"
              />
            </div>
          </div>
          <button className="btn-primary w-full">Add</button>
        </form>
      </Modal>
      <Modal
        open={!!adjusting}
        onClose={() => setAdjusting(null)}
        title={`Adjust ${adjusting?.name}`}
      >
        <form onSubmit={adjustForm.handleSubmit(adjust)} className="space-y-3">
          <div>
            <label className="label">Type</label>
            <select {...adjustForm.register("type")} className="input">
              <option value="RESTOCK">Restock (+)</option>
              <option value="ADJUST">Adjust (-)</option>
              <option value="WASTE">Waste (-)</option>
            </select>
          </div>
          <div>
            <label className="label">Quantity</label>
            <input
              type="number"
              step="0.01"
              {...adjustForm.register("quantity", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Reason</label>
            <input
              {...adjustForm.register("reason", { required: true })}
              className="input"
              placeholder="e.g. Delivery received"
            />
          </div>
          <button className="btn-primary w-full">Apply</button>
        </form>
      </Modal>
    </div>
  );
}

export function Payments() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api
      .get("/reports/payments")
      .then((r) => setRows(r.data.report))
      .finally(() => setLoading(false));
  }, []);
  const download = () => {
    window.open(`${API_URL}/reports/payments?format=csv`, "_blank");
  };
  if (loading)
    return (
      <div className="flex justify-center py-20">
        <Spinner className="text-brand-500" />
      </div>
    );
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">
            Payments & Transactions
          </h2>
          <p className="text-sm text-neutral-500">
            Payment records and reconciliation.
          </p>
        </div>
        <button onClick={download} className="btn-ghost">
          <Download size={15} /> Export CSV
        </button>
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Order</th>
              <th>Method</th>
              <th>Status</th>
              <th>Receipt</th>
              <th>Date</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={i}>
                <td className="font-medium">{p.order}</td>
                <td>{p.method.replaceAll("_", " ")}</td>
                <td>
                  <span
                    className={`badge ${p.status === "PAID" ? "bg-emerald-500/15 text-emerald-300" : p.status === "FAILED" ? "bg-red-500/15 text-red-300" : "bg-amber-500/15 text-amber-300"}`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="text-neutral-400">{p.receipt || "—"}</td>
                <td className="text-neutral-500">
                  {new Date(p.date).toLocaleString()}
                </td>
                <td className="text-right font-semibold">{money(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Reviews() {
  const [reviews, setReviews] = useState([]);
  const load = () =>
    api.get("/admin/reviews").then((r) => setReviews(r.data.reviews));
  useEffect(() => {
    load();
  }, []);
  const moderate = async (r, isApproved) => {
    try {
      await api.patch(`/admin/reviews/${r.id}/moderate`, { isApproved });
      load();
      toast.success(isApproved ? "Approved" : "Hidden");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">Reviews</h2>
        <p className="text-sm text-neutral-500">
          Moderate customer reviews. Only approved reviews show publicly.
        </p>
      </div>
      {reviews.length === 0 ? (
        <EmptyState title="No reviews yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {[...reviews].map((r) => (
            <div key={r.id} className="card p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium">{r.product?.name}</p>
                  <p className="text-xs text-neutral-500">{r.user?.name}</p>
                </div>
                <span
                  className={`badge ${r.isApproved ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}
                >
                  {r.isApproved ? "Approved" : "Pending"}
                </span>
              </div>
              <p className="mt-1 text-amber-400">
                {"★".repeat(r.rating)}
                {"☆".repeat(5 - r.rating)}
              </p>
              <p className="mt-1 text-sm text-neutral-400">{r.comment}</p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => moderate(r, true)}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  <Check size={13} /> Approve
                </button>
                <button
                  onClick={() => moderate(r, false)}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  <X size={13} /> Hide
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Staff() {
  const [staff, setStaff] = useState([]);
  const [adding, setAdding] = useState(false);
  const { register, handleSubmit, reset } = useForm();
  const load = () =>
    api.get("/admin/staff").then((r) => setStaff(r.data.staff));
  useEffect(() => {
    load();
  }, []);
  const add = async (v) => {
    try {
      await api.post("/admin/staff", v);
      toast.success("Staff member added");
      setAdding(false);
      reset();
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Staff Management</h2>
          <p className="text-sm text-neutral-500">
            Team members and their roles.
          </p>
        </div>
        <button onClick={() => setAdding(true)} className="btn-primary">
          <Plus size={16} /> Add Staff
        </button>
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="font-medium">{s.user?.name}</td>
                <td className="text-neutral-400">{s.user?.email}</td>
                <td>
                  <span className="badge bg-brand-500/15 text-brand-300">
                    {s.role.replaceAll("_", " ")}
                  </span>
                </td>
                <td>
                  {s.isActive ? (
                    <span className="text-emerald-400">Active</span>
                  ) : (
                    <span className="text-red-400">Inactive</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Staff Member"
      >
        <form onSubmit={handleSubmit(add)} className="space-y-3">
          <div>
            <label className="label">Name</label>
            <input
              {...register("name", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              {...register("email", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Phone</label>
            <input {...register("phone")} className="input" />
          </div>
          <div>
            <label className="label">Role</label>
            <select {...register("role", { required: true })} className="input">
              <option value="CASHIER">Cashier</option>
              <option value="KITCHEN_STAFF">Kitchen Staff</option>
              <option value="DELIVERY_STAFF">Delivery Staff</option>
              <option value="RESTAURANT_ADMIN">Restaurant Admin</option>
            </select>
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              {...register("password", { required: true, minLength: 8 })}
              className="input"
            />
          </div>
          <button className="btn-primary w-full">Create account</button>
        </form>
      </Modal>
    </div>
  );
}

export function Settings() {
  const [data, setData] = useState(null);
  const [hours, setHours] = useState({});
  const [orderingOpen, setOrderingOpen] = useState(true);
  const [timezone, setTimezone] = useState("Africa/Nairobi");
  const [social, setSocial] = useState({ facebook: "", instagram: "", twitter: "", whatsapp: "" });
  const { register, handleSubmit, reset } = useForm();
  const DAYS = [
    ["mon", "Monday"],
    ["tue", "Tuesday"],
    ["wed", "Wednesday"],
    ["thu", "Thursday"],
    ["fri", "Friday"],
    ["sat", "Saturday"],
    ["sun", "Sunday"],
  ];
  useEffect(() => {
    api.get("/admin/settings").then((r) => {
      setData(r.data.restaurant);
      reset(r.data.restaurant);
      setHours(
        r.data.restaurant.businessHours || {
          mon: { open: "10:00", close: "22:00", closed: false },
          tue: { open: "10:00", close: "22:00", closed: false },
          wed: { open: "10:00", close: "22:00", closed: false },
          thu: { open: "10:00", close: "22:00", closed: false },
          fri: { open: "10:00", close: "23:00", closed: false },
          sat: { open: "10:00", close: "23:00", closed: false },
          sun: { open: "12:00", close: "21:00", closed: false },
        },
      );
      setOrderingOpen(r.data.restaurant.isOrderingOpen !== false);
      setTimezone(r.data.restaurant.timezone || "Africa/Nairobi");
      setSocial({ facebook: "", instagram: "", twitter: "", whatsapp: "", ...r.data.restaurant.socialLinks });
    });
  }, []);
  const save = async (v) => {
    const payload = {
      name: v.name,
      description: v.description,
      logoUrl: v.logoUrl || null,
      primaryColor: v.primaryColor,
      phone: v.phone,
      email: v.email,
      address: v.address,
      deliveryFee: Number(v.deliveryFee),
      minOrderAmount: Number(v.minOrderAmount),
      pickupAvailable: Boolean(v.pickupAvailable),
      deliveryAvailable: Boolean(v.deliveryAvailable),
      businessHours: hours,
      isOrderingOpen: orderingOpen,
      timezone,
      socialLinks: social,
    };
    try {
      await api.patch("/admin/settings", payload);
      toast.success("Settings saved");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  if (!data)
    return (
      <div className="flex justify-center py-20">
        <Spinner className="text-brand-500" />
      </div>
    );
  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">Restaurant Settings</h2>
        <p className="text-sm text-neutral-500">
          Customize your storefront branding and delivery rules.
        </p>
      </div>
      <form
        onSubmit={handleSubmit(save)}
        className="card grid gap-4 p-5 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <label className="label">Restaurant name</label>
          <input {...register("name")} className="input" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Description</label>
          <textarea {...register("description")} rows={2} className="input" />
        </div>
        <div>
          <label className="label">Logo URL</label>
          <input {...register("logoUrl")} className="input" />
        </div>
        <div>
          <label className="label">Brand color</label>
          <input
            type="color"
            {...register("primaryColor")}
            className="input h-11 p-1"
          />
        </div>
        <div>
          <label className="label">Phone</label>
          <input {...register("phone")} className="input" />
        </div>
        <div>
          <label className="label">Email</label>
          <input {...register("email")} className="input" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Address</label>
          <input {...register("address")} className="input" />
        </div>
        <div>
          <label className="label">Delivery fee (KES)</label>
          <input type="number" {...register("deliveryFee")} className="input" />
        </div>
        <div>
          <label className="label">Minimum order (KES)</label>
          <input
            type="number"
            {...register("minOrderAmount")}
            className="input"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            {...register("deliveryAvailable")}
            className="h-4 w-4 rounded border-white/20 bg-ink-700"
          />{" "}
          Delivery available
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            {...register("pickupAvailable")}
            className="h-4 w-4 rounded border-white/20 bg-ink-700"
          />{" "}
          Pickup available
        </label>

        {/* Online ordering switch (temporary closure) */}
        <div className="sm:col-span-2 rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <label className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Online ordering</p>
              <p className="text-xs text-neutral-500">
                Turn off to temporarily close online ordering. Customers see a
                “closed” banner and cannot place orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOrderingOpen((v) => !v)}
              className={`relative h-7 w-13 shrink-0 rounded-full transition ${orderingOpen ? "bg-emerald-500" : "bg-neutral-600"}`}
              style={{ width: "3.25rem" }}
              aria-pressed={orderingOpen}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${orderingOpen ? "left-7" : "left-1"}`}
              />
            </button>
          </label>
        </div>

        {/* Opening hours editor (restaurant timezone) */}
        <div className="sm:col-span-2">
          <label className="label">Timezone</label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="input"
          >
            <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
            <option value="Africa/Kampala">Africa/Kampala</option>
            <option value="Africa/Dar_es_Salaam">Africa/Dar_es_Salaam</option>
            <option value="UTC">UTC</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <p className="label">Opening hours</p>
          <div className="mt-2 space-y-2">
            {DAYS.map(([key, label]) => (
              <div key={key} className="flex items-center gap-3">
                <span className="w-24 text-sm text-neutral-300">{label}</span>
                <input
                  type="time"
                  value={hours[key]?.open || ""}
                  disabled={hours[key]?.closed}
                  onChange={(e) =>
                    setHours((h) => ({ ...h, [key]: { ...h[key], open: e.target.value } }))
                  }
                  className="input w-32"
                />
                <span className="text-neutral-500">–</span>
                <input
                  type="time"
                  value={hours[key]?.close || ""}
                  disabled={hours[key]?.closed}
                  onChange={(e) =>
                    setHours((h) => ({ ...h, [key]: { ...h[key], close: e.target.value } }))
                  }
                  className="input w-32"
                />
                <label className="ml-2 flex items-center gap-1 text-xs text-neutral-400">
                  <input
                    type="checkbox"
                    checked={Boolean(hours[key]?.closed)}
                    onChange={(e) =>
                      setHours((h) => ({ ...h, [key]: { ...h[key], closed: e.target.checked } }))
                    }
                    className="h-4 w-4 rounded border-white/20 bg-ink-700"
                  />
                  Closed
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* Social links */}
        <div className="sm:col-span-2">
          <p className="label">Social media links</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {["facebook", "instagram", "twitter", "whatsapp"].map((k) => (
              <input
                key={k}
                value={social[k] || ""}
                onChange={(e) => setSocial((s) => ({ ...s, [k]: e.target.value }))}
                placeholder={`https://${k}.com/yourpage`}
                className="input"
              />
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <button className="btn-primary">
            <Save size={15} /> Save settings
          </button>
        </div>
      </form>
    </div>
  );
}

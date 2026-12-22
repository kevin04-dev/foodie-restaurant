import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Save,
  Layers,
  Sliders,
  X,
  Star,
} from "lucide-react";
import { api, errMsg, money } from "../../services/api";
import { Spinner, EmptyState, Modal, Confirm, FoodImage } from "../../components/ui";
import { toast } from "../../store/ui";

const SPICE = ["NONE", "MILD", "MEDIUM", "HOT", "EXTRA_HOT"];
const PORTION = ["SMALL", "REGULAR", "LARGE", "SHARING"];

const blankProduct = () => ({
  name: "",
  description: "",
  categoryId: "",
  imageUrl: "",
  price: "",
  discountedPrice: "",
  stockQuantity: 0,
  prepTimeMinutes: 15,
  calories: "",
  spiceLevel: "",
  portion: "",
  allergens: [],
  removableIngredients: [],
  galleryImages: [],
  isAvailable: true,
  isFeatured: false,
  isBestSeller: false,
  trackStock: false,
  isCombo: false,
  availableFrom: "",
  availableUntil: "",
  comboItems: [],
  optionGroups: [],
  collections: [],
});

export default function Products() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // blank | product
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get(
        "/admin/products?pageSize=100" + (search ? `&search=${search}` : ""),
      ),
      api.get("/admin/categories"),
      api
        .get("/admin/collections")
        .catch(() => ({ data: { collections: [] } })),
    ])
      .then(([p, c, col]) => {
        setProducts(p.data.products);
        setCategories(c.data.categories);
        setCollections(col.data.collections);
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [search]);

  const openEditor = async (p) => {
    if (!p) return setEditing(blankProduct());
    try {
      const { data } = await api.get(`/admin/products/${p.id}`);
      const prod = data.product;
      setEditing({
        ...blankProduct(),
        ...prod,
        price: prod.price ?? "",
        discountedPrice: prod.discountedPrice ?? "",
        categoryId: prod.categoryId || "",
        calories: prod.calories ?? "",
        spiceLevel: prod.spiceLevel || "",
        portion: prod.portion || "",
        allergens: prod.allergens || [],
        removableIngredients: prod.removableIngredients || [],
        galleryImages: prod.galleryImages || [],
        availableFrom: prod.availableFrom
          ? prod.availableFrom.slice(0, 16)
          : "",
        availableUntil: prod.availableUntil
          ? prod.availableUntil.slice(0, 16)
          : "",
        comboItems: (prod.comboItems || []).map((c) => ({
          itemName: c.itemName,
          quantity: c.quantity,
        })),
        optionGroups: (prod.optionGroups || []).map((g) => ({
          name: g.name,
          type: g.type,
          required: g.required,
          maxSelect: g.maxSelect,
          options: (g.options || []).map((o) => ({
            name: o.name,
            extraPrice: Number(o.extraPrice),
            isDefault: o.isDefault,
          })),
        })),
        collections: (prod.collections || []).map((c) => c.collectionId),
      });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const set = (patch) => setEditing((v) => ({ ...v, ...patch }));

  const save = async () => {
    if (!editing.name || editing.price === "")
      return toast.error("Name and price are required");
    setBusy(true);
    try {
      const payload = {
        name: editing.name,
        description: editing.description || null,
        categoryId: editing.categoryId || null,
        imageUrl: editing.imageUrl || null,
        price: Number(editing.price),
        discountedPrice: editing.discountedPrice
          ? Number(editing.discountedPrice)
          : null,
        isAvailable: Boolean(editing.isAvailable),
        isFeatured: Boolean(editing.isFeatured),
        isBestSeller: Boolean(editing.isBestSeller),
        stockQuantity: Number(editing.stockQuantity || 0),
        trackStock: Boolean(editing.trackStock),
        prepTimeMinutes: Number(editing.prepTimeMinutes || 15),
        calories: editing.calories ? Number(editing.calories) : null,
        spiceLevel: editing.spiceLevel || null,
        portion: editing.portion || null,
        allergens: editing.allergens,
        removableIngredients: editing.removableIngredients,
        galleryImages: editing.galleryImages.filter((u) =>
          /^https?:\/\//.test(u),
        ),
        availableFrom: editing.availableFrom
          ? new Date(editing.availableFrom).toISOString()
          : null,
        availableUntil: editing.availableUntil
          ? new Date(editing.availableUntil).toISOString()
          : null,
        isCombo: Boolean(editing.isCombo),
        comboItems: editing.isCombo
          ? editing.comboItems
              .filter((c) => c.itemName)
              .map((c) => ({
                itemName: c.itemName,
                quantity: Number(c.quantity) || 1,
              }))
          : [],
      };
      let id = editing.id;
      if (id) await api.patch(`/admin/products/${id}`, payload);
      else {
        const { data } = await api.post("/admin/products", payload);
        id = data.product.id;
      }
      // Save customization option groups.
      await api.put(`/admin/products/${id}/options`, {
        groups: editing.optionGroups.filter((g) => g.name && g.options.length),
      });
      // Save collection membership (add/remove).
      for (const c of collections) {
        const should = editing.collections.includes(c.id);
        if (should)
          await api
            .post(`/admin/collections/${c.id}/products`, { productIds: [id] })
            .catch(() => {});
        else
          await api
            .delete(`/admin/collections/${c.id}/products/${id}`)
            .catch(() => {});
      }
      toast.success(editing.id ? "Product updated" : "Product created");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const del = async () => {
    try {
      await api.delete(`/admin/products/${deleting.id}`);
      toast.success("Product deleted");
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const quickToggle = async (p, changes) => {
    try {
      await api.patch(`/admin/products/${p.id}`, changes);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Products</h2>
          <p className="text-sm text-neutral-500">
            {products.length} products in your menu
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products"
              className="input w-56 pl-9"
            />
          </div>
          <button onClick={() => openEditor(null)} className="btn-primary">
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="No products yet"
          action={
            <button onClick={() => openEditor(null)} className="btn-primary">
              Add your first product
            </button>
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Flags</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td>
                    <div className="flex items-center gap-3">
                      <FoodImage
                        src={p.imageUrl}
                        alt={p.name}
                        className="h-10 w-10 shrink-0 rounded-lg"
                      />
                      <div>
                        <p className="font-medium">
                          {p.name}
                          {p.isCombo && (
                            <span className="ml-1 badge bg-brand-500/15 text-[10px] text-brand-300">
                              Combo
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-neutral-500 line-clamp-1">
                          {p.description}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="text-neutral-400">
                    {p.category?.name || "—"}
                  </td>
                  <td>
                    <span className="font-semibold">{money(p.price)}</span>
                    {p.discountedPrice && (
                      <span className="ml-1 text-xs text-emerald-400">
                        → {money(p.discountedPrice)}
                      </span>
                    )}
                  </td>
                  <td
                    className={
                      p.trackStock && p.stockQuantity <= 5
                        ? "text-amber-400"
                        : "text-neutral-400"
                    }
                  >
                    {p.stockQuantity}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {p.isFeatured && (
                        <span className="badge bg-violet-500/15 text-[10px] text-violet-300">
                          Featured
                        </span>
                      )}
                      {p.isBestSeller && (
                        <span className="badge bg-amber-500/15 text-[10px] text-amber-300">
                          <Star size={9} /> Best
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        quickToggle(p, { isAvailable: !p.isAvailable })
                      }
                      className={`badge ${p.isAvailable ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}
                    >
                      {p.isAvailable ? "Available" : "Sold out"}
                    </button>
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => openEditor(p)}
                        className="rounded-lg p-2 text-neutral-400 hover:bg-white/5 hover:text-white"
                        title="Edit"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setDeleting(p)}
                        className="rounded-lg p-2 text-neutral-400 hover:bg-red-500/10 hover:text-red-400"
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ProductEditor
          value={editing}
          set={set}
          categories={categories}
          collections={collections}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
      <Confirm
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={del}
        title="Delete product?"
        message={`"${deleting?.name}" will be permanently removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}

function ProductEditor({
  value,
  set,
  categories,
  collections,
  busy,
  onClose,
  onSave,
}) {
  const v = value;
  const updArr = (key, idx, patch) =>
    set({ [key]: v[key].map((x, i) => (i === idx ? { ...x, ...patch } : x)) });
  const addArr = (key, item) => set({ [key]: [...v[key], item] });
  const delArr = (key, idx) =>
    set({ [key]: v[key].filter((_, i) => i !== idx) });

  const addGroup = () =>
    addArr("optionGroups", {
      name: "Size",
      type: "SELECT",
      required: true,
      maxSelect: null,
      options: [{ name: "", extraPrice: 0, isDefault: false }],
    });
  const addOption = (gi) =>
    set({
      optionGroups: v.optionGroups.map((g, i) =>
        i === gi
          ? {
              ...g,
              options: [
                ...g.options,
                { name: "", extraPrice: 0, isDefault: false },
              ],
            }
          : g,
      ),
    });

  return (
    <Modal
      open
      onClose={onClose}
      title={v.id ? "Edit Product" : "New Product"}
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Name *</label>
          <input
            value={v.name}
            onChange={(e) => set({ name: e.target.value })}
            className="input"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Description</label>
          <textarea
            value={v.description || ""}
            onChange={(e) => set({ description: e.target.value })}
            rows={2}
            className="input"
          />
        </div>
        <div>
          <label className="label">Category</label>
          <select
            value={v.categoryId}
            onChange={(e) => set({ categoryId: e.target.value })}
            className="input"
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Primary image URL</label>
          <input
            value={v.imageUrl || ""}
            onChange={(e) => set({ imageUrl: e.target.value })}
            className="input"
            placeholder="https://…"
          />
        </div>
        <div>
          <label className="label">Price (KES) *</label>
          <input
            type="number"
            step="0.01"
            value={v.price}
            onChange={(e) => set({ price: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">Discounted price</label>
          <input
            type="number"
            step="0.01"
            value={v.discountedPrice}
            onChange={(e) => set({ discountedPrice: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">Stock quantity</label>
          <input
            type="number"
            value={v.stockQuantity}
            onChange={(e) => set({ stockQuantity: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">Prep time (min)</label>
          <input
            type="number"
            value={v.prepTimeMinutes}
            onChange={(e) => set({ prepTimeMinutes: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">Calories (optional)</label>
          <input
            type="number"
            value={v.calories}
            onChange={(e) => set({ calories: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label">Portion</label>
          <select
            value={v.portion}
            onChange={(e) => set({ portion: e.target.value })}
            className="input"
          >
            <option value="">—</option>
            {PORTION.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Spice level</label>
          <select
            value={v.spiceLevel}
            onChange={(e) => set({ spiceLevel: e.target.value })}
            className="input"
          >
            <option value="">—</option>
            {SPICE.map((s) => (
              <option key={s} value={s}>
                {s.replace("_", " ")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Allergens (comma-separated)</label>
          <input
            value={v.allergens.join(", ")}
            onChange={(e) =>
              set({
                allergens: e.target.value
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
            className="input"
            placeholder="Milk, Gluten"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label">
            Removable ingredients (comma-separated)
          </label>
          <input
            value={v.removableIngredients.join(", ")}
            onChange={(e) =>
              set({
                removableIngredients: e.target.value
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
            className="input"
            placeholder="Onions, Lettuce"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Gallery images (one URL per line)</label>
          <textarea
            value={v.galleryImages.join("\n")}
            onChange={(e) =>
              set({
                galleryImages: e.target.value
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
            rows={2}
            className="input"
            placeholder="https://…"
          />
        </div>
        <div className="sm:col-span-2 grid grid-cols-2 gap-3">
          <div>
            <label className="label">Available from (schedule)</label>
            <input
              type="datetime-local"
              value={v.availableFrom || ""}
              onChange={(e) => set({ availableFrom: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Available until</label>
            <input
              type="datetime-local"
              value={v.availableUntil || ""}
              onChange={(e) => set({ availableUntil: e.target.value })}
              className="input"
            />
          </div>
        </div>

        {/* Flags */}
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          {[
            ["isAvailable", "Available"],
            ["isFeatured", "Featured on homepage"],
            ["isBestSeller", "Best seller"],
            ["trackStock", "Track stock"],
            ["isCombo", "Combo meal"],
          ].map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(v[k])}
                onChange={(e) => set({ [k]: e.target.checked })}
                className="h-4 w-4 accent-brand-500"
              />{" "}
              {l}
            </label>
          ))}
        </div>

        {/* Collections */}
        {collections.length > 0 && (
          <div className="sm:col-span-2">
            <label className="label">Collections</label>
            <div className="flex flex-wrap gap-2">
              {collections.map((c) => {
                const on = v.collections.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      set({
                        collections: on
                          ? v.collections.filter((x) => x !== c.id)
                          : [...v.collections, c.id],
                      })
                    }
                    className={`badge ${on ? "bg-brand-500 text-white" : "bg-white/5 text-neutral-300"}`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Combo builder */}
        {v.isCombo && (
          <div className="sm:col-span-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1 text-sm font-semibold">
                <Layers size={14} /> Combo contents
              </p>
              <button
                type="button"
                onClick={() =>
                  addArr("comboItems", { itemName: "", quantity: 1 })
                }
                className="btn-ghost px-2 py-1 text-xs"
              >
                + Add item
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {v.comboItems.map((c, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    value={c.itemName}
                    onChange={(e) =>
                      updArr("comboItems", i, { itemName: e.target.value })
                    }
                    placeholder="e.g. Classic Beef Burger"
                    className="input flex-1"
                  />
                  <input
                    type="number"
                    min="1"
                    value={c.quantity}
                    onChange={(e) =>
                      updArr("comboItems", i, { quantity: e.target.value })
                    }
                    className="input w-20"
                  />
                  <button
                    type="button"
                    onClick={() => delArr("comboItems", i)}
                    className="rounded-lg p-2 text-red-300 hover:bg-red-500/10"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {v.comboItems.length === 0 && (
                <p className="text-xs text-neutral-500">
                  Add the items included in this combo.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Option groups */}
        <div className="sm:col-span-2 rounded-xl border border-white/10 p-3">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1 text-sm font-semibold">
              <Sliders size={14} /> Customization options
            </p>
            <button
              type="button"
              onClick={addGroup}
              className="btn-ghost px-2 py-1 text-xs"
            >
              + Add group
            </button>
          </div>
          <div className="mt-3 space-y-4">
            {v.optionGroups.map((g, gi) => (
              <div key={gi} className="rounded-lg bg-white/[0.02] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={g.name}
                    onChange={(e) =>
                      updArr("optionGroups", gi, { name: e.target.value })
                    }
                    placeholder="Group name (Size/Crust/Sauce)"
                    className="input w-44"
                  />
                  <select
                    value={g.type}
                    onChange={(e) =>
                      updArr("optionGroups", gi, { type: e.target.value })
                    }
                    className="input w-32"
                  >
                    <option value="SELECT">Choose one</option>
                    <option value="MULTI">Multi-select</option>
                  </select>
                  <label className="flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={g.required}
                      onChange={(e) =>
                        updArr("optionGroups", gi, {
                          required: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-brand-500"
                    />{" "}
                    Required
                  </label>
                  {g.type === "MULTI" && (
                    <input
                      type="number"
                      min="1"
                      value={g.maxSelect || ""}
                      onChange={(e) =>
                        updArr("optionGroups", gi, {
                          maxSelect: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      placeholder="Max"
                      className="input w-20"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => delArr("optionGroups", gi)}
                    className="ml-auto rounded-lg p-1.5 text-red-300 hover:bg-red-500/10"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="mt-2 space-y-1.5">
                  {g.options.map((o, oi) => (
                    <div key={oi} className="flex gap-2">
                      <input
                        value={o.name}
                        onChange={(e) => {
                          const opts = g.options.map((x, j) =>
                            j === oi ? { ...x, name: e.target.value } : x,
                          );
                          updArr("optionGroups", gi, { options: opts });
                        }}
                        placeholder="Option name"
                        className="input flex-1"
                      />
                      <input
                        type="number"
                        min="0"
                        value={o.extraPrice}
                        onChange={(e) => {
                          const opts = g.options.map((x, j) =>
                            j === oi ? { ...x, extraPrice: e.target.value } : x,
                          );
                          updArr("optionGroups", gi, { options: opts });
                        }}
                        placeholder="+KES"
                        className="input w-24"
                      />
                      <label className="flex items-center gap-1 text-[11px] text-neutral-400">
                        <input
                          type="checkbox"
                          checked={o.isDefault}
                          onChange={(e) => {
                            const opts = g.options.map((x, j) =>
                              j === oi
                                ? { ...x, isDefault: e.target.checked }
                                : x,
                            );
                            updArr("optionGroups", gi, { options: opts });
                          }}
                          className="h-3.5 w-3.5 accent-brand-500"
                        />{" "}
                        default
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const opts = g.options.filter((_, j) => j !== oi);
                          updArr("optionGroups", gi, { options: opts });
                        }}
                        className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/10"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addOption(gi)}
                    className="text-xs text-brand-400 hover:text-brand-300"
                  >
                    + Add option
                  </button>
                </div>
              </div>
            ))}
            {v.optionGroups.length === 0 && (
              <p className="text-xs text-neutral-500">
                No options. Add groups like Size, Crust, Sauce, Ice or Sugar.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-2 border-t border-white/10 pt-4">
        <button type="button" onClick={onClose} className="btn-ghost">
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSave}
          className="btn-primary"
        >
          <Save size={15} /> {busy ? "Saving…" : "Save product"}
        </button>
      </div>
    </Modal>
  );
}

import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Layers, Search, X } from "lucide-react";
import { api, errMsg, money } from "../../services/api";
import { Spinner, EmptyState, Modal, Confirm } from "../../components/ui";
import { toast } from "../../store/ui";

const ACCENTS = ["brand", "emerald", "sky", "violet", "amber", "rose"];

export default function Collections() {
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // blank | collection
  const [managing, setManaging] = useState(null); // collection for product assignment
  const [deleting, setDeleting] = useState(null);

  const load = () => {
    setLoading(true);
    api
      .get("/admin/collections")
      .then((r) => setCollections(r.data.collections))
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line

  const save = async () => {
    try {
      const payload = {
        slug: editing.slug,
        name: editing.name,
        description: editing.description || null,
        imageUrl: editing.imageUrl || null,
        accent: editing.accent,
        displayOrder: Number(editing.displayOrder || 0),
        isActive: editing.isActive !== false,
      };
      if (editing.id)
        await api.patch(`/admin/collections/${editing.id}`, payload);
      else await api.post("/admin/collections", payload);
      toast.success("Collection saved");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const del = async () => {
    try {
      await api.delete(`/admin/collections/${deleting.id}`);
      toast.success("Collection deleted");
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Collections</h2>
          <p className="text-sm text-neutral-500">
            Curated menu collections shown on the storefront.
          </p>
        </div>
        <button
          onClick={() =>
            setEditing({
              slug: "",
              name: "",
              description: "",
              accent: "brand",
              displayOrder: collections.length,
              isActive: true,
            })
          }
          className="btn-primary"
        >
          <Plus size={16} /> New collection
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : collections.length === 0 ? (
        <EmptyState icon={Layers} title="No collections yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((c) => (
            <div key={c.id} className="card p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-display text-lg font-bold">{c.name}</p>
                  <p className="font-mono text-[11px] text-neutral-500">
                    /{c.slug}
                  </p>
                </div>
                <span
                  className={`badge ${c.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-neutral-400"}`}
                >
                  {c.isActive ? "Active" : "Hidden"}
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-500 line-clamp-2">
                {c.description || "No description"}
              </p>
              <p className="mt-2 text-xs text-neutral-400">
                {c._count?.products ?? 0} products
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => setManaging(c)}
                  className="btn-ghost flex-1 px-2 py-1.5 text-xs"
                >
                  Manage products
                </button>
                <button
                  onClick={() => setEditing(c)}
                  className="rounded-lg p-1.5 text-neutral-400 hover:bg-white/5"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => setDeleting(c)}
                  className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={editing.id ? "Edit collection" : "New collection"}
        >
          <div className="space-y-3">
            <div>
              <label className="label">Name *</label>
              <input
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                className="input"
              />
            </div>
            <div>
              <label className="label">Slug *</label>
              <input
                value={editing.slug}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    slug: e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]/g, "-"),
                  })
                }
                className="input"
                placeholder="best-sellers"
              />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea
                value={editing.description || ""}
                onChange={(e) =>
                  setEditing({ ...editing, description: e.target.value })
                }
                rows={2}
                className="input"
              />
            </div>
            <div>
              <label className="label">Image URL</label>
              <input
                value={editing.imageUrl || ""}
                onChange={(e) =>
                  setEditing({ ...editing, imageUrl: e.target.value })
                }
                className="input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Accent</label>
                <select
                  value={editing.accent}
                  onChange={(e) =>
                    setEditing({ ...editing, accent: e.target.value })
                  }
                  className="input"
                >
                  {ACCENTS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Display order</label>
                <input
                  type="number"
                  value={editing.displayOrder}
                  onChange={(e) =>
                    setEditing({ ...editing, displayOrder: e.target.value })
                  }
                  className="input"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editing.isActive !== false}
                onChange={(e) =>
                  setEditing({ ...editing, isActive: e.target.checked })
                }
                className="h-4 w-4 accent-brand-500"
              />{" "}
              Active
            </label>
            <button
              onClick={save}
              disabled={!editing.name || !editing.slug}
              className="btn-primary w-full"
            >
              Save collection
            </button>
          </div>
        </Modal>
      )}

      {managing && (
        <ManageProducts
          collection={managing}
          onClose={() => {
            setManaging(null);
            load();
          }}
        />
      )}

      <Confirm
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={del}
        title="Delete collection?"
        message={`"${deleting?.name}" will be removed. Products are not deleted.`}
        confirmLabel="Delete"
      />
    </div>
  );
}

function ManageProducts({ collection, onClose }) {
  const [members, setMembers] = useState([]);
  const [all, setAll] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get(`/admin/collections/${collection.id}`),
      api.get("/admin/products?pageSize=300"),
    ])
      .then(([c, p]) => {
        setMembers(c.data.collection.products.map((x) => x.product));
        setAll(p.data.products);
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, [collection.id]); // eslint-disable-line

  const memberIds = new Set(members.map((m) => m.id));
  const filtered = all.filter(
    (p) => !search || p.name.toLowerCase().includes(search.toLowerCase()),
  );

  const add = async (p) => {
    await api
      .post(`/admin/collections/${collection.id}/products`, {
        productIds: [p.id],
      })
      .catch((e) => toast.error(errMsg(e)));
    load();
  };
  const remove = async (p) => {
    await api
      .delete(`/admin/collections/${collection.id}/products/${p.id}`)
      .catch((e) => toast.error(errMsg(e)));
    load();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Products in "${collection.name}"`}
      wide
    >
      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner className="text-brand-500" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="label">In this collection ({members.length})</p>
            <div className="max-h-80 space-y-1 overflow-y-auto">
              {members.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2 rounded-lg bg-white/[0.02] p-2"
                >
                  <img
                    src={p.imageUrl || ""}
                    className="h-8 w-8 rounded object-cover"
                    alt=""
                  />
                  <span className="flex-1 text-sm">{p.name}</span>
                  <button
                    onClick={() => remove(p)}
                    className="rounded p-1 text-red-300 hover:bg-red-500/10"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {members.length === 0 && (
                <p className="py-6 text-center text-xs text-neutral-500">
                  No products yet.
                </p>
              )}
            </div>
          </div>
          <div>
            <p className="label">Add products</p>
            <div className="relative mb-2">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products"
                className="input pl-9"
              />
            </div>
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {filtered.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2 rounded-lg p-2 hover:bg-white/[0.02]"
                >
                  <img
                    src={p.imageUrl || ""}
                    className="h-8 w-8 rounded object-cover"
                    alt=""
                  />
                  <span className="flex-1 text-sm">{p.name}</span>
                  <span className="text-xs text-neutral-500">
                    {money(p.price)}
                  </span>
                  {memberIds.has(p.id) ? (
                    <span className="badge bg-emerald-500/15 text-[10px] text-emerald-300">
                      Added
                    </span>
                  ) : (
                    <button
                      onClick={() => add(p)}
                      className="btn-ghost px-2 py-1 text-xs"
                    >
                      Add
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

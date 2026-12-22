import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Save } from "lucide-react";
import { api, errMsg } from "../../services/api";
import { Spinner, Modal, Confirm } from "../../components/ui";
import { toast } from "../../store/ui";

export default function Categories() {
  const [cats, setCats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { register, handleSubmit, reset } = useForm();

  const load = () =>
    api
      .get("/admin/categories")
      .then((r) => setCats(r.data.categories))
      .finally(() => setLoading(false));
  useEffect(() => {
    load();
  }, []);

  const open = (c) => {
    setEditing(c || {});
    reset(c || { displayOrder: cats.length, isActive: true });
  };

  const save = async (v) => {
    const payload = {
      name: v.name,
      description: v.description,
      imageUrl: v.imageUrl || null,
      displayOrder: Number(v.displayOrder || 0),
      isActive: Boolean(v.isActive),
    };
    try {
      if (editing.id)
        await api.patch(`/admin/categories/${editing.id}`, payload);
      else await api.post("/admin/categories", payload);
      toast.success("Saved");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const reorder = async (c, dir) => {
    const sorted = [...cats].sort((a, b) => a.displayOrder - b.displayOrder);
    const idx = sorted.findIndex((x) => x.id === c.id);
    const swap = sorted[idx + dir];
    if (!swap) return;
    try {
      await Promise.all([
        api.patch(`/admin/categories/${c.id}`, {
          displayOrder: swap.displayOrder,
        }),
        api.patch(`/admin/categories/${swap.id}`, {
          displayOrder: c.displayOrder,
        }),
      ]);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const toggle = async (c) => {
    try {
      await api.patch(`/admin/categories/${c.id}`, { isActive: !c.isActive });
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const del = async () => {
    try {
      await api.delete(`/admin/categories/${deleting.id}`);
      toast.success("Deleted");
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Categories</h2>
          <p className="text-sm text-neutral-500">
            Order categories appear in the storefront.
          </p>
        </div>
        <button onClick={() => open(null)} className="btn-primary">
          <Plus size={16} /> New Category
        </button>
      </div>
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map((c) => (
            <div key={c.id} className="card overflow-hidden">
              <div className="relative h-28">
                <img
                  src={c.imageUrl}
                  alt={c.name}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink-800 to-transparent" />
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{c.name}</p>
                  <button
                    onClick={() => toggle(c)}
                    className={`badge ${c.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}
                  >
                    {c.isActive ? "Active" : "Hidden"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  {c._count?.products ?? 0} products · order #{c.displayOrder}
                </p>
                <div className="mt-3 flex justify-end gap-1">
                  <button
                    onClick={() => reorder(c, -1)}
                    className="rounded-lg p-2 text-neutral-400 hover:bg-white/5"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => reorder(c, 1)}
                    className="rounded-lg p-2 text-neutral-400 hover:bg-white/5"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    onClick={() => open(c)}
                    className="rounded-lg p-2 text-neutral-400 hover:bg-white/5"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => setDeleting(c)}
                    className="rounded-lg p-2 text-neutral-400 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? "Edit Category" : "New Category"}
      >
        <form onSubmit={handleSubmit(save)} className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input
              {...register("name", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Description</label>
            <input {...register("description")} className="input" />
          </div>
          <div>
            <label className="label">Image URL</label>
            <input
              {...register("imageUrl")}
              className="input"
              placeholder="https://…"
            />
          </div>
          <div>
            <label className="label">Display Order</label>
            <input
              type="number"
              {...register("displayOrder")}
              className="input"
            />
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
      <Confirm
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={del}
        title="Delete category?"
        message={`"${deleting?.name}" will be removed. Its products become uncategorized.`}
        confirmLabel="Delete"
      />
    </div>
  );
}

import { useEffect, useState } from "react";
import { Building2, Plus, Star, ToggleLeft, ToggleRight } from "lucide-react";
import { api, errMsg } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, Modal } from "../../components/ui";
import { PageHeader } from "../../components/Page";

export default function Branches() {
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    code: "",
    address: "",
    phone: "",
    isMain: false,
  });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/branches");
      setBranches(data.branches);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line

  const create = async () => {
    try {
      await api.post("/admin/branches", {
        ...form,
        code: form.code.toUpperCase(),
      });
      toast.success("Branch created");
      setOpen(false);
      setForm({ name: "", code: "", address: "", phone: "", isMain: false });
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const patch = async (b, data) => {
    try {
      await api.patch(`/admin/branches/${b.id}`, data);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (loading)
    return (
      <div className="flex justify-center py-24">
        <Spinner className="text-brand-500" />
      </div>
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Branches"
        subtitle="Manage locations. Tables, POS, inventory and staff can be scoped to a branch."
        actions={
          <button onClick={() => setOpen(true)} className="btn-primary">
            <Plus size={15} /> New branch
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {branches.map((b) => (
          <div key={b.id} className="card p-5">
            <div className="flex items-start justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500/10 text-brand-400">
                <Building2 size={20} />
              </div>
              <div className="flex items-center gap-1">
                {b.isMain && (
                  <span className="badge bg-amber-500/15 text-amber-300">
                    <Star size={11} /> Main
                  </span>
                )}
                <button
                  onClick={() => patch(b, { isActive: !b.isActive })}
                  title={b.isActive ? "Deactivate" : "Activate"}
                  className="text-neutral-400 hover:text-white"
                >
                  {b.isActive ? (
                    <ToggleRight size={22} className="text-emerald-400" />
                  ) : (
                    <ToggleLeft size={22} />
                  )}
                </button>
              </div>
            </div>
            <p className="mt-3 font-display text-lg font-bold">{b.name}</p>
            <p className="text-xs text-neutral-500">
              Code {b.code} · {b.address || "No address"}
            </p>
            <div className="mt-3 flex gap-4 text-xs text-neutral-400">
              <span>{b._count?.tables ?? 0} tables</span>
              <span>{b._count?.orders ?? 0} orders</span>
              <span>{b._count?.staffUser ?? 0} staff</span>
            </div>
            <div className="mt-3 flex gap-2">
              {!b.isMain && (
                <button
                  onClick={() => patch(b, { isMain: true })}
                  className="btn-ghost px-2 py-1.5 text-xs"
                >
                  Set as main
                </button>
              )}
            </div>
          </div>
        ))}
        {branches.length === 0 && (
          <div className="col-span-full py-16 text-center text-neutral-500">
            <Building2 className="mx-auto mb-2 opacity-40" /> No branches yet.
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="New branch">
        <div className="space-y-3">
          <div>
            <label className="label">Name</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Code (unique)</label>
            <input
              value={form.code}
              onChange={(e) =>
                setForm({ ...form, code: e.target.value.toUpperCase() })
              }
              className="input"
              placeholder="WLD"
            />
          </div>
          <div>
            <label className="label">Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="input"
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
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isMain}
              onChange={(e) => setForm({ ...form, isMain: e.target.checked })}
              className="h-4 w-4 accent-brand-500"
            />{" "}
            Set as main branch
          </label>
          <button
            onClick={create}
            disabled={!form.name || !form.code}
            className="btn-primary w-full"
          >
            Create branch
          </button>
        </div>
      </Modal>
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  QrCode,
  Plus,
  RefreshCw,
  Download,
  Trash2,
  Copy,
  Table2,
  Printer,
} from "lucide-react";
import { api, errMsg, money } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, Modal, Confirm } from "../../components/ui";
import { PageHeader } from "../../components/Page";

// Print all table QRs onto a single sheet for laminating.
function printSheet(tables) {
  const win = window.open("", "_blank");
  if (!win) return toast.error("Pop-up blocked");
  win.document.write(`
    <html><head><title>Table QR codes</title>
    <style>
      body{font-family:Inter,Arial,sans-serif;padding:24px;color:#111}
      h1{font-size:18px}
      .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
      .card{border:1px solid #ddd;border-radius:12px;padding:14px;text-align:center;page-break-inside:avoid}
      .card img{width:150px;height:150px}
      .label{font-weight:700;font-size:16px;margin-top:6px}
      .branch{font-size:11px;color:#666}
    </style></head><body>
    <h1>Scan to order at your table</h1>
    <div class="grid">
      ${tables.map((t) => `<div class="card"><img src="${t.qrDataUrl}" /><div class="label">${t.label}</div><div class="branch">${t.branch?.name || ""}</div></div>`).join("")}
    </div>
    </body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 400);
}

export default function Tables() {
  const [tables, setTables] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [seats, setSeats] = useState(4);
  const [branchId, setBranchId] = useState("");
  const [del, setDel] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/tables");
      setTables(data.tables);
      setBranches(data.branches);
      if (!branchId && data.branches[0]) setBranchId(data.branches[0].id);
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
      await api.post("/admin/tables", {
        label,
        seats: Number(seats),
        branchId,
      });
      toast.success("Table created with QR code");
      setAddOpen(false);
      setLabel("");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const rotate = async (t) => {
    try {
      await api.post(`/admin/tables/${t.id}/rotate`);
      toast.success("QR token rotated — reprint this table's code");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/admin/tables/${del.id}`);
      toast.success("Table removed");
      setDel(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const downloadQr = async (t) => {
    const res = await api.get(`/admin/tables/${t.id}/qr.png`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `table-${t.label}.png`;
    a.click();
    URL.revokeObjectURL(url);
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
        title="QR Table Ordering"
        subtitle="Print a QR per table. Guests scan, order from their phone, and the order lands in your kitchen."
        actions={
          <>
            <button
              onClick={() =>
                printSheet(tables.filter((t) => t.status !== "INACTIVE"))
              }
              className="btn-ghost"
            >
              <Printer size={15} /> Print all
            </button>
            <button onClick={() => setAddOpen(true)} className="btn-primary">
              <Plus size={15} /> Add table
            </button>
          </>
        }
      />

      {branches.length === 0 && (
        <div className="card p-4 text-sm text-neutral-400">
          Create a branch first (Branches page) before adding tables.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tables.map((t) => (
          <div key={t.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-lg font-bold">{t.label}</p>
                <p className="text-xs text-neutral-500">
                  {t.branch?.name} · {t.seats} seats
                </p>
              </div>
              <span
                className={`badge ${t.status === "AVAILABLE" ? "bg-emerald-500/15 text-emerald-300" : t.status === "OCCUPIED" ? "bg-amber-500/15 text-amber-300" : "bg-white/10 text-neutral-400"}`}
              >
                {t.status}
              </span>
            </div>
            <button
              onClick={() => setDetail(t)}
              className="mt-3 block w-full rounded-xl bg-white p-2"
            >
              <img
                src={t.qrDataUrl}
                alt={`QR ${t.label}`}
                className="mx-auto h-40 w-40"
              />
            </button>
            {t.orders?.length > 0 && (
              <p className="mt-2 text-xs text-brand-400">
                {t.orders.length} active order(s)
              </p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => downloadQr(t)}
                className="btn-ghost flex-1 px-2 py-1.5 text-xs"
              >
                <Download size={12} /> PNG
              </button>
              <button
                onClick={() => rotate(t)}
                className="btn-ghost px-2 py-1.5 text-xs"
                title="Invalidate old QR"
              >
                <RefreshCw size={12} />
              </button>
              <button
                onClick={() => setDel(t)}
                className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/10"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {tables.length === 0 && (
          <div className="col-span-full py-16 text-center text-neutral-500">
            <QrCode className="mx-auto mb-2 opacity-40" /> No tables yet. Add
            your first table to start QR ordering.
          </div>
        )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add table">
        <div className="space-y-3">
          <div>
            <label className="label">Label</label>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="input"
              placeholder="T5"
            />
          </div>
          <div>
            <label className="label">Seats</label>
            <input
              type="number"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              className="input"
            />
          </div>
          <div>
            <label className="label">Branch</label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="input"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={create}
            disabled={!label || !branchId}
            className="btn-primary w-full"
          >
            Create table
          </button>
        </div>
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={`Table ${detail?.label || ""}`}
      >
        {detail && (
          <div className="text-center">
            <img
              src={detail.qrDataUrl}
              alt="QR"
              className="mx-auto h-64 w-64 rounded-xl bg-white p-3"
            />
            <p className="mt-3 break-all text-xs text-neutral-500">
              {detail.url}
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(detail.url);
                  toast.success("Link copied");
                }}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                <Copy size={13} /> Copy link
              </button>
              <button
                onClick={() => window.open(detail.url, "_blank")}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                <Table2 size={13} /> Test
              </button>
            </div>
            {detail.orders?.length > 0 && (
              <div className="mt-4 space-y-1 text-left">
                {detail.orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex justify-between rounded-lg bg-white/5 px-3 py-2 text-xs"
                  >
                    <span>{o.orderNumber}</span>
                    <span className="text-neutral-400">
                      {o.status} · {money(o.totalAmount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Confirm
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={remove}
        title="Delete table"
        message={`Delete table ${del?.label}? Its QR code will stop working.`}
      />
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  MessageCircle,
  Save,
  Send,
  CheckCircle2,
  AlertTriangle,
  Eye,
} from "lucide-react";
import { api, errMsg } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner } from "../../components/ui";
import { PageHeader } from "../../components/Page";

const STATUS_STYLES = {
  SENT: "bg-emerald-500/15 text-emerald-300",
  FAILED: "bg-red-500/15 text-red-300",
  PREVIEW: "bg-sky-500/15 text-sky-300",
  PENDING: "bg-amber-500/15 text-amber-300",
};

export default function WhatsApp() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    phoneNumberId: "",
    businessAccountId: "",
    accessToken: "",
    orderTemplate: "",
    statusTemplate: "",
    isEnabled: false,
  });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/whatsapp");
      setData(data);
      setForm({
        phoneNumberId: data.config.phoneNumberId || "",
        businessAccountId: data.config.businessAccountId || "",
        accessToken: "",
        orderTemplate: data.config.orderTemplate || "",
        statusTemplate: data.config.statusTemplate || "",
        isEnabled: data.config.isEnabled,
      });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line

  const save = async () => {
    try {
      const payload = { ...form };
      if (!payload.accessToken) delete payload.accessToken; // keep existing token
      await api.patch("/whatsapp", payload);
      toast.success("WhatsApp settings saved");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (loading || !data)
    return (
      <div className="flex justify-center py-24">
        <Spinner className="text-brand-500" />
      </div>
    );

  const { config, messages } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="WhatsApp Business"
        subtitle="Automated order confirmations and delivery updates to customers."
        actions={
          <span
            className={`badge ${config.connected ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}
          >
            {config.connected ? (
              <>
                <CheckCircle2 size={13} /> Connected
              </>
            ) : (
              <>
                <AlertTriangle size={13} /> Not connected
              </>
            )}
          </span>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card space-y-3 p-5">
          <h3 className="font-semibold">Cloud API credentials</h3>
          <p className="text-xs text-neutral-500">
            From your Meta WhatsApp Business app. The access token is stored
            securely and never returned to the browser.
          </p>
          <div>
            <label className="label">Phone number ID</label>
            <input
              value={form.phoneNumberId}
              onChange={(e) =>
                setForm({ ...form, phoneNumberId: e.target.value })
              }
              className="input"
            />
          </div>
          <div>
            <label className="label">Business account ID</label>
            <input
              value={form.businessAccountId}
              onChange={(e) =>
                setForm({ ...form, businessAccountId: e.target.value })
              }
              className="input"
            />
          </div>
          <div>
            <label className="label">
              Access token{" "}
              {config.hasToken && (
                <span className="text-emerald-400">(stored)</span>
              )}
            </label>
            <input
              type="password"
              value={form.accessToken}
              onChange={(e) =>
                setForm({ ...form, accessToken: e.target.value })
              }
              placeholder={
                config.hasToken ? "Leave blank to keep current token" : "EAAG…"
              }
              className="input"
            />
          </div>
          <label className="flex items-center justify-between rounded-xl bg-white/5 p-3">
            <span className="text-sm">Enable WhatsApp notifications</span>
            <input
              type="checkbox"
              checked={form.isEnabled}
              onChange={(e) =>
                setForm({ ...form, isEnabled: e.target.checked })
              }
              className="h-5 w-5 accent-brand-500"
            />
          </label>
          {!config.connected && (
            <p className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-300">
              Without credentials, messages are saved as PREVIEW only — nothing
              is sent. Connect a real number to deliver messages.
            </p>
          )}
          <button onClick={save} className="btn-primary w-full">
            <Save size={15} /> Save settings
          </button>
        </div>

        <div className="card space-y-3 p-5">
          <h3 className="font-semibold">Message templates</h3>
          <p className="text-xs text-neutral-500">
            Placeholders: {"{orderNumber}"}, {"{total}"}, {"{status}"},{" "}
            {"{restaurant}"}
          </p>
          <div>
            <label className="label">Order confirmation</label>
            <textarea
              value={form.orderTemplate}
              onChange={(e) =>
                setForm({ ...form, orderTemplate: e.target.value })
              }
              rows={3}
              className="input"
            />
          </div>
          <div>
            <label className="label">Status update</label>
            <textarea
              value={form.statusTemplate}
              onChange={(e) =>
                setForm({ ...form, statusTemplate: e.target.value })
              }
              rows={3}
              className="input"
            />
          </div>
          <button onClick={save} className="btn-ghost w-full">
            <Send size={15} /> Save templates
          </button>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <div className="flex items-center gap-2 p-4">
          <MessageCircle size={16} className="text-emerald-400" />
          <h3 className="font-semibold">Recent messages</h3>
        </div>
        <table className="table-base">
          <thead>
            <tr>
              <th>To</th>
              <th>Event</th>
              <th>Message</th>
              <th>Status</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {messages.map((m) => (
              <tr key={m.id}>
                <td className="font-mono text-xs">+{m.toPhone}</td>
                <td className="text-xs text-neutral-400">{m.event || "—"}</td>
                <td className="max-w-[340px] truncate text-neutral-300">
                  {m.body}
                </td>
                <td>
                  <span
                    className={`badge ${STATUS_STYLES[m.status] || "bg-white/10"}`}
                  >
                    {m.status === "PREVIEW" && <Eye size={11} />} {m.status}
                  </span>
                </td>
                <td className="text-xs text-neutral-500">
                  {new Date(m.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
            {messages.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-neutral-500">
                  No messages sent yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

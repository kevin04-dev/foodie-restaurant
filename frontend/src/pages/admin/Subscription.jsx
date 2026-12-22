import { useEffect, useState } from "react";
import {
  CreditCard,
  Check,
  Calendar,
  Download,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { api, errMsg, money } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, Modal, Confirm } from "../../components/ui";
import { PageHeader, StatCard } from "../../components/Page";

const STATUS_STYLES = {
  ACTIVE: "bg-emerald-500/15 text-emerald-300",
  TRIALING: "bg-sky-500/15 text-sky-300",
  PAST_DUE: "bg-amber-500/15 text-amber-300",
  CANCELLED: "bg-rose-500/15 text-rose-300",
  SUSPENDED: "bg-red-500/15 text-red-300",
};

export default function Subscription() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [payInvoice, setPayInvoice] = useState(null);
  const [phone, setPhone] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/subscription/current");
      setData(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line

  const choose = async (plan) => {
    try {
      await api.post("/subscription/subscribe", { planId: plan.id });
      toast.success(`Switched to ${plan.name}`);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const pay = async () => {
    try {
      const { data: r } = await api.post(
        `/subscription/invoices/${payInvoice.id}/pay`,
        { phone },
      );
      toast.success(r.message || "STK push sent");
      setPayInvoice(null);
      setPhone("");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const cancel = async () => {
    try {
      await api.post("/subscription/cancel");
      toast.success("Subscription will cancel at period end");
      setCancelOpen(false);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const resume = async () => {
    try {
      await api.post("/subscription/resume");
      toast.success("Subscription resumed");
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

  const { subscription, plan, plans, access } = data;
  const pendingInvoice = subscription?.invoices?.find(
    (i) => i.status === "PENDING",
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscription & Billing"
        subtitle="Your plan, invoices and renewal status."
      />

      {!access.allowed && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <AlertTriangle size={16} /> {access.reason}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Sparkles}
          label="Current plan"
          value={plan?.name || "None"}
        />
        <StatCard
          icon={Check}
          accent={subscription?.status === "ACTIVE" ? "emerald" : "amber"}
          label="Status"
          value={subscription?.status || "—"}
        />
        <StatCard
          icon={Calendar}
          accent="sky"
          label="Renews"
          value={
            subscription
              ? new Date(subscription.currentPeriodEnd).toLocaleDateString()
              : "—"
          }
        />
        <StatCard
          icon={CreditCard}
          accent="violet"
          label="Price"
          value={
            plan
              ? `${money(plan.price)}/${plan.interval === "YEARLY" ? "yr" : "mo"}`
              : "—"
          }
        />
      </div>

      {pendingInvoice && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">Invoice {pendingInvoice.reference}</p>
            <p className="text-sm text-neutral-500">
              {money(pendingInvoice.amount)} · due now
            </p>
          </div>
          <button
            onClick={() => setPayInvoice(pendingInvoice)}
            className="btn-primary"
          >
            <CreditCard size={15} /> Pay with M-Pesa
          </button>
        </div>
      )}

      <div>
        <h3 className="mb-3 font-display text-lg font-bold">Plans</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((p) => {
            const current = subscription?.planId === p.id;
            return (
              <div
                key={p.id}
                className={`card p-5 ${current ? "border-brand-500/50" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-lg font-bold">{p.name}</h4>
                  {current && (
                    <span className="badge bg-brand-500/15 text-brand-300">
                      Current
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-neutral-500">{p.description}</p>
                <p className="mt-3 font-display text-2xl font-bold">
                  {money(p.price)}
                  <span className="text-sm font-normal text-neutral-500">
                    /{p.interval === "YEARLY" ? "yr" : "mo"}
                  </span>
                </p>
                <ul className="mt-3 space-y-1.5 text-sm text-neutral-400">
                  {(p.features || []).map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check size={14} className="text-emerald-400" /> {f}
                    </li>
                  ))}
                  {p.maxBranches && (
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-emerald-400" /> Up to{" "}
                      {p.maxBranches} branches
                    </li>
                  )}
                  {p.maxStaff && (
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-emerald-400" /> Up to{" "}
                      {p.maxStaff} staff
                    </li>
                  )}
                </ul>
                <button
                  onClick={() => choose(p)}
                  disabled={current}
                  className={`mt-4 w-full ${current ? "btn-ghost" : "btn-primary"}`}
                >
                  {current ? "Current plan" : "Choose plan"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {subscription && (
        <div className="card overflow-x-auto">
          <div className="flex items-center justify-between p-4">
            <h3 className="font-semibold">Billing history</h3>
            {subscription.cancelAtPeriodEnd ? (
              <button
                onClick={resume}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                Resume subscription
              </button>
            ) : (
              <button
                onClick={() => setCancelOpen(true)}
                className="btn-ghost px-3 py-1.5 text-xs text-red-300"
              >
                Cancel at period end
              </button>
            )}
          </div>
          <table className="table-base">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Period</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Paid</th>
              </tr>
            </thead>
            <tbody>
              {(subscription.invoices || []).map((inv) => (
                <tr key={inv.id}>
                  <td className="font-mono text-xs">{inv.reference}</td>
                  <td className="text-neutral-400">
                    {new Date(inv.periodStart).toLocaleDateString()} –{" "}
                    {new Date(inv.periodEnd).toLocaleDateString()}
                  </td>
                  <td className="font-semibold">{money(inv.amount)}</td>
                  <td>
                    <span
                      className={`badge ${STATUS_STYLES[inv.status] || "bg-white/10"}`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="text-neutral-500">
                    {inv.paidAt
                      ? new Date(inv.paidAt).toLocaleDateString()
                      : "—"}
                  </td>
                </tr>
              ))}
              {(!subscription.invoices ||
                subscription.invoices.length === 0) && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500">
                    No invoices yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!payInvoice}
        onClose={() => setPayInvoice(null)}
        title="Pay invoice with M-Pesa"
      >
        <p className="text-sm text-neutral-400">
          Amount:{" "}
          <span className="font-bold text-brand-400">
            {money(payInvoice?.amount)}
          </span>
        </p>
        <label className="label mt-3">M-Pesa phone</label>
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="07XXXXXXXX"
          className="input"
        />
        <p className="mt-2 text-xs text-neutral-500">
          You'll receive an STK push. The invoice is marked paid only after
          M-Pesa confirms.
        </p>
        <button
          onClick={pay}
          disabled={phone.length < 9}
          className="btn-primary mt-3 w-full"
        >
          Send STK push
        </button>
      </Modal>

      <Confirm
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={cancel}
        title="Cancel subscription"
        message="Your plan stays active until the end of the current billing period, then won't renew."
        confirmLabel="Cancel at period end"
      />
    </div>
  );
}

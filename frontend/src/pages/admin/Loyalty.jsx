import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Gift,
  Plus,
  Trash2,
  Save,
  Users,
  Coins,
  Star,
  Award,
} from "lucide-react";
import { api, errMsg, money } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, Modal, Confirm } from "../../components/ui";
import { PageHeader, StatCard } from "../../components/Page";

const TIER_COLORS = {
  BRONZE: "bg-amber-700/20 text-amber-300",
  SILVER: "bg-slate-400/20 text-slate-200",
  GOLD: "bg-yellow-500/20 text-yellow-300",
  PLATINUM: "bg-violet-500/20 text-violet-300",
};

export default function Loyalty() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [deleteReward, setDeleteReward] = useState(null);
  const settingsForm = useForm();
  const rewardForm = useForm();

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/loyalty/settings");
      setData(data);
      settingsForm.reset({
        isActive: data.program.isActive,
        pointsPerCurrency: Number(data.program.pointsPerCurrency),
        pointValue: Number(data.program.pointValue),
        minRedeemPoints: data.program.minRedeemPoints,
        silverThreshold: data.program.silverThreshold,
        goldThreshold: data.program.goldThreshold,
        platinumThreshold: data.program.platinumThreshold,
        referralBonus: data.program.referralBonus,
        pointsExpiryDays: data.program.pointsExpiryDays,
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

  const saveSettings = async (v) => {
    try {
      await api.patch("/admin/loyalty/settings", {
        ...v,
        pointsPerCurrency: Number(v.pointsPerCurrency),
        pointValue: Number(v.pointValue),
        minRedeemPoints: Number(v.minRedeemPoints),
        silverThreshold: Number(v.silverThreshold),
        goldThreshold: Number(v.goldThreshold),
        platinumThreshold: Number(v.platinumThreshold),
        referralBonus: Number(v.referralBonus),
        pointsExpiryDays: Number(v.pointsExpiryDays),
      });
      toast.success("Loyalty settings saved");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const createReward = async (v) => {
    try {
      await api.post("/admin/loyalty/rewards", {
        name: v.name,
        description: v.description,
        type: v.type,
        pointsCost: Number(v.pointsCost),
        discountValue: v.type === "DISCOUNT" ? Number(v.discountValue) : null,
        discountType: v.discountType || "FIXED",
      });
      toast.success("Reward created");
      setRewardOpen(false);
      rewardForm.reset();
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const removeReward = async () => {
    try {
      await api.delete(`/admin/loyalty/rewards/${deleteReward.id}`);
      toast.success("Reward removed");
      setDeleteReward(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const toggleReward = async (r) => {
    await api.patch(`/admin/loyalty/rewards/${r.id}`, {
      isActive: !r.isActive,
    });
    load();
  };

  if (loading || !data)
    return (
      <div className="flex justify-center py-24">
        <Spinner className="text-brand-500" />
      </div>
    );

  const { program, rewards, accounts, stats } = data;
  const type = rewardForm.watch("type");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Loyalty Programme"
        subtitle="Points, tiers, rewards and referrals — configured for your restaurant."
        actions={
          <button onClick={() => setRewardOpen(true)} className="btn-primary">
            <Plus size={15} /> New reward
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label="Members" value={stats.members} />
        <StatCard
          icon={Coins}
          accent="amber"
          label="Points issued"
          value={stats.pointsIssued.toLocaleString()}
        />
        <StatCard
          icon={Gift}
          accent="violet"
          label="Points redeemed"
          value={stats.pointsRedeemed.toLocaleString()}
        />
        <StatCard
          icon={Star}
          accent="emerald"
          label="Outstanding"
          value={stats.pointsOutstanding.toLocaleString()}
          hint={`≈ ${money(stats.pointsOutstanding * Number(program.pointValue))}`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={settingsForm.handleSubmit(saveSettings)}
          className="card space-y-3 p-5"
        >
          <h3 className="font-semibold">Program settings</h3>
          <label className="flex items-center justify-between rounded-xl bg-white/5 p-3">
            <span className="text-sm">Programme active</span>
            <input
              type="checkbox"
              {...settingsForm.register("isActive")}
              className="h-5 w-5 accent-brand-500"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">KES per 1 point</label>
              <input
                type="number"
                {...settingsForm.register("pointsPerCurrency")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Value per point (KES)</label>
              <input
                type="number"
                step="0.1"
                {...settingsForm.register("pointValue")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Min redeem points</label>
              <input
                type="number"
                {...settingsForm.register("minRedeemPoints")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Referral bonus (pts)</label>
              <input
                type="number"
                {...settingsForm.register("referralBonus")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Silver at (pts)</label>
              <input
                type="number"
                {...settingsForm.register("silverThreshold")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Gold at (pts)</label>
              <input
                type="number"
                {...settingsForm.register("goldThreshold")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Platinum at (pts)</label>
              <input
                type="number"
                {...settingsForm.register("platinumThreshold")}
                className="input"
              />
            </div>
            <div>
              <label className="label">Points expiry (days)</label>
              <input
                type="number"
                {...settingsForm.register("pointsExpiryDays")}
                className="input"
              />
            </div>
          </div>
          <button className="btn-primary w-full">
            <Save size={15} /> Save settings
          </button>
        </form>

        <div className="card p-5">
          <h3 className="mb-3 font-semibold">Rewards catalogue</h3>
          <div className="space-y-2">
            {rewards.length === 0 && (
              <p className="py-6 text-center text-sm text-neutral-500">
                No rewards yet.
              </p>
            )}
            {rewards.map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-3 rounded-xl bg-white/[0.02] p-3"
              >
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-500/10 text-brand-400">
                  <Gift size={16} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{r.name}</p>
                  <p className="text-[11px] text-neutral-500">
                    {r.pointsCost} pts ·{" "}
                    {r.type === "DISCOUNT"
                      ? `${r.discountType === "PERCENTAGE" ? `${Number(r.discountValue)}%` : money(r.discountValue)} off`
                      : "Free item"}
                  </p>
                </div>
                <button
                  onClick={() => toggleReward(r)}
                  className={`badge ${r.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-neutral-400"}`}
                >
                  {r.isActive ? "Active" : "Off"}
                </button>
                <button
                  onClick={() => setDeleteReward(r)}
                  className="rounded-md p-1 text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <div className="p-4">
          <h3 className="font-semibold">Members</h3>
        </div>
        <table className="table-base">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Tier</th>
              <th>Points</th>
              <th>Lifetime</th>
              <th>Referral code</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id}>
                <td>
                  <p className="font-medium">{a.customer?.user?.name}</p>
                  <p className="text-xs text-neutral-500">
                    {a.customer?.user?.email}
                  </p>
                </td>
                <td>
                  <span className={`badge ${TIER_COLORS[a.tier]}`}>
                    {a.tier}
                  </span>
                </td>
                <td className="font-semibold text-brand-400">{a.points}</td>
                <td className="text-neutral-400">{a.lifetimePoints}</td>
                <td className="font-mono text-xs text-neutral-400">
                  {a.referralCode}
                </td>
              </tr>
            ))}
            {accounts.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-neutral-500">
                  No members yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={rewardOpen}
        onClose={() => setRewardOpen(false)}
        title="Create reward"
      >
        <form
          onSubmit={rewardForm.handleSubmit(createReward)}
          className="space-y-3"
        >
          <div>
            <label className="label">Name</label>
            <input
              {...rewardForm.register("name", { required: true })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Description</label>
            <input {...rewardForm.register("description")} className="input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Type</label>
              <select {...rewardForm.register("type")} className="input">
                <option value="DISCOUNT">Discount</option>
                <option value="FREE_ITEM">Free item</option>
              </select>
            </div>
            <div>
              <label className="label">Points cost</label>
              <input
                type="number"
                {...rewardForm.register("pointsCost", { required: true })}
                className="input"
              />
            </div>
          </div>
          {type === "DISCOUNT" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Discount value</label>
                <input
                  type="number"
                  {...rewardForm.register("discountValue")}
                  className="input"
                />
              </div>
              <div>
                <label className="label">Discount type</label>
                <select
                  {...rewardForm.register("discountType")}
                  className="input"
                >
                  <option value="FIXED">Fixed (KES)</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </select>
              </div>
            </div>
          )}
          <button className="btn-primary w-full">Create reward</button>
        </form>
      </Modal>

      <Confirm
        open={!!deleteReward}
        onClose={() => setDeleteReward(null)}
        onConfirm={removeReward}
        title="Delete reward"
        message={`Remove "${deleteReward?.name}"?`}
      />
    </div>
  );
}

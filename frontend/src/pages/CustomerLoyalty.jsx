import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Gem,
  Gift,
  Copy,
  Users,
  TrendingUp,
  History,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { api, errMsg, money } from "../services/api";
import { toast } from "../store/ui";
import { Spinner, EmptyState } from "../components/ui";

const TIER_STYLES = {
  BRONZE: "from-amber-700 to-amber-500 text-amber-50",
  SILVER: "from-slate-500 to-slate-300 text-slate-900",
  GOLD: "from-yellow-600 to-amber-400 text-yellow-950",
  PLATINUM: "from-violet-600 to-fuchsia-400 text-white",
};

export default function CustomerLoyalty() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/loyalty");
      setData(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const redeem = async (reward) => {
    setRedeeming(reward.id);
    try {
      const { data: r } = await api.post("/loyalty/redeem", {
        rewardId: reward.id,
      });
      toast.success(
        r.couponCode
          ? `Redeemed! Use coupon ${r.couponCode} at checkout`
          : `Redeemed "${reward.name}"`,
      );
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setRedeeming(null);
    }
  };

  if (loading)
    return (
      <div className="container-x flex justify-center py-20">
        <Spinner className="text-brand-500" />
      </div>
    );

  if (!data)
    return (
      <div className="container-x py-10">
        <EmptyState
          icon={Gem}
          title="Loyalty unavailable"
          subtitle="Sign in as a customer to view your rewards."
        />
      </div>
    );

  const { account, program, rewards, history, referrals } = data;

  return (
    <div className="container-x py-10">
      <h1 className="font-display text-3xl font-bold">Loyalty &amp; Rewards</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Earn points on every order and unlock rewards.
      </p>

      {/* Member card */}
      <div
        className={`mt-6 overflow-hidden rounded-3xl bg-gradient-to-br p-6 shadow-soft ${TIER_STYLES[account.tier]}`}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
              {account.tier} member
            </p>
            <p className="mt-1 font-display text-5xl font-extrabold">
              {account.points.toLocaleString()}
            </p>
            <p className="text-sm opacity-80">points available</p>
          </div>
          <Gem size={40} className="opacity-70" />
        </div>
        {account.nextTier && (
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs opacity-90">
              <span>Progress to {account.nextTier.name}</span>
              <span>
                {account.lifetimePoints.toLocaleString()} /{" "}
                {account.nextTier.at.toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/20">
              <div
                className="h-full rounded-full bg-white/90"
                style={{ width: `${account.progress}%` }}
              />
            </div>
          </div>
        )}
        <div className="mt-5 flex items-center justify-between rounded-xl bg-black/10 px-3 py-2 text-sm">
          <span className="opacity-80">Your referral code</span>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(account.referralCode);
              toast.success("Referral code copied");
            }}
            className="inline-flex items-center gap-1 font-mono font-bold"
          >
            {account.referralCode} <Copy size={13} />
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="card p-4 text-sm">
          <p className="text-neutral-500">Earning rate</p>
          <p className="font-semibold">
            1 point per {money(program.pointsPerCurrency)}
          </p>
        </div>
        <div className="card p-4 text-sm">
          <p className="text-neutral-500">Point value</p>
          <p className="font-semibold">{money(program.pointValue)} each</p>
        </div>
        <div className="card p-4 text-sm">
          <p className="text-neutral-500">Referral bonus</p>
          <p className="font-semibold">{program.referralBonus} pts each way</p>
        </div>
      </div>

      {/* Rewards */}
      <section className="mt-8">
        <div className="flex items-center gap-2">
          <Gift size={18} className="text-brand-400" />
          <h2 className="font-display text-xl font-bold">Redeem rewards</h2>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rewards.map((r) => {
            const affordable = account.points >= r.pointsCost;
            return (
              <div key={r.id} className="card p-4">
                <p className="font-semibold">{r.name}</p>
                <p className="mt-0.5 text-sm text-neutral-500">
                  {r.description}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="badge bg-brand-500/10 text-brand-300">
                    {r.pointsCost} pts
                  </span>
                  <button
                    onClick={() => redeem(r)}
                    disabled={!affordable || redeeming === r.id}
                    className={
                      affordable
                        ? "btn-primary px-3 py-1.5 text-xs"
                        : "btn-ghost px-3 py-1.5 text-xs"
                    }
                  >
                    {redeeming === r.id
                      ? "Redeeming…"
                      : affordable
                        ? "Redeem"
                        : "Need more"}
                  </button>
                </div>
              </div>
            );
          })}
          {rewards.length === 0 && (
            <p className="text-sm text-neutral-500">
              No rewards available yet.
            </p>
          )}
        </div>
      </section>

      {/* Referrals */}
      <section className="mt-8">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-brand-400" />
          <h2 className="font-display text-xl font-bold">Referrals</h2>
        </div>
        <div className="mt-3 card divide-y divide-white/5">
          {referrals.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between p-3 text-sm"
            >
              <span className="text-neutral-400">
                Friend{" "}
                {r.refereeAccountId
                  ? `#${r.refereeAccountId.slice(0, 6)}`
                  : "invited"}
              </span>
              <span
                className={`badge ${r.status === "COMPLETED" ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-neutral-300"}`}
              >
                {r.status === "COMPLETED" ? <CheckCircle2 size={11} /> : null}{" "}
                {r.status}
              </span>
            </div>
          ))}
          {referrals.length === 0 && (
            <p className="p-4 text-sm text-neutral-500">
              Share your code{" "}
              <span className="font-mono font-bold">
                {account.referralCode}
              </span>{" "}
              — you both earn {program.referralBonus} points after their first
              order.
            </p>
          )}
        </div>
      </section>

      {/* History */}
      <section className="mt-8">
        <div className="flex items-center gap-2">
          <History size={18} className="text-brand-400" />
          <h2 className="font-display text-xl font-bold">Points history</h2>
        </div>
        <div className="mt-3 card divide-y divide-white/5">
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between p-3 text-sm"
            >
              <div>
                <p className="font-medium">{h.reason}</p>
                <p className="text-xs text-neutral-500">
                  {new Date(h.createdAt).toLocaleString()}
                </p>
              </div>
              <span
                className={`font-semibold ${h.points >= 0 ? "text-emerald-400" : "text-rose-400"}`}
              >
                {h.points >= 0 ? "+" : ""}
                {h.points}
              </span>
            </div>
          ))}
          {history.length === 0 && (
            <p className="p-4 text-sm text-neutral-500">
              No points activity yet. Place an order to start earning!
            </p>
          )}
        </div>
      </section>

      <div className="mt-8">
        <Link to="/menu" className="btn-primary">
          <ArrowRight size={16} /> Start earning — browse the menu
        </Link>
      </div>
    </div>
  );
}

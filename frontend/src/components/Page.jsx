import { clsx } from "clsx";
import { TrendingUp, TrendingDown } from "lucide-react";

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {subtitle && <p className="text-sm text-neutral-500">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  trend,
  accent = "brand",
}) {
  const accents = {
    brand: "text-brand-400 bg-brand-500/10",
    emerald: "text-emerald-400 bg-emerald-500/10",
    sky: "text-sky-400 bg-sky-500/10",
    violet: "text-violet-400 bg-violet-500/10",
    amber: "text-amber-400 bg-amber-500/10",
    rose: "text-rose-400 bg-rose-500/10",
  };
  const up = typeof trend === "number" && trend >= 0;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        {Icon && (
          <span
            className={clsx(
              "grid h-10 w-10 place-items-center rounded-xl",
              accents[accent],
            )}
          >
            <Icon size={18} />
          </span>
        )}
        {typeof trend === "number" && (
          <span
            className={clsx(
              "inline-flex items-center gap-1 text-xs font-semibold",
              up ? "text-emerald-400" : "text-rose-400",
            )}
          >
            {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p className="mt-3 text-xs uppercase tracking-wide text-neutral-500">
        {label}
      </p>
      <p className="font-display text-2xl font-bold">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}
    </div>
  );
}

// Lightweight tab bar used by admin pages.
export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={clsx(
            "rounded-xl px-4 py-2 text-sm font-medium transition",
            active === t.key
              ? "bg-brand-500 text-white"
              : "bg-white/5 text-neutral-300 hover:bg-white/10",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

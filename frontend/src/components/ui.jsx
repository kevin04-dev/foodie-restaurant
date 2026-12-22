import { clsx } from "clsx";
import {
  Loader2,
  Star,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  PackageOpen,
  UtensilsCrossed,
} from "lucide-react";
import { useToast } from "../store/ui";
import { useEffect, useMemo, useRef, useState } from "react";

export function Spinner({ className }) {
  return <Loader2 className={clsx("animate-spin", className)} />;
}

// Genuine countdown to a real expiry timestamp (e.g. an active coupon's
// expiresAt). Shows zeros once the deadline passes — nothing is simulated.
export function Countdown({ to, className = "" }) {
  const target = to ? new Date(to).getTime() : null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const diff = Math.max(0, target - now);
  if (diff === 0) return null;
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const box = (v, l) => (
    <span className="inline-flex flex-col items-center rounded-lg bg-black/30 px-2 py-1">
      <b className="font-display text-base leading-none">{String(v).padStart(2, "0")}</b>
      <span className="text-[9px] uppercase tracking-wide opacity-70">{l}</span>
    </span>
  );
  return (
    <span className={clsx("inline-flex items-center gap-1.5", className)}>
      {d > 0 && box(d, "days")}
      {box(h, "hrs")}
      {box(m, "min")}
      {box(s, "sec")}
    </span>
  );
}

export function SkeletonCard() {
  return (
    <div className="card p-4">
      <div className="skeleton h-44 w-full" />
      <div className="mt-4 skeleton h-4 w-3/4" />
      <div className="mt-2 skeleton h-4 w-1/2" />
    </div>
  );
}

export function Rating({ value = 0, count, size = 14 }) {
  // Rating of 0 means "not yet rated" — show neutral text instead of 0.0 stars.
  if (!value)
    return (
      <span className="inline-flex items-center gap-1">
        <Star size={size} className="text-neutral-600" />
        <span className="text-xs text-neutral-500">New</span>
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-amber-400">
      <Star size={size} fill="currentColor" />
      <span className="text-xs font-semibold text-neutral-300">
        {Number(value).toFixed(1)}
      </span>
      {count != null && (
        <span className="text-xs text-neutral-500">({count})</span>
      )}
    </span>
  );
}

export function EmptyState({
  icon: Icon = PackageOpen,
  title,
  subtitle,
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] py-16 px-6 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-white/5 text-brand-400">
        <Icon size={26} />
      </div>
      <h3 className="text-lg font-semibold text-neutral-200">{title}</h3>
      {subtitle && (
        <p className="mt-1 max-w-sm text-sm text-neutral-500">{subtitle}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className={clsx(
          "relative w-full rounded-t-3xl sm:rounded-2xl border border-white/10 bg-ink-800 shadow-2xl animate-fade-up max-h-[90vh] overflow-y-auto",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-white/10 bg-ink-800/95 px-5 py-4 backdrop-blur">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Toaster() {
  const { toasts, remove } = useToast();
  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info };
  const colors = {
    success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    error: "border-red-500/30 bg-red-500/10 text-red-300",
    info: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  };
  return (
    <div className="fixed bottom-4 right-4 z-[200] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const Icon = icons[t.type] || Info;
        return (
          <div
            key={t.id}
            className={clsx(
              "flex items-start gap-3 rounded-xl border px-4 py-3 shadow-soft backdrop-blur animate-fade-up",
              colors[t.type],
            )}
          >
            <Icon size={18} className="mt-0.5 shrink-0" />
            <p className="flex-1 text-sm text-neutral-100">{t.message}</p>
            <button
              onClick={() => remove(t.id)}
              className="text-neutral-500 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function StatusBadge({ status }) {
  const map = {
    PENDING: "bg-amber-500/15 text-amber-300",
    CONFIRMED: "bg-sky-500/15 text-sky-300",
    PREPARING: "bg-violet-500/15 text-violet-300",
    READY_FOR_PICKUP: "bg-indigo-500/15 text-indigo-300",
    OUT_FOR_DELIVERY: "bg-brand-500/15 text-brand-300",
    DELIVERED: "bg-emerald-500/15 text-emerald-300",
    CANCELLED: "bg-red-500/15 text-red-300",
    PAID: "bg-emerald-500/15 text-emerald-300",
    FAILED: "bg-red-500/15 text-red-300",
    REFUNDED: "bg-fuchsia-500/15 text-fuchsia-300",
  };
  return (
    <span
      className={clsx("badge", map[status] || "bg-white/10 text-neutral-300")}
    >
      {String(status).replaceAll("_", " ")}
    </span>
  );
}

export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  message,
  danger = true,
  confirmLabel = "Confirm",
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm text-neutral-400">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          className={danger ? "btn-danger" : "btn-primary"}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

// A resilient food image. If the remote URL is missing, dead, blocked by the
// browser (ORB/CORP) or times out, it renders an on-brand neutral placeholder
// instead of a broken-image icon. It never swaps in a *different* dish's photo,
// so the picture shown is always either the real product image or an honest
// "image unavailable" tile.
export function FoodImage({
  src,
  alt = "",
  className = "",
  imgClassName = "",
  sizes,
  eager = false,
  ...rest
}) {
  const imgRef = useRef(null);
  const [state, setState] = useState(src ? "loading" : "missing");

  // Responsive delivery: the catalogue stores one 800px URL, but a grid tile only
  // needs ~320px. When the URL is a resize-capable Unsplash URL we derive a
  // width-based srcset (no extra DB columns) so phones download a third of the
  // bytes and big screens stay sharp. Falls back to the single URL otherwise.
  const { srcSet, effectiveSizes } = useMemo(() => {
    if (!src) return { srcSet: undefined, effectiveSizes: sizes };
    const match = src.match(
      /^(https:\/\/images\.unsplash\.com\/[^?]+)\?(.*)$/,
    );
    if (!match) return { srcSet: undefined, effectiveSizes: sizes };
    const [, base, query] = match;
    const params = new URLSearchParams(query);
    const origW = Number(params.get("w"));
    const origH = Number(params.get("h"));
    // Only derive a srcset when we know the original width, otherwise we cannot
    // build meaningful width descriptors.
    if (!origW || !Number.isFinite(origW)) {
      return { srcSet: undefined, effectiveSizes: sizes };
    }
    const ratio = origH && Number.isFinite(origH) ? origH / origW : null;
    const widths = [320, 480, 640].filter((w) => w <= origW * 1.5);
    if (!widths.length) return { srcSet: undefined, effectiveSizes: sizes };
    const srcSet = widths
      .map((w) => {
        const p = new URLSearchParams(params);
        p.set("w", String(w));
        // Scale the height too, or the CDN returns a distorted crop.
        if (ratio) p.set("h", String(Math.round(w * ratio)));
        return `${base}?${p.toString()} ${w}w`;
      })
      .join(", ");
    return {
      srcSet,
      effectiveSizes: sizes || "(max-width: 640px) 45vw, 260px",
    };
  }, [src, sizes]);

  // The image starts hidden (opacity-0) and is revealed on load, so a slow or
  // broken URL never flashes a broken-image icon. A cached image can finish
  // loading BEFORE React attaches onLoad, in which case no load event ever fires
  // and the image would stay invisible forever — so check the element state
  // directly after mount as well.
  useEffect(() => {
    setState(src ? "loading" : "missing");
    const el = imgRef.current;
    if (!el) return;
    if (el.complete) {
      setState(el.naturalWidth > 0 ? "loaded" : "error");
    }
  }, [src]);

  const showPlaceholder = state === "missing" || state === "error";

  return (
    <div className={clsx("relative overflow-hidden bg-ink-800", className)}>
      {!showPlaceholder && (
        <img
          ref={imgRef}
          src={src}
          srcSet={srcSet}
          sizes={effectiveSizes}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setState("loaded")}
          onError={() => setState("error")}
          className={clsx(
            "h-full w-full object-cover transition-opacity duration-300",
            state === "loaded" ? "opacity-100" : "opacity-0",
            imgClassName,
          )}
          {...rest}
        />
      )}
      {showPlaceholder && (
        <div
          role="img"
          aria-label={alt ? `${alt} — image unavailable` : "Image unavailable"}
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[radial-gradient(circle_at_30%_20%,rgba(249,115,22,.16),transparent_60%)] text-neutral-500"
        >
          <UtensilsCrossed size={22} className="text-brand-500/60" />
          <span className="px-2 text-center text-[10px] uppercase tracking-wide">
            Image unavailable
          </span>
        </div>
      )}
    </div>
  );
}

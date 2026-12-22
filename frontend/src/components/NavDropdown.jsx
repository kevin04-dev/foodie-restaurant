import { useEffect, useId, useRef } from "react";
import { Link, useLocation } from "react-router-dom";

/**
 * Navigation dropdown — hover-to-open on desktop, tap-to-open on touch.
 *
 * Desktop (fine pointer + hover):
 *  - moving over the item opens the menu
 *  - it stays open while the cursor is inside the item OR its panel
 *  - leaving the whole area closes it after a short delay (no flicker)
 *  - a transparent "bridge" covers the gap so crossing into the panel
 *    never triggers a close
 *
 * Touch / keyboard:
 *  - click or Enter/Space toggles
 *  - Escape closes and returns focus to the trigger
 *  - ArrowUp/Down move through the links
 *  - a route change always closes
 *
 * Only one menu can be open at a time: opening asks the parent coordinator to
 * close its sibling (`openLabel`), so there is one source of truth.
 */
export default function NavDropdown({
  label,
  groups,
  active,
  openLabel,
  onOpenLabel,
  onCloseRequest,
  onHoverOpen,
}) {
  const open = openLabel === label;
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const menuId = useId();
  const location = useLocation();

  // Single source of truth: `openLabel` in the parent. There is no per-item
  // close timer either — a timer living in one item could fire after a sibling
  // opened and wipe it. All timing is requestClose/requestOpen on the parent.
  const show = () => onOpenLabel?.(label);
  const hide = () => onCloseRequest?.();

  // Route change closes immediately.
  useEffect(() => {
    onOpenLabel?.(null);
  }, [location.pathname, location.search]);

  // Global dismissal only while open.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) onOpenLabel?.(null);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        onOpenLabel?.(null);
        btnRef.current?.focus();
        return;
      }
      if (!wrapRef.current?.contains(document.activeElement)) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = Array.from(
        wrapRef.current.querySelectorAll('a[role="menuitem"]'),
      );
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      const next =
        e.key === "ArrowDown"
          ? (i + 1) % items.length
          : (i - 1 + items.length) % items.length;
      items[next].focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className="relative"
      onPointerEnter={(e) => {
        // Mouse/pen only. Touch screens fire pointerenter on tap too, and must
        // keep tap-to-toggle semantics instead.
        if (e.pointerType === "mouse") {
          onHoverOpen?.();
          show();
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") hide();
      }}
    >
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          // Mouse users already got the menu on hover; a click should not close
          // it out from under them. Touch/pen users toggle normally.
          if (e.pointerType === "mouse" && open) return;
          if (open) {
            onOpenLabel?.(null);
          } else {
            show();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open) {
              onOpenLabel?.(null);
            } else {
              show();
            }
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            show();
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className={`group flex items-center rounded-lg px-3 py-2 text-sm font-medium transition duration-200 ${
          open || active
            ? "bg-brand-500/15 text-brand-400"
            : "text-neutral-300 hover:bg-white/5 hover:text-white"
        }`}
      >
        {label}
      </button>

      {/* Invisible bridge across the 8px gap so moving into the panel keeps it open. */}
      <div
        aria-hidden="true"
        className={`absolute left-0 right-0 top-full h-2 ${open ? "block" : "hidden"}`}
      />

      <div
        id={menuId}
        role="menu"
        aria-label={label}
        onPointerEnter={(e) => {
          // Re-entering the panel cancels any in-flight close on the parent.
          if (e.pointerType === "mouse") onHoverOpen?.();
        }}
        className={`absolute left-0 top-full z-50 mt-2 w-72 origin-top rounded-2xl border border-white/10 bg-ink-800/95 p-2 shadow-2xl backdrop-blur-xl transition-all duration-200 ease-out motion-reduce:transition-none motion-reduce:duration-0 ${
          open
            ? "visible translate-y-0 scale-100 opacity-100"
            : "invisible -translate-y-1 scale-95 opacity-0"
        }`}
        // Closed menus must stop receiving the pointer at once, even though the
        // opacity still animates out: otherwise the faded panel keeps swallowing
        // hover and the next navigation item can never open.
        style={open ? undefined : { pointerEvents: "none" }}
      >
        {groups.map((group, gi) => (
          <div key={group.title || gi}>
            {group.title && (
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                {group.title}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.match === "exact"
                  ? location.pathname + location.search === item.to
                  : item.to !== "/" && location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to + item.label}
                  to={item.to}
                  role="menuitem"
                  tabIndex={open ? 0 : -1}
                  onClick={() => onOpenLabel?.(null)}
                  className={`group/i flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    isActive
                      ? "bg-brand-500/10 text-brand-300"
                      : "text-neutral-300 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  {Icon && (
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-brand-400 transition group-hover/i:bg-brand-500/20">
                      <Icon size={15} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-medium">
                      {item.label}
                      {item.badge && (
                        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-300">
                          {item.badge}
                        </span>
                      )}
                    </span>
                    {item.description && (
                      <span className="mt-0.5 block truncate text-xs text-neutral-500">
                        {item.description}
                      </span>
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

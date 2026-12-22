import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Star, Send, CheckCircle2, Pencil } from "lucide-react";
import { api, errMsg } from "../services/api";
import { FoodImage, Modal, Spinner, EmptyState } from "./ui";
import { toast } from "../store/ui";

// Star picker with a real hover preview and keyboard/ARIA support.
function StarPicker({ value, onChange, size = 28 }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div
      className="flex items-center gap-1"
      role="radiogroup"
      aria-label="Rating"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(0)}
          onClick={() => onChange(n)}
          className="rounded-md p-0.5 transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Star
            size={size}
            className={
              n <= shown ? "fill-amber-400 text-amber-400" : "text-neutral-600"
            }
          />
        </button>
      ))}
      <span className="ml-2 text-sm text-neutral-400">
        {shown ? `${shown}/5` : "Select a rating"}
      </span>
    </div>
  );
}

// Customer-facing "write a review" dialog.
//
// It only lists dishes from THIS customer's delivered orders (the server enforces
// the same rule), so a review can never be left for food the customer did not
// receive. Existing reviews can be edited in place.
export default function WriteReviewDialog({ open, onClose, initialProductId }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api
      .get("/reviews/reviewable")
      .then(({ data }) => {
        const list = data.products || [];
        setItems(list);
        // Preselect the requested dish, else the first un-reviewed one.
        const wanted =
          (initialProductId &&
            list.find((p) => p.productId === initialProductId)) ||
          list.find((p) => !p.review) ||
          list[0] ||
          null;
        setSelected(wanted);
        setRating(wanted?.review?.rating || 0);
        setComment(wanted?.review?.comment || "");
      })
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => setLoading(false));
  }, [open, initialProductId]);

  const pick = (p) => {
    setSelected(p);
    setRating(p.review?.rating || 0);
    setComment(p.review?.comment || "");
  };

  const alreadyReviewed = Boolean(selected?.review);
  const canSubmit = selected && rating > 0 && !saving;

  const submit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      if (alreadyReviewed) {
        await api.patch(`/reviews/${selected.review.id}`, {
          rating,
          comment: comment.trim() || null,
        });
        toast.success("Your review was updated");
      } else {
        await api.post("/reviews", {
          productId: selected.productId,
          restaurantId: selected.restaurantId,
          rating,
          comment: comment.trim() || null,
        });
        toast.success("Thank you — your review was submitted for approval");
      }
      // Reflect the change locally so the dialog stays consistent.
      const updated = {
        ...selected,
        review: {
          ...(selected.review || {}),
          id: selected.review?.id || "new",
          rating,
          comment: comment.trim() || null,
          isApproved: selected.review?.isApproved ?? false,
        },
      };
      setItems((prev) =>
        prev.map((p) => (p.productId === selected.productId ? updated : p)),
      );
      setSelected(updated);
      onClose?.(true);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => {
    const done = items.filter((p) => p.review).length;
    return { done, total: items.length };
  }, [items]);

  if (!open) return null;

  return (
    <Modal open onClose={() => onClose?.(false)} title="Rate your meal" wide>
      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner className="text-brand-500" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Star}
          title="Nothing to review yet"
          subtitle="Once an order has been delivered, you can rate each dish here."
          action={
            <Link
              to="/menu"
              className="btn-primary"
              onClick={() => onClose?.(false)}
            >
              Browse the menu
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Dish picker */}
          <div className="sm:col-span-2">
            <p className="mb-2 text-xs uppercase tracking-wide text-neutral-500">
              Your delivered dishes ({summary.done}/{summary.total} reviewed)
            </p>
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto pr-1">
              {items.map((p) => {
                const active = selected?.productId === p.productId;
                return (
                  <button
                    key={p.productId}
                    type="button"
                    onClick={() => pick(p)}
                    className={`flex w-full items-center gap-2 rounded-xl border p-2 text-left transition sm:w-auto ${
                      active
                        ? "border-brand-500 bg-brand-500/10"
                        : "border-white/10 hover:border-brand-500/40"
                    }`}
                  >
                    <FoodImage
                      src={p.imageUrl}
                      alt={p.name}
                      className="h-10 w-10 shrink-0 rounded-lg"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {p.name}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-neutral-500">
                        {p.review ? (
                          <>
                            <CheckCircle2
                              size={10}
                              className="text-emerald-400"
                            />
                            Reviewed {p.review.rating}/5
                          </>
                        ) : (
                          p.category || "Delivered"
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rating + comment */}
          {selected && (
            <>
              <div className="sm:col-span-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <div className="flex items-center gap-3">
                  <FoodImage
                    src={selected.imageUrl}
                    alt={selected.name}
                    className="h-14 w-14 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{selected.name}</p>
                    <p className="text-xs text-neutral-500">
                      Order {selected.orderNumber}
                      {selected.deliveredAt
                        ? ` · ${new Date(selected.deliveredAt).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="label">
                  {alreadyReviewed ? "Update your rating" : "Your rating"}
                </label>
                <StarPicker value={rating} onChange={setRating} />
              </div>

              <div className="sm:col-span-2">
                <label className="label">Your review (optional)</label>
                <textarea
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={1000}
                  className="input"
                  placeholder="How was the food, portion size and delivery?"
                />
                <p className="mt-1 text-right text-[11px] text-neutral-600">
                  {comment.length}/1000
                </p>
              </div>

              {!alreadyReviewed && (
                <p className="sm:col-span-2 text-xs text-neutral-500">
                  Reviews are checked by the restaurant before appearing
                  publicly.
                </p>
              )}
            </>
          )}

          <div className="sm:col-span-2 mt-1 flex justify-end gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onClose?.(false)}
            >
              Close
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              {alreadyReviewed ? <Pencil size={15} /> : <Send size={15} />}
              {saving
                ? "Saving…"
                : alreadyReviewed
                  ? "Update review"
                  : "Submit review"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

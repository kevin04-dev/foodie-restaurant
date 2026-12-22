import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Star, Quote, MessageSquarePlus, ThumbsUp, Filter } from "lucide-react";
import { api } from "../services/api";
import { EmptyState, Spinner, FoodImage } from "../components/ui";
import WriteReviewDialog from "../components/WriteReviewDialog";
import { useAuth } from "../store/auth";
import { DEFAULT_SLUG } from "../services/store";

function Stars({ value = 0, size = 14 }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          className={
            n <= Math.round(value)
              ? "fill-amber-400 text-amber-400"
              : "text-neutral-600"
          }
        />
      ))}
    </span>
  );
}

const SORTS = [
  ["newest", "Newest first"],
  ["highest", "Highest rated"],
  ["lowest", "Lowest rated"],
];

export default function Reviews() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starFilter, setStarFilter] = useState(0);
  const [sort, setSort] = useState("newest");
  const [writing, setWriting] = useState(false);
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();

  const load = () => {
    setLoading(true);
    api
      .get(`/public/reviews?slug=${DEFAULT_SLUG}`)
      .then((r) => setData(r.data))
      .catch(() => setData({ reviews: [], total: 0, average: 0, distribution: [] }))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const startWriting = () => {
    if (!user) return navigate("/login", { state: { from: "/reviews" } });
    setWriting(true);
  };

  const reviews = data?.reviews || [];

  const shown = useMemo(() => {
    let list = starFilter
      ? reviews.filter((r) => r.rating === starFilter)
      : [...reviews];
    if (sort === "highest") list.sort((a, b) => b.rating - a.rating);
    if (sort === "lowest") list.sort((a, b) => a.rating - b.rating);
    if (sort === "newest")
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return list;
  }, [reviews, starFilter, sort]);

  const distribution = data?.distribution || [];

  return (
    <div className="container-x py-10">
      <div className="flex flex-col items-center text-center">
        <span className="badge bg-brand-500/15 text-brand-300">
          <Star size={12} /> Reviews
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
          Customer Reviews
        </h1>
        <p className="mt-2 max-w-lg text-sm text-neutral-500">
          Honest ratings from customers who actually received their order. Every
          review is linked to a delivered purchase.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-brand-500" />
        </div>
      ) : data.total === 0 ? (
        <div className="mx-auto mt-10 max-w-xl">
          <EmptyState
            icon={Star}
            title="No reviews yet"
            subtitle="Reviews appear here once customers rate the dishes they have received."
            action={
              <button onClick={startWriting} className="btn-primary">
                <MessageSquarePlus size={16} /> Write the first review
              </button>
            }
          />
        </div>
      ) : (
        <div className="mt-10 grid gap-8 lg:grid-cols-3">
          {/* Rating summary */}
          <aside className="lg:col-span-1">
            <div className="card sticky top-24 p-6">
              <div className="flex items-end gap-3">
                <span className="font-display text-5xl font-extrabold">
                  {data.average.toFixed(1)}
                </span>
                <div className="pb-1">
                  <Stars value={data.average} size={16} />
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {data.total} verified review{data.total === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-1.5">
                {distribution.map(({ star, count }) => {
                  const pct = data.total ? Math.round((count / data.total) * 100) : 0;
                  const active = starFilter === star;
                  return (
                    <button
                      key={star}
                      onClick={() => setStarFilter(active ? 0 : star)}
                      className={`flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left transition hover:bg-white/5 ${
                        active ? "bg-brand-500/10" : ""
                      }`}
                      aria-pressed={active}
                    >
                      <span className="w-8 shrink-0 text-xs text-neutral-400">
                        {star}★
                      </span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span
                          className="block h-full rounded-full bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                      <span className="w-8 shrink-0 text-right text-xs text-neutral-500">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button onClick={startWriting} className="btn-primary mt-5 w-full">
                <MessageSquarePlus size={16} /> Write a review
              </button>
              {!user && (
                <p className="mt-2 text-center text-[11px] text-neutral-500">
                  You must be signed in and have received an order.
                </p>
              )}
            </div>
          </aside>

          {/* Review list */}
          <div className="lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm text-neutral-400">
                <Filter size={13} />
                {starFilter ? `${starFilter}-star reviews` : "All reviews"}
                {starFilter > 0 && (
                  <button
                    onClick={() => setStarFilter(0)}
                    className="ml-1 text-xs text-brand-400 hover:text-brand-300"
                  >
                    Clear
                  </button>
                )}
              </p>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="input w-auto py-1.5 text-sm"
                aria-label="Sort reviews"
              >
                {SORTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            {shown.length === 0 ? (
              <EmptyState
                title={`No ${starFilter}-star reviews`}
                subtitle="Try a different filter."
              />
            ) : (
              <div className="space-y-4">
                {shown.map((r) => (
                  <article key={r.id} className="card p-5">
                    <div className="flex items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500/15 font-bold text-brand-300">
                        {r.customerName?.[0]?.toUpperCase() || "C"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{r.customerName}</p>
                          <Stars value={r.rating} />
                          <span className="badge bg-emerald-500/10 text-[10px] text-emerald-300">
                            <ThumbsUp size={9} /> Verified
                          </span>
                        </div>
                        {r.comment && (
                          <p className="mt-2 flex gap-2 text-sm text-neutral-300">
                            <Quote
                              size={14}
                              className="mt-0.5 shrink-0 text-brand-400/60"
                            />
                            {r.comment}
                          </p>
                        )}
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <p className="text-xs text-neutral-600">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </p>
                          {r.productName && (
                            <Link
                              to={`/menu?product=${r.productId}`}
                              className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-1 text-xs text-neutral-300 transition hover:border-brand-500/40"
                            >
                              <FoodImage
                                src={r.productImage}
                                alt={r.productName}
                                className="h-6 w-6 shrink-0 rounded"
                              />
                              {r.productName}
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <WriteReviewDialog
        open={writing}
        onClose={(changed) => {
          setWriting(false);
          if (changed) load();
        }}
      />
    </div>
  );
}

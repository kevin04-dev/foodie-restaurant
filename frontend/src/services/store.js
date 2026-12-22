import { useEffect, useState } from "react";
import { create } from "zustand";
import { api } from "./api";

// Restaurant loaded by default. The original restaurant data (Coast Bites,
// imported from foodie_db) is the active tenant.
export const DEFAULT_SLUG = "foodie-kitchen";

export const useStore = create((set) => ({
  restaurant: null,
  categories: [],
  hours: null,
  loading: true,
  error: null,
  load: async (slug = DEFAULT_SLUG) => {
    set({ loading: true, error: null });
    try {
      const [storeRes, catRes] = await Promise.all([
        api.get(`/public/store/${slug}`),
        api.get(`/public/store/${slug}/categories`),
      ]);
      set({
        restaurant: storeRes.data.restaurant,
        hours: storeRes.data.hours || null,
        categories: catRes.data.categories,
        loading: false,
      });
    } catch (e) {
      set({
        error: e?.response?.data?.error || "Unable to load restaurant",
        loading: false,
      });
    }
  },
}));

// Convenience hook for public storefront
export function usePublicStore(slug = DEFAULT_SLUG) {
  const store = useStore();
  useEffect(() => {
    if (!store.restaurant) store.load(slug);
  }, [slug]); // eslint-disable-line
  return store;
}

export function useFetch(url, deps = [], opts = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .get(url, opts)
      .then((r) => alive && setData(r.data))
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [url, tick, ...deps]); // eslint-disable-line
  return { data, loading, error, refetch: () => setTick((t) => t + 1) };
}

export const currency = (restaurant) => restaurant?.currency || "KES";

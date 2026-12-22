import { create } from "zustand";
import { api } from "../services/api";
import { useAuth } from "./auth";

// Client cache for the customer's favourite product ids + recently viewed list.
// Loaded only for signed-in customers; safe to call for guests (no-ops).
export const usePersonal = create((set, get) => ({
  favoriteIds: [],
  favorites: [],
  recent: [],
  recommendations: [],
  loaded: false,

  load: async () => {
    const user = useAuth.getState().user;
    if (!user || user.role !== "CUSTOMER") return;
    try {
      const [favs, recent, recs] = await Promise.all([
        api.get("/personalization/favorites").catch(() => ({ data: { favorites: [], productIds: [] } })),
        api.get("/personalization/recently-viewed").catch(() => ({ data: { products: [] } })),
        api.get("/personalization/recommendations").catch(() => ({ data: { products: [] } })),
      ]);
      set({
        favorites: favs.data.favorites || [],
        favoriteIds: favs.data.productIds || [],
        recent: recent.data.products || [],
        recommendations: recs.data.products || [],
        loaded: true,
      });
    } catch {
      /* guest or offline */
    }
  },

  isFavorite: (productId) => get().favoriteIds.includes(productId),

  toggleFavorite: async (productId) => {
    const user = useAuth.getState().user;
    if (!user) return false;
    const { data } = await api.post(`/personalization/favorites/${productId}`);
    const ids = get().favoriteIds;
    set({
      favoriteIds: data.favorited ? [...ids, productId] : ids.filter((i) => i !== productId),
      favorites: data.favorited
        ? get().favorites
        : get().favorites.filter((f) => f.id !== productId),
    });
    return data.favorited;
  },

  // Record a product view (fire-and-forget).
  trackView: async (productId) => {
    const user = useAuth.getState().user;
    if (!user || user.role !== "CUSTOMER") return;
    try {
      await api.post(`/personalization/recently-viewed/${productId}`);
      get().load();
    } catch {
      /* non-critical */
    }
  },
}));

import { create } from "zustand";
import { api } from "../services/api";

export const useCart = create((set, get) => ({
  cart: { items: [] },
  loading: false,
  coupon: null,
  setCart: (cart) => set({ cart }),
  count: () => get().cart.items.reduce((s, i) => s + i.quantity, 0),
  subtotal: () =>
    get().cart.items.reduce(
      (s, i) =>
        s +
        (i.lineTotal != null
          ? Number(i.lineTotal)
          : Number(i.product.discountedPrice ?? i.product.price) * i.quantity),
      0,
    ),
  load: async () => {
    try {
      set({ loading: true });
      const { data } = await api.get("/cart");
      set({ cart: data.cart, coupon: data.cart.couponCode });
    } catch {
      /* guest */
    } finally {
      set({ loading: false });
    }
  },
  add: async (payload) => {
    const { data } = await api.post("/cart/items", payload);
    set({ cart: data.cart, coupon: data.cart.couponCode });
  },
  updateQty: async (id, quantity) => {
    const { data } = await api.patch(`/cart/items/${id}`, { quantity });
    set({ cart: data.cart });
  },
  remove: async (id) => {
    const { data } = await api.delete(`/cart/items/${id}`);
    set({ cart: data.cart });
  },
  clear: async () => {
    const { data } = await api.delete("/cart");
    set({ cart: data.cart, coupon: null });
  },
  applyCoupon: async (code) => {
    const { data } = await api.post("/cart/coupon", { code });
    set({ coupon: code, couponDiscount: data.discount });
    return data;
  },
  reset: () => set({ cart: { items: [] }, coupon: null }),
}));

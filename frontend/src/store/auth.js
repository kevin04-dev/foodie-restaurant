import { create } from "zustand";
import { api } from "../services/api";

// Every account lands on one destination after sign-in. Kept in a single map so
// the login page, the OAuth-free redirect and any other caller cannot drift apart.
export const ROLE_HOME = {
  PLATFORM_SUPER_ADMIN: "/platform",
  RESTAURANT_OWNER: "/admin",
  RESTAURANT_ADMIN: "/admin",
  CASHIER: "/admin",
  KITCHEN_STAFF: "/kitchen",
  DELIVERY_STAFF: "/delivery",
  CUSTOMER: "/",
};

// Which route prefixes each role may enter. Used by Protected so a customer
// cannot open a dashboard URL and staff cannot be bounced into redirect loops.
export const ROLE_AREAS = {
  PLATFORM_SUPER_ADMIN: ["/platform"],
  RESTAURANT_OWNER: ["/admin", "/kitchen", "/delivery"],
  RESTAURANT_ADMIN: ["/admin", "/kitchen", "/delivery"],
  CASHIER: ["/admin", "/kitchen"],
  KITCHEN_STAFF: ["/kitchen"],
  DELIVERY_STAFF: ["/delivery"],
  CUSTOMER: ["/", "/menu", "/checkout", "/account", "/orders", "/track"],
};

export const homeFor = (user) => ROLE_HOME[user?.role] || "/";

// A user only reaches `from` when it lives inside one of their allowed areas.
// `from` is the pathname React Router saved when a guard sent them to /login.
export function canVisit(user, from) {
  if (!user || !from || typeof from !== "string") return false;
  if (from === "/" || from.startsWith("/login") || from.startsWith("/register"))
    return false;
  const areas = ROLE_AREAS[user.role];
  if (!areas) return false;
  // Exact match for "/", prefix match for everything else so nested admin
  // pages (/admin/orders) are included without listing every child route.
  return areas.some((a) => a === "/" || from === a || from.startsWith(a + "/"));
}

// localStorage can throw in some privacy modes/containers. Failing to read it
// must never take the whole app down, so both accessors are guarded.
const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem("fp_user"));
  } catch {
    return null;
  }
};
const readToken = () => {
  try {
    return localStorage.getItem("fp_token");
  } catch {
    return null;
  }
};
const clearStorage = () => {
  try {
    localStorage.removeItem("fp_token");
    localStorage.removeItem("fp_user");
  } catch {
    /* storage unavailable */
  }
};

const savedUser = readUser();

export const useAuth = create((set) => ({
  user: savedUser,
  token: readToken(),
  // Only treat a cached user as "hydrating" when a token exists to validate it
  // with. A user object left behind without a token is a false session and must
  // not make Protected gates show "Checking your session…" forever.
  hydrating: Boolean(savedUser && readToken()),
  setSession: (user, token) => {
    try {
      if (token) localStorage.setItem("fp_token", token);
      if (user) localStorage.setItem("fp_user", JSON.stringify(user));
    } catch {
      /* storage unavailable – keep the in-memory session */
    }
    set({ user, token, hydrating: false });
  },
  login: async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    // Persist only after the server has confirmed the credentials. A failed
    // login therefore never leaves the app believing it is authenticated.
    try {
      localStorage.setItem("fp_token", data.token);
      localStorage.setItem("fp_user", JSON.stringify(data.user));
    } catch {
      /* storage unavailable – keep the in-memory session */
    }
    set({ user: data.user, token: data.token, hydrating: false });
    return data.user;
  },
  register: async (payload) => {
    const { data } = await api.post("/auth/register", payload);
    try {
      localStorage.setItem("fp_token", data.token);
      localStorage.setItem("fp_user", JSON.stringify(data.user));
    } catch {
      /* storage unavailable – keep the in-memory session */
    }
    set({ user: data.user, token: data.token, hydrating: false });
    return data.user;
  },
  logout: async () => {
    try {
      await api.post("/auth/logout", {}, { _skipRefresh: true });
    } catch {
      /* ignore – clear locally regardless */
    }
    clearStorage();
    set({ user: null, token: null, hydrating: false });
  },
  // Re-validates the persisted session against the server. A stale token or an
  // expired refresh cookie must clear the cached user, otherwise protected
  // routes render as if the visitor were still signed in.
  hydrate: async () => {
    try {
      const { data } = await api.get("/auth/me", { _skipRefresh: true });
      try {
        localStorage.setItem("fp_user", JSON.stringify(data.user));
      } catch {
        /* ignore */
      }
      set({ user: data.user, token: readToken(), hydrating: false });
    } catch {
      // /auth/me lets the api interceptor try a refresh first. If we still fail
      // here, the stored token is genuinely dead and the cached user is stale.
      clearStorage();
      set({ user: null, token: null, hydrating: false });
    }
  },
  clearSession: () => {
    clearStorage();
    set({ user: null, token: null, hydrating: false });
  },
}));

export const isStaff = (u) =>
  u &&
  [
    "RESTAURANT_OWNER",
    "RESTAURANT_ADMIN",
    "CASHIER",
    "KITCHEN_STAFF",
    "DELIVERY_STAFF",
  ].includes(u.role);

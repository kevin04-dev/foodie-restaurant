import axios from "axios";

// Backend origin. Development runs the API on http://localhost:5000 while Vite
// serves the app on http://localhost:5173 — cross-origin but same-site
// (localhost), so credentialed requests carry the httpOnly cookies. Override
// with VITE_API_URL (e.g. in a production build).
export const API_ORIGIN = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).replace(/\/api\/?$/, "");
export const API_URL = `${API_ORIGIN}/api`;
export const SOCKET_URL = API_ORIGIN;

export const api = axios.create({ baseURL: API_URL, withCredentials: true });

// localStorage throws in some privacy/container modes; a storage failure must
// never break sign-in, so header injection is guarded.
const getToken = () => {
  try {
    return localStorage.getItem("fp_token");
  } catch {
    return null;
  }
};
const setToken = (token) => {
  try {
    localStorage.setItem("fp_token", token);
  } catch {
    /* storage unavailable */
  }
};
const dropSession = () => {
  try {
    localStorage.removeItem("fp_token");
    localStorage.removeItem("fp_user");
  } catch {
    /* storage unavailable */
  }
};

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Notify listeners (the auth store) when the session can no longer be renewed,
// so a dead session is cleared from the UI instead of leaving a cached user
// "logged in" against an expired token.
const SESSION_EXPIRED = "fp:session-expired";
export function onSessionExpired(handler) {
  window.addEventListener(SESSION_EXPIRED, handler);
  return () => window.removeEventListener(SESSION_EXPIRED, handler);
}

// Single-flight refresh: concurrent 401s share one /auth/refresh call instead of
// firing N parallel refreshes (which can race and log the user out).
let refreshing = null;
const refreshOnce = () => {
  if (!refreshing) {
    refreshing = axios
      .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
};

const ENDED = new Set(["/auth/login", "/auth/register", "/auth/refresh"]);

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config || {};
    const url = original.url || "";
    const isAuthCall = url.includes("/auth/");
    const status = error.response?.status;

    // A refresh that itself returns 401 must never be retried again, otherwise
    // an expired cookie would bounce forever.
    if (ENDED.has(url)) return Promise.reject(error);

    if (status === 401 && !original._retry && !original._skipRefresh && !isAuthCall) {
      original._retry = true;
      try {
        const { data } = await refreshOnce();
        setToken(data.token);
        original.headers = {
          ...original.headers,
          Authorization: `Bearer ${data.token}`,
        };
        return api(original);
      } catch (refreshError) {
        dropSession();
        window.dispatchEvent(new Event(SESSION_EXPIRED));
        return Promise.reject(refreshError);
      }
    } else if (status === 401 && isAuthCall) {
      // /auth/me and friends: the refresh cookie was rejected too, so the
      // session is definitively over. Login/register are excluded above.
      window.dispatchEvent(new Event(SESSION_EXPIRED));
    }
    return Promise.reject(error);
  },
);

export const errMsg = (e) =>
  e?.response?.data?.error ||
  (e?.response?.status === 429
    ? "Too many attempts. Please wait a minute and try again."
    : null) ||
  e?.message ||
  "Something went wrong";

export const money = (v, currency = "KES") =>
  `${currency} ${Number(v ?? 0).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

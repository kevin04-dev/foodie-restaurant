// PWA bootstrap: registers the service worker, exposes install prompt, and
// manages Web Push subscriptions. Everything degrades gracefully when the
// feature is unsupported or the server has no VAPID keys.
import { api } from "./api";

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  // Only in production builds — a service worker during dev would cache stale
  // HMR modules and confuse development.
  if (import.meta.env.DEV) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch((err) => console.warn("[pwa] SW registration failed", err));
  });
}

export async function pushSupported() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    return false;
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  if (!reg) return false;
  const { data } = await api.get("/push/vapid-key");
  return Boolean(data.configured && data.key);
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export async function enablePush() {
  if (!(await pushSupported()))
    throw new Error("Push notifications are not available");
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error("Notification permission denied");
  const reg = await navigator.serviceWorker.ready;
  const { data } = await api.get("/push/vapid-key");
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(data.key),
  });
  await api.post("/push/subscribe", { subscription: sub.toJSON() });
  return true;
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  if (!reg) return false;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await api
      .post("/push/unsubscribe", { endpoint: sub.endpoint })
      .catch(() => {});
    await sub.unsubscribe();
  }
  return true;
}

export async function pushStatus() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    return "unsupported";
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  if (!reg) return "unsupported";
  const sub = await reg.pushManager.getSubscription();
  if (sub) return "subscribed";
  if (Notification.permission === "denied") return "denied";
  return "available";
}

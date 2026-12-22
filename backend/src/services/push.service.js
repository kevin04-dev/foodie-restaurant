// Web Push notifications for the installable PWA.
//
// VAPID keys come from env (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT).
// When keys are not configured, the public key endpoint returns null and the
// client does not attempt to subscribe — nothing is faked. Subscriptions that
// the push service reports as gone (404/410) are pruned automatically.
import * as webpush from "web-push";
import { prisma } from "../config/db.js";

const publicKey = process.env.VAPID_PUBLIC_KEY || "";
const privateKey = process.env.VAPID_PRIVATE_KEY || "";
const subject = process.env.VAPID_SUBJECT || "mailto:no-reply@foodiepro.local";

let configured = false;
if (publicKey && privateKey) {
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  } catch (err) {
    console.error("[push] invalid VAPID keys:", err.message);
  }
}

export function isPushConfigured() {
  return configured;
}

export function getPublicKey() {
  return configured ? publicKey : null;
}

export async function saveSubscription(userId, sub) {
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth)
    throw Object.assign(new Error("Invalid push subscription"), {
      status: 400,
    });
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: {
      userId,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
    update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
  });
}

export async function removeSubscription(endpoint) {
  await prisma.pushSubscription.deleteMany({ where: { endpoint } });
}

export async function sendPushToUser(userId, payload) {
  if (!configured || !userId) return { sent: 0 };
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
        );
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: s.id } });
        } else {
          console.error("[push] send failed:", err.statusCode, err.message);
        }
      }
    }),
  );
  return { sent };
}

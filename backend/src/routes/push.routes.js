// Web Push subscription endpoints + public VAPID key for the PWA service worker.
import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../middleware/auth.js";
import {
  getPublicKey,
  saveSubscription,
  removeSubscription,
  isPushConfigured,
} from "../services/push.service.js";

const router = Router();

// Public: service worker needs the VAPID public key to subscribe.
router.get("/vapid-key", (_req, res) => {
  res.json({ key: getPublicKey(), configured: isPushConfigured() });
});

router.use(authRequired);

router.post("/subscribe", async (req, res, next) => {
  try {
    if (!isPushConfigured())
      return res
        .status(503)
        .json({ error: "Push notifications are not configured on the server" });
    const { subscription } = z
      .object({
        subscription: z.object({
          endpoint: z.string().url(),
          keys: z.object({ p256dh: z.string(), auth: z.string() }),
        }),
      })
      .parse(req.body);
    await saveSubscription(req.user.id, subscription);
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.post("/unsubscribe", async (req, res, next) => {
  try {
    const { endpoint } = z
      .object({ endpoint: z.string().url() })
      .parse(req.body);
    await removeSubscription(endpoint);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;

// WhatsApp Business configuration + message history for restaurant admins.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  authRequired,
  roleRequired,
  tenantRequired,
} from "../middleware/auth.js";
import {
  configStatus,
  DEFAULT_ORDER_TEMPLATE,
  DEFAULT_STATUS_TEMPLATE,
} from "../services/whatsapp.service.js";
import { auditFromReq } from "../services/audit.service.js";

const router = Router();
router.use(
  authRequired,
  roleRequired("RESTAURANT_OWNER", "RESTAURANT_ADMIN"),
  tenantRequired,
);

router.get("/", async (req, res, next) => {
  try {
    const cfg = await prisma.whatsAppConfig.findUnique({
      where: { restaurantId: req.tenantId },
    });
    const messages = await prisma.whatsAppMessage.findMany({
      where: { restaurantId: req.tenantId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    res.json({
      config: {
        ...configStatus(cfg),
        businessAccountId: cfg?.businessAccountId || null,
        orderTemplate: cfg?.orderTemplate || DEFAULT_ORDER_TEMPLATE,
        statusTemplate: cfg?.statusTemplate || DEFAULT_STATUS_TEMPLATE,
      },
      messages,
    });
  } catch (e) {
    next(e);
  }
});

// Save the Cloud API credentials + templates. The access token is write-only:
// an empty string keeps the existing token, "__clear__" removes it.
router.patch("/", async (req, res, next) => {
  try {
    const data = z
      .object({
        phoneNumberId: z.string().max(64).optional().nullable(),
        businessAccountId: z.string().max(64).optional().nullable(),
        accessToken: z.string().max(2048).optional(),
        orderTemplate: z.string().max(1000).optional(),
        statusTemplate: z.string().max(1000).optional(),
        isEnabled: z.boolean().optional(),
      })
      .parse(req.body);

    const existing = await prisma.whatsAppConfig.findUnique({
      where: { restaurantId: req.tenantId },
    });
    let accessToken = existing?.accessToken || null;
    if (data.accessToken === "__clear__") accessToken = null;
    else if (data.accessToken) accessToken = data.accessToken;

    const cfg = await prisma.whatsAppConfig.upsert({
      where: { restaurantId: req.tenantId },
      create: {
        restaurantId: req.tenantId,
        phoneNumberId: data.phoneNumberId || null,
        businessAccountId: data.businessAccountId || null,
        accessToken,
        orderTemplate: data.orderTemplate || DEFAULT_ORDER_TEMPLATE,
        statusTemplate: data.statusTemplate || DEFAULT_STATUS_TEMPLATE,
        isEnabled: Boolean(data.isEnabled),
      },
      update: {
        phoneNumberId:
          data.phoneNumberId === undefined ? undefined : data.phoneNumberId,
        businessAccountId:
          data.businessAccountId === undefined
            ? undefined
            : data.businessAccountId,
        accessToken,
        orderTemplate: data.orderTemplate,
        statusTemplate: data.statusTemplate,
        isEnabled: data.isEnabled,
      },
    });
    auditFromReq(req, "WHATSAPP_CONFIG_UPDATE", "WhatsAppConfig", cfg.id, {
      isEnabled: cfg.isEnabled,
      hasToken: Boolean(cfg.accessToken),
    });
    res.json({ config: configStatus(cfg) });
  } catch (e) {
    next(e);
  }
});

export default router;

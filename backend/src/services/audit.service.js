import { prisma } from "../config/db.js";

// Fire-and-forget audit trail. A logging failure must never break a business
// mutation, so every write is best-effort and errors are swallowed.
export async function audit({ userId, action, entity, entityId, details }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId || null,
        action,
        entity: entity || null,
        entityId: entityId || null,
        details: details ?? undefined,
      },
    });
  } catch (err) {
    console.error("[audit] failed:", err.message);
  }
}

export function auditFromReq(req, action, entity, entityId, details) {
  return audit({
    userId: req.user?.id,
    action,
    entity,
    entityId,
    details: {
      restaurantId: req.user?.restaurantId || req.tenantId || null,
      ...(details || {}),
    },
  });
}

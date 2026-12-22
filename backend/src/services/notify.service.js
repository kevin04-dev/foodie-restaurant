// Central place that fires all customer-facing notifications for an order
// lifecycle event. Kept separate from order.service so routes can call one
// function and not worry about which channels are enabled.
import { prisma } from "../config/db.js";
import { sendOrderConfirmation, sendOrderStatus } from "./whatsapp.service.js";
import { sendPushToUser } from "./push.service.js";

// Best-effort: never let a notification failure break the primary mutation.
export function dispatchOrderNotifications(order, { event, status } = {}) {
  (async () => {
    try {
      const full =
        order.restaurant && order.customer !== undefined
          ? order
          : await prisma.order.findUnique({
              where: { id: order.id },
              include: {
                restaurant: { select: { name: true, currency: true } },
                customer: {
                  include: {
                    user: { select: { id: true, phone: true, name: true } },
                  },
                },
              },
            });
      const phone = full.customer?.user?.phone;
      const userId = full.customer?.user?.id;

      if (event === "ORDER_PLACED") {
        await sendOrderConfirmation(full, phone);
        if (userId)
          sendPushToUser(userId, {
            title: `Order ${full.orderNumber} received`,
            body: `We've received your order. Total ${full.restaurant?.currency || "KES"} ${full.totalAmount}.`,
            url: `/orders/${full.id}`,
            tag: `order-${full.id}`,
          }).catch(() => {});
      } else if (status) {
        await sendOrderStatus(full, phone, status);
        if (userId)
          sendPushToUser(userId, {
            title: `Order ${full.orderNumber} updated`,
            body: `Status is now ${String(status).replaceAll("_", " ").toLowerCase()}.`,
            url: `/orders/${full.id}`,
            tag: `order-${full.id}`,
          }).catch(() => {});
      }
    } catch (err) {
      console.error("[notify] order dispatch failed:", err.message);
    }
  })();
}

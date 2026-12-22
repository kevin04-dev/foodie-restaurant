// WhatsApp Business Cloud API integration.
//
// Two modes:
//  - Real mode: the restaurant configures phoneNumberId + accessToken and the
//    server calls Meta's Graph API to send a text message. The message log row
//    is updated to SENT/FAILED with the provider's response.
//  - Preview mode: when the restaurant has not connected a WhatsApp number, the
//    composed message is stored with status "PREVIEW" and NOTHING is sent. This
//    keeps messages honest — we never claim a message was delivered when there
//    is no provider. The saved template and body can still be inspected.
//
// Messages are always persisted (WhatsAppMessage) so the admin has an audit
// trail of every notification attempt.
import axios from "axios";
import { prisma } from "../config/db.js";

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v20.0";

export const DEFAULT_ORDER_TEMPLATE =
  "Hi! Your order {orderNumber} at {restaurant} has been received. Total {total}. We'll keep you posted here.";
export const DEFAULT_STATUS_TEMPLATE =
  "Order {orderNumber} update: your order is now {status}. Thanks for ordering with {restaurant}!";

export const STATUS_LABELS = {
  PENDING: "received",
  CONFIRMED: "confirmed",
  PREPARING: "being prepared",
  READY_FOR_PICKUP: "ready",
  OUT_FOR_DELIVERY: "out for delivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
};

function fill(template, vars) {
  return String(template || "").replace(/\{(\w+)\}/g, (m, k) =>
    vars[k] != null ? String(vars[k]) : m,
  );
}

// Normalise a Kenyan (or generic E.164) phone number to digits for the API.
export function toWaNumber(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0") && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.startsWith("254")) return digits;
  if (digits.length >= 11) return digits;
  return null;
}

function isConnected(cfg) {
  return Boolean(cfg?.isEnabled && cfg?.phoneNumberId && cfg?.accessToken);
}

async function sendViaGraph(cfg, to, body) {
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${cfg.phoneNumberId}/messages`;
  const { data } = await axios.post(
    url,
    {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { preview_url: false, body },
    },
    { headers: { Authorization: `Bearer ${cfg.accessToken}` } },
  );
  return data?.messages?.[0]?.id || null;
}

// Record and (when connected) deliver a WhatsApp message for an order event.
export async function notifyOrder({
  restaurantId,
  orderId = null,
  phone,
  event = null,
  body,
}) {
  const to = toWaNumber(phone);
  if (!to) return { skipped: "no-phone" };

  const cfg = await prisma.whatsAppConfig.findUnique({ where: { restaurantId } });

  let status = "PREVIEW";
  let providerMessageId = null;
  let error = null;

  if (isConnected(cfg)) {
    try {
      providerMessageId = await sendViaGraph(cfg, to, body);
      status = "SENT";
    } catch (err) {
      status = "FAILED";
      error = err?.response?.data?.error?.message || err.message;
      console.error("[whatsapp] send failed:", error);
    }
  }

  const row = await prisma.whatsAppMessage.create({
    data: {
      restaurantId,
      orderId,
      toPhone: to,
      event,
      body,
      status,
      providerMessageId,
      error,
    },
  });
  return row;
}

// Compose + send the "order received" confirmation.
export async function sendOrderConfirmation(order, customerPhone) {
  const cfg = await prisma.whatsAppConfig.findUnique({
    where: { restaurantId: order.restaurantId },
  });
  const template = cfg?.orderTemplate || DEFAULT_ORDER_TEMPLATE;
  const body = fill(template, {
    orderNumber: order.orderNumber,
    total: `${order.restaurant?.currency || "KES"} ${order.totalAmount}`,
    restaurant: order.restaurant?.name || "the restaurant",
    status: STATUS_LABELS[order.status] || order.status,
  });
  return notifyOrder({
    restaurantId: order.restaurantId,
    orderId: order.id,
    phone: customerPhone,
    event: "ORDER_PLACED",
    body,
  });
}

// Compose + send a status-change update (only for meaningful events).
const NOTIFY_STATUSES = new Set([
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export async function sendOrderStatus(order, customerPhone, status) {
  if (!NOTIFY_STATUSES.has(status)) return { skipped: "status" };
  if (!customerPhone) return { skipped: "no-phone" };
  const cfg = await prisma.whatsAppConfig.findUnique({
    where: { restaurantId: order.restaurantId },
  });
  const template = cfg?.statusTemplate || DEFAULT_STATUS_TEMPLATE;
  const body = fill(template, {
    orderNumber: order.orderNumber,
    total: `${order.restaurant?.currency || "KES"} ${order.totalAmount}`,
    restaurant: order.restaurant?.name || "the restaurant",
    status: STATUS_LABELS[status] || status,
  });
  const eventMap = {
    CONFIRMED: "ORDER_CONFIRMED",
    PREPARING: "ORDER_PREPARING",
    READY_FOR_PICKUP: "ORDER_READY",
    OUT_FOR_DELIVERY: "ORDER_OUT_FOR_DELIVERY",
    DELIVERED: "ORDER_DELIVERED",
    CANCELLED: "ORDER_CANCELLED",
  };
  return notifyOrder({
    restaurantId: order.restaurantId,
    orderId: order.id,
    phone: customerPhone,
    event: eventMap[status] || null,
    body,
  });
}

export function configStatus(cfg) {
  return {
    isEnabled: Boolean(cfg?.isEnabled),
    connected: isConnected(cfg),
    phoneNumberId: cfg?.phoneNumberId || null,
    // Never return the token; just whether one is stored.
    hasToken: Boolean(cfg?.accessToken),
  };
}

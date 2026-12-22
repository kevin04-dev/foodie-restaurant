// M-Pesa Daraja STK Push integration (OAuth token → Lipa na M-Pesa Online / STK Push).
// Credentials come from environment variables only. Sandbox defaults are safe.
import axios from "axios";

const BASE = () =>
  process.env.MPESA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";

export function isConfigured() {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY &&
    process.env.MPESA_CONSUMER_SECRET &&
    process.env.MPESA_PASSKEY,
  );
}

let cachedToken = null;
export async function getToken() {
  if (!isConfigured())
    throw Object.assign(new Error("M-Pesa credentials not configured"), {
      status: 503,
    });
  if (cachedToken && cachedToken.expiry > Date.now()) return cachedToken.token;
  const auth = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`,
  ).toString("base64");
  const { data } = await axios.get(
    `${BASE()}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${auth}` } },
  );
  cachedToken = {
    token: data.access_token,
    expiry: Date.now() + (data.expires_in - 60) * 1000,
  };
  return cachedToken.token;
}

// Kenyan phone numbers: 07XXXXXXXX / 2547XXXXXXXX / +2547XXXXXXXX → 2547XXXXXXXX
export function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) return `254${digits.slice(1)}`;
  if (digits.startsWith("254")) return digits;
  if (digits.length === 9) return `254${digits}`;
  return null;
}

export async function stkPush({ phone, amount, reference, description }) {
  const token = await getToken();
  const timestamp = new Date()
    .toISOString()
    .replace(/[^0-9]/g, "")
    .slice(0, 14);
  const password = Buffer.from(
    `${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`,
  ).toString("base64");
  const { data } = await axios.post(
    `${BASE()}/mpesa/stkpush/v1/processrequest`,
    {
      BusinessShortCode: process.env.MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.ceil(amount),
      PartyA: phone,
      PartyB: process.env.MPESA_SHORTCODE,
      PhoneNumber: phone,
      CallBackURL: process.env.MPESA_CALLBACK_URL,
      AccountReference: reference,
      TransactionDesc: description || "Foodie Pro order",
    },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return data; // { CheckoutRequestID, ResponseCode, ResponseDescription, ... }
}

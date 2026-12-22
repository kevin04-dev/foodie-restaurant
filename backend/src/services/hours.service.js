// Opening-hours helpers. businessHours JSON format (admin-configurable):
// {
//   "mon": { "open": "08:00", "close": "22:00", "closed": false },
//   ...
//   "sun": { ... }
// }
// Times are evaluated in the restaurant's configured IANA timezone.
import { prisma } from "../config/db.js";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function toMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 24 || mm > 59) return null;
  return h * 60 + mm;
}

// "HH:MM" in a fixed offset derived from the IANA timezone via Intl.
export function timeInZone(tz, date = new Date()) {
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const get = (t) => parts.find((p) => p.type === t)?.value || "";
    const dayMap = {
      Sun: "sun",
      Mon: "mon",
      Tue: "tue",
      Wed: "wed",
      Thu: "thu",
      Fri: "fri",
      Sat: "sat",
    };
    const day = dayMap[get("weekday")] || "mon";
    let h = Number(get("hour"));
    const mi = Number(get("minute"));
    if (h === 24) h = 0; // some engines emit 24 for midnight
    return { day, minutes: h * 60 + mi };
  } catch {
    // Invalid timezone: fall back to server-local evaluation
    const d = DAYS[date.getDay()];
    return { day: d, minutes: date.getHours() * 60 + date.getMinutes() };
  }
}

export function isOpenNow(restaurant, date = new Date()) {
  if (restaurant.isOrderingOpen === false) {
    return { open: false, reason: "Temporarily closed for online ordering" };
  }
  const hours = restaurant.businessHours;
  if (!hours || typeof hours !== "object") return { open: true }; // no hours configured => always open
  const { day, minutes } = timeInZone(
    restaurant.timezone || "Africa/Nairobi",
    date,
  );
  const today = hours[day];
  if (!today || today.closed) return { open: false, reason: "Closed today" };
  const open = toMinutes(today.open);
  const close = toMinutes(today.close);
  if (open == null || close == null) return { open: true };
  // Support overnight windows (close < open) e.g. 18:00 → 02:00
  if (close <= open) {
    if (minutes >= open || minutes < close) return { open: true };
    return { open: false, reason: `Opens at ${today.open}` };
  }
  if (minutes < open) return { open: false, reason: `Opens at ${today.open}` };
  if (minutes >= close)
    return { open: false, reason: `Closed at ${today.close} · opens tomorrow` };
  return { open: true };
}

export function nextOpenDay(restaurant) {
  const hours = restaurant.businessHours;
  if (!hours) return null;
  const { day, minutes } = timeInZone(restaurant.timezone || "Africa/Nairobi");
  for (let i = 0; i < 7; i++) {
    const d = DAYS[(DAYS.indexOf(day) + i) % 7];
    const entry = hours[d];
    if (!entry || entry.closed) continue;
    const open = toMinutes(entry.open);
    if (i > 0 || (open != null && open > minutes)) {
      return { day: d, open: entry.open };
    }
  }
  return null;
}

export async function getStatus(restaurantId) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
  });
  if (!restaurant) return null;
  const state = isOpenNow(restaurant);
  const next = state.open ? null : nextOpenDay(restaurant);
  return {
    open: state.open,
    reason: state.reason || null,
    nextOpen: next,
    timezone: restaurant.timezone,
    orderingEnabled: restaurant.isOrderingOpen !== false,
    hours: restaurant.businessHours || null,
  };
}

import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import publicRoutes from "./routes/public.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import kitchenRoutes from "./routes/kitchen.routes.js";
import deliveryRoutes from "./routes/delivery.routes.js";
import superAdminRoutes from "./routes/superadmin.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import reportRoutes from "./routes/report.routes.js";
import loyaltyRoutes from "./routes/loyalty.routes.js";
import branchesRoutes from "./routes/branches.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import posRoutes from "./routes/pos.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import subscriptionRoutes from "./routes/subscription.routes.js";
import employeeRoutes from "./routes/employee.routes.js";
import pushRoutes from "./routes/push.routes.js";
import whatsappRoutes from "./routes/whatsapp.routes.js";
import personalizationRoutes from "./routes/personalization.routes.js";

export const app = express();
app.set("trust proxy", 1);
// Helmet's default CSP only permits 'self' images/scripts, which blocks the
// catalogue's remote product photography (images.unsplash.com), Google Fonts
// and the third-party map/embed domains the storefront links to. Configure an
// explicit CSP instead of disabling the protection: same-origin by default,
// with the exact remote origins this app legitimately loads.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "https://images.unsplash.com",
          "https://res.cloudinary.com",
        ],
        connectSrc: ["'self'", "https://images.unsplash.com"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: process.env.NODE_ENV === "production" ? [] : null,
      },
    },
  }),
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: process.env.CLIENT_URL?.split(",") ?? "http://localhost:5173",
    credentials: true,
  }),
);

// Brute-force protection on credential endpoints, plus a broad per-IP ceiling.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(
  ["/api/auth/login", "/api/auth/register", "/api/auth/forgot-password"],
  authLimiter,
);
// Payment callbacks arrive from the provider, not a browser, so a tight limiter
// would block legitimate traffic. A generous per-IP ceiling still caps abuse
// and forged-callback floods while allowing real bursts.
const callbackLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/payments/mpesa/callback", callbackLimiter);
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "production" ? 300 : 5000,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/kitchen", kitchenRoutes);
app.use("/api/delivery", deliveryRoutes);
app.use("/api/platform", superAdminRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/reports", reportRoutes);
// SaaS module routers (all tenant-scoped internally).
app.use("/api/loyalty", loyaltyRoutes);
app.use("/api/admin", branchesRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/pos", posRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/subscription", subscriptionRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/push", pushRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/personalization", personalizationRoutes);

// Serve the built React app from Express for simple single-process production deploys.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, "../../frontend/dist");
app.use(express.static(clientDist));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/") || req.path.startsWith("/socket.io")) return next();
  res.sendFile(path.join(clientDist, "index.html"), (err) => { if (err) next(); });
});

app.use((err, _req, res, _next) => {
  if (err.isZodError || err.name === "ZodError")
    return res
      .status(400)
      .json({ error: "Validation failed", details: err.issues });
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Server error" });
});

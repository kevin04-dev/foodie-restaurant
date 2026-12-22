import "dotenv/config";
import http from "http";
import { app } from "./app.js";
import { prisma } from "./config/db.js";
import { io } from "./sockets/io.js";

const PORT = process.env.PORT || 5000;

// Refuse to boot a production server with development placeholder secrets.
// A known JWT secret lets anyone forge a valid staff/admin token, so this is a
// hard failure rather than a warning.
function assertProductionSecrets() {
  if (process.env.NODE_ENV !== "production") return;
  const weak = [];
  const bad = (v, placeholder) =>
    !v || v === placeholder || v.length < 32 || /change[_-]?me/i.test(v);
  if (bad(process.env.JWT_ACCESS_SECRET, "change_me_access"))
    weak.push("JWT_ACCESS_SECRET (must be a unique random value, 32+ chars)");
  if (bad(process.env.JWT_REFRESH_SECRET, "change_me_refresh"))
    weak.push("JWT_REFRESH_SECRET (must be a unique random value, 32+ chars)");
  if (!process.env.CLIENT_URL || process.env.CLIENT_URL.includes("localhost"))
    weak.push("CLIENT_URL (must be your real HTTPS origin)");
  if (/^postgres(ql)?:\/\/[^:]+:postgres@/.test(process.env.DATABASE_URL || ""))
    weak.push("DATABASE_URL (still uses the default 'postgres' password)");
  if (weak.length) {
    console.error("✖ Refusing to start in production with insecure defaults:");
    for (const w of weak) console.error(`   • ${w}`);
    console.error("  Fix backend/.env before deploying.");
    process.exit(1);
  }
}
assertProductionSecrets();

const server = http.createServer(app);
io.attach(server, {
  cors: {
    origin: process.env.CLIENT_URL?.split(",") ?? "*",
    credentials: true,
  },
});

async function start() {
  await prisma.$queryRaw`SELECT 1`;
  console.log("✔ PostgreSQL connected");

  // Fail loudly and exit instead of leaving a half-started watcher behind when
  // another instance (often a stale detached run) already owns the port.
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `✖ Port ${PORT} is already in use. Stop the other API process (Get-NetTCPConnection -LocalPort ${PORT}) and restart.`,
      );
    } else {
      console.error("✖ Server error:", err);
    }
    process.exit(1);
  });

  server.listen(PORT, () =>
    console.log(`✔ API listening on http://localhost:${PORT}`),
  );
}

start().catch((e) => {
  console.error("Failed to start:", e);
  process.exit(1);
});

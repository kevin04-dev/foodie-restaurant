import jwt from "jsonwebtoken";

export function signAccess(user) {
  return jwt.sign(
    { id: user.id, role: user.role, restaurantId: user.restaurantId },
    process.env.JWT_ACCESS_SECRET || "dev-access",
    {
      expiresIn: process.env.JWT_ACCESS_TTL || "15m",
    },
  );
}

export function signRefresh(user) {
  return jwt.sign(
    { id: user.id, role: user.role, restaurantId: user.restaurantId },
    process.env.JWT_REFRESH_SECRET || "dev-refresh",
    {
      expiresIn: process.env.JWT_REFRESH_TTL || "7d",
    },
  );
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ")
    ? header.slice(7)
    : req.cookies?.fp_access;
  if (!token) return res.status(401).json({ error: "Not authenticated" });
  try {
    req.user = jwt.verify(token, process.env.JWT_ACCESS_SECRET || "dev-access");
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function roleRequired(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Not authenticated" });
    if (!roles.includes(req.user.role))
      return res.status(403).json({ error: "Insufficient permissions" });
    next();
  };
}

// Ensures staff users are scoped to their restaurant (tenant isolation).
//
// This middleware is idempotent. It must be, because two routers can be mounted
// on the same prefix (e.g. /api/admin has adminRoutes and branchesRoutes), so it
// legitimately runs twice for one request. Re-running it must never *clear* a
// tenant that a previous pass already resolved.
export function tenantRequired(req, res, next) {
  if (req.tenantId) return next();
  if (req.user.role === "PLATFORM_SUPER_ADMIN") {
    req.tenantId = req.query.restaurantId || req.body?.restaurantId || null; // super admin may operate platform-wide
    return next();
  }
  if (!req.user.restaurantId)
    return res.status(403).json({ error: "Not assigned to a restaurant" });
  req.tenantId = req.user.restaurantId;
  next();
}

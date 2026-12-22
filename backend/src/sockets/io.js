import { Server } from "socket.io";
import jwt from "jsonwebtoken";

let ioInstance = null;

export const io = {
  attach(server, opts) {
    ioInstance = new Server(server, opts);
    ioInstance.use((socket, next) => {
      const token = socket.handshake.auth?.token;
      if (!token) return next(); // guests can join public rooms
      try {
        socket.user = jwt.verify(
          token,
          process.env.JWT_ACCESS_SECRET || "dev-access",
        );
        next();
      } catch {
        next(new Error("Invalid socket token"));
      }
    });
    ioInstance.on("connection", (socket) => {
      const u = socket.user;
      if (['RESTAURANT_OWNER', 'RESTAURANT_ADMIN', 'CASHIER'].includes(u?.role) && u?.restaurantId) socket.join(`restaurant:${u.restaurantId}`);
      if (['KITCHEN_STAFF', 'RESTAURANT_OWNER', 'RESTAURANT_ADMIN', 'CASHIER'].includes(u?.role) && u?.restaurantId)
        socket.join(`kitchen:${u.restaurantId}`);
      if (u?.role === "DELIVERY_STAFF" && u.restaurantId)
        socket.join(`delivery:${u.restaurantId}`);
      if (u?.role === "CUSTOMER") socket.join(`user:${u.id}`);

      // Public live tracking: the order id is an unguessable capability, so a
      // guest who holds it may subscribe to that single order's room.
      socket.on("track:order", (orderId) => {
        if (typeof orderId === "string" && /^[a-f0-9-]{36}$/i.test(orderId)) {
          socket.join(`order:${orderId}`);
        }
      });
    });
  },
};

// Proxy so `io.to(...)` works before attach and is a no-op if sockets are disabled
for (const method of ['to', 'emit', 'in', 'of', 'sockets', 'use']) {
  io[method] = (...args) => {
    if (!ioInstance) return { emit() {}, join() {} };
    return ioInstance[method](...args);
  };
}

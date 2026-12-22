import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Listen on both IPv4 and IPv6. Without this Vite binds only to ::1 on some
    // Windows setups, so a browser that resolves localhost to 127.0.0.1 (Edge
    // and Chrome differ here) gets "connection refused" and a blank page.
    host: true,
    strictPort: true,
    proxy: {
      // 127.0.0.1 rather than "localhost": Node may resolve localhost to ::1
      // while the API listens on 0.0.0.0, which makes the proxy fail. The app
      // calls the API directly on :5000; this proxy stays consistent as a fallback.
      "/api": { target: "http://127.0.0.1:5000", changeOrigin: true },
      "/socket.io": { target: "http://127.0.0.1:5000", ws: true },
    },
  },
  build: {
    outDir: "dist", sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
          forms: ["react-hook-form", "zod", "@hookform/resolvers/zod"],
          socket: ["socket.io-client"],
        },
      },
    },
  },
});

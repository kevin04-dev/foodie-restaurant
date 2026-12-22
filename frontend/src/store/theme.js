import { create } from "zustand";

// Persisted colour theme. Applies a `.dark` or `.light` class to <html>; the
// default is dark (the original design). "system" follows the OS preference.
const KEY = "fp_theme";

const read = () => {
  try {
    return localStorage.getItem(KEY) || "dark";
  } catch {
    return "dark";
  }
};

function resolve(mode) {
  if (mode === "system") {
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }
  return mode;
}

export function applyTheme(mode) {
  const effective = resolve(mode);
  const root = document.documentElement;
  root.classList.toggle("dark", effective === "dark");
  root.classList.toggle("light", effective === "light");
  root.style.colorScheme = effective;
}

export const useTheme = create((set, get) => ({
  mode: read(),
  setMode: (mode) => {
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* storage unavailable */
    }
    applyTheme(mode);
    set({ mode });
  },
  toggle: () => {
    const effective = resolve(get().mode);
    get().setMode(effective === "dark" ? "light" : "dark");
  },
  init: () => {
    applyTheme(get().mode);
    // React to OS changes only while following the system.
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const handler = () => {
      if (get().mode === "system") applyTheme("system");
    };
    mq.addEventListener?.("change", handler);
  },
}));

// Apply the saved theme before React mounts to avoid a flash of the wrong theme.
export function bootstrapTheme() {
  applyTheme(read());
}

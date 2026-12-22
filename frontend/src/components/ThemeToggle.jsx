import { Moon, Sun } from "lucide-react";
import { useTheme } from "../store/theme";

export default function ThemeToggle({ className = "" }) {
  const { mode, toggle } = useTheme();
  const isDark = mode !== "light";
  return (
    <button
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={`rounded-lg p-2.5 text-neutral-300 transition hover:bg-white/5 hover:text-white ${className}`}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

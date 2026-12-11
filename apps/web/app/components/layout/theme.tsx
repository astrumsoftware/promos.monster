import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const STORAGE_KEY = "rastreia-promo:theme";
const THEME_EVENT = "rastreia-promo:theme";

function getCurrentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "light" || attr === "dark") return attr;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* ignore storage errors */
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.add("switching-theme");
  root.setAttribute("data-theme", theme);
  void root.offsetHeight;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore storage errors */
  }
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.classList.remove("switching-theme"))
  );
}

export function useTheme(): Theme {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    const sync = () => setTheme(getCurrentTheme());
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark") {
        document.documentElement.setAttribute("data-theme", saved);
      }
    } catch {
      /* ignore storage errors */
    }
    sync();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", sync);
    media.addEventListener("change", sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", sync);
      media.removeEventListener("change", sync);
    };
  }, []);
  return theme;
}

export function ThemePill({ className = "inline-flex" }: { className?: string }) {
  const theme = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className={`items-center gap-1 rounded-full border border-line bg-surface p-1 ${className}`}
    >
      {(
        [
          ["dark", "Tema escuro", Moon],
          ["light", "Tema claro", Sun],
        ] as const
      ).map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={theme === id}
          aria-label={label}
          title={label}
          onClick={() => theme !== id && applyTheme(id)}
          className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${
            theme === id ? "bg-action text-action-text" : "text-ink-3 hover:text-ink"
          }`}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}

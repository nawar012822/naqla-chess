import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readTheme, writeTheme } from "./prefs.ts";

type ThemeValue = {
  theme: "light" | "dark";
  dark: boolean;
  setTheme: (next: "light" | "dark") => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<"light" | "dark">(() => readTheme());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#171e1a" : "#f4f0e7");
  }, [theme]);

  const value = useMemo<ThemeValue>(() => ({
    theme,
    dark: theme === "dark",
    setTheme: (next) => { setThemeState(next); writeTheme(next); },
    toggleTheme: () => {
      setThemeState((current) => {
        const next = current === "dark" ? "light" : "dark";
        writeTheme(next);
        return next;
      });
    },
  }), [theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}

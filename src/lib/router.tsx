import { createContext, useCallback, useContext, useEffect, useMemo, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { matchRoute, normalizePath, type RouteDef } from "./routes.ts";

type RouterValue = {
  path: string;
  /** The query string of the current address, including the "?", so pages can read their own parameters. */
  search: string;
  route: RouteDef;
  /** Filled for pattern routes such as /players/:id. */
  params: Record<string, string>;
  navigate: (to: string, options?: { replace?: boolean }) => void;
};

const RouterContext = createContext<RouterValue | null>(null);

/** Old links that should land on the real account page instead of a 404. */
const LEGACY_ACCOUNT_PATHS = new Set(["/signup", "/register"]);

function safeNext(search: string): string {
  const next = new URLSearchParams(search).get("next") ?? "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "";
}

/** Move /signup and /register to /account once, before the first render, keeping ?next=. */
function applyLegacyRedirect(): void {
  if (!LEGACY_ACCOUNT_PATHS.has(normalizePath(window.location.pathname))) return;
  const next = safeNext(window.location.search);
  window.history.replaceState({}, "", "/account" + (next ? `?next=${encodeURIComponent(next)}` : ""));
}

function currentPath(): string {
  return normalizePath(window.location.pathname);
}

function currentSearch(): string {
  return window.location.search;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  // /signup and /register are rewritten to /account before the first render, so the address and
  // the route agree from the very first paint.
  const [path, setPath] = useState<string>(() => {
    applyLegacyRedirect();
    return currentPath();
  });
  const [search, setSearch] = useState<string>(currentSearch);

  useEffect(() => {
    const onPopState = () => {
      setPath(currentPath());
      setSearch(currentSearch());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    // The address keeps its query string (a page may carry parameters); routing ignores it.
    const target = to.split("#")[0] || "/";
    const next = normalizePath(target);
    if (target === window.location.pathname + window.location.search) return;
    if (options?.replace) window.history.replaceState({}, "", target);
    else window.history.pushState({}, "", target);
    setPath(next);
    setSearch(window.location.search);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const value = useMemo<RouterValue>(() => {
    const match = matchRoute(path);
    return { path, search, route: match.route, params: match.params, navigate };
  }, [path, search, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error("useRouter must be used inside RouterProvider");
  return value;
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  replace?: boolean;
};

/** Client-side link that keeps real anchors: middle click, new tab and copy-link all behave normally. */
export function Link({ to, replace, onClick, children, ...rest }: LinkProps) {
  const { navigate } = useRouter();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to, { replace });
  }

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}

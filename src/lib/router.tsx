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

function currentPath(): string {
  return normalizePath(window.location.pathname);
}

function currentSearch(): string {
  return window.location.search;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<string>(currentPath);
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

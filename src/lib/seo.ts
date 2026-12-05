import { useEffect } from "react";
import { htmlLangFor, translate, type Locale } from "../i18n/translate.ts";
import type { RouteDef } from "./routes.ts";

export const SITE_URL = "https://naqla-chess.vercel.app";
export const SITE_NAME = "نَقْلة | NAQLA";

function upsertMeta(selector: string, attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Per-route document metadata. Private or in-development routes are marked
 * noindex so search engines never index a page that is only a notice.
 */
export function usePageMeta(route: RouteDef, locale: Locale) {
  useEffect(() => {
    const title = translate(locale, route.titleKey);
    const description = translate(locale, route.descriptionKey);
    const path = route.path.includes(":") ? window.location.pathname : route.path;
    const url = SITE_URL + (path === "/" ? "/" : path);
    const fullTitle = route.id === "home" ? `${title} · ${SITE_NAME}` : `${title} · ${SITE_NAME}`;

    document.title = fullTitle;
    document.documentElement.lang = htmlLangFor(locale);
    upsertMeta('meta[name="description"]', "name", "description", description);
    upsertMeta('meta[property="og:title"]', "property", "og:title", fullTitle);
    upsertMeta('meta[property="og:description"]', "property", "og:description", description);
    upsertMeta('meta[property="og:url"]', "property", "og:url", url);
    upsertMeta('meta[property="og:type"]', "property", "og:type", "website");
    upsertMeta('meta[property="og:locale"]', "property", "og:locale", locale === "ar-EG" ? "ar_EG" : "en_US");
    upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
    upsertMeta('meta[name="robots"]', "name", "robots", route.public ? "index,follow" : "noindex,nofollow");
    upsertCanonical(url);
  }, [route, locale]);
}

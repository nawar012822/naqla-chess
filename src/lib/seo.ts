import { useEffect } from "react";
import { htmlLangFor, translate, type UiLocale } from "../i18n/translate.ts";
import { localeMeta } from "../i18n/locales/registry.ts";
import type { RouteDef } from "./routes.ts";
import { SITE_NAME, SITE_URL } from "./site.ts";

export { SITE_NAME, SITE_URL };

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
/**
 * Per-route document metadata.
 *
 * The language here is the interface language, not the content language: a German reader must get
 * a German tab title and description even though lessons and legal text stay English for now.
 */
/** The tab title for one page in one interface language. */
export function titleFor(locale: UiLocale, route: RouteDef): string {
  return `${translate(locale, route.titleKey)} · ${SITE_NAME}`;
}

/** The meta description for one page in one interface language. */
export function descriptionFor(locale: UiLocale, route: RouteDef): string {
  return translate(locale, route.descriptionKey);
}

export function usePageMeta(route: RouteDef, locale: UiLocale) {
  useEffect(() => {
    const description = descriptionFor(locale, route);
    const path = route.path.includes(":") ? window.location.pathname : route.path;
    const url = SITE_URL + (path === "/" ? "/" : path);
    const fullTitle = titleFor(locale, route);

    document.title = fullTitle;
    document.documentElement.lang = htmlLangFor(locale);
    upsertMeta('meta[name="description"]', "name", "description", description);
    upsertMeta('meta[property="og:title"]', "property", "og:title", fullTitle);
    upsertMeta('meta[property="og:description"]', "property", "og:description", description);
    upsertMeta('meta[property="og:url"]', "property", "og:url", url);
    upsertMeta('meta[property="og:type"]', "property", "og:type", "website");
    upsertMeta('meta[property="og:locale"]', "property", "og:locale", localeMeta(locale).intl.replace("-", "_"));
    upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
    upsertMeta('meta[name="robots"]', "name", "robots", route.public ? "index,follow" : "noindex,nofollow");
    upsertCanonical(url);
  }, [route, locale]);
}

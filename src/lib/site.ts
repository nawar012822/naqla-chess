/**
 * The one place the public hostname is written.
 *
 * Everything that has to know the site's address reads it from here: the
 * canonical link and the share previews (via usePageMeta), the robots.txt and
 * sitemap.xml that the build writes, and the referer the coach sends to its
 * provider. Moving to a custom domain is this line plus DNS; nothing else
 * should contain a hostname.
 */
export const SITE_HOST = "naqla-chess-test.pages.dev";
export const SITE_URL = `https://${SITE_HOST}`;
export const SITE_NAME = "نَقْلة | NAQLA";

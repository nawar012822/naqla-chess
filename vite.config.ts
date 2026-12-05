import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { SITE_URL } from "./src/lib/site.ts";

/**
 * index.html carries %SITE_URL% instead of a hostname, so the canonical link,
 * the share preview and the icon URL all follow src/lib/site.ts.
 */
function siteUrl() {
  return {
    name: "site-url",
    transformIndexHtml(html: string) {
      return html.replaceAll("%SITE_URL%", SITE_URL);
    },
  };
}

export default defineConfig({
  plugins: [react(), siteUrl()],
  server: { host: "0.0.0.0" },
});
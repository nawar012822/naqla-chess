import { matchRoute } from "../src/lib/routes.ts";

/**
 * An address the app does not know must answer 404, not 200.
 *
 * The site is a single-page app: the rewrite in _redirects serves the same shell for every path,
 * so without this an unmatched address answers 200 with the not-found page inside, which a crawler
 * or an auditor reads as a page that exists. Deep links are untouched: the shell is returned
 * exactly as before, only the status line differs. Assets and API responses are left alone.
 */

type PagesContext = { request: Request; next: () => Promise<Response> };

export async function onRequest(context: PagesContext): Promise<Response> {
  const response = await context.next();
  const { pathname } = new URL(context.request.url);
  if (matchRoute(pathname).route.id !== "notFound") return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) return response;
  const body = context.request.method === "HEAD" ? null : response.body;
  return new Response(body, { status: 404, statusText: "Not Found", headers: response.headers });
}

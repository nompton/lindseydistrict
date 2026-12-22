// One address per page. Cloudflare serves this site at every address below, and
// search engines can list a copy instead of the real domain, so send page views
// to lindseydistrict.com. Form posts and preview builds are left alone.
const SITE = "https://lindseydistrict.com";
const COPIES = new Set(["lindseydistrict.pages.dev", "www.lindseydistrict.com"]);

export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (COPIES.has(url.hostname) && (request.method === "GET" || request.method === "HEAD")) {
    return Response.redirect(SITE + url.pathname + url.search, 301);
  }
  return next();
}

// One address per page. Cloudflare serves this site at every address below, and
// search engines can list a copy instead of the real domain, so send page views
// to lindseydistrict.com. Form posts and preview builds are left alone.
const SITE = "https://lindseydistrict.com";
const COPIES = new Set(["lindseydistrict.pages.dev", "www.lindseydistrict.com"]);

// The repo is the site, so its own files (build scripts, notes, config, .wrangler) would
// be served too. Page addresses never look like these.
const PRIVATE = /^\/(?:\.(?!well-known\/)|(?:tools|scripts|node_modules)\/|(?:package(?:-lock)?\.json|wrangler\.(?:toml|jsonc?)|tailwind\.config\.js|input\.css)$)|\.(?:py|sh|md|toml|sql|lock|log)$/i;
const isPrivate = (path) => { try { return PRIVATE.test(decodeURIComponent(path).replace(/\/{2,}/g, "/")); } catch { return true; } };

export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (isPrivate(url.pathname)) return new Response("Not found", { status: 404 });
  if (COPIES.has(url.hostname) && (request.method === "GET" || request.method === "HEAD")) {
    return Response.redirect(SITE + url.pathname + url.search, 301);
  }
  return next();
}

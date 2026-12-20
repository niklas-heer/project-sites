import routes from "./dist/routes.json" with { type: "json" };

async function count(env, event) {
  try {
    const { success } = await env.LIMIT.limit({ key: event });
    if (success) await env.COUNTERS.record(event);
  } catch {
    // Redirects must still work when counters are unavailable.
  }
}

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/") {
      if (!["GET", "HEAD"].includes(request.method))
        return new Response(null, {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      return new Response(null, {
        status: 301,
        headers: {
          Location: "https://nheer.com/" + url.search,
        },
      });
    }
    const path = url.pathname.replace(/\/$/, "");
    const route = routes[path];
    if (!route || url.search)
      return new Response("Short link not found", { status: 404 });
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    const h = request.headers;
    const isProductionHost =
      url.hostname === "nheer.me" || h.get("X-Short-Link-Host") === "nheer.me";
    if (
      env.COUNTERS &&
      request.method === "GET" &&
      isProductionHost &&
      // A proxy can turn a HEAD probe into a GET. Count page navigations only.
      h.get("Sec-Fetch-Mode") === "navigate" &&
      h.get("Sec-Fetch-Dest") === "document" &&
      h.get("DNT") !== "1" &&
      h.get("Sec-GPC") !== "1" &&
      !/bot|spider|crawler|headless|preview|slurp|facebookexternalhit/i.test(
        h.get("User-Agent") ?? "",
      ) &&
      !/prefetch|prerender/i.test(
        [h.get("Sec-Purpose"), h.get("Purpose")].join(" "),
      )
    ) {
      ctx.waitUntil(count(env, route.event));
    }
    return new Response(null, {
      status: 302,
      headers: {
        Location: route.href,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex",
      },
    });
  },
};

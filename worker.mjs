// The binding can increment one counter, but has no read or database access.
export const actions = new Set([
  "view",
  "filter",
  "demo-yearwood",
  "demo-zeile",
  "demo-zdeck",
  "demo-morrow",
  "demo-learning-r",
  "demo-simpleshot",
  "demo-talks",
  "demo-names",
  "demo-pocketcasts-stats",
  "demo-the-lost-son",
  "demo-lithra",
  "demo-dotfiles",
  "demo-packages",
  "demo-spokn",
  "demo-keywink",
  "demo-latchrun",
  "demo-sideporch",
  "demo-quirl",
  "demo-slateyard",
  "demo-hafenkrone",
  "demo-kipferl",
  "demo-repot",
  "demo-sceno",
  "demo-takewise",
  "demo-vrdx",
  "demo-tdx",
  "demo-kindred",
  "demo-speed-comparison",
  "demo-focal",
  "demo-overhead-overdrive",
  "demo-shoalow",
  "github",
  "story",
  "video",
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Static assets take precedence. Keep old article URLs on the personal site.
    if (!url.pathname.startsWith("/_events/")) {
      if (url.pathname.startsWith("/catalogue/") || url.pathname === "/")
        return new Response("Not found", { status: 404 });
      return Response.redirect(
        "https://nheer.com" + url.pathname + url.search,
        301,
      );
    }
    const event = url.pathname.slice("/_events/".length);
    if (!actions.has(event) || url.search)
      return new Response(null, { status: 404 });
    if (request.method !== "POST")
      return new Response(null, { status: 405, headers: { Allow: "POST" } });

    const headers = request.headers;
    if (
      url.origin !== "https://nheer.io" ||
      headers.get("Origin") !== url.origin ||
      headers.get("Sec-Fetch-Site") !== "same-origin" ||
      headers.get("X-Site-Event") !== "1" ||
      headers.get("DNT") === "1" ||
      headers.get("Sec-GPC") === "1" ||
      (request.body !== null && headers.get("Content-Length") !== "0") ||
      /bot|crawler|spider|headless/i.test(headers.get("User-Agent") ?? "")
    )
      return new Response(null, { status: 204 });

    try {
      // workerd can supply an empty stream for a zero-length POST.
      if (request.body && (await request.arrayBuffer()).byteLength !== 0)
        return new Response(null, { status: 204 });
      // Cap bursts per event at the edge without a per-visitor key.
      const { success } = await env.EVENT_LIMIT.limit({ key: event });
      if (success && !(await env.COUNTERS.record(event)))
        return new Response(null, { status: 503 });
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};

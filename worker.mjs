// The counter binding can increment one counter, but has no read or database access.
export const actions = new Set([
  "view",
  "filter",
  "demo-yearwood",
  "demo-zeile",
  "demo-zdeck",
  "demo-morrow",
  "demo-pin",
  "demo-php7-check",
  "demo-tasks-evolved",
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

const pushDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

// Sort only complete cards from the static build. The binding supplies dates,
// never HTML, URLs, project names or additional cards.
export function withActivity(html, dates) {
  const block = /<!--project:([a-z][a-z0-9-]*)-->[\s\S]*?<!--\/project-->/g;
  const cards = Array.from(html.matchAll(block), ([card, slug]) => {
    const value = dates?.[slug];
    const ms = typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)
      ? Date.parse(value) : NaN;
    if (!Number.isFinite(ms) || ms > Date.now()) return { card, ms: -Infinity };
    const stamp = new Date(ms).toISOString();
    // Date.parse rolls some impossible days over into the next month.
    if (stamp.slice(0, 19) !== value.slice(0, 19))
      return { card, ms: -Infinity };
    const time = `<time datetime="${stamp}" title="Latest GitHub push · ${stamp.slice(11, 16)} UTC">Pushed ${pushDate.format(ms)}</time>`;
    return { card: card.replace("<!--pushed-->", time), ms };
  });
  if (!cards.some(item => Number.isFinite(item.ms))) return html;
  cards.sort((a, b) => b.ms - a.ms);
  let index = 0;
  return html.replace(block, () => cards[index++].card)
    .replace("<!--latest-->", '<option value="latest">Latest activity</option>');
}

// Morrow belongs to a separate GitHub organization outside the personal
// inventory. Never forward a visitor's headers or accept a caller-provided URL.
async function morrowPush() {
  try {
    const response = await fetch("https://api.github.com/repos/morrow-lang/morrow", {
      headers: {
        "User-Agent": "nheer.io-catalogue",
        "CF-Connecting-IP": "0.0.0.0",
        "X-Forwarded-For": "0.0.0.0",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(600),
      cf: { cacheEverything: true, cacheTtlByStatus: { "200": 3600, "400-599": 60 } },
    });
    if (!response.ok) return;
    const repo = await response.json();
    if (repo.node_id === "R_kgDOWJcv9Q" && repo.full_name === "morrow-lang/morrow" &&
        repo.private === false) return repo.pushed_at;
  } catch {
    // An unavailable external date affects only this card.
  }
}

// Cache only completed RPC results. A timeout must not hold up the catalogue
// or share an in-flight request between Worker invocations.
let recent;
async function latest(service) {
  if (recent && Date.now() < recent.expires) return recent.dates;
  let timer;
  try {
    let dates = await Promise.race([
      service.latest(),
      new Promise(resolve => { timer = setTimeout(resolve, 900); }),
    ]);
    if (dates && typeof dates === "object" && !Array.isArray(dates) && Object.keys(dates).length) {
      if (!dates.morrow) dates = { ...dates, morrow: await morrowPush() };
      recent = { dates, expires: Date.now() + 10 * 60_000 };
      return dates;
    }
  } catch {
    // Serve the reviewed order if the private service is unavailable.
  } finally {
    clearTimeout(timer);
  }
  return null;
}

async function homepage(request, env) {
  if (!env.ACTIVITY) return env.ASSETS.fetch(request);
  // Never reuse a conditional response or ETag for a different card order.
  const [asset, dates] = await Promise.all([
    env.ASSETS.fetch(new Request(request.url)), latest(env.ACTIVITY),
  ]);
  if (asset.status !== 200) return asset;
  const headers = new Headers(asset.headers);
  for (const header of ["etag", "last-modified", "content-length", "content-encoding"])
    headers.delete(header);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  const body = request.method === "HEAD" ? null : withActivity(await asset.text(), dates);
  return new Response(body, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/" && env.ASSETS) {
      if (!["GET", "HEAD"].includes(request.method))
        return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
      return homepage(request, env);
    }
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

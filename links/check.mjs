// Exercise the deployed proxy with HEAD so checks do not increment counters.
import assert from "node:assert/strict";
import routes from "./dist/routes.json" with { type: "json" };
const origin = new URL(process.argv[2] || "https://nheer.me");
if (
  origin.protocol !== "https:" ||
  origin.port ||
  origin.username ||
  origin.password
)
  throw Error("Use an HTTPS origin");
async function check(path, status, target = null, host = origin) {
  const res = await fetch(new URL(path, host), {
    method: "HEAD",
    headers: { DNT: "1" },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(res.status, status, path);
  // Netlify can omit the slash before a root query. Compare the resolved
  // destination for 301s and keep the exact Location check for every alias.
  const location = res.headers.get("location");
  assert.equal(status === 301 ? new URL(location).href : location, target, path);
  console.log(status, path, target || "");
}
await check("/", 301, "https://nheer.com/");
await check("/?ref=test", 301, "https://nheer.com/?ref=test");
for (const [path, { href }] of Object.entries(routes)) {
  await check(path, 302, href);
  await check(path + "/", 302, href);
}
for (const path of [
  "/unknown",
  "/pin?secret=ignored",
  "/php7-check/scan",
  "/tasks-evolved?task=ignored",
  "/learning-r?seed=7",
  "/simpleshot/upload",
  "/talks/unknown",
  "/names?brief=ignored",
  "/pocketcasts-stats/day",
  "/the-lost-son/level",
  "/lithra/build",
  "/dotfiles?file=ignored",
  "/packages/brew/gh",
  "/spokn?text=ignored",
  "/keywink/omarchy/gh",
  "/latchrun/run",
  "/sideporch/video",
  "/quirl?command=ignored",
  "/slateyard/assign",
  "/hafenkrone/video",
  "/kipferl?script=ignored",
  "/repot/sync",
  "/besuch?script=ignored",
  "/sceno/video",
  "/takewise?take=ignored",
  "/vrdx/decision",
  "/tdx?task=ignored",
  "/kindred/tree",
  "/speed-comparison?language=ignored",
  "/focal?note=ignored",
  "/overhead-overdrive/video",
  "/shoalow?table=ignored",
  "/morrow/other",
  "/morrow?code=test",
  "/zdeck/other",
  "/zdeck?ref=test",
  "/zeile/other",
  "/zeile?url=https://example.org",
  "/zeile/video?v=other",
])
  await check(path, 404);
if (origin.hostname === "nheer.me")
  for (const path of ["/", "/yearwood", "/zeile/gh", "/zdeck/video", "/morrow/gh", "/?ref=test"])
    await check(path, 301, "https://nheer.me" + path, "https://www.nheer.me");

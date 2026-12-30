import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compile } from "./build.mjs";
import { checkLinks } from "./github.mjs";
import worker from "./worker.mjs";

test("GitHub shows the site root and the profile row links to the exact demo", () => {
  const repo = "https://github.com/example-org/sample";
  const site = "https://sample.example.org";
  const demo = site + "/#play";
  const project = { slug: "sample", repo, demo };
  const row = `| [Sample](${repo}) | [Play](${demo}) |`;
  assert.deepEqual(checkLinks(project, site, row), []);
  assert.deepEqual(checkLinks(project, site + "/", row), []);
  for (const wrong of [null, demo, site + "/old", "https://old.example.org"])
    assert.match(checkLinks(project, wrong, row)[0], /Website/);
  const stale = row.replace("#play", "#old") + "\n" + row.replace(repo, repo + "2");
  assert.match(checkLinks(project, site, stale)[0], /profile row/);
});

test("a port shares the site root and profile row with the original project", () => {
  const repo = "https://github.com/example/sample";
  const port = { repo: repo + "-linux", slug: "linux" };
  const site = "https://sample.example.org/";
  const project = { slug: "sample", repo, port, demo: site + "#try" };
  const row = `| [Sample](${repo}) | [Try](${project.demo}) · [Linux](${port.repo}) |`;
  assert.deepEqual(checkLinks(project, site, row, site), []);
  assert.match(checkLinks(project, site, row, null)[0], /Website/);
  assert.match(checkLinks(project, site, row.replace(port.repo, repo), site)[0], /profile row/);
  const alias = { path: "/sample/linux", target: "port" };
  assert.equal(compile([alias], [project]).get(alias.path).href, port.repo);
  assert.throws(() => compile([{ ...alias, path: "/sample/mac" }], [project]));
  assert.throws(() => compile([{ ...alias, target: "repo" }], [project]));
  assert.throws(() => compile([{ ...alias, path: "/sample" }], [project]));
});

test("sessions have explicit short links and a matching GitHub destination", () => {
  const repo = "https://github.com/example/session";
  const demo = "https://archive.example.org/#notes";
  const alias = { path: "/archive/notes", target: "session" };
  const archive = { slug: "archive", demo: "https://archive.example.org/#demo",
    sessions: [{ slug: "notes", repo }] };
  assert.equal(compile([alias], [archive]).get(alias.path).href, demo);
  assert.throws(() => compile([{ ...alias, path: "/archive/other" }], [archive]));
  const session = { slug: "notes", repo, session: true, demo };
  const row = `| [Notes](${repo}) | [Read](${demo}) |`;
  assert.deepEqual(checkLinks(session, demo, row), []);
  assert.match(checkLinks(session, archive.demo, row)[0], /Website/);
});

const expected = new Map([
  ["/pin", "https://pin.nheer.io/#demo"],
  ["/pin/gh", "https://github.com/niklas-heer/pin-generator"],
  ["/php7-check", "https://php7-check.nheer.io/#demo"],
  ["/php7-check/gh", "https://github.com/niklas-heer/php7-compatibility-checker"],
  ["/tasks-evolved", "https://tasks-evolved.nheer.io/#demo"],
  ["/tasks-evolved/gh", "https://github.com/niklas-heer/Google-Tasks-Evolved"],
  ["/learning-r", "https://learning-r.nheer.io/#demo"],
  ["/learning-r/gh", "https://github.com/niklas-heer/learning-r"],
  ["/simpleshot", "https://simpleshot.nheer.io/#demo"],
  ["/simpleshot/gh", "https://github.com/niklas-heer/simpleShot"],
  ["/talks", "https://talks.nheer.io/#demo"],
  ["/talks/gh", "https://github.com/niklas-heer/awesome-presentation"],
  ["/talks/dvocc16", "https://talks.nheer.io/#dvocc16"],
  ["/talks/dvoc17", "https://talks.nheer.io/#dvoc17"],
  ["/names", "https://names.nheer.io/#demo"],
  ["/names/gh", "https://github.com/niklas-heer/project-name-generator"],
  ["/pocketcasts-stats", "https://pocketcasts-stats.nheer.io/#demo"],
  ["/pocketcasts-stats/gh", "https://github.com/niklas-heer/pocketcasts-stats"],
  ["/the-lost-son", "https://son-game.nheer.io/#demo"],
  ["/the-lost-son/gh", "https://github.com/niklas-heer/the-lost-son"],
  ["/lithra", "https://lithra.nheer.io/#demo"],
  ["/lithra/gh", "https://github.com/niklas-heer/lithra"],
  ["/dotfiles", "https://dotfiles.nheer.io/#demo"],
  ["/dotfiles/gh", "https://github.com/niklas-heer/dotfiles"],
  ["/packages", "https://packages.nheer.io/#demo"],
  ["/packages/gh", "https://github.com/niklas-heer/arch-repo"],
  ["/packages/brew", "https://github.com/niklas-heer/homebrew-tap"],
  ["/spokn", "https://spokn.nheer.io/#demo"],
  ["/spokn/gh", "https://github.com/niklas-heer/spokn-tts"],
  ["/keywink", "https://keywink.nheer.io/#demo"],
  ["/keywink/gh", "https://github.com/niklas-heer/Keywink"],
  ["/keywink/omarchy", "https://github.com/niklas-heer/omarchy-keywink"],
  ["/latchrun", "https://latchrun.nheer.io/#demo"],
  ["/latchrun/gh", "https://github.com/niklas-heer/latchrun"],
  ["/sideporch", "https://sideporch.app/#try"],
  ["/sideporch/gh", "https://github.com/niklas-heer/sideporch"],
  ["/quirl", "https://www.quirl.dev/#try"],
  ["/quirl/video", "https://www.quirl.dev/#video"],
  ["/quirl/gh", "https://github.com/niklas-heer/quirl"],
  ["/slateyard", "https://slateyard.nheer.io/#demo"],
  ["/slateyard/gh", "https://github.com/niklas-heer/slateyard"],
  ["/hafenkrone", "https://hafenkrone.heer.family/"],
  ["/hafenkrone/gh", "https://github.com/niklas-heer/hafenkrone"],
  ["/kipferl", "https://www.kipferl.dev/#try"],
  ["/kipferl/video", "https://www.kipferl.dev/#demo"],
  ["/kipferl/gh", "https://github.com/niklas-heer/kipferl"],
  ["/repot", "https://repot.nheer.io/#demo"],
  ["/repot/video", "https://nheer.com/assets/projects/repot/demo.mp4"],
  ["/repot/gh", "https://github.com/niklas-heer/repot"],
  ["/besuch", "https://besuch.nheer.io/#demo"],
  ["/besuch/gh", "https://github.com/morrow-lang/besuch"],
  ["/sceno", "https://sceno.nheer.io/#demo"],
  ["/sceno/gh", "https://github.com/niklas-heer/sceno"],
  ["/takewise", "https://takewise.nheer.io/#demo"],
  ["/takewise/video", "https://www.youtube.com/watch?v=6kujiHjqDhg"],
  ["/takewise/gh", "https://github.com/niklas-heer/takewise"],
  ["/vrdx", "https://vrdx.nheer.io/#demo"],
  ["/vrdx/video", "https://vrdx.nheer.io/#video"],
  ["/vrdx/gh", "https://github.com/niklas-heer/vrdx"],
  ["/tdx", "https://tdx.nheer.io/#demo"],
  ["/tdx/video", "https://www.youtube.com/watch?v=Z2-yN1zXzK4"],
  ["/tdx/gh", "https://github.com/niklas-heer/tdx"],
  ["/kindred", "https://kindred.nheer.io/"],
  ["/kindred/video", "https://www.youtube.com/watch?v=UoeDqWzIjes"],
  ["/kindred/gh", "https://github.com/niklas-heer/kindred"],
  ["/speed-comparison", "https://speed-comparison.nheer.io/"],
  ["/speed-comparison/video", "https://www.youtube.com/watch?v=MXUVgy7btSo"],
  ["/speed-comparison/gh", "https://github.com/niklas-heer/speed-comparison"],
  ["/focal", "https://focal.nheer.io/#demo"],
  ["/focal/video", "https://www.youtube.com/watch?v=RAGhqeU2rJ0"],
  ["/focal/gh", "https://github.com/niklas-heer/focal"],
  ["/overhead-overdrive", "https://overhead-overdrive.nheer.io/"],
  ["/overhead-overdrive/gh", "https://github.com/niklas-heer/overhead-overdrive"],
  ["/shoalow", "https://shoalow.nheer.io/"],
  ["/shoalow/gh", "https://github.com/niklas-heer/shoalow"],
  ["/morrow", "https://morrow-lang.org/#game"],
  ["/morrow/video", "https://www.youtube.com/watch?v=xMgkaCNFiqE"],
  ["/morrow/gh", "https://github.com/morrow-lang/morrow"],
  ["/yearwood", "https://yearwood.nheer.io/#demo"],
  ["/zeile", "https://zeile.nheer.io/#studio"],
  ["/zeile/video", "https://www.youtube.com/watch?v=-THCfU3mV8U"],
  ["/zeile/gh", "https://github.com/niklas-heer/zeile"],
  ["/zdeck", "https://zdeck.nheer.io/#demo"],
  ["/zdeck/video", "https://nheer.com/assets/projects/zdeck/demo.mp4"],
  ["/zdeck/gh", "https://github.com/niklas-heer/zdeck"],
]);

function dispatch(
  path,
  {
    method = "GET",
    headers = {},
    success = true,
    offline = false,
    origin = "https://nheer.me",
  } = {},
) {
  const calls = [];
  const tasks = [];
  const req = new Request(origin + path, {
    method,
    headers: {
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Dest": "document",
      ...headers,
    },
  });
  const res = worker.fetch(
    req,
    {
      LIMIT: { limit: async () => ({ success }) },
      COUNTERS: {
        record: async (event) => {
          if (offline) throw Error("unavailable");
          calls.push(event);
        },
      },
    },
    { waitUntil: (promise) => tasks.push(promise) },
  );
  return Promise.all(tasks).then(() => ({ res, calls }));
}

test("the root redirects to nheer.com with query string preserved and without counting", async () => {
  for (const [path, target] of [
    ["/", "https://nheer.com/"],
    ["/?ref=test", "https://nheer.com/?ref=test"],
  ]) {
    const { res, calls } = await dispatch(path);
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("Location"), target);
    assert.deepEqual(calls, []);
  }
  const { res } = await dispatch("/", { method: "POST" });
  assert.equal(res.status, 405);
});

test("the Worker and generated redirect list agree on both spellings of every link", async () => {
  const actual = readFileSync(
    new URL("./dist/_redirects", import.meta.url),
    "utf8",
  )
    .trim()
    .split("\n");
  assert.equal(actual.length, expected.size * 2);
  for (const [path, href] of expected)
    for (const suffix of ["", "/"]) {
      const { res, calls } = await dispatch(path + suffix);
      assert.equal(res.status, 302);
      assert.equal(res.headers.get("Location"), href);
      assert.match(res.headers.get("Cache-Control"), /no-store/);
      assert.deepEqual(calls, ["short-" + path.slice(1).replaceAll("/", "-")]);
      assert.ok(actual.includes(path + suffix + " " + href + " 302"));
    }
});

test("reject unknown or ambiguous requests without counting", async () => {
  for (const path of [
    "/unknown",
    "/Zeile",
    "/zeile//",
    "/zeile/more",
    "/zeile%2Fgh",
    "/zeile?url=https://example.com",
    "/zeile/video?v=other",
    "/yearwood/?next=other",
  ]) {
    const { res, calls } = await dispatch(path);
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get("Location"), null);
    assert.deepEqual(calls, []);
  }
  const { res, calls } = await dispatch("/yearwood", { method: "POST" });
  assert.equal(res.status, 405);
  assert.deepEqual(calls, []);
});

test("redirect without counting on privacy signals, automated traffic or counter failure", async () => {
  for (const options of [
    { method: "HEAD" },
    { headers: { "Sec-Fetch-Mode": "", "Sec-Fetch-Dest": "" } },
    { headers: { "Sec-Fetch-Mode": "cors" } },
    { headers: { "Sec-Fetch-Dest": "image" } },
    { success: false },
    { offline: true },
    { origin: "https://preview.example" },
    ...[
      { DNT: "1" },
      { "Sec-GPC": "1" },
      { "User-Agent": "ExampleBot" },
      { Purpose: "prefetch" },
      { "Sec-Purpose": "prefetch;prerender" },
    ].map((headers) => ({ headers })),
  ]) {
    const { res, calls } = await dispatch("/yearwood", options);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("Location"), expected.get("/yearwood"));
    assert.deepEqual(calls, []);
  }
});

test("reject duplicate names, unknown targets, unsafe URLs and loops at build time", () => {
  const alias = { path: "/yearwood", target: "demo" };
  assert.throws(() => compile([alias, alias]), /Duplicate/);
  for (const path of [
    "/",
    "/yearwood/",
    "//yearwood",
    "/missing",
    "/yearwood/gh",
    "/yearwood/next",
  ])
    assert.throws(() => compile([{ ...alias, path }]));
  for (const demo of [
    "https://nheer.me/zeile",
    "https://WWW.NHEER.ME./other",
    "https://nheer-short-links.niklas-heer.workers.dev/zeile",
    "javascript:alert(1)",
    "http://example.org",
    "https://a@b.test/",
    "https://example.org/\n/next",
  ]) {
    assert.throws(() => compile([alias], [{ slug: "yearwood", demo }]));
  }
});

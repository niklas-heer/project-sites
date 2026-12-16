import test from "node:test";
import assert from "node:assert/strict";
import worker, { withActivity } from "./worker.mjs";

import { readFileSync } from "node:fs";
import { build } from "./build.mjs";
const projects = JSON.parse(readFileSync("projects.json", "utf8"));

test("the built page links directly to the reviewed projects without scripts", () => {
  const html = build(projects);
  for (const p of projects) {
    for (const url of [p.demo, p.repo, p.port?.repo, p.story, p.video].filter(Boolean))
      assert.ok(html.includes('href="' + url.replaceAll("&", "&amp;") + '"'));
    assert.ok(html.includes('id="' + p.slug + '"'));
  }
  assert.throws(() => build([...projects, projects[0]]), /duplicate/);
  assert.throws(
    () => build([{ ...projects[0], demo: "javascript:alert(1)" }]),
    /Invalid demo/,
  );
  assert.throws(
    () => build([{ ...projects[0], platforms: [] }]),
    /Invalid platforms/,
  );
  assert.ok(
    build([{ ...projects[0], summary: "<script>" }]).includes("&lt;script&gt;"),
  );
});

test("session aliases cannot shadow source links or point outside GitHub", () => {
  const session = { slug: "notes", repo: "https://github.com/example/notes" };
  for (const sessions of [[], [session, session], [{ ...session, slug: "gh" }],
    [{ ...session, repo: "https://elsewhere.example/notes" }]])
    assert.throws(() => build([{ ...projects[0], sessions }]), /session/);
});

test("the two source links on a shared card have distinct labels", () => {
  const sample = projects[0];
  const port = { primary: "Mac", label: "Linux", slug: "linux", repo: "https://github.com/example/linux" };
  const html = build([{ ...sample, port }]);
  assert.ok(html.includes(`aria-label="${sample.title} Mac"`));
  assert.ok(html.includes(`aria-label="${sample.title} Linux"`));
  for (const bad of [{ repo: sample.repo }, { repo: "javascript:alert(1)" }, { slug: "gh" }, { slug: undefined }])
    assert.throws(() => build([{ ...sample, port: { ...port, ...bad } }]), /Invalid port/);
});

test("all cards have a native disclosure with escaped facts and platforms", () => {
  const html = build(projects);
  assert.equal(html.match(/<details class="facts">/g)?.length, projects.length);
  for (const p of projects) {
    const card = html.split('<article id="' + p.slug + '"')[1].split("</article>")[0];
    assert.ok(card.includes("Details<span") && card.includes(p.stack.join(" · ")));
    assert.ok(card.includes(p.platforms.join(" · ")));
  }
  const first = projects[0];
  const sample = build([{ ...first, highlight: "<i> & facts", stack: ["A&B"] }]);
  assert.ok(sample.includes("&lt;i&gt; &amp; facts"));
  assert.ok(sample.includes("A&amp;B"));
  for (const stack of [undefined, [], [""], "Rust", ["a", "b", "c", "d"]])
    assert.throws(() => build([{ ...first, stack }]), /stack/);
  for (const highlight of [undefined, "", "a".repeat(91)])
    assert.throws(() => build([{ ...first, highlight }]), /highlight/i);
});

test("old links keep their path and query on the personal site", async () => {
  for (const path of [
    "/posts/?ref=test",
    "/projects/yearwood/",
    "//elsewhere.example/a?name=a%26b",
    "/gh/sc",
  ]) {
    const res = await worker.fetch(new Request("https://nheer.io" + path), {});
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("location"), "https://nheer.com" + path);
  }
  assert.equal(
    (
      await worker.fetch(
        new Request("https://nheer.io/catalogue/missing.css"),
        {},
      )
    ).status,
    404,
  );
});

const origin = "https://nheer.io";
const request = (event, headers = {}, options = {}) =>
  new Request(origin + "/_events/" + event, {
    method: "POST",
    headers: {
      Origin: origin,
      "Sec-Fetch-Site": "same-origin",
      "X-Site-Event": "1",
      ...headers,
    },
    ...options,
  });

test("only fixed same-origin events reach the counter service", async () => {
  const calls = [];
  const env = {
    COUNTERS: {
      record: (...args) => {
        calls.push(args);
        return true;
      },
    },
    EVENT_LIMIT: { limit: () => ({ success: true }) },
  };
  for (const invalid of [
    request("unknown"),
    request("view?ref=ignored"),
    request("view", { Origin: "https://other.example" }),
    request("view", { "Sec-Fetch-Site": "cross-site" }),
    request("view", { "X-Site-Event": "0" }),
    request("view", {}, { method: "GET" }),
    request("view", {}, { body: "ignored" }),
    request("view", { "Content-Length": "0" }, { body: "ignored" }),
    request("view", { DNT: "1" }),
    request("view", { "Sec-GPC": "1" }),
    request("view", { "User-Agent": "crawler" }),
    new Request("https://localhost/_events/view", request("view")),
  ])
    await worker.fetch(invalid, env);
  assert.deepEqual(calls, []);
  for (const event of [
    "view",
    "github",
    "filter",
    "story",
    "video",
    ...projects.map((p) => "demo-" + p.slug),
  ]) {
    const response = await worker.fetch(request(event), env);
    assert.equal(response.status, 204);
    assert.deepEqual(calls.pop(), [event]);
  }
  // workerd exposes an empty POST as a stream with Content-Length: 0.
  const empty = request(
    "view",
    { "Content-Length": "0" },
    { body: new Uint8Array() },
  );
  assert.ok(empty.body);
  await worker.fetch(empty, env);
  assert.deepEqual(calls.pop(), ["view"]);

  env.EVENT_LIMIT.limit = () => ({ success: false });
  await worker.fetch(request("view"), env);
  assert.deepEqual(calls, []);
  assert.equal((await worker.fetch(request("filter"), {})).status, 503);
});

const dates = {
  [projects[0].slug]: "2025-03-05T13:56:59.000Z",
  [projects[1].slug]: "2025-03-05T13:57:00Z",
  [projects[2].slug]: "2025-03-05T13:57:00Z",
};

test("push order uses exact UTC instants and keeps ties and undated cards in reviewed order", () => {
  const page = build(projects);
  const html = withActivity(page, { ...dates,
    [projects[3].slug]: "2025-02-31T12:00:00Z",
    [projects[4].slug]: "2999-01-01T00:00:00Z",
    [projects[5].slug]: '2025-03-06T00:00:00Z"><script>',
    "unlisted-project": "2025-03-06T00:00:00Z",
  });
  const ids = [...html.matchAll(/<article id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, [projects[1], projects[2], projects[0], ...projects.slice(3)].map(p => p.slug));
  assert.equal(html.match(/<time /g).length, 3);
  assert.match(html, /Pushed 5 Mar 2025/);
  assert.doesNotMatch(html, /unlisted-project|<script>/);
  for (const bad of [null, {}, "unavailable", { [projects[0].slug]: "invalid" }])
    assert.equal(withActivity(page, bad), page);
});

test("archived projects are deprioritized below active and stable ones even with newer pushes", () => {
  const page = build(projects);
  const [a, b, c, d] = projects.slice(0, 4).map((p) => p.slug);
  const html = withActivity(page, {
    [a]: { pushed: "2025-03-07T23:59:00Z", status: "archived", recentCommits: 99 },
    [b]: { pushed: "2025-03-07T10:00:00Z", status: "stable", recentCommits: 50 },
    [c]: { pushed: "2025-03-06T08:00:00Z", status: "active", recentCommits: 12 },
    [d]: { pushed: "2025-03-07T09:00:00Z", status: "active", recentCommits: 40 },
  });
  const ids = [...html.matchAll(/<article id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.slice(0, 4), [d, c, b, a]);
  assert.match(html, /data-status="archived"/);
  assert.match(html, /data-status="stable"/);
  assert.match(html, /40 commits · 30d/);
  assert.match(html, />Archived<\/span>/);
  assert.match(html, />Stable<\/span>/);
  assert.match(html, />Active<\/span>/);
});

test("the homepage stays usable without the service and shares no request data with it", async t => {
  const github = t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("/commits")) {
      return Response.json([{ sha: "a" }, { sha: "b" }, { sha: "c" }]);
    }
    return Response.json({
      private: false, archived: false, node_id: "R_kgDOWJcv9Q", full_name: "morrow-lang/morrow", pushed_at: "2025-03-16T13:40:00Z",
    });
  });
  const page = build(projects);
  const env = {
    ASSETS: { fetch: () => new Response(page, { headers: {
      "Content-Security-Policy": "default-src 'self'", ETag: "static",
    } }) },
  };
  const get = method => worker.fetch(new Request(origin + "/?v=1", { method }), env);
  assert.equal(await (await get()).text(), page);
  env.ACTIVITY = { latest() { throw Error("offline"); } };
  assert.equal(await (await get()).text(), page);
  env.ACTIVITY.latest = () => new Promise(() => {});
  assert.equal(await (await get()).text(), page);
  const calls = [];
  env.ACTIVITY = { snapshot: (...args) => { calls.push(args); return dates; } };
  assert.equal((await get("POST")).status, 405);
  const result = await get();
  assert.equal(result.headers.get("etag"), null);
  assert.equal(result.headers.get("content-security-policy"), "default-src 'self'");
  const expected = withActivity(page, {
    ...dates,
    morrow: { pushed: "2025-03-16T13:40:00Z", status: "active", recentCommits: 3 },
  });
  assert.equal(await result.text(), expected);
  assert.equal(await (await get("HEAD")).text(), "");
  assert.equal(await (await get()).text(), expected);
  assert.equal(github.mock.callCount(), 2);
  const [url, options] = github.mock.calls[0].arguments;
  assert.equal(url, "https://api.github.com/repos/morrow-lang/morrow");
  assert.deepEqual(options.headers, {
    "User-Agent": "nheer.io-catalogue",
    "CF-Connecting-IP": "0.0.0.0",
    "X-Forwarded-For": "0.0.0.0",
  });
  assert.equal(options.redirect, "manual");
  assert.deepEqual(calls, [[]]);
});

test("an unavailable, private or replaced organization repo cannot affect other dates", async t => {
  const page = build(projects);
  const env = {
    ASSETS: { fetch: () => new Response(page) },
    ACTIVITY: { latest: () => dates },
  };
  const repo = {
    private: false, node_id: "R_kgDOWJcv9Q",
    full_name: "morrow-lang/morrow", pushed_at: "2025-03-16T13:40:00Z",
  };
  const replies = [
    () => Response.json({ ...repo, private: true }),
    () => Response.json({ ...repo, node_id: "unknown" }),
    () => Response.json({ ...repo, full_name: "elsewhere/transfer" }),
    () => new Response(null, { status: 429 }),
    () => { throw Error("offline"); },
  ];
  t.mock.method(globalThis, "fetch", () => replies.shift()());
  for (let i = 0; i < 5; i++) {
    // Each import starts with a cold Worker cache.
    const { default: cold } = await import("./worker.mjs?test=" + i);
    const result = await cold.fetch(new Request(origin), env);
    assert.equal(await result.text(), withActivity(page, dates));
  }
  assert.equal(replies.length, 0);
});

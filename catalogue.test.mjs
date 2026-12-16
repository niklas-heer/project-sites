import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";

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

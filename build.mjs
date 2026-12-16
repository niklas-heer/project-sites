import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { actions } from "./worker.mjs";

const escape = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const unique = (values) => [...new Set(values)];
const icon = (name) =>
  `<svg aria-hidden="true" width="18" height="18"><use href="#${name}"/></svg>`;
const required = [
  "title",
  "summary",
  "category",
  "action",
  "slug",
  "demo",
  "repo",
  "story",
];

export function validate(projects) {
  if (!projects.length) throw Error("Empty catalogue");
  const seen = new Set();
  for (const p of projects) {
    for (const key of required)
      if (typeof p[key] !== "string" || !p[key].trim())
        throw Error("Missing " + key);
    if (!/^[a-z][a-z0-9-]*$/.test(p.slug) || seen.has(p.slug))
      throw Error("Invalid or duplicate slug " + p.slug);
    seen.add(p.slug);
    if (
      !Array.isArray(p.platforms) ||
      !p.platforms.length ||
      !p.platforms.every(
        (s) => typeof s === "string" && s.trim() && !s.includes("|"),
      )
    )
      throw Error("Invalid platforms");
    for (const key of [
      "repo",
      "demo",
      "story",
      ...("video" in p ? ["video"] : []),
    ]) {
      const url = new URL(p[key]);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        (key === "repo" && url.hostname !== "github.com")
      )
        throw Error("Invalid " + key);
    }
    if (!actions.has("demo-" + p.slug))
      throw Error("Missing counter for " + p.slug);
    if (!existsSync("public/" + p.slug + ".svg"))
      throw Error("Missing art for " + p.slug);
  }
}

function card(p) {
  const demo = `href="${escape(p.demo)}" data-action="demo-${p.slug}"`;
  const link = (href, event, label, symbol) =>
    `<a href="${escape(href)}" data-action="${event}" aria-label="${escape(p.title)} ${label}">${icon(symbol)}${label}</a>`;
  return `<article id="${p.slug}" data-category="${escape(p.category)}" data-platforms="${escape(p.platforms.join("|"))}">
   <a class="art" ${demo} tabindex="-1" aria-hidden="true"><img src="/catalogue/${p.slug}.svg" alt="" width="640" height="240"></a>
   <div class="detail">
    <div class="title"><h2>${escape(p.title)}</h2><span>${escape(p.category)}</span></div>
    <p>${escape(p.summary)}</p>
    <span class="support">${escape(p.platforms.join(" · "))}</span>
    <div class="links"><a class="action" ${demo}>${escape(p.action)} ${icon("out")}</a>
    ${link(p.repo, "github", "Source", "git")}${link(p.story, "story", "Story", "book")}${p.video ? link(p.video, "video", "Video", "play") : ""}</div>
   </div>
 </article>`;
}

export function build(projects) {
  validate(projects);
  const categories = unique(projects.map((p) => p.category));
  const platforms = unique(projects.flatMap((p) => p.platforms));
  const groups = ["", ...categories].map(
    (c) =>
      `<button data-filter="${escape(c)}" aria-pressed="${!c}">${escape(c || "All projects")}</button>`,
  );
  const options = platforms.map((s) => `<option>${escape(s)}</option>`);
  return readFileSync("index.html", "utf8")
    .replace("<!--groups-->", () => groups.join(""))
    .replace("<!--platforms-->", () => options.join(""))
    .replace("<!--cards-->", () => projects.map(card).join("\n"));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const html = build(JSON.parse(readFileSync("projects.json", "utf8")));
  mkdirSync("dist", { recursive: true });
  cpSync("public", "dist/catalogue", { recursive: true });
  writeFileSync("dist/index.html", html);
  cpSync("_headers", "dist/_headers");
}

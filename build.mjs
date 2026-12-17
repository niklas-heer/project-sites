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
const categoryIcons = {
  "": "cat-all",
  Databases: "cat-databases",
  "Developer tools": "cat-developer-tools",
  Languages: "cat-languages",
  Apps: "cat-apps",
  Learning: "cat-learning",
  Games: "cat-games",
};
const categoryIcon = (category) => icon(categoryIcons[category] ?? "cat-all");
const required = [
  "title",
  "summary",
  "highlight",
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
    if (
      !Array.isArray(p.stack) ||
      !p.stack.length ||
      p.stack.length > 3 ||
      !p.stack.every((s) => typeof s === "string" && s.trim())
    )
      throw Error("Invalid stack for " + p.slug);
    if ("sessions" in p) {
      const reserved = new Set(["gh", "video", p.port?.slug]);
      if (!Array.isArray(p.sessions) || !p.sessions.length)
        throw Error("Invalid sessions for " + p.slug);
      for (const session of p.sessions) {
        if (typeof session?.slug !== "string" ||
            !/^[a-z][a-z0-9-]*$/.test(session.slug) || reserved.has(session.slug) ||
            !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(session.repo))
          throw Error("Invalid session for " + p.slug);
        reserved.add(session.slug);
      }
    }
    if ("port" in p) {
      const port = p.port;
      if (
        !port ||
        ![port.primary, port.label].every((v) => typeof v === "string" && v.trim()) ||
        typeof port.slug !== "string" ||
        !/^[a-z][a-z0-9-]*$/.test(port.slug) ||
        ["gh", "video"].includes(port.slug) ||
        typeof port.repo !== "string" ||
        !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(port.repo) ||
        port.repo === p.repo
      )
        throw Error("Invalid port for " + p.slug);
    }
    if (p.highlight.length > 90)
      throw Error("Highlight exceeds 90 characters for " + p.slug);
    if ("peek" in p && p.peek !== "card")
      throw Error("Invalid peek mode for " + p.slug);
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

function card(p, rank) {
  const demo = `href="${escape(p.demo)}" data-action="demo-${p.slug}"`;
  const link = (href, event, label, symbol) =>
    `<a href="${escape(href)}" data-action="${event}" aria-label="${escape(p.title)} ${escape(label)}" title="${escape(label)}">${icon(symbol)}<span>${escape(label)}</span></a>`;
  return `<!--project:${p.slug}--><article id="${p.slug}" data-rank="${rank}" data-category="${escape(p.category)}" data-stack="${escape(p.stack.join(" "))}" data-platforms="${escape(p.platforms.join("|"))}"${p.peek ? ` data-peek="${escape(p.peek)}"` : ""}>
   <div class="cover">
    <a class="art" ${demo} tabindex="-1" aria-hidden="true"><img src="/catalogue/${p.slug}.svg" alt="" width="640" height="240">
     <svg class="glints" aria-hidden="true"><use href="#spark" width="17" height="17" x="16%" y="37%"/><use href="#spark" width="17" height="17" x="35%" y="15%"/><use href="#spark" width="17" height="17" x="67%" y="56%"/><use href="#spark" width="17" height="17" x="83%" y="28%"/></svg>
    </a>
    <span class="stamp" aria-hidden="true">${icon("check")}Tried</span>
    <details class="facts">
     <summary>Details<span class="sr"> for ${escape(p.title)}</span>${icon("plus")}</summary>
     <div class="sheet">
      <p>${escape(p.highlight)}</p>
      <div class="specs">
       <span>${icon("layers")}<span class="sr">Built with </span>${escape(p.stack.join(" · "))}</span>
       <span>${icon("screen")}<span class="sr">Runs on </span>${escape(p.platforms.join(" · "))}</span>
      </div>
     </div>
    </details>
   </div>
   <div class="detail">
    <div class="title"><h2>${escape(p.title)}</h2><span>${categoryIcon(p.category)}${escape(p.category)}</span></div>
    <!--pushed-->
    <p>${escape(p.summary)}</p>
    <span class="support">${escape(p.platforms.join(" · "))}</span>
    <div class="links"><a class="action" ${demo}>${escape(p.action)} ${icon("out")}</a>
    ${link(p.repo, "github", p.port?.primary ?? "Source", "git")}${p.port ? link(p.port.repo, "github", p.port.label, "git") : ""}${link(p.story, "story", "Story", "book")}${p.video ? link(p.video, "video", "Video", "play") : ""}</div>
   </div>
 </article><!--/project-->`;
}

export function build(projects) {
  validate(projects);
  const categories = unique(projects.map((p) => p.category));
  const platforms = unique(projects.flatMap((p) => p.platforms));
  const groups = ["", ...categories].map(
    (c) =>
      `<button data-filter="${escape(c)}" aria-pressed="${!c}">${categoryIcon(c)}${escape(c || "All")}</button>`,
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

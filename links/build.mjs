import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import projects from "../projects.json" with { type: "json" };
import aliases from "./aliases.json" with { type: "json" };

export function compile(entries, catalogue = projects) {
  const routes = new Map();
  for (const { path, target } of entries) {
    if (!/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z][a-z0-9-]*)?$/.test(path))
      throw Error("Invalid alias " + path);
    if (routes.has(path)) throw Error("Duplicate alias " + path);
    const [, slug, suffix] = path.split("/");
    const project = catalogue.find((p) => p.slug === slug);
    let href;
    if (!suffix && target === "demo") href = project?.demo;
    else if (suffix === "gh" && target === "repo") href = project?.repo;
    else if (suffix === "video" && target === "video") href = project?.video;
    else if (suffix && suffix === project?.port?.slug && target === "port")
      href = project.port.repo;
    else if (target === "session" && suffix && project?.sessions?.some(s => s.slug === suffix))
      href = new URL("#" + suffix, project.demo).href;
    if (!href) throw Error("Unknown destination for " + path);
    if (typeof href !== "string" || /[\s\\*]/.test(href))
      throw Error("Invalid destination for " + path);
    const url = new URL(href);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      /(^|\.)nheer\.me\.?$/.test(url.hostname) ||
      url.hostname.startsWith("nheer-short-links.")
    )
      throw Error("Unsafe or looping destination for " + path);
    // Link straight to YouTube instead of taking the youtu.be redirect.
    if (target === "video" && url.hostname === "youtu.be") {
      if (!/^\/[\w-]{11}$/.test(url.pathname) || url.search || url.hash)
        throw Error("Invalid video " + path);
      href = "https://www.youtube.com/watch?v=" + url.pathname.slice(1);
    }
    const event = "short-" + path.slice(1).replaceAll("/", "-");
    if ([...routes.values()].some((entry) => entry.event === event))
      throw Error("Duplicate event " + event);
    routes.set(path, { href, event });
  }
  return routes;
}

export function redirects(routes) {
  return [...routes]
    .flatMap(([path, { href }]) =>
      [path, path + "/"].map((alias) => alias + " " + href + " 302\n"),
    )
    .join("");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const routes = compile(aliases);
  const dir = new URL("./dist/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL("_redirects", dir), redirects(routes));
  writeFileSync(
    new URL("routes.json", dir),
    JSON.stringify(Object.fromEntries(routes), null, 2),
  );
}

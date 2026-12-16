import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const service = process.env.COUNTER_SERVICE;

const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const mode = process.argv[2];
if (!["preview", "production"].includes(mode))
  throw Error("Choose preview or production");

config.main = "../worker.mjs";
config.assets.directory = "../dist";
if (mode === "preview") {
  config.name = "project-sites-preview";
  config.workers_dev = true;
} else {
  if (!service || !/^[a-z0-9-]+$/.test(service))
    throw Error("Set COUNTER_SERVICE to the receiver Worker name");
  config.services = [
    { binding: "COUNTERS", service, entrypoint: "CatalogueMetrics" },
    { binding: "ACTIVITY", service, entrypoint: "CatalogueActivity" },
  ];
  config.routes = [{ pattern: "nheer.io/*", zone_name: "nheer.io" }];
}
mkdirSync(".wrangler", { recursive: true });
writeFileSync(".wrangler/" + mode + ".json", JSON.stringify(config), {
  mode: 0o600,
});

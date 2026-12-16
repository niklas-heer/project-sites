import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const service = process.env.COUNTER_SERVICE;
if (!service || !/^[a-z0-9-]+$/.test(service))
  throw Error("Set COUNTER_SERVICE to the receiver Worker name");
const config = JSON.parse(
  readFileSync(new URL("./wrangler.jsonc", import.meta.url), "utf8"),
);
config.main = "../links/worker.mjs";
config.services = [
  { binding: "COUNTERS", service, entrypoint: "ShortLinkMetrics" },
];
const dir = new URL("../.wrangler/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("short-links.json", dir), JSON.stringify(config), {
  mode: 0o600,
});

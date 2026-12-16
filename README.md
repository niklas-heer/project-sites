# Niklas Heer’s project catalogue

[**nheer.io**](https://nheer.io/) collects interactive demos, source code and videos. [nheer.com/projects/](https://nheer.com/projects/) has the stories behind the projects.

[projects.json](projects.json) holds one entry per public project. Keep the slug stable. Check the project’s supported platforms, open the demo at the exact link and confirm that the repository is public. Describe one thing a reader can try. Include a video when one is available.

## Build and test

Install [mise](https://mise.jdx.dev/), review `mise.toml`, then run these commands from the checkout.

```sh
mise trust
mise install
mise run check
mise run dev
```

Open the local address Wrangler prints. The build uses Node.js built-ins. It writes the cards and links into HTML so visitors can open every project with JavaScript disabled. The browser handles filters and the list view. The build copies the illustrations and the [Bricolage Grotesque font](public/bricolage-grotesque-LICENSE.txt) into `dist/catalogue/`.

Run `mise run ci` with Docker running for the same Linux check as GitHub Actions. The tests reject duplicate slugs, check links in the generated HTML and exercise the Worker with synthetic requests.

## Add a project

1. Add the entry to [projects.json](projects.json) and a 640 by 240 SVG in `public/<slug>.svg`. Use a short action such as “Replay the sale”. List platforms for the software itself. The browser demo runs independently.
2. Add `demo-<slug>` to the private receiver’s allowed events and report labels. Deploy the receiver first. Add the same event to [worker.mjs](worker.mjs).
3. Run the checks and open every link, including the demo’s fragment. Tab through both layouts at desktop and phone widths. Combine Databases with WebAssembly to test the empty result and reset. Block `/_events/*` and confirm the demos still open.

## Deploy

Use an authenticated Wrangler session in the account that owns the site. The preview has a separate Worker name, no domain route and no counter binding.

```sh
mise run check
node config.mjs preview
npx wrangler@4.173.1 deploy -c .wrangler/preview.json
```

Check the preview, then set `COUNTER_SERVICE` to the Worker that exposes the private `CatalogueMetrics` entrypoint. Run `mise run publish`. Keep generated configuration out of Git. Remove the temporary preview with `npx wrangler@4.173.1 delete -c .wrangler/preview.json`.

Cloudflare serves the static homepage and assets on the `nheer.io/*` route. The zone redirects HTTP and www to the HTTPS root, preserving paths and queries. The Worker forwards old paths such as `/posts/?ref=test` to the matching page on nheer.com. A missing file under `/catalogue/` returns 404. Leave the existing proxied DNS records in place. Roll back a release by deploying the last working commit. Restore the original zone redirect before removing the route.

## Counters

The production page sends fixed action names to its own Worker. The private receiver stores daily totals. Each action can count once per page load. Demo clicks have separate counts by destination. Filter use, source clicks, write-ups and videos have one count each across the page. No filter values, URLs or visitor IDs go to the receiver. Local previews, browser automation, Do Not Track and Global Privacy Control skip counting.

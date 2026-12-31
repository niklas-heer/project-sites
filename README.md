# Niklas Heer’s project catalogue

[![The project catalogue at nheer.io, with illustrated cards for Yearwood, Zeile, Hafenkrone, Kipferl and Shoalow](docs/social-preview.png)](https://nheer.io/)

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

## Find a project

Search by name, description, technology or platform. Try `Rust Linux` to find projects that match both words. Combine search with **With video**, a platform and a category. Each category shows how many matches it has. Click the active category again to remove it, or use **Clear filters** to start over.

The grid fits up to four cards per row. Compact grid fits up to five. List view puts one project on each row. The monitor button follows the browser’s light or dark preference. The sun and moon override it. The browser remembers those choices locally. Search text stays on the page and never goes to the counter.

Choose **Deck** to shuffle the matching projects. Click the stack or press **D** to draw. You can hold five cards, including the face-up project. Drawing moves the oldest card in a full hand to the discard pile. **Pass** discards the face-up card. Play a card from your hand or open **Peek** to earn a passport stamp. **Shuffle** brings back every matching project. **Exit** or **Escape** returns to the previous layout. Reloading also leaves the table.

## Sort by activity

**Most active** is the default. Active projects come first, then stable ones, then archived ones. The project with the most public commits in the last 30 days leads the active group. The newest GitHub push decides between equal counts and orders the other two groups. A card with several repositories uses the newest push across them, including ports and talk sessions. Dates use UTC. A push can include a documentation edit or an automated update. Visits to a demo have no effect on the order.

**Featured** follows the order in [projects.json](projects.json). It also breaks ties and keeps projects without dates together at the end of the Most active view. **Name A–Z** sorts by title. The browser remembers the choice locally. Clearing filters keeps the chosen order.

The homepage Worker calls `CatalogueActivity.snapshot()` over a private service binding, or `latest()` if the service has no `snapshot()`. The service reads the hourly GitHub snapshot. For each reviewed project slug it returns the latest push in UTC, the status and the number of recent commits. A service that returns only push dates still works. The Worker can reuse a response for ten minutes. The Worker sorts the built cards before sending the HTML, so the first view also works without JavaScript. If the private service fails or takes over 900 ms, the page opens in Featured order. Local builds and unbound previews use the same fallback.

Morrow belongs to a separate organization outside that snapshot. For this card the Worker checks the public GitHub repository directly, allowing an hour of caching. A second request counts its commits in the last 30 days, up to 100. Both requests use fixed URLs, send no browser headers or credentials and stop after 600 ms. If GitHub cannot confirm the public repository’s identity, the card stays in the catalogue without a date.

## Card details

Hover over a card or tab to its links to see a project fact, the tools behind it and the supported platforms. Escape closes the panel. On a phone, tap **Details**. This disclosure also works without JavaScript. Opening it sends no tracking request.

To test the built cards in Chromium and WebKit, run the following after `mise run check`. The browser checks use the local build and block outside requests.

```sh
npm install --prefix browser --no-save --package-lock=false playwright@1.63.0 axe-core@4.10.3
browser/node_modules/.bin/playwright install chromium webkit
node browser/cards.mjs
```

## Add a project

1. Add the entry to [projects.json](projects.json) and a 640 by 240 SVG in `public/<slug>.svg`. Use a short action such as “Replay the sale”. Give every card a `highlight` of up to 90 characters that adds a useful fact or shortcut to the summary. In `stack`, name one to three technologies used in the project. List platforms for the software itself. The browser demo runs independently.
2. Add `demo-<slug>` to the private receiver’s allowed events and report labels. Register the public repository and any ports or sessions under the same slug in the activity service. Deploy the receiver first. Add the same event to [worker.mjs](worker.mjs).
3. Run the checks and open every link, including the demo’s fragment. Tab through both layouts at desktop and phone widths. Combine Databases with WebAssembly to test the empty result and reset. Block `/_events/*` and confirm the demos still open.
4. Once the site works in production, [check the GitHub links](#github-links). Repeat this step whenever the site moves or its demo link changes.

For a shared site like Keywink, add a `port` object with the primary platform name (`primary`), the port’s `label`, `slug` and GitHub `repo`. Both source links appear on one card. Link both repositories from the same GitHub profile row and set both Website fields to the shared root. A `port` alias such as `/keywink/omarchy` opens the second repository.

For a talk with its own repository, add its `slug` and `repo` to the archive’s `sessions` array. Use the same slug in the player and in a `session` alias. Link the session’s own profile row and Website field to its fragment, for example [Caddy in 2017](https://talks.nheer.io/#dvoc17).

## GitHub links

Set **About → Website** to the live site root, such as [yearwood.nheer.io](https://yearwood.nheer.io/). Keep a project’s own domain when it has one. In the [GitHub profile README](https://github.com/niklas-heer/niklas-heer), link the project name to its repository. Link the action to the catalogue demo, including any fragment. For Yearwood, that opens the [ticket sale replay](https://yearwood.nheer.io/#demo).

After pushing the profile change, run `mise run github:verify` with an authenticated GitHub CLI. It reads the published profile and repository websites for all entries in [projects.json](projects.json). It reports missing or mismatched links and makes no changes.

## Preview image

GitHub shows [docs/social-preview.png](docs/social-preview.png) when someone shares this repository. It is built from [docs/social-preview.html](docs/social-preview.html) with the site’s own font and illustrations. To change it, edit the HTML, install the browsers from [Card details](#card-details) and render it again.

```sh
browser/node_modules/.bin/playwright screenshot --viewport-size=1280,640 "file://$PWD/docs/social-preview.html" docs/social-preview.png
```

Upload the new file under **Settings → General → Social preview**. GitHub has no command for this step.

## Deploy

Use an authenticated Wrangler session in the account that owns the site. The preview has a separate Worker name, no domain route and no counter binding.

```sh
mise run check
node config.mjs preview
npx wrangler@4.173.1 deploy -c .wrangler/preview.json
```

Check the preview, then set `COUNTER_SERVICE` to the Worker that exposes the private `CatalogueMetrics` and `CatalogueActivity` entrypoints. Run `mise run publish`. Keep generated configuration out of Git. Remove the temporary preview with `npx wrangler@4.173.1 delete -c .wrangler/preview.json`.

Check that the first card shows the most commits in the last 30 days and that choosing Featured restores the reviewed order. Check the homepage with JavaScript disabled and verify that old links still redirect.

Cloudflare serves the homepage and static assets on the `nheer.io/*` route. The zone redirects HTTP and www to the HTTPS root, preserving paths and queries. The Worker forwards old paths such as `/posts/?ref=test` to the matching page on nheer.com. A missing file under `/catalogue/` returns 404. Leave the existing proxied DNS records in place. Roll back a release by deploying the last working commit. Restore the original zone redirect before removing the route.

## Counters

The production page sends fixed action names to its own Worker. The private receiver stores daily totals. Each action can count once per page load. Demo clicks have separate counts by destination. Filter use, source clicks, write-ups and videos have one count each across the page. No filter values, URLs or visitor IDs go to the receiver. Local previews, browser automation, Do Not Track and Global Privacy Control skip counting.

## Short links

Use these addresses in a talk, video or README. Each opens the destination directly.

| Short link | Destination |
| --- | --- |
| [nheer.me/yearwood](https://nheer.me/yearwood) | Replay the ticket sale |
| [nheer.me/zeile](https://nheer.me/zeile) | Build a plugin |
| [nheer.me/zeile/video](https://nheer.me/zeile/video) | Watch the Zeile video on YouTube |
| [nheer.me/zeile/gh](https://nheer.me/zeile/gh) | Open the Zeile repository |
| [nheer.me/zdeck](https://nheer.me/zdeck) | Try the interactive terminal |
| [nheer.me/zdeck/video](https://nheer.me/zdeck/video) | Watch a zdeck session |
| [nheer.me/zdeck/gh](https://nheer.me/zdeck/gh) | Open the zdeck repository |
| [nheer.me/morrow](https://nheer.me/morrow) | Change the rules of the game |
| [nheer.me/morrow/video](https://nheer.me/morrow/video) | Watch the Morrow video |
| [nheer.me/morrow/gh](https://nheer.me/morrow/gh) | Open the Morrow repository |
| [nheer.me/pin](https://nheer.me/pin) | Try PIN Generator |
| [nheer.me/pin/gh](https://nheer.me/pin/gh) | Open the PIN Generator repository |
| [nheer.me/php7-check](https://nheer.me/php7-check) | Scan a PHP 5 snippet |
| [nheer.me/php7-check/gh](https://nheer.me/php7-check/gh) | Open the PHP7 Compatibility Checker repository |
| [nheer.me/tasks-evolved](https://nheer.me/tasks-evolved) | Open the Google Tasks Evolved popup |
| [nheer.me/tasks-evolved/gh](https://nheer.me/tasks-evolved/gh) | Open the Google Tasks Evolved repository |
| [nheer.me/learning-r](https://nheer.me/learning-r) | Run the Learning R experiment |
| [nheer.me/learning-r/gh](https://nheer.me/learning-r/gh) | Open the R notebooks |
| [nheer.me/simpleshot](https://nheer.me/simpleshot) | Crop an illustrated desktop |
| [nheer.me/simpleshot/gh](https://nheer.me/simpleshot/gh) | Open the simpleShot repository |
| [nheer.me/talks](https://nheer.me/talks) | Browse the talks |
| [nheer.me/talks/gh](https://nheer.me/talks/gh) | Open the presentation repository |
| [nheer.me/talks/dvocc16](https://nheer.me/talks/dvocc16) | Read the 2016 Caddy session |
| [nheer.me/talks/dvoc17](https://nheer.me/talks/dvoc17) | Read the 2017 Caddy session |
| [nheer.me/names](https://nheer.me/names) | Compare project names |
| [nheer.me/names/gh](https://nheer.me/names/gh) | Open the Project Name Generator repository |
| [nheer.me/pocketcasts-stats](https://nheer.me/pocketcasts-stats) | Explore a Pocket Casts listening diary |
| [nheer.me/pocketcasts-stats/gh](https://nheer.me/pocketcasts-stats/gh) | Open the Pocket Casts Stats repository |
| [nheer.me/the-lost-son](https://nheer.me/the-lost-son) | Play The Lost Son |
| [nheer.me/the-lost-son/gh](https://nheer.me/the-lost-son/gh) | Open The Lost Son repository |
| [nheer.me/lithra](https://nheer.me/lithra) | Trace the Lithra rebuild |
| [nheer.me/lithra/gh](https://nheer.me/lithra/gh) | Open the Lithra repository |
| [nheer.me/dotfiles](https://nheer.me/dotfiles) | Explore both desktops |
| [nheer.me/dotfiles/gh](https://nheer.me/dotfiles/gh) | Open the dotfiles repository |
| [nheer.me/packages](https://nheer.me/packages) | Find a package |
| [nheer.me/packages/gh](https://nheer.me/packages/gh) | Open the Arch repository |
| [nheer.me/packages/brew](https://nheer.me/packages/brew) | Open the Homebrew tap |
| [nheer.me/spokn](https://nheer.me/spokn) | Listen to a passage in Spokn |
| [nheer.me/spokn/gh](https://nheer.me/spokn/gh) | Open the Spokn repository |
| [nheer.me/keywink](https://nheer.me/keywink) | Try Keywink on both desktops |
| [nheer.me/keywink/gh](https://nheer.me/keywink/gh) | Open the Keywink for macOS repository |
| [nheer.me/keywink/omarchy](https://nheer.me/keywink/omarchy) | Open the Keywink for Omarchy repository |
| [nheer.me/latchrun](https://nheer.me/latchrun) | Try a Latchrun session |
| [nheer.me/latchrun/gh](https://nheer.me/latchrun/gh) | Open the Latchrun repository |
| [nheer.me/sideporch](https://nheer.me/sideporch) | Try a Sideporch thread and poll |
| [nheer.me/sideporch/gh](https://nheer.me/sideporch/gh) | Open the Sideporch repository |
| [nheer.me/quirl](https://nheer.me/quirl) | Run a Quirl pipeline |
| [nheer.me/quirl/video](https://nheer.me/quirl/video) | Watch the Quirl video |
| [nheer.me/quirl/gh](https://nheer.me/quirl/gh) | Open the Quirl repository |
| [nheer.me/slateyard](https://nheer.me/slateyard) | Assign a task in Slateyard |
| [nheer.me/slateyard/gh](https://nheer.me/slateyard/gh) | Open the Slateyard repository |
| [nheer.me/hafenkrone](https://nheer.me/hafenkrone) | Play Hafenkrone |
| [nheer.me/hafenkrone/gh](https://nheer.me/hafenkrone/gh) | Open the Hafenkrone repository |
| [nheer.me/kipferl](https://nheer.me/kipferl) | Try a build in Kipferl |
| [nheer.me/kipferl/video](https://nheer.me/kipferl/video) | Watch the Kipferl video |
| [nheer.me/kipferl/gh](https://nheer.me/kipferl/gh) | Open the Kipferl repository |
| [nheer.me/repot](https://nheer.me/repot) | Preview a sync in repot |
| [nheer.me/repot/video](https://nheer.me/repot/video) | Watch the repot video |
| [nheer.me/repot/gh](https://nheer.me/repot/gh) | Open the repot repository |
| [nheer.me/besuch](https://nheer.me/besuch) | Switch a script’s permissions in Besuch |
| [nheer.me/besuch/gh](https://nheer.me/besuch/gh) | Open the Besuch repository |
| [nheer.me/sceno](https://nheer.me/sceno) | Repair a diagram in Sceno |
| [nheer.me/sceno/gh](https://nheer.me/sceno/gh) | Open the Sceno repository |
| [nheer.me/takewise](https://nheer.me/takewise) | Compare takes in Takewise |
| [nheer.me/takewise/video](https://nheer.me/takewise/video) | Watch the Takewise video |
| [nheer.me/takewise/gh](https://nheer.me/takewise/gh) | Open the Takewise repository |
| [nheer.me/vrdx](https://nheer.me/vrdx) | Trace a decision in vrdx |
| [nheer.me/vrdx/video](https://nheer.me/vrdx/video) | Watch the vrdx video |
| [nheer.me/vrdx/gh](https://nheer.me/vrdx/gh) | Open the vrdx repository |
| [nheer.me/tdx](https://nheer.me/tdx) | Try the checklist in tdx |
| [nheer.me/tdx/video](https://nheer.me/tdx/video) | Watch the tdx video |
| [nheer.me/tdx/gh](https://nheer.me/tdx/gh) | Open the tdx repository |
| [nheer.me/kindred](https://nheer.me/kindred) | Explore Kindred’s sample tree |
| [nheer.me/kindred/video](https://nheer.me/kindred/video) | Watch the Kindred video |
| [nheer.me/kindred/gh](https://nheer.me/kindred/gh) | Open the Kindred repository |
| [nheer.me/speed-comparison](https://nheer.me/speed-comparison) | Compare benchmark results |
| [nheer.me/speed-comparison/video](https://nheer.me/speed-comparison/video) | Watch the Speed comparison video |
| [nheer.me/speed-comparison/gh](https://nheer.me/speed-comparison/gh) | Open the Speed comparison repository |
| [nheer.me/focal](https://nheer.me/focal) | Review an edit in Focal |
| [nheer.me/focal/video](https://nheer.me/focal/video) | Watch the Focal video |
| [nheer.me/focal/gh](https://nheer.me/focal/gh) | Open the Focal repository |
| [nheer.me/overhead-overdrive](https://nheer.me/overhead-overdrive) | Race an overhead projector |
| [nheer.me/overhead-overdrive/gh](https://nheer.me/overhead-overdrive/gh) | Open the Overhead Overdrive repository |
| [nheer.me/shoalow](https://nheer.me/shoalow) | Play Shoalow |
| [nheer.me/shoalow/gh](https://nheer.me/shoalow/gh) | Open the Shoalow repository |

Keep a published alias with its original project. Edit [aliases.json](links/aliases.json) to select a project’s demo, video or repository. The build looks up the current destination in [projects.json](projects.json). It generates a Cloudflare `_redirects` file and a matching route table in `links/dist/`. The Worker uses the table so it can reject queries and report daily counts. Only the Worker deploys. The catalogue has its own release command.

1. For a new alias, add its event to the private receiver and update the [expected destinations](links/links.test.mjs). Deploy the receiver first. Keep aliases explicit. Never accept a destination from a visitor.
2. Run `mise run links:check`. Review `links/dist/_redirects` and open each changed destination. Verify that fragments still land on the interactive section.
3. Set `COUNTER_SERVICE` to the Worker that exposes `ShortLinkMetrics`. Run `mise run links:publish` to deploy just the short links, then `mise run links:verify` to check public responses. Roll back by publishing the last working revision.

Cloudflare serves `nheer.me` directly from the `nheer-short-links` Worker (including the root 301 to `nheer.com`), and a Cloudflare redirect rule sends `www.nheer.me` to the bare domain. Both slash variants return 302. Unknown aliases and aliases with query parameters return 404. See the [routing decision](decisions/2026-12-16_011147474_keep-nheer-me-short-links-stable-and-deploy-them-separately.md).

The Worker counts browser navigations by alias and UTC day. Repeat visits can count again. Browsers that omit navigation headers go uncounted. The counter receives a fixed event name and no request data. The Worker skips HEAD requests, known crawlers, prefetches, Do Not Track and Global Privacy Control. A counter outage leaves the redirect usable.

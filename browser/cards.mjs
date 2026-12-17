// Run after mise run check. The network stays offline, including for counters.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import axe from "axe-core";
import { chromium, webkit } from "playwright";

import { withActivity } from "../worker.mjs";

const projects = JSON.parse(readFileSync("projects.json", "utf8"));
const origin = "https://nheer.io";
const errors = [];
const headers = {
  "Content-Security-Policy": readFileSync("_headers", "utf8").match(/Content-Security-Policy: (.+)/)[1],
};

async function open(browser, width, options = {}, dates) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    ...options,
  });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const { origin: host, pathname } = new URL(route.request().url());
    if (host !== origin || pathname.startsWith("/_events/")) {
      errors.push(pathname);
      return route.abort();
    }
    if (pathname === "/" && dates) return route.fulfill({
      headers, contentType: "text/html", body: withActivity(readFileSync("dist/index.html", "utf8"), dates),
    });
    return route.fulfill({
      headers: pathname === "/" ? headers : {},
      path: "dist" + (pathname === "/" ? "/index.html" : pathname),
    });
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function desktop(browser) {
  const page = await open(browser, 1440);
  const card = page.locator("article").first();
  const panel = card.locator(".sheet");
  await card.locator("h2").hover();
  await panel.waitFor();
  assert.ok(await card.evaluate(el => !el.classList.contains("tilting") &&
    getComputedStyle(el.querySelector(".art")).transform === "none"));
  await panel.hover();
  await page.keyboard.press("Escape");
  assert.ok(await panel.isHidden());
  await page.mouse.move(0, 0);
  // macOS WebKit includes links in the tab order with Option held.
  const tab = process.platform === "darwin" && browser.browserType() === webkit
    ? "Alt+Tab" : "Tab";
  await card.locator("summary").focus();
  await page.keyboard.press(tab);
  assert.ok(await card.locator(".action").evaluate((a) => a.matches(":focus")));
  assert.ok(await panel.isVisible());
  await page.keyboard.press(tab);
  assert.ok(await card.locator('[data-action="github"]').evaluate((a) => a.matches(":focus")));
  await page.getByLabel("Platform").focus();
  assert.ok(await panel.isHidden());
  for (const width of [1920, 1440, 1280, 1024, 961, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const layout of ["grid", "compact", "list"]) {
      await page.locator('[data-layout="' + layout + '"]').click();
      const bounds = () => page.locator("article").evaluateAll((cards) =>
        cards.map((c) => [c.offsetTop, c.offsetHeight]),
      );
      const before = await bounds();
      assert.ok(await page.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll("article, .links, .tools")]
          .every(el => el.scrollWidth <= el.clientWidth + 1)), width + " " + layout);
      const columns = before.filter(([top]) => top === before[0][0]).length;
      if (layout === "list" || width <= 390) assert.equal(columns, 1);
      else if (width === 1920) assert.equal(columns, layout === "compact" ? 5 : 4);
      else if (width === 1280) assert.equal(columns, layout === "compact" ? 4 : 3);
      else assert.ok(columns > 1);
      await page.locator(".facts").evaluateAll((list) => {
        for (const item of list) item.open = true;
      });
      if (width > 760 || layout === "grid") assert.deepEqual(await bounds(), before);
      const clipped = await page.locator(".cover").evaluateAll((covers) =>
        covers.filter((c) => {
          const panel = c.querySelector(".sheet");
          return c.scrollWidth > c.clientWidth + 1 ||
            panel.scrollWidth > panel.clientWidth + 1 ||
            panel.getBoundingClientRect().top < c.querySelector("summary").getBoundingClientRect().bottom;
        }).map((c) => c.parentNode.id),
      );
      assert.deepEqual(clipped, [], width + " " + layout + ": " + clipped);
      await page.keyboard.press("Escape");
    }
  }
  await page.close();
}

async function ordering(browser) {
  const first = projects[0].slug;
  const last = projects.at(-1).slug;
  const dates = { [first]: "2025-02-12T10:00:00Z", [last]: "2025-03-06T10:00:00Z" };
  const page = await open(browser, 390, {}, dates);
  const ids = () => page.locator("article:visible").evaluateAll(els => els.map(el => el.id));
  const select = page.getByLabel("Sort projects");
  assert.equal(await select.inputValue(), "latest");
  assert.deepEqual((await ids()).slice(0, 2), [last, first]);
  assert.equal(await page.locator("article time").first().innerText(), "Pushed 6 Mar 2025");
  await select.selectOption("featured");
  assert.deepEqual(await ids(), projects.map(p => p.slug));
  await page.click('[data-filter="Games"]');
  await select.selectOption("name");
  const names = [...projects].sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base", numeric: true }));
  assert.deepEqual(await ids(), names.filter(p => p.category === "Games").map(p => p.slug));
  await page.click("#reset");
  assert.deepEqual(await ids(), names.map(p => p.slug));
  await page.reload();
  assert.equal(await select.inputValue(), "name");
  await select.selectOption("latest");
  await page.reload();
  assert.deepEqual((await ids()).slice(0, 2), [last, first]);
  await page.close();
  const plain = await open(browser, 320, {javaScriptEnabled: false}, dates);
  assert.ok(await plain.isHidden("#deck-mode"));
  assert.ok(await plain.isHidden("#table"));
  assert.equal(await plain.locator("article").first().getAttribute("id"), last);
  assert.equal(await plain.locator("article").count(), projects.length);
  await plain.close();
}

async function controls(browser) {
  const page = await open(browser, 1280, {colorScheme: "dark"});
  const query = page.getByRole("searchbox");
  const results = () => page.locator("article:visible").evaluateAll(els => els.map(el => el.id));
  const color = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const dark = await color();
  await page.emulateMedia({ colorScheme: "light" });
  const light = await color();
  assert.notEqual(light, dark);
  await page.click("[data-mode=dark]");
  assert.equal(await color(), dark);
  await page.click("[data-layout=compact]");
  await query.fill("  TEA  windows ");
  assert.deepEqual(await results(), ["tdx"]);
  await page.click("#video");
  await page.getByLabel("Platform").selectOption("Windows");
  assert.equal(await page.textContent('[data-filter="Developer tools"] span'), "1");
  await page.click('[data-filter="Games"]');
  assert.deepEqual(await results(), []);
  assert.ok(await page.isVisible("#empty"));
  assert.ok(await page.locator("#surprise").isDisabled());
  await page.click("#empty button");
  assert.equal((await results()).length, projects.length);
  assert.ok(await query.evaluate(el => document.activeElement === el));
  await page.click("#video");
  assert.deepEqual(await results(), projects.filter(p => p.video).map(p => p.slug));
  await page.click("#reset");
  await query.fill("project-name-generator");
  assert.deepEqual(await results(), ["names"]);
  await page.reload();
  assert.equal(await color(), dark);
  assert.ok(await page.isVisible(".cards.compact"));
  assert.equal(await query.inputValue(), "");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.click("[data-mode=light]");
  assert.equal(await color(), light);
  await page.click("[data-mode=system]");
  assert.equal(await color(), dark);
  await page.close();

  const blocked = await open(browser, 375);
  await blocked.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new Error("storage blocked"); },
  }));
  await blocked.reload();
  await blocked.click("[data-mode=dark]");
  assert.equal(await blocked.evaluate(() => document.documentElement.dataset.theme), "dark");
  await blocked.click("[data-layout=list]");
  assert.ok(await blocked.isVisible(".cards.list"));
  await blocked.close();
}

async function touch(browser, javaScriptEnabled) {
  const page = await open(browser, 390, {
    hasTouch: true, isMobile: true, javaScriptEnabled,
  });
  for (const layout of javaScriptEnabled ? ["grid", "list"] : ["grid"]) {
    if (layout === "list") await page.locator("[data-layout=list]").tap();
    for (const project of projects) {
      const card = page.locator("#" + project.slug);
      const control = card.locator("summary");
      await control.tap();
      assert.ok(await card.locator(".sheet").isVisible());
      assert.equal(await card.locator(".action").getAttribute("href"), project.demo);
      assert.equal(await card.locator(".sheet").evaluate((el) => getComputedStyle(el).animationName), "none");
      await control.tap();
      assert.ok(await card.locator(".sheet").isHidden());
    }
  }
  await page.close();
}

async function passportAndTilt(browser) {
  const page = await open(browser, 1440, { reducedMotion: "no-preference" }, {
    [projects[0].slug]: { pushed: "2025-03-06T10:00:00Z", status: "active", recentCommits: 24 },
    [projects.at(-1).slug]: { pushed: "2025-03-07T10:00:00Z", status: "archived", recentCommits: 50 },
  });
  // Active card ranks above archived card despite newer push on archived card.
  const firstId = await page.locator("article").first().getAttribute("id");
  assert.equal(firstId, projects[0].slug);

  // Desktop mouse pointermove tilts a card, pops artwork above the top edge and drives holo glitter.
  const card = page.locator("article").first();
  assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");
  const restTop = (await card.locator(".art").boundingBox()).y;
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  assert.ok(await card.evaluate((el) =>
    el.classList.contains("tilting") &&
    Boolean(el.style.getPropertyValue("--rx")) &&
    Boolean(el.style.getPropertyValue("--hx")) &&
    Boolean(el.style.getPropertyValue("--sx")),
  ));
  await page.waitForTimeout(140);
  const poppedTop = (await card.locator(".art").boundingBox()).y;
  assert.ok(poppedTop < restTop - 10, `expected artwork to pop above card (${poppedTop} vs ${restTop})`);
  // The foil stays visible until the pointer moves to the copy.
  await page.waitForTimeout(120);
  assert.ok(await card.locator(".sheet").isHidden());
  await card.locator("h2").hover();
  await card.locator(".sheet").waitFor();
  await page.mouse.move(0, 0);
  assert.ok(await card.evaluate((el) => !el.classList.contains("tilting")));

  // Explorer passport stamps cards locally without navigating.
  await page.evaluate(() => {
    document.addEventListener("click", (e) => {
      if (e.target.closest("a")) e.preventDefault();
    });
  });
  assert.equal(await page.textContent("#passport-rank"), "Window Shopper");
  await card.locator('[data-action="story"]').click();
  assert.equal(await card.getAttribute("data-tried"), "true");
  assert.equal(await page.textContent("#passport-rank"), "Curious Visitor");
  assert.equal(await page.textContent("#passport-count"), `1 / ${projects.length} tried`);
  await page.click("#passport-btn");
  assert.ok(await page.isVisible("#passport"));
  assert.equal(await page.locator('.milestone[data-earned="true"]').count(), 1);
  await page.reload();
  assert.equal(await page.textContent("#passport-rank"), "Curious Visitor");
  assert.equal(await page.locator("#" + projects[0].slug).getAttribute("data-tried"), "true");

  // Surprise me spotlights an untried visible card, opens its Details sheet and fires edge sparkles.
  await page.click("#sound");
  assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "true");
  await page.click("#surprise");
  const spotlighted = page.locator('article[data-spotlight="true"]');
  assert.equal(await spotlighted.count(), 1);
  assert.notEqual(await spotlighted.getAttribute("id"), projects[0].slug);
  assert.ok(await spotlighted.locator(".facts").evaluate((d) => d.open));
  assert.ok(await page.locator(".spark-dot").count() > 0);
  await page.click("#sound");
  assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");

  // Reset clears stamps cleanly.
  await page.click("#passport-btn");
  await page.click("#passport-reset");
  assert.equal(await page.textContent("#passport-rank"), "Window Shopper");
  assert.equal(await page.locator('article[data-tried="true"]').count(), 0);
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#passport"));

  // Deck cards still tilt when the saved catalogue layout is List.
  await page.evaluate(() => {
    window.blocked = [];
    document.addEventListener("securitypolicyviolation", e => window.blocked.push(e.violatedDirective));
  });
  await page.click("[data-layout=list]");
  await page.click("#deck-mode");
  await page.locator("#hand .mini").first().hover();
  await page.waitForSelector("#hand .tilting");
  await page.locator("#spot-art").hover();
  await page.waitForFunction(() => {
    const art = document.querySelector("#spot .tilting .art");
    return art && getComputedStyle(art).transform !== "none";
  });
  await page.click("#table-pass");
  await page.click("#shuffle");
  await page.waitForSelector("#draw .slip", { state: "detached" });
  assert.deepEqual(await page.evaluate(() => window.blocked), []);
  await page.close();
}

async function mockDemos(page) {
  await page.route(url => url.origin !== origin, route => {
    if (route.request().resourceType() !== "document") return route.fallback();
    return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="en"><title>Mock demo</title><body><main><input autofocus aria-label="Demo"></main></body></html>',
    });
  });
}

async function peekViewer(browser) {
  const page = await open(browser, 1440);
  await mockDemos(page);

  // Escape should close the foreground viewer only.
  await page.click("#passport-btn");
  // Live iframe peek
  await page.locator("#" + projects[0].slug + " .action").click();
  assert.ok(await page.locator("#peek[open]").isVisible());
  assert.equal(await page.textContent("#peek-title"), projects[0].title);
  assert.equal(await page.locator("#peek-open").getAttribute("href"), projects[0].demo);
  assert.equal(await page.locator("#peek-frame").isVisible(), true);
  assert.equal(await page.locator("#" + projects[0].slug).getAttribute("data-tried"), "true");

  // Step to next visible project inside Peek
  await page.click("#peek-next");
  assert.equal(await page.textContent("#peek-title"), projects[1].title);
  assert.equal(await page.locator("#peek-open").getAttribute("href"), projects[1].demo);

  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.textContent("#peek-title"), projects[0].title);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.textContent("#peek-title"), projects[1].title);
  assert.equal(await page.locator(".spark-dot").count(), 0);

  // Close with Escape
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#peek").isHidden());

  assert.ok(await page.isVisible("#passport"));
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#passport"));

  // Card-mode peek (archived project without framing)
  await page.locator("#php7-check .action").click();
  assert.ok(await page.locator("#peek[open]").isVisible());
  assert.ok(await page.locator("#peek-card").isVisible());
  assert.ok(await page.locator("#peek-frame").isHidden());
  assert.equal(await page.locator("#peek-card-launch").getAttribute("href"), "https://php7-check.nheer.io/#demo");
  assert.equal(await page.textContent("#peek-name"), await page.textContent("#peek-title"));
  await page.setViewportSize({ width: 320, height: 640 });
  assert.ok(await page.locator("#peek-card").evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.click("#peek-close");
  assert.ok(await page.locator("#peek").isHidden());
  await page.close();
}

async function checkAxe(page) {
  const violations = await page.evaluate(async () => (await axe.run()).violations.map(rule => ({
    rule: rule.id, nodes: rule.nodes.map(n => [n.target, n.failureSummary]),
  })));
  assert.deepEqual(violations, []);
}

async function deck(browser) {
  const page = await open(browser, 1440, { colorScheme: "light" }, {
    tdx: { pushed: "2025-03-06T10:00:00Z", status: "active", recentCommits: 12 },
    "php7-check": { pushed: "2025-03-05T10:00:00Z", status: "archived" },
  });
  await mockDemos(page);
  const requests = [];
  page.on("request", r => requests.push(r.url()));
  await page.evaluate(axe.source);
  await page.evaluate(() => {
    let seed = 41;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    window.audioStarts = 0;
    for (const type of [AudioBufferSourceNode, OscillatorNode]) {
      const start = type.prototype.start;
      type.prototype.start = function (...args) {
        window.audioStarts++;
        return start.apply(this, args);
      };
    }
  });
  const current = page.locator("#spot .card-print");
  const fan = page.locator("#hand button");
  const project = async () => current.getAttribute("data-project");
  const counts = async (left, held, passed) => {
    assert.equal(await page.textContent("#remaining"), left + " left");
    assert.equal(await fan.count(), held);
    assert.equal(await page.textContent("#passed"), passed + (passed === 1 ? " card" : " cards"));
  };
  const size = projects.length;
  assert.ok(await page.isVisible(".cards:not(.compact, .list)"));
  await page.getByRole("button", { name: "Deck mode" }).click();
  assert.ok(await page.isHidden(".cards"));
  assert.ok(await page.isVisible("#table"));
  assert.ok(await page.isVisible("#draw:focus"));
  await counts(size - 4, 3, 0);
  const depth = () => page.locator("#draw .pile").evaluate(el => el.getBoundingClientRect().height);
  const full = await depth();
  const first = await project();
  await page.click("#draw");
  await counts(size - 5, 4, 0);
  assert.equal(await fan.first().getAttribute("data-project"), first);
  assert.match(await page.textContent("#deal-status"), new RegExp(`${size - 5} left`));
  assert.ok((await page.textContent("#deal-status")).includes(await page.textContent("#spot-title")));
  await page.keyboard.press("d");
  await page.keyboard.press("Space");
  await counts(size - 7, 4, 2);
  assert.equal(await page.textContent("#passport-count"), `0 / ${size} tried`);
  assert.ok(full > await depth());
  await fan.first().focus();
  await page.keyboard.press("ArrowRight");
  assert.ok(await fan.nth(1).evaluate(el => el.matches(":focus")));
  await page.keyboard.press("ArrowLeft");
  const play = await fan.first().getAttribute("data-project");
  const previous = await project();
  await page.keyboard.press("Enter");
  assert.equal(await project(), play);
  assert.ok(await page.isVisible("#table-peek:focus"));
  assert.ok(await current.locator(".stamp").isVisible());
  assert.equal(await page.getAttribute("#discards .mini", "data-project"), previous);
  assert.equal(await page.textContent("#passport-count"), `1 / ${size} tried`);
  await counts(size - 7, 3, 3);
  await page.click("#table-pass");
  await counts(size - 7, 2, 4);
  assert.equal(await page.getAttribute("#discards .mini", "data-project"), play);
  assert.ok(await page.isVisible("#discards .stamp"));
  await page.click("#shuffle");
  await counts(size - 4, 3, 0);
  assert.ok(await page.isHidden("#discards .mini"));
  assert.equal(await page.evaluate(() => window.audioStarts), 0);
  assert.deepEqual(requests, [], "dealing and playing use only the loaded catalogue");
  await checkAxe(page);
  await page.click("[data-mode=dark]");
  await checkAxe(page);

  // Every project appears once before the pack runs out. Passing the last
  // cards must leave a reachable shuffle control, even without a pointer.
  const seen = new Set([await project(), ...await fan.evaluateAll(els => els.map(el => el.dataset.project))]);
  for (let i = 4; i < size; i++) {
    await page.keyboard.press("d");
    const slug = await project();
    assert.ok(!seen.has(slug), slug + " dealt twice");
    seen.add(slug);
    const entry = projects.find(p => p.slug === slug);
    assert.equal(await page.getAttribute("#table-peek", "href"), entry.demo);
    assert.equal(await page.getAttribute('#table-links [data-action="story"]', "href"), entry.story);
    assert.equal(await page.locator('#table-links [data-action="github"]').first().getAttribute("href"), entry.repo);
  }
  assert.deepEqual(seen, new Set(projects.map(p => p.slug)));
  await counts(0, 4, size - 5);
  for (let i = 0; i < 5; i++) await page.click("#table-pass");
  await counts(0, 0, size);
  assert.ok(await page.isHidden("#spot"));
  assert.ok(await page.isVisible("#draw:focus"));
  await page.keyboard.press("Space");
  await counts(size - 4, 3, 0);
  await page.click("#sound");
  await page.click("#shuffle");
  const notes = () => page.evaluate(() => window.audioStarts);
  const shuffled = await notes();
  assert.ok(shuffled >= 10);
  await page.click("#draw");
  assert.ok(await notes() > shuffled);
  await page.click("#sound");
  const muted = await notes();
  await page.click("#shuffle");
  assert.equal(await notes(), muted);

  await page.click("#passport-btn");
  await page.click("#passport-reset");
  await page.keyboard.press("Escape");
  assert.ok(await page.isVisible("#table"));
  assert.equal(await page.locator("#table [data-tried]").count(), 0);
  await page.click('[data-filter="Developer tools"]');
  await page.click("#video");
  await page.getByLabel("Platform").selectOption("Windows");
  await counts(0, 0, 0);
  assert.equal(await project(), "tdx");
  assert.equal(await current.getAttribute("data-status"), "active");
  const query = page.getByRole("searchbox");
  await query.fill("t");
  await query.press("d");
  assert.equal(await query.inputValue(), "td");
  assert.equal(await project(), "tdx");
  await page.click("#table-peek");
  assert.ok(await page.isVisible("#peek[open]"));
  await page.frameLocator("#peek-frame").getByLabel("Demo").waitFor();
  await page.waitForSelector("#peek-close:focus");
  assert.equal(await page.textContent("#peek-title"), "tdx");
  assert.ok(await page.isDisabled("#peek-next"));
  assert.ok(await page.isDisabled("#peek-prev"));
  await page.keyboard.press("Escape");
  await page.waitForSelector("#table-peek:focus");
  assert.ok(await current.locator(".stamp").isVisible());
  assert.equal(await page.textContent("#passport-count"), `1 / ${size} tried`);
  await page.click('[data-filter="Games"]');
  assert.ok(await page.isVisible("#empty"));
  assert.ok(await page.isHidden("#playmat"));
  assert.ok(await page.isDisabled("#shuffle"));
  await page.click("#empty button");
  await counts(size - 4, 3, 0);
  await page.click('[data-filter="Games"]');
  const games = projects.filter(p => p.category === "Games");
  const gameHand = new Set([await project(), ...await fan.evaluateAll(els => els.map(el => el.dataset.project))]);
  const remaining = games.length - gameHand.size;
  assert.ok(remaining > 0);
  await counts(remaining, gameHand.size - 1, 0);
  for (let i = 0; i < remaining; i++) {
    await page.click("#draw");
    gameHand.add(await project());
  }
  assert.deepEqual(gameHand, new Set(games.map(p => p.slug)));
  await page.click("#reset");
  await query.fill("php7-check");
  assert.equal(await current.getAttribute("data-status"), "archived");
  await page.click("#table-peek");
  assert.ok(await page.isVisible("#peek-card"));
  await page.click("#peek-close");
  await page.waitForSelector("#table-peek:focus");
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  assert.equal(await page.locator(".spark-dot, .tilting").count(), 0);
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#table"));
  assert.ok(await page.isVisible("#deck-mode:focus"));
  assert.ok(await page.isVisible("#php7-check .stamp"));
  assert.equal(await page.locator("article:visible").count(), 1);
  await page.click("#reset");
  await page.click("#deck-mode");
  await page.reload();
  assert.ok(await page.isVisible(".cards:not(.compact, .list)"));
  assert.ok(await page.isHidden("#table"));
  assert.ok(await page.isVisible("#tdx .stamp"));
  await page.click("[data-layout=list]");
  await page.click("#deck-mode");
  await page.click("#exit-table");
  assert.ok(await page.isVisible(".cards.list"));
  await page.click("#deck-mode");
  await page.reload();
  assert.ok(await page.isVisible(".cards.list"));
  await page.close();
}

async function tableSizes(browser) {
  const page = await open(browser, 1280, { hasTouch: true, isMobile: true });
  await page.evaluate(axe.source);
  await page.tap("#deck-mode");
  for (const width of [1440, 1280, 810, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.tap("#draw");
    assert.ok(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(
      ".tools, #table, #playmat, #spot, #hand, .table-actions, #table-links",
    )].every(el => el.scrollWidth <= el.clientWidth + 1)), "table at " + width);
    const choice = page.locator("#hand button").last();
    const slug = await choice.getAttribute("data-project");
    await choice.tap();
    assert.equal(await page.getAttribute("#spot .card-print", "data-project"), slug);
    await page.tap("#table-pass");
    await page.tap("#shuffle");
    if (width <= 390) {
      for (const mode of ["light", "dark"]) {
        await page.tap(`[data-mode=${mode}]`);
        await checkAxe(page);
      }
    }
  }
  await page.tap("[data-layout=grid]");
  assert.ok(await page.isHidden("#table"));
  await page.close();
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    await deck(browser);
    await tableSizes(browser);
    await ordering(browser);
    await controls(browser);
    await passportAndTilt(browser);
    await peekViewer(browser);
    await desktop(browser);
    await touch(browser, true);
    await touch(browser, false);
    assert.deepEqual(errors, []);
    console.log(engine.name(), projects.length, "cards passed");
  } finally {
    await browser.close();
  }
}

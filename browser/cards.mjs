// Run after mise run check. The network stays offline, including for counters.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  await page.close();
}

async function peekViewer(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const req = route.request();
    const { origin: host, pathname } = new URL(req.url());
    if (pathname.startsWith("/_events/")) return route.abort();
    if (host === origin) {
      return route.fulfill({
        headers: pathname === "/" ? headers : {},
        path: "dist" + (pathname === "/" ? "/index.html" : pathname),
      });
    }
    if (req.resourceType() === "document") {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><html><body><h1>Mock demo</h1></body></html>" });
    }
    return route.abort();
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);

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

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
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

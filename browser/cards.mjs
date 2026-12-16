// Run after mise run check. The network stays offline, including for counters.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";

const projects = JSON.parse(readFileSync("projects.json", "utf8"));
const origin = "https://nheer.io";
const errors = [];

async function open(browser, width, options = {}) {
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
    return route.fulfill({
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
  await page.locator("select").focus();
  assert.ok(await panel.isHidden());
  for (const width of [1440, 1024, 961, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const layout of ["grid", "list"]) {
      await page.locator('[data-layout="' + layout + '"]').click();
      const bounds = () => page.locator("article").evaluateAll((cards) =>
        cards.map((c) => [c.offsetTop, c.offsetHeight]),
      );
      const before = await bounds();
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

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    await desktop(browser);
    await touch(browser, true);
    await touch(browser, false);
    assert.deepEqual(errors, []);
    console.log(engine.name(), projects.length, "cards passed");
  } finally {
    await browser.close();
  }
}

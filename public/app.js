"use strict";
const sent = new Set();
function count(event) {
  if (
    location.origin !== "https://nheer.io" ||
    navigator.doNotTrack === "1" ||
    navigator.globalPrivacyControl ||
    navigator.webdriver ||
    sent.has(event)
  )
    return;
  sent.add(event);
  fetch("/_events/" + event, {
    method: "POST",
    headers: { "X-Site-Event": "1" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    redirect: "error",
  }).catch(() => {});
}
function visible() {
  if (document.visibilityState !== "visible") return;
  count("view");
  document.removeEventListener("visibilitychange", visible);
}
document.addEventListener("visibilitychange", visible);
visible();
document.addEventListener("click", (e) => {
  const link = e.target.closest("[data-action]");
  if (link) count(link.dataset.action);
});

const one = (selector) => document.querySelector(selector);
const root = document.documentElement;
const grid = one(".cards");
const categories = [...document.querySelectorAll("[data-filter]")];
const platform = one('select[aria-label="Platform"]');
const search = one("input[type=search]");
const video = one("#video");
let category = "";

function preference(group, key, initial, apply) {
  const buttons = [...group.querySelectorAll("button")];
  const storageKey = "catalogue." + key;
  function select(value) {
    for (const button of buttons)
      button.setAttribute("aria-pressed", button.dataset[key] === value);
    apply(value);
  }
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch { /* Use the default when storage is disabled. */ }
  select(buttons.some(b => b.dataset[key] === saved) ? saved : initial);
  for (const button of buttons) {
    button.onclick = () => {
      const value = button.dataset[key];
      select(value);
      try {
        if (value === initial) localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, value);
      } catch { /* Keep the choice for this page. */ }
    };
  }
  group.hidden = false;
}

preference(one(".theme"), "mode", "system", value => {
  if (value === "system") delete root.dataset.theme;
  else root.dataset.theme = value;
});
preference(one(".layouts"), "layout", "grid", value => {
  grid.classList.toggle("list", value === "list");
  grid.classList.toggle("compact", value === "compact");
});

const normalize = text => text.toLowerCase().replace(/[-_]/g, " ");
const cards = [...grid.querySelectorAll("article")].map(card => ({
  card,
  slug: card.id,
  platforms: card.dataset.platforms.split("|"),
  hasVideo: Boolean(card.querySelector('[data-action="video"]')),
  text: normalize([
    card.id, card.dataset.category, card.dataset.status ?? "", card.dataset.platforms, card.dataset.stack,
    card.querySelector("h2").textContent, card.querySelector(".detail p").textContent,
    card.querySelector(".sheet p").textContent,
    ...[...card.querySelectorAll('[data-action="github"]')].map(a => a.pathname.split("/").pop()),
  ].join(" ")),
}));

// The server sends the newest pushes first. Move the actual nodes so the
// keyboard and screen reader order always follows the visual order.
const sort = one("#sort");
const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const orders = {
  latest: cards,
  featured: [...cards].sort((a, b) => a.card.dataset.rank - b.card.dataset.rank),
  name: [...cards].sort((a, b) => byName.compare(
    a.card.querySelector("h2").textContent, b.card.querySelector("h2").textContent,
  )),
};
function applyOrder() {
  grid.replaceChildren(...orders[sort.value].map(item => item.card));
}
try {
  const saved = localStorage.getItem("catalogue.sort");
  if ([...sort.options].some(option => option.value === saved)) sort.value = saved;
} catch { /* Use the server order if storage is blocked. */ }
if (sort.selectedIndex > 0) applyOrder();
sort.onchange = () => {
  applyOrder();
  try {
    if (sort.value === "latest") localStorage.removeItem("catalogue.sort");
    else localStorage.setItem("catalogue.sort", sort.value);
  } catch { /* Keep this order for the current page. */ }
};

function render() {
  const terms = normalize(search.value).match(/\S+/g) ?? [];
  const withVideo = video.getAttribute("aria-pressed") === "true";
  const totals = new Map();
  let shown = 0;
  let matches = 0;
  for (const { card, platforms, hasVideo, text } of cards) {
    const group = card.dataset.category;
    const match = (!platform.value || platforms.includes(platform.value)) &&
      (!withVideo || hasVideo) && terms.every(term => text.includes(term));
    if (match) {
      matches++;
      totals.set(group, (totals.get(group) ?? 0) + 1);
    }
    card.hidden = !match || Boolean(category && group !== category);
    if (!card.hidden) shown++;
  }
  for (const button of categories) {
    const group = button.dataset.filter;
    button.setAttribute("aria-pressed", group === category);
    button.querySelector("span").textContent = group ? (totals.get(group) ?? 0) : matches;
  }
  one("#empty").hidden = shown !== 0;
  one("#reset").hidden = !(category || platform.value || withVideo || search.value);
  one("[role=status]").textContent = shown + " of " + cards.length + " projects";
}

for (const button of categories) {
  button.append(document.createElement("span"));
  button.onclick = () => {
    category = button.dataset.filter === category ? "" : button.dataset.filter;
    if (category) count("filter");
    render();
  };
}
search.oninput = () => {
  if (search.value.trim()) count("filter");
  render();
};
platform.onchange = () => {
  if (platform.value) count("filter");
  render();
};
video.onclick = () => {
  const enabled = video.getAttribute("aria-pressed") !== "true";
  video.setAttribute("aria-pressed", enabled);
  if (enabled) count("filter");
  render();
};
one("#reset").onclick = one("#empty button").onclick = () => {
  search.value = platform.value = category = "";
  video.setAttribute("aria-pressed", false);
  render();
  search.focus();
};
one(".tools").hidden = false;
render();

// A preview follows the pointer or keyboard focus. A tap or key press on
// the native disclosure works independently, including without JavaScript.
const compact = matchMedia("(max-width: 760px)");
let timer;
for (const { card } of cards) {
  const details = card.querySelector(".facts");

  function show() {
    if (details.open || card.hidden || (compact.matches && card.closest(".list")))
      return;
    details.open = true;
    details.dataset.preview = "";
  }
  function hide() {
    clearTimeout(timer);
    if (details.hasAttribute("data-preview")) details.open = false;
    delete details.dataset.preview;
  }
  card.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") timer = setTimeout(show, 170);
  });
  card.addEventListener("pointerleave", () => {
    clearTimeout(timer);
    if (!card.querySelector(":focus-visible")) hide();
  });
  card.addEventListener("focusin", (event) => {
    if (event.target.matches("a:focus-visible")) show();
  });
  card.addEventListener("focusout", (event) => {
    if (!card.contains(event.relatedTarget) && !card.matches(":hover")) hide();
  });
  details.querySelector("summary").addEventListener("click", () => {
    clearTimeout(timer);
    delete details.dataset.preview;
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  clearTimeout(timer);
  for (const details of document.querySelectorAll(".facts[open]")) {
    details.open = false;
    delete details.dataset.preview;
  }
  const passport = one("#passport");
  if (passport && !passport.hidden) {
    passport.hidden = true;
    one("#passport-btn")?.setAttribute("aria-expanded", "false");
  }
});

// Subtle 3D tilt and specular glint for desktop mouse pointers when motion is allowed.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
for (const { card } of cards) {
  card.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || reducedMotion.matches || grid.classList.contains("list"))
      return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const rx = ((0.5 - y) * 6).toFixed(2) + "deg";
    const ry = ((x - 0.5) * 6).toFixed(2) + "deg";
    const px = ((0.5 - x) * 8).toFixed(1) + "px";
    const py = ((0.5 - y) * 6).toFixed(1) + "px";
    card.style.setProperty("--rx", rx);
    card.style.setProperty("--ry", ry);
    card.style.setProperty("--px", px);
    card.style.setProperty("--py", py);
    card.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
    card.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
    card.classList.add("tilting");
  });
  function clearTilt() {
    card.classList.remove("tilting");
    card.style.removeProperty("--rx");
    card.style.removeProperty("--ry");
    card.style.removeProperty("--px");
    card.style.removeProperty("--py");
  }
  card.addEventListener("pointerleave", clearTilt);
  card.addEventListener("pointercancel", clearTilt);
}

// Local-only Explorer Passport: tracks demos clicked on this device, never sent anywhere.
const knownSlugs = new Set(cards.map(c => c.slug));
const tried = new Set();
const TRIED_KEY = "catalogue.tried";
try {
  const saved = JSON.parse(localStorage.getItem(TRIED_KEY) || "[]");
  if (Array.isArray(saved)) {
    for (const slug of saved) if (knownSlugs.has(slug)) tried.add(slug);
  }
} catch { /* Keep stamps in memory for this tab when storage is blocked. */ }

function saveTried() {
  try {
    if (tried.size) localStorage.setItem(TRIED_KEY, JSON.stringify([...tried]));
    else localStorage.removeItem(TRIED_KEY);
  } catch { /* Ignore blocked storage. */ }
}

function explorerRank(n, total) {
  if (n >= total && total > 0) return "Completionist";
  if (n >= 20) return "Portfolio Explorer";
  if (n >= 10) return "Workshop Regular";
  if (n >= 4) return "Demo Hopper";
  if (n >= 1) return "Curious Visitor";
  return "Window Shopper";
}

function renderPassport() {
  const total = cards.length;
  const n = tried.size;
  const rank = explorerRank(n, total);
  one("#passport-rank").textContent = rank;
  one("#passport-count").textContent = `${n} / ${total} tried`;
  one("#passport-bar").style.width = total ? `${Math.round((n / total) * 100)}%` : "0%";
  one("#passport-reset").hidden = n === 0;
  one("#passport-hint").textContent = n === 0
    ? "Click any project demo to stamp your card. Stamps stay on this device."
    : n >= total
      ? "You stamped every project in the catalogue. Thanks for exploring!"
      : `Current rank: ${rank}. Try demos across categories to unlock every milestone. Stamps stay on this device.`;

  const byCategory = new Map();
  const triedByCategory = new Map();
  for (const { card, slug } of cards) {
    const cat = card.dataset.category;
    byCategory.set(cat, (byCategory.get(cat) ?? 0) + 1);
    const stamped = tried.has(slug);
    if (stamped) {
      card.dataset.tried = "true";
      triedByCategory.set(cat, (triedByCategory.get(cat) ?? 0) + 1);
    } else {
      delete card.dataset.tried;
    }
  }

  const gamesTotal = byCategory.get("Games") ?? 0;
  const gamesTried = triedByCategory.get("Games") ?? 0;
  const catsTouched = [...triedByCategory.values()].filter(v => v > 0).length;
  const milestones = [
    { label: "First Spark", detail: "Try 1 demo", earned: n >= 1 },
    { label: "Arcade Regular", detail: `Try all ${gamesTotal} games`, earned: gamesTotal > 0 && gamesTried >= gamesTotal },
    { label: "Category Hopper", detail: "Try 4 categories", earned: catsTouched >= 4 },
    { label: "Deep Diver", detail: "Try 10 demos", earned: n >= 10 },
  ];
  const badgeBox = one("#passport-badges");
  badgeBox.replaceChildren(...milestones.map(m => {
    const span = document.createElement("span");
    span.className = "milestone";
    if (m.earned) span.dataset.earned = "true";
    span.title = m.detail;
    span.innerHTML = `<svg aria-hidden="true"><use href="#${m.earned ? "check" : "trophy"}"/></svg>${m.label} · ${m.detail}`;
    return span;
  }));

  const catBox = one("#passport-cats");
  catBox.replaceChildren(...[...byCategory.entries()].map(([cat, countTotal]) => {
    const countDone = triedByCategory.get(cat) ?? 0;
    const chip = document.createElement("span");
    chip.className = "cat-chip";
    if (countDone >= countTotal) chip.dataset.complete = "true";
    chip.textContent = `${cat} ${countDone}/${countTotal}`;
    return chip;
  }));
}

function stampCard(slug) {
  if (!knownSlugs.has(slug) || tried.has(slug)) return;
  tried.add(slug);
  saveTried();
  renderPassport();
}

grid.addEventListener("click", (event) => {
  const link = event.target.closest('[data-action^="demo-"], [data-action="story"], [data-action="video"]');
  if (!link) return;
  const article = link.closest("article");
  if (article) stampCard(article.id);
});

const passportBtn = one("#passport-btn");
const passportPanel = one("#passport");
passportBtn.onclick = () => {
  const open = passportPanel.hidden;
  passportPanel.hidden = !open;
  passportBtn.setAttribute("aria-expanded", String(open));
};
one("#passport-reset").onclick = () => {
  tried.clear();
  saveTried();
  renderPassport();
};

let spotlightTimer;
let lastSurprise = "";
one("#surprise").onclick = () => {
  const visible = cards.filter(c => !c.card.hidden);
  if (!visible.length) return;
  const untriedActive = visible.filter(c => !tried.has(c.slug) && c.card.dataset.status !== "archived");
  const untriedAny = visible.filter(c => !tried.has(c.slug));
  let pool = untriedActive.length ? untriedActive : untriedAny.length ? untriedAny : visible;
  if (pool.length > 1 && lastSurprise) pool = pool.filter(c => c.slug !== lastSurprise);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  lastSurprise = pick.slug;
  clearTimeout(spotlightTimer);
  for (const { card } of cards) delete card.dataset.spotlight;
  pick.card.dataset.spotlight = "true";
  pick.card.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "center" });
  const details = pick.card.querySelector(".facts");
  if (details && !(compact.matches && grid.classList.contains("list"))) {
    details.open = true;
    details.dataset.preview = "";
  }
  const actionLink = pick.card.querySelector(".action");
  if (actionLink) actionLink.focus({ preventScroll: true });
  spotlightTimer = setTimeout(() => { delete pick.card.dataset.spotlight; }, 2400);
};

renderPassport();

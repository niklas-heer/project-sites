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
  platforms: card.dataset.platforms.split("|"),
  hasVideo: Boolean(card.querySelector('[data-action="video"]')),
  text: normalize([
    card.id, card.dataset.category, card.dataset.platforms, card.dataset.stack,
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
});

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
const cards = [...document.querySelectorAll("article")];
const categories = [...document.querySelectorAll("[data-filter]")];
const layouts = [...document.querySelectorAll("[data-layout]")];
const platform = one("select");
let category = "";
function render() {
  for (const button of categories)
    button.setAttribute("aria-pressed", button.dataset.filter === category);
  let shown = 0;
  for (const card of cards) {
    card.hidden = Boolean(
      (category && card.dataset.category !== category) ||
      (platform.value &&
        !card.dataset.platforms.split("|").includes(platform.value)),
    );
    if (!card.hidden) shown++;
  }
  one("#empty").hidden = shown !== 0;
  one("[role=status]").textContent =
    shown + " project" + (shown === 1 ? "" : "s") + " shown";
}
for (const button of categories)
  button.onclick = () => {
    category = button.dataset.filter;
    if (category) count("filter");
    render();
  };
platform.onchange = () => {
  if (platform.value) count("filter");
  render();
};
one("#empty button").onclick = () => {
  platform.value = category = "";
  render();
  categories[0].focus();
};
for (const button of layouts)
  button.onclick = () => {
    one(".cards").classList.toggle("list", button.dataset.layout === "list");
    for (const choice of layouts)
      choice.setAttribute("aria-pressed", choice === button);
  };
one(".tools").hidden = false;
render();

// A preview follows the pointer or keyboard focus. A tap or key press on
// the native disclosure works independently, including without JavaScript.
const compact = matchMedia("(max-width: 760px)");
let timer;
for (const card of cards) {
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

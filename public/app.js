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
  one("#surprise").disabled = shown === 0;
  one("#reset").hidden = !(category || platform.value || withVideo || search.value);
  one(".results [role=status]").textContent = shown === cards.length
    ? shown + " projects" : shown + " of " + cards.length + " projects";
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
  const detail = card.querySelector(".detail");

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
  // Leave the entire illustration visible while the pointer explores the foil.
  detail.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") timer = setTimeout(show, 170);
  });
  detail.addEventListener("pointerleave", () => clearTimeout(timer));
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
  if (event.key !== "Escape" || peekDialog.open) return;
  clearTimeout(timer);
  for (const details of document.querySelectorAll(".facts[open]")) {
    details.open = false;
    delete details.dataset.preview;
  }
  const passport = one("#passport");
  if (passport && !passport.hidden) {
    if (passport.contains(document.activeElement)) passportBtn.focus();
    passport.hidden = true;
    one("#passport-btn")?.setAttribute("aria-expanded", "false");
  }
});

// Optional synthesized Web Audio card sound effects (off by default, zero audio files).
const SOUND_KEY = "catalogue.sound";
const soundBtn = one("#sound");
let soundOn = false;
let audioCtx = null;
let lastHoverSound = 0;
let lastShineSound = 0;
let noiseBuf = null;

function updateSoundUi() {
  if (!soundBtn) return;
  soundBtn.setAttribute("aria-pressed", String(soundOn));
  const use = soundBtn.querySelector("use");
  if (use) use.setAttribute("href", soundOn ? "#volume" : "#mute");
}

try {
  soundOn = localStorage.getItem(SOUND_KEY) === "on";
} catch { /* Keep default when storage is blocked. */ }
updateSoundUi();
soundBtn.hidden = false;

function ensureAudio() {
  if (!soundOn) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!audioCtx) audioCtx = new Ctx();
  } catch { return null; }
  if (audioCtx.state === "suspended") {
    if (!navigator.userActivation?.isActive) return null;
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, delay, duration, volume, type = "sine", endFreq = null) {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(.012, duration * .2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch { /* Ignore audio errors in restricted environments. */ }
}

function playShimmerNoise(startFreq, endFreq, duration, volume) {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    if (!noiseBuf) {
      const length = Math.floor(ctx.sampleRate * 0.35);
      noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.setValueAtTime(6.5, now);
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  } catch { /* Ignore audio errors in restricted environments. */ }
}

function playSound(kind, detail = {}) {
  if (!soundOn) return;
  if (kind === "hover") {
    const now = performance.now();
    if (now - lastHoverSound < 210) return;
    lastHoverSound = now;
    const { status = "active", tried: isTried = false } = detail;
    if (status === "archived") {
      playTone(540, 0, 0.03, 0.016, "triangle");
      return;
    }
    // Delicate foil-shine swell paired with soft crystalline harmonics.
    playShimmerNoise(2400, 5200, 0.22, 0.014);
    if (isTried) {
      playTone(1318.5, 0, 0.16, 0.016, "sine", 1567.98);
      playTone(2093.0, 0.04, 0.2, 0.013, "sine", 2637.02);
    } else if (status === "stable") {
      playTone(987.77, 0, 0.16, 0.013, "sine", 1318.51);
    } else {
      playTone(1174.66, 0, 0.15, 0.015, "sine", 1567.98);
      playTone(2349.32, 0.035, 0.18, 0.01, "sine", 2637.02);
    }
  } else if (kind === "shine") {
    const now = performance.now();
    if (now - lastHoverSound < 200 || now - lastShineSound < 580) return;
    lastShineSound = now;
    const x = Math.min(1, Math.max(0, detail.x ?? 0.5));
    const base = 1100 + x * 620;
    playShimmerNoise(2800 + x * 1400, 4400 + x * 1800, 0.18, 0.009);
    playTone(base, 0, 0.15, 0.009, "sine", base * 1.18);
  } else if (kind === "stamp") {
    playTone(215, 0, .09, .065, "triangle", 88);
    playTone(783.99, .035, .21, .03);
  } else if (kind === "surprise") {
    playTone(440, 0, 0.08, 0.045, "triangle");
    playTone(554.37, 0.06, 0.08, 0.045, "triangle");
    playTone(659.25, 0.12, 0.16, 0.055, "sine");
  } else if (kind === "unlock") {
    playTone(523.25, 0, 0.1, 0.05, "sine");
    playTone(659.25, 0.07, 0.1, 0.05, "sine");
    playTone(783.99, 0.14, 0.12, 0.055, "sine");
    playTone(1046.5, 0.21, 0.24, 0.06, "sine");
  }
}

if (soundBtn) {
  soundBtn.onclick = () => {
    soundOn = !soundOn;
    updateSoundUi();
    try {
      if (soundOn) localStorage.setItem(SOUND_KEY, "on");
      else localStorage.removeItem(SOUND_KEY);
    } catch { /* Keep for this page. */ }
    if (soundOn) playSound("stamp");
  };
}

// Visual edge sparkle burst around a card or badge (skipped when reduced motion is enabled).
function burst(element, gold = false) {
  if (reducedMotion.matches || !element) return;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const scrollTop = window.scrollY;
  const width = document.documentElement.clientWidth;
  const palette = gold
    ? ["#ffd166", "#ff9f43", "#fff3b0", "#ff6b9d"]
    : ["#ff4d79", "#ffd166", "#52e5a5", "#3bc9ff", "#b15dff"];
  for (let i = 0; i < 10; i++) {
    const dot = document.createElement("span");
    dot.className = "spark-dot";
    const side = i % 4;
    const x = side === 0 ? rect.left + rect.width * Math.random()
      : side === 1 ? rect.right - 2
      : side === 2 ? rect.left + 2
      : rect.left + rect.width * Math.random();
    const y = side === 0 ? rect.top - 4
      : side === 3 ? rect.top + rect.height * 0.28
      : rect.top + rect.height * (0.12 + Math.random() * 0.45);
    const dx = side === 1 ? 26 + Math.random() * 28
      : side === 2 ? -(26 + Math.random() * 28)
      : (Math.random() - 0.5) * 72;
    const dy = -(24 + Math.random() * 38);
    dot.style.left = x.toFixed(1) + "px";
    dot.style.top = (y + scrollTop).toFixed(1) + "px";
    const travel = Math.min(width - x - 12, Math.max(12 - x, dx));
    dot.style.setProperty("--dx", travel.toFixed(1) + "px");
    dot.style.setProperty("--dy", dy.toFixed(1) + "px");
    dot.style.setProperty("--spark-color", palette[i % palette.length]);
    document.body.append(dot);
    setTimeout(() => dot.remove(), 680);
  }
}

// Rare-card 3D tilt, pop-out artwork parallax and holographic glitter for mouse pointers.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
for (const { card } of cards) {
  let shineAnchor = null;
  card.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse" && !grid.classList.contains("list")) {
      shineAnchor = null;
      playSound("hover", {
        status: card.dataset.status || "active",
        tried: card.dataset.tried === "true",
      });
    }
  });
  card.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || reducedMotion.matches || grid.classList.contains("list"))
      return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    if (card.dataset.status !== "archived") {
      if (!shineAnchor) shineAnchor = { x, y };
      else if (Math.hypot(x - shineAnchor.x, y - shineAnchor.y) >= 0.22) {
        shineAnchor = { x, y };
        playSound("shine", { x });
      }
    }
    const rx = ((0.5 - y) * 10).toFixed(2) + "deg";
    const ry = ((x - 0.5) * 10).toFixed(2) + "deg";
    const hx = (85 - x * 70).toFixed(1) + "%";
    const hy = (78 - y * 56).toFixed(1) + "%";
    const sx = ((0.5 - x) * 11).toFixed(1) + "px";
    const sy = ((0.5 - y) * 9).toFixed(1) + "px";
    card.style.setProperty("--rx", rx);
    card.style.setProperty("--ry", ry);
    card.style.setProperty("--hx", hx);
    card.style.setProperty("--hy", hy);
    card.style.setProperty("--sx", sx);
    card.style.setProperty("--sy", sy);
    card.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
    card.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
    card.classList.add("tilting");
  });
  function clearTilt() {
    shineAnchor = null;
    card.classList.remove("tilting");
    for (const prop of ["--rx", "--ry", "--hx", "--hy", "--sx", "--sy", "--gx", "--gy"])
      card.style.removeProperty(prop);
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

let earnedCount = -1;
function renderPassport() {
  const total = cards.length;
  const n = tried.size;
  const rank = explorerRank(n, total);
  one("#passport-rank").textContent = rank;
  one("#passport-count").textContent = `${n} / ${total} tried`;
  one("#passport-bar").style.width = total ? `${Math.round((n / total) * 100)}%` : "0%";
  one("#passport-reset").hidden = n === 0;
  one("#passport-hint").textContent = n === 0
    ? "Open a demo, story or video to earn a stamp. Stamps stay on this device."
    : n >= total
      ? "You stamped every project in the catalogue. Thanks for exploring!"
      : "Explore different categories to earn badges. Stamps stay on this device.";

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
    { label: "First Spark", icon: "spark", detail: "Try 1 demo", earned: n >= 1 },
    { label: "Arcade Regular", icon: "cat-games", detail: `Try all ${gamesTotal} games`, earned: gamesTotal > 0 && gamesTried >= gamesTotal },
    { label: "Category Hopper", icon: "layers", detail: "Try 4 categories", earned: catsTouched >= 4 },
    { label: "Deep Diver", icon: "compass", detail: "Try 10 demos", earned: n >= 10 },
  ];
  const nowEarned = milestones.filter(m => m.earned).length;
  if (earnedCount >= 0 && nowEarned > earnedCount) {
    playSound("unlock");
    burst(one("#passport-btn"), true);
  }
  earnedCount = nowEarned;
  const badgeBox = one("#passport-badges");
  badgeBox.replaceChildren(...milestones.map(m => {
    const span = document.createElement("span");
    span.className = "milestone";
    if (m.earned) span.dataset.earned = "true";
    span.title = m.detail;
    span.innerHTML = `<svg aria-hidden="true"><use href="#${m.icon}"/></svg><strong>${m.label}</strong><span>${m.earned ? "✓ Earned" : m.detail}</span>`;
    return span;
  }));

  const categoryIcons = {
    Databases: "cat-databases",
    "Developer tools": "cat-developer-tools",
    Languages: "cat-languages",
    Apps: "cat-apps",
    Learning: "cat-learning",
    Games: "cat-games",
  };
  const catBox = one("#passport-cats");
  catBox.replaceChildren(...[...byCategory.entries()].map(([cat, countTotal]) => {
    const countDone = triedByCategory.get(cat) ?? 0;
    const chip = document.createElement("span");
    chip.className = "cat-chip";
    if (countDone >= countTotal) chip.dataset.complete = "true";
    const sym = categoryIcons[cat] ?? "cat-all";
    chip.innerHTML = `<svg aria-hidden="true"><use href="#${sym}"/></svg>`;
    chip.append(`${cat} ${countDone}/${countTotal}`);
    return chip;
  }));
}

function stampCard(slug) {
  if (!knownSlugs.has(slug) || tried.has(slug)) return;
  tried.add(slug);
  saveTried();
  const prevEarned = earnedCount;
  renderPassport();
  const card = one("#" + slug);
  burst(card, true);
  if (earnedCount === prevEarned) playSound("stamp");
}

grid.addEventListener("click", (event) => {
  const link = event.target.closest('[data-action^="demo-"], [data-action="story"], [data-action="video"]');
  if (!link) return;
  const article = link.closest("article");
  if (article) stampCard(article.id);
});

const passportBtn = one("#passport-btn");
const passportPanel = one("#passport");
passportBtn.hidden = false;
passportBtn.onclick = () => {
  const open = passportPanel.hidden;
  passportPanel.hidden = !open;
  passportBtn.setAttribute("aria-expanded", String(open));
};
one("#passport-reset").onclick = () => {
  passportBtn.focus({ preventScroll: true });
  tried.clear();
  saveTried();
  renderPassport();
};

let spotlightTimer;
let spotlightObserver;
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
  spotlightObserver?.disconnect();
  for (const { card } of cards) {
    delete card.dataset.spotlight;
    card.classList.remove("revealed");
  }
  pick.card.dataset.spotlight = "true";
  pick.card.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "center" });
  const details = pick.card.querySelector(".facts");
  if (details && !(compact.matches && grid.classList.contains("list"))) {
    details.open = true;
    details.dataset.preview = "";
  }
  const actionLink = pick.card.querySelector(".action");
  if (actionLink) actionLink.focus({ preventScroll: true });
  playSound("surprise");
  // Celebrate when the chosen card arrives, even after a long scroll.
  if (!reducedMotion.matches) {
    burst(one("#surprise"));
    spotlightObserver = new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting || !pick.card.dataset.spotlight) return;
      observer.disconnect();
      pick.card.classList.add("revealed");
      burst(pick.card);
    }, { rootMargin: "-60px 0px" });
    spotlightObserver.observe(pick.card);
  }
  spotlightTimer = setTimeout(() => {
    spotlightObserver?.disconnect();
    delete pick.card.dataset.spotlight;
    pick.card.classList.remove("revealed");
  }, 2400);
};

renderPassport();

// Ardia-style Peek viewer: preview a project inside a floating window, flip between
// visible projects, or expand it into a full native browser window.
const peekDialog = one("#peek");
const peekFrame = one("#peek-frame");
const peekLoading = one("#peek-loading");
const peekCard = one("#peek-card");
const peekTitle = one("#peek-title");
const peekHost = one("#peek-host");
const peekOpen = one("#peek-open");
const peekPrev = one("#peek-prev");
const peekNext = one("#peek-next");
let peekSlug = "";
let peekOpener = null;
let peekChromeFocus = one("#peek-close");
let peekGuardUntil = 0;

function visibleOrder() {
  return [...grid.querySelectorAll("article")].filter((el) => !el.hidden);
}

function showPeek(card, focusControl = one("#peek-close")) {
  if (!peekDialog || typeof peekDialog.showModal !== "function") return false;
  const slug = card.id;
  const title = card.querySelector("h2").textContent;
  const demoHref = card.querySelector(".action").href;
  const sourceLink = card.querySelector('[data-action="github"]');
  const storyLink = card.querySelector('[data-action="story"]');
  const url = new URL(demoHref);
  peekSlug = slug;
  peekTitle.textContent = title;
  peekHost.textContent = url.host + (url.pathname === "/" ? "" : url.pathname) + url.search + url.hash;
  peekOpen.href = demoHref;
  peekHost.title = demoHref;

  const list = visibleOrder();
  const idx = list.indexOf(card);
  peekPrev.disabled = idx <= 0;
  peekNext.disabled = idx < 0 || idx >= list.length - 1;
  peekChromeFocus = focusControl && !focusControl.disabled ? focusControl : one("#peek-close");
  peekGuardUntil = performance.now() + 900;

  if (card.dataset.peek === "card") {
    peekFrame.hidden = true;
    peekFrame.removeAttribute("src");
    peekLoading.hidden = true;
    peekCard.hidden = false;
    peekCard.scrollTop = 0;
    one("#peek-category").textContent = card.dataset.category;
    one("#peek-name").textContent = title;
    one("#peek-art").src = card.querySelector(".art img").src;
    one("#peek-art").alt = `${title} illustration`;
    one("#peek-highlight").textContent = card.querySelector(".sheet p").textContent;
    one("#peek-summary").textContent = card.querySelector(".detail p").textContent;
    one("#peek-specs").replaceChildren(card.querySelector(".specs").cloneNode(true));
    one("#peek-card-launch").href = demoHref;
    one("#peek-card-source").href = sourceLink ? sourceLink.href : demoHref;
    one("#peek-card-story").href = storyLink ? storyLink.href : demoHref;
  } else {
    peekCard.hidden = true;
    one("#loading-art").src = card.querySelector(".art img").src;
    peekFrame.hidden = false;
    peekLoading.hidden = false;
    peekFrame.title = `${title} interactive demo`;
    peekFrame.src = demoHref;
  }

  if (!peekDialog.open) peekDialog.showModal();
  stampCard(slug);
  return true;
}

function closePeek() {
  if (!peekDialog || !peekDialog.open) return;
  if (peekDialog.classList.contains("closing")) return;
  if (reducedMotion.matches) return peekDialog.close();
  peekDialog.classList.add("closing");
  const exit = one(".peek-shell").getAnimations()[0];
  const finish = () => {
    peekDialog.classList.remove("closing");
    peekDialog.close();
  };
  if (exit) exit.finished.then(finish, finish);
  else finish();
}

if (peekDialog) {
  peekDialog.addEventListener("cancel", event => {
    event.preventDefault();
    closePeek();
  });
  peekFrame.addEventListener("load", () => {
    peekLoading.hidden = true;
    // Keep keyboard shortcuts (Esc, arrows) working when an embedded demo calls autofocus on load.
    if (peekDialog.open && document.activeElement === peekFrame && performance.now() < peekGuardUntil) {
      peekChromeFocus?.focus({ preventScroll: true });
    }
  });
  window.addEventListener("blur", () => {
    if (peekDialog.open && document.activeElement === peekFrame && performance.now() < peekGuardUntil) {
      setTimeout(() => {
        if (peekDialog.open && document.activeElement === peekFrame && performance.now() < peekGuardUntil) {
          peekChromeFocus?.focus({ preventScroll: true });
        }
      }, 0);
    }
  });
  peekDialog.addEventListener("close", () => {
    peekFrame.removeAttribute("src");
    peekLoading.hidden = true;
    peekSlug = "";
    peekGuardUntil = 0;
    peekOpener?.focus({ preventScroll: true });
    peekOpener = null;
  });
  peekDialog.addEventListener("click", (event) => {
    if (event.target === peekDialog) closePeek();
  });
  one("#peek-close").onclick = closePeek;
  peekPrev.onclick = () => {
    const list = visibleOrder();
    const idx = list.findIndex((el) => el.id === peekSlug);
    if (idx > 0) showPeek(list[idx - 1], peekPrev);
  };
  peekNext.onclick = () => {
    const list = visibleOrder();
    const idx = list.findIndex((el) => el.id === peekSlug);
    if (idx >= 0 && idx < list.length - 1) showPeek(list[idx + 1], peekNext);
  };
  document.addEventListener("keydown", (event) => {
    if (!peekDialog.open || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === "ArrowLeft" && !peekPrev.disabled) {
      event.preventDefault();
      peekPrev.click();
    } else if (event.key === "ArrowRight" && !peekNext.disabled) {
      event.preventDefault();
      peekNext.click();
    }
  });
  grid.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const link = event.target.closest('a[data-action^="demo-"]');
    if (!link) return;
    const article = link.closest("article");
    if (!article) return;
    peekOpener = link;
    if (showPeek(article)) event.preventDefault();
  });
}

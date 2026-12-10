/* ============================================================
   BRICKS — app behaviour
   Routing, views, cart, player and interactions.
   ============================================================ */

(() => {
  "use strict";

  const DATA = window.BRICKS_DATA;
  if (!DATA) return;

  const BEATS = DATA.beats;
  const PRODUCERS = DATA.producers;
  const byId = new Map(BEATS.map((beat) => [beat.id, beat]));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const audio = window.BRICKS_AUDIO ? new window.BRICKS_AUDIO.Engine() : null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const round2 = (value) => Math.round(value * 100) / 100;

  const slugify = (value) =>
    String(value)
      .toLowerCase()
      .trim()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* private mode / storage unavailable */
      }
    }
  };

  const icon = (name, extra = "") =>
    `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  const escapeHTML = (value) =>
    String(value).replace(/[&<>"']/g, (char) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });

  const money = (price) => (price === 0 ? "Free" : `$${Number(price).toFixed(2)}`);

  const formatTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  /* ---------------- Licenses ---------------- */

  const FREE_TIER = {
    id: "free",
    name: "Free Download",
    multiplier: 0,
    tagline: "Try it out. Credit the producer when you release.",
    features: [
      "Tagged MP3 preview",
      "Non-commercial use only",
      "Credit required",
      "Upgrade anytime"
    ]
  };

  function tiersFor(beat) {
    if (beat.price === 0) return [FREE_TIER];
    return DATA.licenseTiers.map((tier) => ({
      ...tier,
      price: tier.id === "basic" ? beat.price : round2(beat.price * tier.multiplier)
    }));
  }

  function tierById(beat, id) {
    const tiers = tiersFor(beat);
    return tiers.find((tier) => tier.id === id) || tiers[0];
  }

  const defaultTier = (beat) => tiersFor(beat)[0].id;

  /* ---------------- Elements ---------------- */

  const els = {
    landing: $("#landing"),
    enterBtn: $("#enterBtn"),
    app: $("#app"),
    page: $("#page"),
    homeView: $("#homeView"),
    appView: $("#appView"),
    menuBtn: $("#menuBtn"),
    scrim: $("#scrim"),
    toast: $("#toast"),
    search: $("#searchInput"),
    searchKbd: $("#searchKbd"),
    grid: $("#beatGrid"),
    empty: $("#emptyState"),
    beatHeading: $("#beatHeading"),
    beatCount: $("#beatCount"),
    genreChips: $("#genreChips"),
    producerGrid: $("#producerGrid"),
    cartCount: $("#cartCount"),
    cartDrawer: $("#cartDrawer"),
    cartBody: $("#cartBody"),
    cartFoot: $("#cartFoot"),
    cartTitle: $("#cartTitle"),
    cartScrim: $("#cartScrim"),
    player: $("#player"),
    playerCover: $("#playerCover"),
    playerTitle: $("#playerTitle"),
    playerProducer: $("#playerProducer"),
    playerLike: $(".player__like"),
    playBtn: $("#playBtn"),
    progress: $("#progress"),
    progressFill: $("#progressFill"),
    progressThumb: $("#progressThumb"),
    timeNow: $("#timeNow"),
    timeEnd: $("#timeEnd"),
    volume: $("#volume"),
    muteBtn: $('[data-action="mute"]')
  };

  /* ---------------- State ---------------- */

  function loadCart() {
    const raw = store.get("bricks:cart", []);
    const map = new Map();
    if (!Array.isArray(raw)) return map;

    raw.forEach((entry) => {
      let beatId = null;
      let licenseId = null;

      if (Array.isArray(entry)) {
        beatId = Number(entry[0]);
        licenseId = String(entry[1]);
      } else if (typeof entry === "number" || typeof entry === "string") {
        beatId = Number(entry);
      } else if (entry && typeof entry === "object") {
        beatId = Number(entry.beatId);
        licenseId = entry.licenseId ? String(entry.licenseId) : null;
      }

      const beat = byId.get(beatId);
      if (!beat) return;
      const tiers = tiersFor(beat);
      const resolved = tiers.find((tier) => tier.id === licenseId) ? licenseId : defaultTier(beat);
      map.set(beatId, resolved);
    });

    return map;
  }

  const savedVolume = Number(store.get("bricks:volume", 72));

  const state = {
    genre: "All",
    query: "",
    currentId: BEATS[0].id,
    playing: false,
    elapsed: 0,
    shuffle: false,
    repeat: false,
    likes: new Set((store.get("bricks:likes", []) || []).map(Number)),
    cart: loadCart(),
    follows: new Set((store.get("bricks:follows", []) || []).map(String)),
    volume: Number.isFinite(savedVolume) ? clamp(savedVolume, 0, 100) : 72,
    lastVolume: 72,
    detailLicense: null
  };

  state.lastVolume = state.volume > 0 ? state.volume : 72;

  const currentBeat = () => byId.get(state.currentId) || BEATS[0];
  let screen = "landing";
  let route = { name: "landing", param: "" };
  let cartStep = "cart";
  let lastOrder = "";
  let lastPurchase = [];
  let drawerCloseTimer = 0;
  let lastFocus = null;

  /* ---------------- Cover art ---------------- */

  function coverMarkup(beat, { xs = false, eager = false } = {}) {
    const artwork = beat.art
      ? `<img class="cover__img" src="${escapeHTML(beat.art)}" alt="" loading="${eager ? "eager" : "lazy"}"${eager ? ' fetchpriority="high"' : ""} decoding="async">`
      : "";

    if (xs) {
      return `<div class="cover cover--xs ${beat.art ? "cover--photo" : ""} theme-${beat.theme}" aria-hidden="true">${artwork}</div>`;
    }

    if (beat.art) {
      return `<div class="cover cover--photo theme-${beat.theme}">
        ${artwork}
        ${beat.badge ? `<span class="cover__badge">${escapeHTML(beat.badge)}</span>` : ""}
      </div>`;
    }

    const words = beat.title.trim().split(/\s+/);
    const wordMarkup =
      words.length > 1
        ? `${escapeHTML(words[0])}<br>${escapeHTML(words.slice(1).join(" "))}`
        : escapeHTML(words[0]);

    return `<div class="cover theme-${beat.theme}">
      <span class="cover__k">BRK–${String(beat.id).padStart(3, "0")}</span>
      ${beat.badge ? `<span class="cover__badge">${escapeHTML(beat.badge)}</span>` : ""}
      <span class="cover__word">${wordMarkup}</span>
    </div>`;
  }

  /* ---------------- Data helpers ---------------- */

  const heat = (beat) =>
    (17 - beat.id) * 1280 + beat.bpm * 37 + (beat.badge ? 480 : 0) + (beat.verified ? 120 : 0);

  const playCount = (beat) => {
    const value = heat(beat);
    return value >= 1000 ? `${(value / 1000).toFixed(1)}K` : String(value);
  };

  const producerFor = (beat) => PRODUCERS.find((producer) => producer.name === beat.producer) || null;

  const producerBySlug = (slug) =>
    PRODUCERS.find((producer) => producer.slug === slug || slugify(producer.name) === slug) || null;

  const GENRE_COLORS = ["#8731FF", "#006AFF", "#00D362", "#FFD633", "#FF8731", "#F04242", "#FF317D", "#43A5FF"];

  /* ---------------- Cards ---------------- */

  function beatCard(beat, index) {
    const liked = state.likes.has(beat.id);
    const added = state.cart.has(beat.id);
    const isCurrent = state.currentId === beat.id && state.playing;
    const title = escapeHTML(beat.title);
    const producer = escapeHTML(beat.producer);
    const label = isCurrent ? "Pause" : "Play";

    return `<article class="beat" data-beat-id="${beat.id}" style="--i:${Math.min(index, 12)}">
      <div class="beat__art">
        ${coverMarkup(beat)}
        <button class="beat__hit" type="button" data-action="play" data-id="${beat.id}"
          aria-label="${label} ${title} by ${producer}"></button>
        <span class="beat__overlay" aria-hidden="true">
          <span class="beat__play">${icon("play")}${icon("pause", "i-pause")}</span>
        </span>
        <button class="beat__like ${liked ? "is-liked" : ""}" type="button" data-action="like" data-id="${beat.id}"
          aria-label="${liked ? "Unlike" : "Like"} ${title}" aria-pressed="${liked}">
          ${icon("heart")}
        </button>
        <span class="beat__eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      </div>
      <div class="beat__body">
        <h3 class="beat__title"><button class="beat__title-btn" type="button" data-action="beat" data-id="${beat.id}">${title}</button></h3>
        <p class="beat__producer">${beat.verified ? icon("verified") : ""}<button class="beat__producer-btn" type="button" data-action="producer" data-slug="${slugify(beat.producer)}">${producer}</button></p>
        <div class="beat__meta">
          <span>${beat.bpm} BPM</span>
          <span>${escapeHTML(beat.key)}</span>
          <span>${escapeHTML(beat.genre)}</span>
        </div>
        <div class="beat__foot">
          <span class="beat__price ${beat.price === 0 ? "is-free" : ""}">${money(beat.price)}</span>
          <button class="beat__add ${added ? "is-added" : ""}" type="button" data-action="cart" data-id="${beat.id}"
            aria-label="${added ? "Remove" : "Add"} ${title}${beat.price === 0 ? "" : " to cart"}" aria-pressed="${added}">
            ${icon("plus")}${icon("check", "i-check")}<span>${added ? "Added" : "Add"}</span>
          </button>
        </div>
      </div>
    </article>`;
  }

  function producerCard(producer, index) {
    const following = state.follows.has(producer.name);
    return `<article class="producer" style="--a:${producer.a};--b:${producer.b}">
      <span class="producer__rank">${String(index + 1).padStart(2, "0")}</span>
      <button class="producer__open" type="button" data-action="producer" data-slug="${producer.slug}">
        <span class="avatar">${escapeHTML(producer.initials)}</span>
        <span class="producer__name">${escapeHTML(producer.name)}${icon("verified")}</span>
        <span class="producer__stats">${producer.beats} beats · ${producer.sales} sales</span>
      </button>
      <button class="btn btn--ghost btn--sm ${following ? "is-following" : ""}" type="button" data-action="follow"
        data-name="${escapeHTML(producer.name)}" aria-pressed="${following}">${following ? "Following" : "Follow"}</button>
    </article>`;
  }

  /* ---------------- Filtering & grids ---------------- */

  function filteredBeats() {
    const query = state.query.trim().toLowerCase();

    return BEATS.filter((beat) => {
      const matchesGenre = state.genre === "All" || beat.genre === state.genre;
      const haystack = `${beat.title} ${beat.producer} ${beat.genre} ${beat.key}`.toLowerCase();
      return matchesGenre && (!query || haystack.includes(query));
    });
  }

  function collectionHeading() {
    if (state.query.trim()) return `Results for “${state.query.trim()}”`;
    return state.genre === "All" ? "Trending beats" : `${state.genre} beats`;
  }

  function renderHomeBeats() {
    const list = filteredBeats();
    els.beatHeading.textContent = collectionHeading();
    els.beatCount.textContent = `${list.length} ${list.length === 1 ? "beat" : "beats"}`;
    els.grid.innerHTML = list.map(beatCard).join("");
    els.grid.hidden = list.length === 0;
    els.empty.hidden = list.length !== 0;
  }

  function renderCatalog() {
    const grid = $('[data-beat-grid="catalog"]');
    if (!grid) return;

    const list = filteredBeats();
    const count = $("#catalogCount");
    const empty = $("#catalogEmpty");
    const heading = $("#catalogHeading");

    if (heading) heading.textContent = collectionHeading();
    if (count) count.textContent = `${list.length} ${list.length === 1 ? "beat" : "beats"}`;
    grid.innerHTML = list.map(beatCard).join("");
    grid.hidden = list.length === 0;
    if (empty) empty.hidden = list.length !== 0;
  }

  function renderVisibleGrids() {
    if (route.name === "home") renderHomeBeats();
    else if (route.name === "beats") renderCatalog();
    syncAll();
  }

  function renderProducers() {
    els.producerGrid.innerHTML = PRODUCERS.map(producerCard).join("");
  }

  /* ---------------- Sync UI ---------------- */

  function syncLikeUI() {
    $$(".beat").forEach((card) => {
      const beat = byId.get(Number(card.dataset.beatId));
      if (!beat) return;
      const button = $(".beat__like", card);
      const liked = state.likes.has(beat.id);
      button.classList.toggle("is-liked", liked);
      button.setAttribute("aria-pressed", String(liked));
      button.setAttribute("aria-label", `${liked ? "Unlike" : "Like"} ${beat.title}`);
    });

    const beat = currentBeat();
    const liked = state.likes.has(beat.id);
    els.playerLike.classList.toggle("is-liked", liked);
    els.playerLike.dataset.id = String(beat.id);
    els.playerLike.setAttribute("aria-pressed", String(liked));
    els.playerLike.setAttribute("aria-label", `${liked ? "Unlike" : "Like"} ${beat.title}`);

    $$("[data-detail-like]").forEach((button) => {
      const detailBeat = byId.get(Number(button.dataset.id));
      if (!detailBeat) return;
      const on = state.likes.has(detailBeat.id);
      button.classList.toggle("is-liked", on);
      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", `${on ? "Unlike" : "Like"} ${detailBeat.title}`);
    });
  }

  function updateCartBadge() {
    els.cartCount.textContent = String(state.cart.size);
    els.cartCount.hidden = state.cart.size === 0;
  }

  function syncCartUI() {
    $$(".beat__add").forEach((button) => {
      const beat = byId.get(Number(button.dataset.id));
      if (!beat) return;
      const added = state.cart.has(beat.id);
      button.classList.toggle("is-added", added);
      button.setAttribute("aria-pressed", String(added));
      button.setAttribute(
        "aria-label",
        `${added ? "Remove" : "Add"} ${beat.title}${beat.price === 0 ? "" : " to cart"}`
      );
      const label = $("span", button);
      if (label) label.textContent = added ? "Added" : "Add";
    });

    updateCartBadge();
    paintDetail();

    if (!els.cartDrawer.hidden && cartStep !== "checkout") {
      renderCart(cartStep);
    }
  }

  function syncFollowUI() {
    $$('[data-action="follow"]').forEach((button) => {
      const name = button.dataset.name || "";
      const following = state.follows.has(name);
      button.classList.toggle("is-following", following);
      button.setAttribute("aria-pressed", String(following));
      button.textContent = following ? "Following" : "Follow";
    });
  }

  function syncAll() {
    syncLikeUI();
    syncCartUI();
    updateCardStates();
    syncFollowUI();
    paintDetail();
  }

  /* ---------------- Likes, cart, toast ---------------- */

  function bumpCart() {
    els.cartCount.hidden = false;
    els.cartCount.classList.remove("is-bumping");
    void els.cartCount.offsetWidth;
    els.cartCount.classList.add("is-bumping");
    window.clearTimeout(bumpCart.timer);
    bumpCart.timer = window.setTimeout(() => els.cartCount.classList.remove("is-bumping"), 420);
  }
  bumpCart.timer = 0;

  let toastTimer = 0;
  function toast(message, iconName = "check") {
    els.toast.innerHTML = `${icon(iconName)}<span>${escapeHTML(message)}</span>`;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove("is-visible"), 2800);
  }

  function toggleLike(id) {
    const beat = byId.get(id);
    if (!beat) return;

    if (state.likes.has(id)) {
      state.likes.delete(id);
      toast("Removed from your crate", "heart");
    } else {
      state.likes.add(id);
      toast(`Saved “${beat.title}” to your crate`, "heart");
    }

    store.set("bricks:likes", [...state.likes]);
    syncLikeUI();
  }

  function saveCart() {
    store.set("bricks:cart", [...state.cart.entries()]);
  }

  function addToCart(beatId, licenseId) {
    const beat = byId.get(beatId);
    if (!beat) return;

    const tier = tierById(beat, licenseId || defaultTier(beat));
    const previous = state.cart.get(beatId);
    state.cart.set(beatId, tier.id);
    saveCart();
    updateCartBadge();
    syncCartUI();
    bumpCart();

    if (previous === tier.id) {
      toast(`“${beat.title}” is already in your crate`, "cart");
    } else {
      toast(`Added “${beat.title}” · ${tier.name}`, "cart");
    }
  }

  function removeFromCart(beatId) {
    const beat = byId.get(beatId);
    if (!beat || !state.cart.has(beatId)) return;
    state.cart.delete(beatId);
    saveCart();
    updateCartBadge();
    syncCartUI();
    toast(`Removed “${beat.title}” from cart`, "cart");
  }

  function toggleCart(beatId) {
    const beat = byId.get(beatId);
    if (!beat) return;
    if (state.cart.has(beatId)) removeFromCart(beatId);
    else addToCart(beatId, defaultTier(beat));
  }

  function toggleFollow(button) {
    const name = button.dataset.name || "producer";
    const following = !state.follows.has(name);

    if (following) state.follows.add(name);
    else state.follows.delete(name);

    store.set("bricks:follows", [...state.follows]);
    syncFollowUI();
    toast(following ? `Following ${name}` : `Unfollowed ${name}`, following ? "check" : "x");
  }

  /* ---------------- Player ---------------- */

  let tickHandle = 0;
  let lastTick = 0;

  function updateProgress() {
    const beat = currentBeat();
    const percent = clamp((state.elapsed / beat.duration) * 100, 0, 100);

    els.progressFill.style.width = `${percent}%`;
    els.progressThumb.style.left = `${percent}%`;
    els.timeNow.textContent = formatTime(state.elapsed);
    els.progress.setAttribute("aria-valuenow", String(Math.round(percent)));
    els.progress.setAttribute("aria-valuetext", `${formatTime(state.elapsed)} of ${formatTime(beat.duration)}`);
  }

  function updateCardStates() {
    $$(".beat").forEach((card) => {
      const beat = byId.get(Number(card.dataset.beatId));
      if (!beat) return;
      const active = beat.id === state.currentId && state.playing;
      card.classList.toggle("is-playing", active);

      const hit = $(".beat__hit", card);
      if (hit) {
        hit.setAttribute("aria-label", `${active ? "Pause" : "Play"} ${beat.title} by ${beat.producer}`);
      }
    });

    const detail = $("#beatDetail");
    if (detail) {
      const active = Number(detail.dataset.beatId) === state.currentId && state.playing;
      detail.classList.toggle("is-playing", active);
      const button = $(".detail__play", detail);
      const beat = byId.get(Number(detail.dataset.beatId));
      if (button && beat) {
        button.setAttribute("aria-label", `${active ? "Pause" : "Play"} ${beat.title}`);
      }
    }
  }

  function setPlayback(on) {
    state.playing = on;
    els.player.classList.toggle("is-playing", on);
    els.playBtn.setAttribute("aria-label", on ? "Pause" : "Play");

    if (on) {
      if (audio) audio.play(currentBeat(), state.elapsed);
      startTicker();
    } else {
      if (audio) audio.pause();
      stopTicker();
    }

    updateCardStates();
  }

  function loadBeat(id, autoplay = false) {
    const beat = byId.get(Number(id));
    if (!beat) return;

    state.currentId = beat.id;
    state.elapsed = 0;
    els.playerCover.className = `cover cover--xs theme-${beat.theme} player__cover${beat.art ? " cover--photo" : ""}`;
    els.playerCover.innerHTML = beat.art
      ? `<img class="cover__img" src="${escapeHTML(beat.art)}" alt="" decoding="async">`
      : "";
    els.playerTitle.textContent = beat.title;
    els.playerProducer.textContent = beat.producer;
    els.timeEnd.textContent = formatTime(beat.duration);

    setPlayback(autoplay);
    updateProgress();
    syncLikeUI();
  }

  function startTicker() {
    stopTicker();
    lastTick = performance.now();
    tickHandle = window.setInterval(tickPlayback, 200);
  }

  function stopTicker() {
    if (tickHandle) {
      window.clearInterval(tickHandle);
      tickHandle = 0;
    }
  }

  function tickPlayback() {
    const now = performance.now();
    const delta = (now - lastTick) / 1000;
    lastTick = now;

    const beat = currentBeat();
    state.elapsed += delta;

    if (state.elapsed >= beat.duration) {
      if (state.repeat) {
        state.elapsed = 0;
        if (audio) audio.seek(0);
      } else {
        const nextId = pickNext(1);
        if (nextId === beat.id) {
          state.elapsed = beat.duration;
          updateProgress();
          setPlayback(false);
          return;
        }
        loadBeat(nextId, true);
        return;
      }
    }

    updateProgress();
  }

  function pickNext(direction) {
    if (state.shuffle && BEATS.length > 1) {
      let index = Math.floor(Math.random() * BEATS.length);
      if (BEATS[index].id === state.currentId) {
        index = (index + 1) % BEATS.length;
      }
      return BEATS[index].id;
    }

    const index = BEATS.findIndex((beat) => beat.id === state.currentId);
    return BEATS[(index + direction + BEATS.length) % BEATS.length].id;
  }

  function togglePlay() {
    setPlayback(!state.playing);
  }

  function playBeat(id) {
    const beatId = Number(id);
    if (beatId === state.currentId) {
      setPlayback(!state.playing);
      return;
    }
    loadBeat(beatId, true);
  }

  function skip(direction) {
    loadBeat(pickNext(direction), state.playing);
  }

  /* ---------------- Seek ---------------- */

  let scrubbing = false;

  function seekTo(clientX) {
    const beat = currentBeat();
    const rect = els.progress.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    state.elapsed = ratio * beat.duration;

    if (state.playing) {
      lastTick = performance.now();
      if (audio) audio.seek(state.elapsed);
    }
    updateProgress();
  }

  els.progress.addEventListener("pointerdown", (event) => {
    scrubbing = true;
    els.progress.classList.add("is-scrubbing");
    els.progress.setPointerCapture(event.pointerId);
    seekTo(event.clientX);
  });

  els.progress.addEventListener("pointermove", (event) => {
    if (scrubbing) seekTo(event.clientX);
  });

  ["pointerup", "pointercancel"].forEach((type) => {
    els.progress.addEventListener(type, () => {
      scrubbing = false;
      els.progress.classList.remove("is-scrubbing");
    });
  });

  els.progress.addEventListener("keydown", (event) => {
    const beat = currentBeat();
    let next = state.elapsed;

    if (event.key === "ArrowRight") next += 5;
    else if (event.key === "ArrowLeft") next -= 5;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = beat.duration;
    else return;

    event.preventDefault();
    state.elapsed = clamp(next, 0, beat.duration);
    if (state.playing) {
      lastTick = performance.now();
      if (audio) audio.seek(state.elapsed);
    }
    updateProgress();
  });

  /* ---------------- Volume ---------------- */

  function paintVolume() {
    const value = state.volume;
    els.volume.value = String(value);
    els.volume.style.setProperty("--vol", `${value}%`);
    if (audio) audio.setVolume(value / 100);

    const muted = value === 0;
    els.muteBtn.classList.toggle("is-muted", muted);
    els.muteBtn.setAttribute("aria-pressed", String(muted));
    els.muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    store.set("bricks:volume", value);
  }

  els.volume.addEventListener("input", () => {
    const value = Number(els.volume.value);
    state.volume = value;
    if (value > 0) state.lastVolume = value;
    paintVolume();
  });

  function toggleMute() {
    if (state.volume === 0) {
      state.volume = state.lastVolume || 72;
    } else {
      state.lastVolume = state.volume;
      state.volume = 0;
    }
    paintVolume();
  }

  /* ---------------- Routing ---------------- */

  const APP_ROUTES = new Set([
    "home",
    "discover",
    "beats",
    "producers",
    "charts",
    "upload",
    "pricing",
    "beat",
    "producer"
  ]);

  const NAV_MATCH = {
    home: "home",
    discover: "discover",
    beats: "beats",
    producers: "producers",
    charts: "charts",
    upload: "upload",
    pricing: "pricing",
    beat: "beats",
    producer: "producers"
  };

  function parseRoute() {
    const raw = location.hash.replace(/^#/, "");
    if (!raw) return { name: "landing", param: "" };
    const [name, param] = raw.split("/");
    if (!APP_ROUTES.has(name)) return { name: "landing", param: "" };
    return { name, param: param || "" };
  }

  function updateNav(name) {
    const active = NAV_MATCH[name] || "";
    $$(".nav__item[data-route]").forEach((button) => {
      const isActive = button.dataset.route === active;
      button.classList.toggle("is-active", isActive);
      if (isActive) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  function enterApp() {
    if (location.hash === "#home") {
      showApp(false);
      return;
    }
    location.hash = "#home";
  }

  function showApp(instant = false) {
    if (screen === "app") return;
    screen = "app";
    closeMenu();
    closeCart();
    document.body.classList.add("app-open");

    const reveal = () => {
      if (screen !== "app") return;
      els.landing.hidden = true;
      els.landing.classList.remove("is-leaving");
      els.app.hidden = false;
      els.app.classList.add("app--in");
      els.page.setAttribute("tabindex", "-1");
      els.page.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    };

    if (instant || reducedMotion.matches) {
      reveal();
      return;
    }

    els.landing.classList.add("is-leaving");
    els.app.hidden = false;
    window.setTimeout(reveal, 640);
  }

  function showLanding() {
    if (screen === "landing") return;
    screen = "landing";
    closeMenu();
    closeCart();
    document.body.classList.remove("app-open");
    setPlayback(false);
    els.app.hidden = true;
    els.app.classList.remove("app--in");
    els.landing.hidden = false;
    els.landing.classList.remove("is-leaving");
    els.enterBtn.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function applyRoute(instant = false) {
    route = parseRoute();

    if (route.name === "landing") {
      updateNav("");
      showLanding();
      return;
    }

    const alreadyApp = screen === "app";
    showApp(instant || alreadyApp);
    renderRoute();

    if (alreadyApp) window.scrollTo(0, 0);
  }

  function renderRoute() {
    updateNav(route.name);

    if (route.name === "home") {
      els.appView.hidden = true;
      els.appView.innerHTML = "";
      els.homeView.hidden = false;
      document.title = "BRICKS — Beats marketplace";
      renderHomeBeats();
      syncAll();
      return;
    }

    const built = buildView(route);
    els.homeView.hidden = true;
    els.appView.hidden = false;
    els.appView.innerHTML = built.html;
    if (built.after) built.after();
    syncAll();
    if (audio) audio.setVolume(state.volume / 100);
    document.title = built.title || "BRICKS";
  }

  window.addEventListener("hashchange", () => applyRoute(false));

  /* ---------------- Views ---------------- */

  function pageHead(eyebrow, title, sub, actions = "") {
    return `<header class="page-head">
      <div class="page-head__copy">
        <p class="eyebrow">${eyebrow}</p>
        <h1 class="page-head__title">${title}</h1>
        <p class="page-head__sub">${sub}</p>
      </div>
      ${actions ? `<div class="page-head__actions">${actions}</div>` : ""}
    </header>`;
  }

  function sectionHead(eyebrow, title, tools = "") {
    return `<div class="section__head">
      <div>
        <p class="eyebrow">${eyebrow}</p>
        <h2 class="section__title">${title}</h2>
      </div>
      ${tools ? `<div class="section__tools">${tools}</div>` : ""}
    </div>`;
  }

  function chipsMarkup() {
    return DATA.genres
      .map(
        (genre) => `<button class="chip ${state.genre === genre ? "is-active" : ""}" type="button"
          data-action="genre" data-genre="${escapeHTML(genre)}" aria-pressed="${state.genre === genre}">${escapeHTML(genre)}</button>`
      )
      .join("");
  }

  function tierCard(beat, tier, selected) {
    return `<button class="license ${selected === tier.id ? "is-selected" : ""}" type="button"
      data-action="license" data-license="${tier.id}" aria-pressed="${selected === tier.id}">
      <span class="license__head">
        <span class="license__name">${escapeHTML(tier.name)}</span>
        <span class="license__price">${money(tier.price)}</span>
      </span>
      <span class="license__tagline">${escapeHTML(tier.tagline)}</span>
      <span class="license__features">
        ${tier.features.map((feature) => `<span>${icon("check")}${escapeHTML(feature)}</span>`).join("")}
      </span>
    </button>`;
  }

  function buildView(current) {
    switch (current.name) {
      case "discover":
        return { html: viewDiscover(), title: "Discover — BRICKS" };
      case "beats":
        return { html: viewBeats(), after: renderCatalog, title: "All beats — BRICKS" };
      case "producers":
        return { html: viewProducers(), after: syncFollowUI, title: "Producers — BRICKS" };
      case "charts":
        return { html: viewCharts(), title: "Charts — BRICKS" };
      case "upload":
        return { html: viewUpload(), title: "Upload — BRICKS" };
      case "pricing":
        return { html: viewPricing(), title: "Licensing — BRICKS" };
      case "beat": {
        const beat = byId.get(Number(current.param));
        if (!beat) return { html: viewNotFound("That beat is no longer in the crate."), title: "Not found — BRICKS" };
        const tiers = tiersFor(beat);
        const preferred = state.cart.get(beat.id);
        if (!tiers.some((tier) => tier.id === state.detailLicense)) {
          state.detailLicense = preferred && tiers.some((tier) => tier.id === preferred) ? preferred : tiers[0].id;
        }
        return {
          html: viewBeat(beat),
          after: () => {
            if (state.currentId !== beat.id) loadBeat(beat.id, state.playing);
            paintDetail();
          },
          title: `${beat.title} by ${beat.producer} — BRICKS`
        };
      }
      case "producer": {
        const producer = producerBySlug(current.param);
        if (!producer) return { html: viewNotFound("That producer could not be found."), title: "Not found — BRICKS" };
        return { html: viewProducer(producer), after: syncFollowUI, title: `${producer.name} — BRICKS` };
      }
      default:
        return { html: viewNotFound("Nothing here yet."), title: "BRICKS" };
    }
  }

  function viewDiscover() {
    const featured = [...BEATS].sort((a, b) => heat(b) - heat(a)).slice(0, 8);
    const hero = featured[0];
    const genres = DATA.genres.slice(1);

    return `
      ${pageHead(
        "Explore",
        "Discover",
        "Fresh heat from independent producers. Preview, license and drop it — all in one place.",
        `<button class="btn btn--primary" type="button" data-action="route" data-route="beats">Browse all beats${icon("arrow-right")}</button>
         <button class="btn btn--ghost" type="button" data-action="route" data-route="pricing">View licenses</button>`
      )}

      <section class="spotlight" aria-labelledby="spotlightTitle">
        <span class="spotlight__glow" aria-hidden="true"></span>
        <div class="spotlight__copy">
          <p class="eyebrow"><span class="pulse-dot" aria-hidden="true"></span>Editor's pick</p>
          <h2 class="spotlight__title" id="spotlightTitle">${escapeHTML(hero.title)}</h2>
          <p class="spotlight__sub">${escapeHTML(hero.producer)} · ${hero.bpm} BPM · ${escapeHTML(hero.key)} · ${escapeHTML(hero.genre)}</p>
          <div class="spotlight__actions">
            <button class="btn btn--white btn--lg" type="button" data-action="play" data-id="${hero.id}">${icon("play")}Play preview</button>
            <button class="btn btn--ghost btn--lg" type="button" data-action="beat" data-id="${hero.id}">View beat</button>
          </div>
        </div>
        <div class="spotlight__art" aria-hidden="true">
          <div class="spotlight__card spotlight__card--back">${coverMarkup(featured[1], { eager: true })}</div>
          <div class="spotlight__card spotlight__card--front">${coverMarkup(hero, { eager: true })}</div>
        </div>
      </section>

      <section class="section">
        ${sectionHead(
          "The crate",
          "Featured right now",
          `<span class="mono-label">${featured.length} beats</span>
           <button class="link-arrow" type="button" data-action="route" data-route="beats">View all${icon("arrow-right")}</button>`
        )}
        <div class="beat-grid">${featured.map(beatCard).join("")}</div>
      </section>

      <section class="section">
        ${sectionHead("Browse by mood", "Genres")}
        <div class="genre-grid">
          ${genres
            .map(
              (genre, index) => `<button class="genre-card" type="button" data-action="browse-genre" data-genre="${escapeHTML(genre)}"
              style="--a:${GENRE_COLORS[index % GENRE_COLORS.length]}">
              <span class="genre-card__count">${BEATS.filter((beat) => beat.genre === genre).length} beats</span>
              <span class="genre-card__name">${escapeHTML(genre)}</span>
              ${icon("arrow-up-right")}
            </button>`
            )
            .join("")}
        </div>
      </section>

      <section class="section">
        ${sectionHead(
          "In the booth",
          "Producers to watch",
          `<button class="link-arrow" type="button" data-action="route" data-route="producers">View all${icon("arrow-right")}</button>`
        )}
        <div class="producer-grid">${PRODUCERS.map(producerCard).join("")}</div>
      </section>`;
  }

  function viewBeats() {
    return `
      ${pageHead(
        "The crate",
        "All beats",
        "Every beat in the store, sorted by what’s moving. Filter by genre or search from the top bar.",
        `<button class="btn btn--ghost" type="button" data-action="route" data-route="pricing">Licensing guide</button>`
      )}
      <section class="section">
        ${sectionHead("Filter", "Browse the catalog", `<span class="mono-label" id="catalogCount"></span>`)}
        <div class="chips" role="group" aria-label="Filter by genre">${chipsMarkup()}</div>
        <div class="beat-grid" data-beat-grid="catalog"></div>
        <div class="empty" id="catalogEmpty" hidden>
          ${icon("search")}
          <h3>No beats found</h3>
          <p>Try another genre or search term.</p>
          <button class="btn btn--ghost btn--sm" type="button" data-action="reset-filters">Reset filters</button>
        </div>
      </section>`;
  }

  function viewProducers() {
    return `
      ${pageHead(
        "In the booth",
        "Producers",
        "Independent producers building the sound of the next wave. Follow the ones you rate.",
        `<button class="btn btn--primary" type="button" data-action="route" data-route="upload">Sell your beats${icon("arrow-up-right")}</button>`
      )}
      <section class="section">
        <div class="producer-grid">${PRODUCERS.map(producerCard).join("")}</div>
      </section>`;
  }

  function viewCharts() {
    const ranked = [...BEATS].sort((a, b) => heat(b) - heat(a)).slice(0, 10);

    return `
      ${pageHead(
        "The charts",
        "Top 10 this week",
        "Ranked by plays, saves and sales across the BRICKS catalog.",
        `<button class="btn btn--ghost" type="button" data-action="route" data-route="beats">Browse all beats</button>`
      )}
      <section class="section">
        <div class="chart-list">
          ${ranked
            .map(
              (beat, index) => `<article class="chart-row">
                <span class="chart-row__rank">${String(index + 1).padStart(2, "0")}</span>
                ${coverMarkup(beat, { xs: true })}
                <div class="chart-row__meta">
                  <button class="chart-row__title" type="button" data-action="beat" data-id="${beat.id}">${escapeHTML(beat.title)}</button>
                  <span>${escapeHTML(beat.producer)} · ${escapeHTML(beat.genre)} · ${beat.bpm} BPM</span>
                </div>
                <span class="chart-row__plays mono-label">${playCount(beat)} plays</span>
                <span class="chart-row__price ${beat.price === 0 ? "is-free" : ""}">${money(beat.price)}</span>
                <button class="icon-btn chart-row__play" type="button" data-action="play" data-id="${beat.id}" aria-label="Play ${escapeHTML(beat.title)}">
                  ${icon("play")}
                </button>
                <button class="beat__add ${state.cart.has(beat.id) ? "is-added" : ""}" type="button" data-action="cart" data-id="${beat.id}"
                  aria-label="${state.cart.has(beat.id) ? "Remove" : "Add"} ${escapeHTML(beat.title)}" aria-pressed="${state.cart.has(beat.id)}">
                  ${icon("plus")}${icon("check", "i-check")}<span>${state.cart.has(beat.id) ? "Added" : "Add"}</span>
                </button>
              </article>`
            )
            .join("")}
        </div>
      </section>`;
  }

  function viewUpload() {
    return `
      ${pageHead(
        "Sell on BRICKS",
        "Upload a beat",
        "One upload, three license tiers, instant payouts. Keep 100% of your royalties.",
        `<button class="btn btn--ghost" type="button" data-action="route" data-route="pricing">See pricing</button>`
      )}
      <section class="upload">
        <form class="upload-form" id="uploadForm" novalidate>
          <div class="upload-form__main">
            <label class="field">
              <span>Beat title</span>
              <input name="title" type="text" required placeholder="e.g. Midnight Run">
            </label>
            <div class="form-grid">
              <label class="field">
                <span>Genre</span>
                <select name="genre">${DATA.genres
                  .slice(1)
                  .map((genre) => `<option>${escapeHTML(genre)}</option>`)
                  .join("")}</select>
              </label>
              <label class="field">
                <span>BPM</span>
                <input name="bpm" type="number" min="60" max="200" placeholder="140">
              </label>
              <label class="field">
                <span>Key</span>
                <input name="key" type="text" placeholder="F# min">
              </label>
              <label class="field">
                <span>Basic price (USD)</span>
                <input name="price" type="number" min="0" step="0.01" placeholder="29.99">
              </label>
            </div>
            <label class="field">
              <span>Mood & tags</span>
              <textarea name="tags" rows="3" placeholder="dark, melodic, late-night…"></textarea>
            </label>
          </div>
          <div class="upload-form__side">
            <button class="dropzone" type="button" data-action="dropzone">
              ${icon("upload")}
              <strong>Drop your WAV / stems</strong>
              <span>Tagged MP3, WAV and trackout ZIP up to 500 MB</span>
            </button>
            <button class="btn btn--primary btn--lg" type="submit">Submit for review${icon("arrow-right")}</button>
            <p class="form-note">${icon("shield")} Your files stay private until you publish.</p>
          </div>
        </form>

        <div class="upload-steps">
          <div class="upload-step"><strong>01</strong><span>Upload your beat and stems</span></div>
          <div class="upload-step"><strong>02</strong><span>Set your three license prices</span></div>
          <div class="upload-step"><strong>03</strong><span>Publish and get paid instantly</span></div>
        </div>
      </section>`;
  }

  function viewPricing() {
    const tiers = DATA.licenseTiers;
    const base = 29.99;

    return `
      ${pageHead(
        "Licensing",
        "Simple licenses. Fair splits.",
        "Every beat comes with clear terms. Pick the tier that matches the size of your release.",
        `<button class="btn btn--primary" type="button" data-action="route" data-route="beats">Browse beats${icon("arrow-right")}</button>`
      )}
      <section class="pricing-grid">
        ${tiers
          .map(
            (tier, index) => `<article class="price-card ${index === 1 ? "price-card--featured" : ""}">
              ${index === 1 ? `<span class="price-card__flag">Most popular</span>` : ""}
              <p class="mono-label">${escapeHTML(tier.name)}</p>
              <p class="price-card__price"><span>from</span>${money(round2(base * tier.multiplier))}</p>
              <p class="price-card__tagline">${escapeHTML(tier.tagline)}</p>
              <ul class="price-card__features">
                ${tier.features.map((feature) => `<li>${icon("check")}${escapeHTML(feature)}</li>`).join("")}
              </ul>
              <button class="btn ${index === 1 ? "btn--primary" : "btn--ghost"}" type="button" data-action="route" data-route="beats">Find a beat</button>
            </article>`
          )
          .join("")}
      </section>
      <section class="section">
        ${sectionHead("Good to know", "Licensing FAQ")}
        <div class="faq">
          <details class="faq__item">
            <summary>Can I upgrade a license later?</summary>
            <p>Yes. Buy the basic lease now, and the amount you paid is credited toward a premium or exclusive license of the same beat.</p>
          </details>
          <details class="faq__item">
            <summary>What happens when a beat is licensed exclusively?</summary>
            <p>The beat is removed from the store and the producer signs over the rights. Existing non-exclusive licenses stay valid.</p>
          </details>
          <details class="faq__item">
            <summary>Do I have to credit the producer?</summary>
            <p>Basic and premium leases require a credit in the format “prod. [producer]”. Exclusive licenses do not require credit.</p>
          </details>
        </div>
      </section>`;
  }

  function viewBeat(beat) {
    const producer = producerFor(beat);
    const tiers = tiersFor(beat);
    const selected = tierById(beat, state.detailLicense).id;
    const related = BEATS.filter((item) => item.producer === beat.producer && item.id !== beat.id).slice(0, 4);
    const crumb = `${beat.bpm} BPM · ${escapeHTML(beat.key)} · ${escapeHTML(beat.genre)}`;

    return `
      <button class="back-link" type="button" data-action="route" data-route="beats">${icon("arrow-left")}All beats</button>
      <section class="detail" id="beatDetail" data-beat-id="${beat.id}">
        <div class="detail__art">
          ${coverMarkup(beat, { eager: true })}
          <button class="detail__play" type="button" data-action="play" data-id="${beat.id}" aria-label="Play ${escapeHTML(beat.title)}">
            ${icon("play")}${icon("pause", "i-pause")}
          </button>
          <span class="detail__eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        </div>
        <div class="detail__info">
          <p class="eyebrow">BRK–${String(beat.id).padStart(3, "0")} · ${escapeHTML(beat.badge || "Catalog")}</p>
          <h1 class="detail__title">${escapeHTML(beat.title)}</h1>
          <p class="detail__producer">by
            <button type="button" data-action="producer" data-slug="${producer ? producer.slug : slugify(beat.producer)}">${escapeHTML(beat.producer)}</button>
            ${beat.verified ? icon("verified") : ""}
          </p>
          <dl class="detail__meta">
            <div><dt>BPM</dt><dd>${beat.bpm}</dd></div>
            <div><dt>Key</dt><dd>${escapeHTML(beat.key)}</dd></div>
            <div><dt>Genre</dt><dd>${escapeHTML(beat.genre)}</dd></div>
            <div><dt>Length</dt><dd>${formatTime(beat.duration)}</dd></div>
            <div><dt>Plays</dt><dd>${playCount(beat)}</dd></div>
          </dl>
          <div class="detail__actions">
            <button class="btn btn--primary" type="button" data-action="play" data-id="${beat.id}">
              ${icon("play")}Play preview
            </button>
            <button class="icon-btn detail__like ${state.likes.has(beat.id) ? "is-liked" : ""}" type="button"
              data-action="like" data-id="${beat.id}" data-detail-like
              aria-label="${state.likes.has(beat.id) ? "Unlike" : "Like"} ${escapeHTML(beat.title)}"
              aria-pressed="${state.likes.has(beat.id)}">${icon("heart")}</button>
            <span class="detail__crumb">${crumb}</span>
          </div>

          <h2 class="detail__subhead">Choose a license</h2>
          <div class="license-list" role="group" aria-label="License options">
            ${tiers.map((tier) => tierCard(beat, tier, selected)).join("")}
          </div>
          <button class="btn btn--primary btn--lg detail__buy" type="button" data-action="detail-add" data-id="${beat.id}" data-detail-buy>
            Add to cart ${money(tierById(beat, selected).price)}
          </button>
          <p class="detail__note">${icon("shield")}Instant download after checkout · split sheet included · secure demo checkout</p>
        </div>
      </section>

      ${
        related.length
          ? `<section class="section">
              ${sectionHead(
                "Same booth",
                `More from ${escapeHTML(beat.producer)}`,
                `<button class="link-arrow" type="button" data-action="producer" data-slug="${producer ? producer.slug : slugify(beat.producer)}">View profile${icon("arrow-right")}</button>`
              )}
              <div class="beat-grid">${related.map(beatCard).join("")}</div>
            </section>`
          : ""
      }`;
  }

  function viewProducer(producer) {
    const beats = BEATS.filter((beat) => beat.producer === producer.name);
    const following = state.follows.has(producer.name);

    return `
      <button class="back-link" type="button" data-action="route" data-route="producers">${icon("arrow-left")}All producers</button>
      <section class="producer-hero" style="--a:${producer.a};--b:${producer.b}">
        <span class="producer-hero__glow" aria-hidden="true"></span>
        <span class="avatar">${escapeHTML(producer.initials)}</span>
        <div class="producer-hero__copy">
          <p class="eyebrow">Producer</p>
          <h1 class="producer-hero__name">${escapeHTML(producer.name)}${icon("verified")}</h1>
          <p class="producer-hero__sub">Independent producer on BRICKS. ${producer.beats} beats in the catalog.</p>
          <dl class="producer-hero__stats">
            <div><dt>Beats</dt><dd>${producer.beats}</dd></div>
            <div><dt>Sales</dt><dd>${producer.sales}</dd></div>
            <div><dt>Followers</dt><dd>${(producer.beats * 61 + 4200).toLocaleString("en-US")}</dd></div>
          </dl>
        </div>
        <div class="producer-hero__actions">
          <button class="btn btn--white ${following ? "is-following" : ""}" type="button" data-action="follow"
            data-name="${escapeHTML(producer.name)}" aria-pressed="${following}">${following ? "Following" : "Follow"}</button>
          <button class="btn btn--ghost" type="button" data-action="route" data-route="beats">Browse catalog</button>
        </div>
      </section>
      <section class="section">
        ${sectionHead("Catalog", `Beats by ${escapeHTML(producer.name)}`, `<span class="mono-label">${beats.length} beats</span>`)}
        <div class="beat-grid">${beats.map(beatCard).join("")}</div>
      </section>`;
  }

  function viewNotFound(message) {
    return `<section class="not-found">
      <p class="eyebrow">404</p>
      <h1 class="page-head__title">Nothing here.</h1>
      <p class="page-head__sub">${escapeHTML(message)}</p>
      <button class="btn btn--primary" type="button" data-action="route" data-route="home">Back to home</button>
    </section>`;
  }

  /* ---------------- Beat detail ---------------- */

  function paintDetail() {
    const root = $("#beatDetail");
    if (!root) return;

    const beat = byId.get(Number(root.dataset.beatId));
    if (!beat) return;

    const tier = tierById(beat, state.detailLicense);

    $$(".license", root).forEach((button) => {
      const active = button.dataset.license === tier.id;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-pressed", String(active));
    });

    const buy = $("[data-detail-buy]", root);
    if (buy) {
      const inCart = state.cart.get(beat.id) === tier.id;
      buy.classList.toggle("is-in-cart", inCart);
      buy.dataset.license = tier.id;
      buy.innerHTML = `${inCart ? "Remove from cart" : "Add to cart"} <span class="detail__buy-price">${money(tier.price)}</span>`;
    }
  }

  /* ---------------- Cart drawer ---------------- */

  function cartEntries() {
    return [...state.cart.entries()]
      .map(([beatId, licenseId]) => {
        const beat = byId.get(beatId);
        if (!beat) return null;
        return { beat, tier: tierById(beat, licenseId) };
      })
      .filter(Boolean);
  }

  const cartTotal = (entries) => round2(entries.reduce((sum, entry) => sum + entry.tier.price, 0));

  function cartItemMarkup({ beat, tier }) {
    return `<article class="cart-item">
      ${coverMarkup(beat, { xs: true })}
      <div class="cart-item__meta">
        <button class="cart-item__title" type="button" data-action="beat" data-id="${beat.id}">${escapeHTML(beat.title)}</button>
        <span>${escapeHTML(beat.producer)} · ${escapeHTML(tier.name)}</span>
      </div>
      <span class="cart-item__price">${money(tier.price)}</span>
      <button class="icon-btn cart-item__remove" type="button" data-action="cart-remove" data-id="${beat.id}"
        aria-label="Remove ${escapeHTML(beat.title)} from cart">${icon("trash")}</button>
    </article>`;
  }

  function renderCart(step = cartStep) {
    const entries = cartEntries();
    const total = cartTotal(entries);

    if (step === "checkout" && entries.length === 0) step = "cart";
    cartStep = step;

    els.cartTitle.textContent = step === "checkout" ? "Checkout" : step === "success" ? "Order confirmed" : "Cart";

    if (step === "success") {
      els.cartBody.innerHTML = `<div class="cart-success">
        <span class="cart-success__icon">${icon("check")}</span>
        <h3>Order confirmed</h3>
        <p>Your pack is ready. Files are also on the way to your inbox.</p>
        <p class="mono-label">Order BRK-${escapeHTML(lastOrder || "000000")}</p>
        ${
          lastPurchase.length
            ? `<div class="cart-success__items">
                ${lastPurchase
                  .map(
                    ({ beat, tier }) => `<article class="cart-success__item">
                      ${coverMarkup(beat, { xs: true })}
                      <div class="cart-success__meta">
                        <strong>${escapeHTML(beat.title)}</strong>
                        <span>${escapeHTML(tier.name)} · ${beat.audio ? "MP3 download" : "WAV preview"}</span>
                      </div>
                      <button class="btn btn--ghost btn--sm cart-success__download" type="button"
                        data-action="download-pack" data-id="${beat.id}" data-tier="${tier.id}">
                        ${icon("download")}Download
                      </button>
                    </article>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>`;
      els.cartFoot.innerHTML = `<button class="btn btn--primary btn--lg drawer__cta" type="button" data-action="close-cart">Keep browsing</button>`;
      return;
    }

    if (step === "checkout") {
      els.cartBody.innerHTML = `<form class="checkout" id="checkoutForm">
        <div class="checkout__summary">
          ${entries
            .map(
              ({ beat, tier }) => `<div class="checkout__line">
                <span>${escapeHTML(beat.title)}<em>${escapeHTML(tier.name)}</em></span>
                <strong>${money(tier.price)}</strong>
              </div>`
            )
            .join("")}
          <div class="drawer__total"><span>Total</span><strong>${money(total)}</strong></div>
        </div>
        <label class="field"><span>Email</span><input name="email" type="email" required placeholder="you@studio.com" autocomplete="email"></label>
        <label class="field"><span>Name on card</span><input name="name" required placeholder="Bricks Damane" autocomplete="cc-name"></label>
        <label class="field"><span>Card number</span><input name="card" inputmode="numeric" required placeholder="4242 4242 4242 4242" autocomplete="cc-number"></label>
        <div class="form-grid form-grid--2">
          <label class="field"><span>Expiry</span><input name="expiry" required placeholder="12 / 29" autocomplete="cc-exp"></label>
          <label class="field"><span>CVC</span><input name="cvc" required inputmode="numeric" placeholder="123" autocomplete="cc-csc"></label>
        </div>
        <p class="checkout__note">${icon("lock")}Demo checkout — no payment is processed.</p>
      </form>`;
      els.cartFoot.innerHTML = `<button class="btn btn--primary btn--lg drawer__cta" type="submit" form="checkoutForm">Pay ${money(total)}</button>
        <button class="btn btn--ghost drawer__back" type="button" data-action="checkout-back">${icon("arrow-left")}Back to cart</button>`;
      return;
    }

    if (entries.length === 0) {
      els.cartBody.innerHTML = `<div class="cart-empty">
        ${icon("cart")}
        <h3>Your cart is empty</h3>
        <p>Add a beat to start building your next record.</p>
        <button class="btn btn--ghost btn--sm" type="button" data-action="route" data-route="beats">Browse beats</button>
      </div>`;
      els.cartFoot.innerHTML = "";
      return;
    }

    els.cartBody.innerHTML = `<div class="cart-items">${entries.map(cartItemMarkup).join("")}</div>`;
    els.cartFoot.innerHTML = `<div class="drawer__total"><span>Subtotal</span><strong>${money(total)}</strong></div>
      <button class="btn btn--primary btn--lg drawer__cta" type="button" data-action="checkout">Checkout${icon("arrow-right")}</button>
      <p class="drawer__note">${icon("lock")}Secure demo checkout · no card charged</p>`;
  }

  function openCart() {
    window.clearTimeout(drawerCloseTimer);
    closeMenu();

    if (cartStep === "success") cartStep = "cart";
    renderCart(cartStep);

    lastFocus = document.activeElement;
    els.cartDrawer.hidden = false;
    els.cartScrim.hidden = false;
    document.body.classList.add("drawer-open");
    void els.cartDrawer.offsetWidth;
    els.cartDrawer.classList.add("is-open");

    const closeButton = $('[data-action="close-cart"]', els.cartDrawer);
    if (closeButton) closeButton.focus({ preventScroll: true });
  }

  function closeCart() {
    if (els.cartDrawer.hidden) return;

    els.cartDrawer.classList.remove("is-open");
    els.cartScrim.hidden = true;
    document.body.classList.remove("drawer-open");

    const finish = () => {
      if (!els.cartDrawer.classList.contains("is-open")) {
        els.cartDrawer.hidden = true;
        cartStep = "cart";
      }
    };

    if (reducedMotion.matches) finish();
    else {
      window.clearTimeout(drawerCloseTimer);
      drawerCloseTimer = window.setTimeout(finish, 240);
    }

    if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus({ preventScroll: true });
    }
  }

  function completeOrder() {
    const entries = cartEntries();
    if (entries.length === 0) return;

    lastPurchase = entries;
    lastOrder = String(Math.floor(100000 + Math.random() * 900000));
    cartStep = "success";
    state.cart.clear();
    saveCart();
    updateCartBadge();
    syncCartUI();
    toast("Order confirmed — check your inbox", "check");
  }

  async function downloadPack(button) {
    const beat = byId.get(Number(button.dataset.id));
    if (!beat) return;

    const tier = button.dataset.tier || "basic";
    const base = `${slugify(beat.title)}-${tier}`;
    let href = beat.audio || "";
    let filename = `${base}.mp3`;
    let objectUrl = "";

    if (!href) {
      if (!audio || typeof audio.renderPreview !== "function") {
        toast("Download isn’t available in this browser", "x");
        return;
      }

      const original = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `${icon("clock")}Preparing…`;

      try {
        const blob = await audio.renderPreview(beat);
        objectUrl = URL.createObjectURL(blob);
        href = objectUrl;
        filename = `${base}.wav`;
      } catch {
        button.disabled = false;
        button.innerHTML = original;
        toast("Could not prepare that download", "x");
        return;
      }

      button.disabled = false;
      button.innerHTML = original;
    }

    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();

    if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
    toast(`Downloading “${beat.title}”`, "download");
  }

  /* ---------------- Menu ---------------- */

  function openMenu() {
    if (window.innerWidth > 1024) return;
    document.body.classList.add("sidebar-open");
    els.menuBtn.setAttribute("aria-expanded", "true");
    els.scrim.hidden = false;
  }

  function closeMenu() {
    document.body.classList.remove("sidebar-open");
    els.menuBtn.setAttribute("aria-expanded", "false");
    els.scrim.hidden = true;
  }

  /* ---------------- Filters ---------------- */

  function setGenre(genre) {
    state.genre = genre;

    $$(".chip[data-genre]").forEach((chip) => {
      const active = chip.dataset.genre === genre;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });

    renderVisibleGrids();
  }

  function resetFilters() {
    state.query = "";
    els.search.value = "";
    state.genre = "All";
    $$(".chip[data-genre]").forEach((chip) => {
      const active = chip.dataset.genre === "All";
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });

    if (route.name === "home" || route.name === "beats") renderVisibleGrids();
    else location.hash = "#beats";
  }

  /* ---------------- Events ---------------- */

  els.enterBtn.addEventListener("click", enterApp);
  els.menuBtn.addEventListener("click", openMenu);
  els.scrim.addEventListener("click", closeMenu);
  els.cartScrim.addEventListener("click", closeCart);
  els.playBtn.addEventListener("click", togglePlay);

  els.search.addEventListener("input", () => {
    state.query = els.search.value;

    if (route.name === "home") {
      renderHomeBeats();
      syncAll();
    } else if (route.name === "beats") {
      renderCatalog();
      syncAll();
    } else if (state.query.trim()) {
      location.hash = "#beats";
    }
  });

  els.searchKbd.addEventListener("click", () => {
    els.search.focus();
    els.search.select();
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id === "uploadForm") {
      event.preventDefault();
      const form = event.target;
      const title = form.elements.title ? form.elements.title.value.trim() : "";
      toast(title ? `“${title}” queued for review` : "Upload queued for review", "upload");
      form.reset();
      return;
    }

    if (event.target.id === "checkoutForm") {
      event.preventDefault();
      completeOrder();
    }
  });

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target) return;

    const action = target.dataset.action;
    const id = target.dataset.id ? Number(target.dataset.id) : null;

    switch (action) {
      case "home":
        event.preventDefault();
        closeMenu();
        if (location.hash === "#home") {
          window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
        } else {
          location.hash = "#home";
        }
        break;

      case "route": {
        const destination = target.dataset.route;
        if (!destination) break;
        closeMenu();
        closeCart();
        if (destination === "home" && location.hash === "#home") {
          window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
        } else {
          location.hash = `#${destination}`;
        }
        break;
      }

      case "beat":
        if (id !== null) {
          closeCart();
          closeMenu();
          location.hash = `#beat/${id}`;
        }
        break;

      case "producer":
        if (target.dataset.slug) {
          closeCart();
          closeMenu();
          location.hash = `#producer/${target.dataset.slug}`;
        }
        break;

      case "browse-genre":
        if (target.dataset.genre) {
          setGenre(target.dataset.genre);
          closeMenu();
          location.hash = "#beats";
        }
        break;

      case "menu":
        openMenu();
        break;

      case "close-menu":
        closeMenu();
        break;

      case "skip-content":
        els.page.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "auto" });
        break;

      case "soon": {
        const label = target.dataset.label || "This";
        toast(`${label} is coming in the next drop.`, "sparkle");
        if (target.closest(".sidebar")) closeMenu();
        break;
      }

      case "scroll-beats":
        closeMenu();
        $("#beats").scrollIntoView({
          behavior: reducedMotion.matches ? "auto" : "smooth",
          block: "start"
        });
        break;

      case "genre":
        setGenre(target.dataset.genre || "All");
        break;

      case "reset-filters":
        resetFilters();
        break;

      case "play":
        if (id !== null) playBeat(id);
        break;

      case "like":
        if (id !== null) toggleLike(id);
        break;

      case "cart":
        if (id !== null) toggleCart(id);
        break;

      case "license":
        if (target.dataset.license) {
          state.detailLicense = target.dataset.license;
          paintDetail();
        }
        break;

      case "detail-add": {
        if (id === null) break;
        const beat = byId.get(id);
        if (!beat) break;
        const tier = tierById(beat, state.detailLicense);
        if (state.cart.get(id) === tier.id) removeFromCart(id);
        else addToCart(id, tier.id);
        break;
      }

      case "open-cart":
        openCart();
        break;

      case "close-cart":
        closeCart();
        break;

      case "cart-remove":
        if (id !== null) removeFromCart(id);
        break;

      case "checkout":
        if (cartEntries().length) {
          renderCart("checkout");
          const first = $("input", els.cartBody);
          if (first) first.focus({ preventScroll: true });
        }
        break;

      case "checkout-back":
        renderCart("cart");
        break;

      case "download-pack":
        downloadPack(target);
        break;

      case "dropzone":
        toast("Drag-and-drop is a demo — files aren’t uploaded.", "upload");
        break;

      case "follow":
        toggleFollow(target);
        break;

      case "toggle-play":
        togglePlay();
        break;

      case "prev":
        skip(-1);
        break;

      case "next":
        skip(1);
        break;

      case "shuffle":
        state.shuffle = !state.shuffle;
        target.setAttribute("aria-pressed", String(state.shuffle));
        toast(state.shuffle ? "Shuffle on" : "Shuffle off", "shuffle");
        break;

      case "repeat":
        state.repeat = !state.repeat;
        target.setAttribute("aria-pressed", String(state.repeat));
        toast(state.repeat ? "Repeat on" : "Repeat off", "repeat");
        break;

      case "mute":
        toggleMute();
        break;

      case "back-intro":
        location.hash = "";
        break;

      default:
        break;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (!els.cartDrawer.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCart();
        return;
      }

      if (event.key === "Tab") {
        const focusable = $$(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          els.cartDrawer
        ).filter((element) => element.offsetParent !== null);

        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }

    const tag = document.activeElement ? document.activeElement.tagName : "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || document.activeElement.isContentEditable;

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && screen === "app") {
      event.preventDefault();
      els.search.focus();
      els.search.select();
      return;
    }

    if (event.key === "Escape") {
      if (document.body.classList.contains("sidebar-open")) {
        closeMenu();
      } else if (document.activeElement === els.search) {
        els.search.blur();
      }
      return;
    }

    if (screen === "landing" && event.key === "Enter") {
      event.preventDefault();
      enterApp();
      return;
    }

    if (screen === "app" && event.key === "/" && !typing) {
      event.preventDefault();
      els.search.focus();
      return;
    }

    if (screen === "app" && event.code === "Space" && document.activeElement === document.body) {
      event.preventDefault();
      togglePlay();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) closeMenu();
  });

  /* ---------------- Boot ---------------- */

  renderProducers();
  renderHomeBeats();
  updateCartBadge();
  paintVolume();
  loadBeat(BEATS[0].id, false);
  syncAll();
  applyRoute(true);
})();

/* ============================================================
   BRICKS — app behaviour
   ============================================================ */

(() => {
  "use strict";

  const DATA = window.BRICKS_DATA;
  if (!DATA) return;

  const BEATS = DATA.beats;
  const byId = new Map(BEATS.map((beat) => [beat.id, beat]));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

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

  const money = (price) => (price === 0 ? "Free" : `$${price.toFixed(2)}`);

  const formatTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  /* ---------------- Elements ---------------- */

  const els = {
    landing: $("#landing"),
    enterBtn: $("#enterBtn"),
    app: $("#app"),
    page: $("#page"),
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
    cart: new Set((store.get("bricks:cart", []) || []).map(Number)),
    volume: Number.isFinite(savedVolume) ? clamp(savedVolume, 0, 100) : 72,
    lastVolume: 72
  };

  state.lastVolume = state.volume > 0 ? state.volume : 72;

  const currentBeat = () => byId.get(state.currentId) || BEATS[0];
  let view = "landing";

  /* ---------------- Cover art ---------------- */

  function coverMarkup(beat, { xs = false } = {}) {
    if (xs) {
      return `<div class="cover cover--xs theme-${beat.theme}"></div>`;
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

  /* ---------------- Beat grid ---------------- */

  function filteredBeats() {
    const query = state.query.trim().toLowerCase();

    return BEATS.filter((beat) => {
      const matchesGenre = state.genre === "All" || beat.genre === state.genre;
      const haystack = `${beat.title} ${beat.producer} ${beat.genre} ${beat.key}`.toLowerCase();
      return matchesGenre && (!query || haystack.includes(query));
    });
  }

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
        <h3 class="beat__title">${title}</h3>
        <p class="beat__producer">${beat.verified ? icon("verified") : ""}${producer}</p>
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

  function renderBeats() {
    const list = filteredBeats();
    const heading = state.query.trim()
      ? `Results for “${state.query.trim()}”`
      : state.genre === "All"
        ? "Trending beats"
        : `${state.genre} beats`;

    els.beatHeading.textContent = heading;
    els.beatCount.textContent = `${list.length} ${list.length === 1 ? "beat" : "beats"}`;
    els.grid.innerHTML = list.map(beatCard).join("");
    els.grid.hidden = list.length === 0;
    els.empty.hidden = list.length !== 0;

    updateCardStates();
  }

  function renderProducers() {
    els.producerGrid.innerHTML = DATA.producers
      .map(
        (producer, index) => `<article class="producer" style="--a:${producer.a};--b:${producer.b}">
          <span class="producer__rank">${String(index + 1).padStart(2, "0")}</span>
          <span class="avatar">${escapeHTML(producer.initials)}</span>
          <h3 class="producer__name">${escapeHTML(producer.name)}${icon("verified")}</h3>
          <p class="producer__stats">${producer.beats} beats · ${producer.sales} sales</p>
          <button class="btn btn--ghost btn--sm" type="button" data-action="follow"
            data-name="${escapeHTML(producer.name)}" aria-pressed="false">Follow</button>
        </article>`
      )
      .join("");
  }

  /* ---------------- Likes, cart, toast ---------------- */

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

    els.cartCount.textContent = String(state.cart.size);
    els.cartCount.hidden = state.cart.size === 0;
  }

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

  function toggleCart(id) {
    const beat = byId.get(id);
    if (!beat) return;

    if (state.cart.has(id)) {
      state.cart.delete(id);
      toast(`Removed “${beat.title}” from cart`, "cart");
    } else {
      state.cart.add(id);
      toast(`Added “${beat.title}” to cart`, "cart");
      bumpCart();
    }

    store.set("bricks:cart", [...state.cart]);
    syncCartUI();
  }

  function toggleFollow(button) {
    const name = button.dataset.name || "producer";
    const following = button.classList.toggle("is-following");
    button.setAttribute("aria-pressed", String(following));
    button.textContent = following ? "Following" : "Follow";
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
        hit.setAttribute(
          "aria-label",
          `${active ? "Pause" : "Play"} ${beat.title} by ${beat.producer}`
        );
      }
    });
  }

  function setPlayback(on) {
    state.playing = on;
    els.player.classList.toggle("is-playing", on);
    els.playBtn.setAttribute("aria-label", on ? "Pause" : "Play");

    if (on) {
      startTicker();
    } else {
      stopTicker();
    }

    updateCardStates();
  }

  function loadBeat(id, autoplay = false) {
    const beat = byId.get(Number(id));
    if (!beat) return;

    state.currentId = beat.id;
    state.elapsed = 0;
    els.playerCover.className = `cover cover--xs theme-${beat.theme} player__cover`;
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

    if (state.playing) lastTick = performance.now();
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
    if (state.playing) lastTick = performance.now();
    updateProgress();
  });

  /* ---------------- Volume (cosmetic in this prototype) ---------------- */

  function paintVolume() {
    const value = state.volume;
    els.volume.value = String(value);
    els.volume.style.setProperty("--vol", `${value}%`);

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

  /* ---------------- Routing: landing ⇄ app ---------------- */

  function enterApp() {
    if (location.hash === "#home") {
      showApp(false);
      return;
    }
    location.hash = "#home";
  }

  function showApp(instant = false) {
    if (view === "app") return;
    view = "app";
    closeMenu();
    document.body.classList.add("app-open");

    const reveal = () => {
      if (view !== "app") return;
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
    if (view === "landing") return;
    view = "landing";
    closeMenu();
    document.body.classList.remove("app-open");
    setPlayback(false);
    els.app.hidden = true;
    els.app.classList.remove("app--in");
    els.landing.hidden = false;
    els.landing.classList.remove("is-leaving");
    els.enterBtn.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function route(instant = false) {
    if (location.hash === "#home") {
      showApp(instant);
    } else {
      showLanding();
    }
  }

  window.addEventListener("hashchange", () => route(false));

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

    $$(".chip", els.genreChips).forEach((chip) => {
      const active = chip.dataset.genre === genre;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });

    renderBeats();
  }

  function resetFilters() {
    state.query = "";
    els.search.value = "";
    setGenre("All");
  }

  /* ---------------- Events ---------------- */

  els.enterBtn.addEventListener("click", enterApp);
  els.menuBtn.addEventListener("click", openMenu);
  els.scrim.addEventListener("click", closeMenu);
  els.playBtn.addEventListener("click", togglePlay);

  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    renderBeats();
  });

  els.searchKbd.addEventListener("click", () => {
    els.search.focus();
    els.search.select();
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

      case "menu":
        openMenu();
        break;

      case "close-menu":
        closeMenu();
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

      case "cart-status": {
        const count = state.cart.size;
        toast(
          count
            ? `${count} ${count === 1 ? "beat" : "beats"} in cart · checkout opens soon.`
            : "Your cart is empty. Add a beat to get started.",
          "cart"
        );
        break;
      }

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
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || document.activeElement.isContentEditable;

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && view === "app") {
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

    if (view === "landing" && event.key === "Enter") {
      event.preventDefault();
      enterApp();
      return;
    }

    if (view === "app" && event.key === "/" && !typing) {
      event.preventDefault();
      els.search.focus();
      return;
    }

    if (
      view === "app" &&
      event.code === "Space" &&
      document.activeElement === document.body
    ) {
      event.preventDefault();
      togglePlay();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) closeMenu();
  });

  /* ---------------- Boot ---------------- */

  renderProducers();
  renderBeats();
  syncCartUI();
  paintVolume();
  loadBeat(BEATS[0].id, false);
  syncLikeUI();

  if (location.hash === "#home") {
    showApp(true);
  } else {
    els.app.hidden = true;
    els.landing.hidden = false;
  }
})();

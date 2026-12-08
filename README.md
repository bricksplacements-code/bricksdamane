# BRICKS

A BeatStars-inspired beats marketplace prototype. Click **Click to enter** on the welcome screen to open the storefront.

**Live:** https://bricksdamane.vercel.app

## Run it

No build step or dependencies. Fonts are bundled locally, so it works offline.

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## What's inside

- **Landing** — minimal black screen with centered `WELCOME` and a `CLICK TO ENTER` button. Enter also works with the keyboard. The entry is stored in the URL hash (`#home`), so the browser back button returns to the intro.
- **Home** — BeatStars-inspired dark marketplace:
  - fixed sidebar navigation and sticky search top bar
  - gradient hero with stacked cover art
  - genre filters and live search
  - 16 beat cards with procedural cover art, prices, likes and cart
  - top producer cards with follow toggles
  - seller call-to-action banner and footer
  - persistent bottom player with working play/pause, skip, seek, shuffle, repeat and volume controls
- **Persistence** — likes, cart and volume are saved in `localStorage`.

Search shortcuts: `⌘K` / `Ctrl+K` focus search, `/` focuses search, `Esc` closes the mobile menu. The player simulates playback (no audio files are bundled).

## Structure

```
index.html
css/
  base.css        tokens, reset, primitives
  landing.css     welcome screen
  home.css        app shell, sidebar, topbar, hero, sections
  covers.css      cover artwork, beat cards, producers
  player.css      bottom player
  responsive.css  tablet and mobile breakpoints
js/
  data.js         demo beats and producers
  app.js          routing, rendering, player, interactions
assets/
  favicon.svg
  fonts/          Bebas Neue, Schibsted Grotesk, JetBrains Mono
```

Design tokens (colors, gradients, type stack) are borrowed from BeatStars' current design system: near-black `#0A0A09` surfaces, blue `#006AFF`, violet `#8731FF`, green `#00D362`, Bebas Neue display type and JetBrains Mono labels.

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
- **Discover** — editor's pick spotlight, featured beats, genres and producers to watch.
- **All beats** — full catalog with genre filters, live search and empty states.
- **Charts** — weekly top 10 ranked by plays, saves and sales.
- **Producers** — producer directory, plus deep-linkable producer profiles with stats, follow and catalog.
- **Upload** — seller flow with beat metadata form and dropzone.
- **Pricing** — three license tiers and a licensing FAQ.
- **Beat detail** — deep-linkable pages with artwork, metadata, license selection, likes, cart and related beats.
- **Cart drawer** — slide-in cart with quantity-free beat lines, live subtotal, checkout form and order confirmation with per-item download buttons.
- **Real audio** — Midnight Run streams `assets/audio/midnight-run.mp3`; every other beat is synthesized in the browser with the Web Audio API from its BPM, key and genre, then looped. If the file can't be loaded, the engine falls back to the synthesized loop.
- **Persistence** — likes, cart (with selected license), follows and volume are saved in `localStorage`.
- **Downloads** — after checkout, each purchased line gets a download button. Midnight Run serves its real MP3 pack; other beats are encoded to a WAV preview in the browser from the synthesized loop.

## Routes

| Hash | View |
| --- | --- |
| `#home` | Home |
| `#discover` | Discover |
| `#beats` | All beats |
| `#producers` | Producers |
| `#charts` | Charts |
| `#upload` | Upload a beat |
| `#pricing` | Licensing |
| `#beat/<id>` | Beat detail |
| `#producer/<slug>` | Producer profile |

Any other hash falls back to the welcome screen.

## Licenses

Every paid beat offers **Basic**, **Premium** and **Exclusive** leases. The Basic tier uses the beat's list price; Premium and Exclusive multiply it. Free beats use a single **Free Download** tier. The detail page shows tier features and adds the selected license to the cart.

## Shortcuts

`⌘K` / `Ctrl+K` focus search, `/` focuses search, `Space` toggles playback, `Esc` closes the mobile menu or cart drawer. The player streams real previews where a file exists and synthesizes a short loop for the rest, so every beat is audible.

## Structure

```
index.html
css/
  base.css        tokens, reset, primitives
  landing.css     welcome screen
  home.css        app shell, sidebar, topbar, hero, sections
  covers.css      cover artwork, beat cards, producers
  player.css      bottom player
  views.css       routed pages, detail, cart drawer, forms
  responsive.css  tablet and mobile breakpoints
js/
  data.js         demo beats, producers, license tiers
  audio.js        Web Audio loop synthesizer
  app.js          routing, rendering, cart, player, interactions
assets/
  favicon.svg
  audio/          real audio previews
  covers/         real cover artwork
  fonts/          Bebas Neue, Schibsted Grotesk, JetBrains Mono
```

Design tokens (colors, gradients, type stack) are borrowed from BeatStars' current design system: near-black `#0A0A09` surfaces, blue `#006AFF`, violet `#8731FF`, green `#00D362`, Bebas Neue display type and JetBrains Mono labels.

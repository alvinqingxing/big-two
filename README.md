# 鋤大弟 · Big Two (Web App & PWA)

**Play live:** https://big-two.org/

An offline-first **Progressive Web App (PWA)** for the classic Chinese climbing card game **鋤大弟 / 大老二 (Big Two)**. Play 1-vs-3 against computer opponents with an interactive **Round Coach** that explains your legal options on every turn and suggests what to play and why.

Built with zero-dependency **vanilla HTML5, CSS3, and ES Modules** — no build step or package installation required.

---

## Features

- **4 Selectable Rulesets** (switchable anytime from the top-bar pill or **Settings**):

  | Ruleset | Suit Order | Starter | Standalone Triples | Bombs (Quads / Straight Flush) | Straight Ranking | Flush Comparison |
  | --- | --- | --- | --- | --- | --- | --- |
  | **Hong Kong Classic** *(default)* | `♦ < ♣ < ♥ < ♠` | `3♦` | No | No | `A-2-3-4-5` → `10-J-Q-K-A` | Suit first, then rank |
  | **Hong Kong Street (2-High)** | `♦ < ♣ < ♥ < ♠` | `3♦` | No | No | `2-3-4-5-6` > `A-2-3-4-5` > `10-J-Q-K-A` | Suit first, then rank |
  | **Taiwanese Big Two (大老二)** | `♣ < ♦ < ♥ < ♠` | `3♣` | No | Yes | `2-3-4-5-6` > `10-J-Q-K-A` … > `A-2-3-4-5` | Rank first, then suit |
  | **International / Casual** | `♦ < ♣ < ♥ < ♠` | `3♦` | Yes | Yes | `A-2-3-4-5` → `10-J-Q-K-A` | Rank first, then suit |

- **Interactive Round Coach & Hints**:
  - Plain-language explanation of the active round constraints (opening card rule, free control lead, matching card counts, or Bomb eligibility).
  - Complete breakdown of **all legal moves** grouped by hand type — hover any option to highlight those cards in your hand, or click to select them instantly.
  - **Recommended Play + "Why?"** reasoning (shedding efficiency, combo preservation, endgame blocking, boss-card control, and strategic passing), plus an optional alternative idea.
  - Configurable display modes: **Auto**, **On Demand**, or **Off**.
- **3 Computer Opponents**:
  - **Keung / 阿強 (East)** — Tactical Blocker
  - **Jenny / 阿珍 (North)** — Combo Hunter
  - **Ming / 阿明 (West)** — Balanced Player
  - Adjustable difficulty (**Beginner**, **Standard**, **Expert**) and play speed (**Normal**, **Fast**).
- **Bilingual UI**: Instant toggle between **English** and **Traditional Chinese (`繁體中文`)**, including authentic Hong Kong / Taiwanese card terminology (`單張 / 啤 / 三條 / 蛇 / 花 / 夫佬 / 四條 / 同花順`) and a dynamic **Rules** guide matching the active ruleset.
- **PWA & Tabletop Polish**:
  - Installable offline app via `manifest.webmanifest` and cache-first Service Worker (`sw.js`).
  - Responsive desktop sidebar and mobile bottom-sheet Coach drawer.
  - Classic 2-color or 4-color suit deck (`♦` Blue, `♣` Green), persistent Hong Kong multiplier scoreboard (`×1` / `×2` / `×3` / `×4`), and procedural Web Audio sound effects.

---

## Running Locally

Because the app uses ES Modules and a Service Worker, serve it over HTTP (rather than opening `index.html` via `file://`):

### Option 1: Included PowerShell Server (Windows, zero dependencies)

```powershell
pwsh -File serve.ps1 -Port 8080
```

### Option 2: Any Static File Server

```bash
# Node.js
npx serve -l 8080 .

# Python 3
python -m http.server 8080
```

Then open **http://localhost:8080/** in your browser.

---

## Running Tests

With the local server running, open:

**http://localhost:8080/tests/runner.html**

The browser-based test suite (`tests/engine.test.js`) verifies:
- Card/suit ranking across Hong Kong and Taiwanese rules
- Hand classification & comparison for all hand types and straight/flush variants
- Opening card enforcement, 3-pass trick resets, and Hong Kong scoring multipliers
- Ruleset-aware Coach hint generation in both English and Traditional Chinese
- An **80-game automated 4-bot simulation** (20 games × 4 rulesets) verifying zero illegal moves, deadlocks, or scoring inconsistencies

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Enter` | Play currently selected cards (when valid) |
| `P` | Pass turn (when legal) |
| `H` | Toggle / reveal Round Coach hints |
| `Esc` | Clear card selection or close mobile Coach drawer |

---

## Project Structure

```text
big-two/
├── index.html                  # App shell, tabletop layout, Coach sidebar, native <dialog> modals
├── 404.html                    # Custom 404 page
├── _headers                    # Cloudflare security headers (CSP, COOP, cache control)
├── .assetsignore               # Excludes dev/test files from Cloudflare static asset deploys
├── manifest.webmanifest        # PWA web app manifest
├── sw.js                       # Offline-first Service Worker
├── serve.ps1                   # Zero-dependency PowerShell static dev server
├── assets/icons/               # SVG & PNG (192×192, 512×512) PWA icons
├── styles/
│   ├── tokens.css              # Palette, typography, sizing tokens
│   ├── layout.css              # Responsive desktop & mobile tabletop layout
│   ├── cards.css               # Playing cards, fanned hand, glow & slide animations
│   └── components.css          # Controls, opponent seats, Coach panel, modals, scoreboard
├── src/
│   ├── main.js                 # App controller, persistence, keyboard shortcuts, PWA hooks
│   ├── engine/
│   │   ├── rulesets.js         # 4 Big Two ruleset presets & comparison helpers
│   │   ├── cards.js            # Deck, shuffle, ruleset-aware sorting & formatting
│   │   ├── hands.js            # Hand classification & head-to-head comparison
│   │   ├── legalMoves.js       # Exhaustive legal-move generator & UI curation
│   │   └── gameState.js        # Pure turn, trick-reset, and HK scoring state machine
│   ├── ai/
│   │   ├── evaluator.js        # Hand decomposition, unseen card tracking & move scoring
│   │   └── botPlayer.js        # 3 AI personas + difficulty tuning
│   ├── hints/
│   │   └── coach.js            # Round situation analyzer, legal option breakdown & advice
│   ├── i18n/
│   │   ├── en.js               # English strings & Coach explanations
│   │   ├── zh-HK.js            # Traditional Chinese strings & terminology
│   │   └── index.js            # Translation & interpolation helper
│   └── ui/
│       ├── cardRenderer.js     # Playing card DOM & inline chip renderers
│       ├── tableView.js        # Tabletop, opponents, center stage, selection validation
│       ├── coachView.js        # Interactive Coach & legal-options UI
│       ├── dialogs.js          # Dynamic Rules guide, Settings/Ruleset picker, Scoreboard
│       └── sound.js            # Procedural Web Audio API card sound effects
└── tests/
    ├── runner.html             # Zero-dependency browser test runner
    └── engine.test.js          # Unit tests & 80-game multi-ruleset AI simulation
```

---

## License

This project is licensed under the [MIT License](LICENSE).

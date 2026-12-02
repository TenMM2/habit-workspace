<div align="center">

# ✅ Habit Workspace

**An individual project to help people build and sustain habits: a full-stack, multiplatform habit tracker & workspace with a context-aware AI assistant**

*Local-First · Offline-First · Web · PWA · Desktop · Mobile*

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5%20strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind%20CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=black)
![IndexedDB](https://img.shields.io/badge/IndexedDB-local--first-555)
![PHP](https://img.shields.io/badge/PHP-8.4-777BB4?logo=php&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-3.5%20Flash-4285F4?logo=googlegemini&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline-5A0FC8?logo=pwa&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Unit tests](https://img.shields.io/badge/unit%20tests-108%20passing-brightgreen)
![E2E](https://img.shields.io/badge/E2E%20checks-205%20passing-brightgreen)

[Live deployment](#live-deployment-vercel--cloudflare-pages) · [Security](SECURITY.md) · [Multiplatform guide](docs/MULTIPLATAFORMA.md) · [Diagrams](docs/diagramas/)

</div>

---

## Overview

Habit Workspace is a personal project built to help people stay consistent with their habits, with the simplicity of Notion and Google Tasks. Users create as many **pages** as they like — each with a
banner, avatar, title, motivational quote, personal rules and a monthly tracking table — follow their streaks and completion rate on a dashboard and
calendar, and chat with an **AI assistant** that knows their data and can propose new pages.

**One codebase, four delivery channels:**

| | Channel | Status |
|---|---|---|
| 🌐 | Web app (React + TypeScript) | ✅ Verified |
| 📲 | Installable **PWA** that works fully offline | ✅ Verified |
| 🖥️ | **Electron** desktop app for Windows (`.exe`) | ✅ Verified |
| 📱 | Android / iOS via **Capacitor** | 🟡 Project scaffolded and synced; APK not built |

## Architecture

```
┌──────────────────────── React + TypeScript frontend ────────────────────────┐
│  UI → Contexts (Auth · Data · Theme) → `Backend` interface                  │
└───────────────────────────────┬──────────────────────────────┬──────────────┘
     Firebase keys in .env      │        no keys (default)     │  POST /api/gemini.php
        ┌───────────────────────┘               └──────────┐   ▼
 Firebase (Auth + Firestore)                IndexedDB (local-first)   PHP 8.4 proxy ──▶ Gemini 3.5 Flash
                                   PBKDF2 · sessions · seeded demo     (API key lives only here)
                                                                        └─ no key / error → local fallback mode
```

The app talks to a **single `Backend` interface** with two interchangeable implementations — Firebase or local IndexedDB — selected automatically at
startup. Full diagrams (architecture, data model, auth and AI flows) are in [`docs/diagramas/`](docs/diagramas/).

## Key features

- **Flicker-free Dark/Light theming** — CSS-variable design tokens, dark by default, applied by an external pre-paint script (keeps the CSP strict).
- **Dynamic habit pages** — inline-editable banner (gallery, URL or compressed upload), overlapping avatar, title, quote and rules.
- **Monthly tracker with no horizontal scroll** — a CSS grid (`minmax(0, 1fr)`) that fits any viewport, including phones; one-tap check-ins, per-day notes and filters.
- **Smart page templates** — "+" opens a one-click picker with four starting points (*Blank*, *Morning routine & energy*, *Gym & nutrition*, *Deep Work & study*), each pre-filled with banner, emoji, quote, rules and habits. The Free-plan limit and the anti-double-click lock apply to every creation path.
- **Dashboard & calendar** — streak, today's habits, weekly completion rate, a dependency-free **14-day trend chart** (responsive SVG that draws at its container's real width, themed with CSS variables, no horizontal overflow), monthly calendar with per-day detail.
- **Command palette (`Ctrl + K`)** — search pages and habits (accent-insensitive, ranked by relevance) and run quick actions: *New page*, *Toggle theme*, *Open AI assistant*, *Show tutorial* and *Settings*. Modals trap and restore keyboard focus.
- **Onboarding & interactive product tour** — a "First steps" checklist on the dashboard (7 steps that complete themselves when the user performs the real action, persisted in IndexedDB, hideable and resettable) plus a dependency-free spotlight tour (`<OnboardingTour />`) with floating popovers that highlight the real UI element, navigate across screens, adapt to mobile and support keyboard control. Auto-launches once for new accounts.
- **Context-aware AI assistant (Gemini 3.5 Flash)** — receives a compact summary of the last 30 days, answers weekly summaries and "what am I failing?" questions, and proposes new pages. **Hardened against prompt injection**: user data is fenced as *data, not instructions*, model output is schema-validated, and nothing is created without explicit user confirmation.
- **Fast first load** — route and modal code-splitting (`React.lazy` + `Suspense`): the main bundle is **232 kB** (was 1,020 kB); the calendar, habit pages, settings, assistant and tour load on demand and are prefetched when the browser is idle, with a loading state that never flickers. The Firebase SDK is only downloaded when Firebase is configured, and every chunk is precached so the whole app still works offline.
- **Backup & restore (Local-First safety net)** — *Settings → Account → Backup*: export a timestamped `.json` (profile preferences, pages, daily check-ins and notes — strictly scoped to the signed-in user, never email, plan or billing) and import it back. Import is validated strictly (schema, types, limits, 5 MB cap, unknown fields and prototype-pollution keys rejected), merges instead of overwriting and respects the Free-plan page limit.
- **Graceful degradation** — if the API key, PHP, quota or network is unavailable, a deterministic local fallback assistant takes over.
- **Accounts & plans** — profile, avatar, default banner, email/password changes, Free/Pro plans with usage and a sandbox billing preview (try every Pro feature at no cost).
- **Local-First auth** — PBKDF2-SHA256 (150k iterations), per-user salts, 7-day sessions, 5-attempt lockout, per-user data isolation, seeded demo account.
- **Secure Electron shell** — context isolation, sandbox, `contextBridge`, custom `app://` protocol, strict CSP, restricted navigation and permissions.

## Quality

| Level | Tool | Result |
|---|---|---|
| Strict type-check | `tsc --noEmit` | ✅ no errors |
| Production build | `vite build` | ✅ (main bundle 232 kB · 75 kB gzipped; no chunk-size warning) |
| Unit / integration | Vitest + fake-indexeddb | ✅ **108 / 108** |
| E2E — web (Chrome) | Playwright | ✅ **23 / 23** |
| E2E — full QA audit (8 areas: auth, navigation, dashboard, pages, calendar, plans, AI assistant, race conditions) | Playwright | ✅ **64 / 64** |
| E2E — onboarding checklist & interactive product tour | Playwright | ✅ **23 / 23** |
| E2E — page templates, trend chart and command-palette actions | Playwright | ✅ **25 / 25** |
| E2E — sign-in and sign-up screens (minimal card, Google first, one-line notice without Firebase, no technical banners) | Playwright | ✅ **17 / 17** |
| E2E — static-hosting simulation (Vercel-style headers, SPA routing, CSP, offline, clean console) | Playwright | ✅ **13 / 13** |
| E2E — backup & restore, lazy loading and bundle size | Playwright | ✅ **11 / 11** |
| E2E — PWA installability & **offline mode** (including lazy chunks) | Playwright + CDP | ✅ **12 / 12** |
| E2E — Electron (also against the packaged `.exe`) | Playwright `_electron` | ✅ **18 / 18** |

That is **108 unit tests + 205 E2E checks (313 in total)** across Web, PWA and Electron. The QA audit surfaced and fixed real defects, including a double-click race condition that created duplicate pages and could bypass the Free-plan limit. Beyond passing, the tests were verified to *catch regressions*: the brute-force
lockout and the cross-user isolation were deliberately broken, and the corresponding tests failed.

## Getting started

**Requirements:** Node.js 20+ · (optional) PHP 8.x for the Gemini proxy · Google Chrome for the E2E suites.

```bash
git clone https://github.com/TenMM2/habit-workspace.git
cd habit-workspace
npm install
```

### Web app

```bash
npm run dev            # http://localhost:5173
```

Click **"Probar demo interactiva sin cuenta"** or sign in with:

| Email | Password |
|---|---|
| `demo@habit.local` | `123456` |

> Without Firebase keys the app runs on a **local IndexedDB database** and seeds the demo account with an example page and three weeks of history.
> To use Firebase (accounts, Google sign-in, Firestore), follow [docs/FIREBASE.md](docs/FIREBASE.md): `npm run firebase:env -- config.txt` writes the `.env` (git-ignored) from the web-app config and prints the `VITE_FIREBASE_*` variables to paste into Vercel / Cloudflare Pages.

### AI assistant (PHP proxy) — optional

In a second terminal:

```bash
cp api/config.sample.php api/config.php      # add your key from https://aistudio.google.com/apikey
npm run api                                   # http://localhost:8787
```

The `GEMINI_API_KEY` environment variable also works. **Without a key or PHP, the assistant still works in fallback mode.**

### Desktop app (Electron)

```bash
npm run desktop         # builds and launches the app as a native Windows program
npm run desktop:pack    # produces release/HabitWorkspace-win32-x64/HabitWorkspace.exe
```

### PWA (installable, offline)

```bash
npm run build && npm run preview     # http://localhost:4173 → "Install" icon in the address bar
```

### Mobile (Capacitor)

```bash
npm run cap:android     # build + sync + open Android Studio (requires the Android SDK)
```

### Tests

```bash
npm test                  # 108 unit tests
node e2e/run.mjs          # 23 web checks   (with `npm run dev` running)
node e2e/auditoria.mjs    # 64-check QA audit (with `npm run dev` running; ~4 min)
node e2e/onboarding.mjs  # 23 onboarding & guided-tour checks (with `npm run dev` running)
node e2e/login.mjs        # 17 sign-in / sign-up screen checks (with `npm run dev` running)
node e2e/despliegue.mjs    # 13 hosting checks: serves dist/ like Vercel — headers, SPA routing, offline PWA, CSP, zero console errors (run `npm run build` first)
node e2e/ux.mjs           # 25 templates / trend chart / command-palette checks (with `npm run dev` running)
node e2e/copia.mjs        # 11 backup/restore + lazy-loading checks (with `npm run build && npm run preview` running; BASE_URL=http://localhost:4173)
node e2e/pwa.mjs          # 12 PWA checks   (with `npm run preview` running)
node e2e/electron.mjs     # 18 Electron checks
```

## Live deployment (Vercel / Cloudflare Pages)

Habit Workspace is a static, Local-First web app — there is no server to run and nothing to configure. Anyone can open your deployment and try the full app and the installable PWA: the data lives in each visitor's own browser.

### Vercel — 30 seconds

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FTenMM2%2Fhabit-workspace)

1. Click **Deploy** (or *Add New → Project → Import* this repository). Vercel detects Vite by itself.
2. Press **Deploy** again. No environment variables are needed.

From the terminal: `npx vercel --prod`.

### Cloudflare Pages — 30 seconds

1. *Workers & Pages → Create → Pages → Connect to Git* and choose this repository.
2. Build command `npm run build` · output directory `dist` → **Save and Deploy**.

From the terminal: `npm run build && npx wrangler pages deploy dist`. Netlify works the same way (`_redirects` and `_headers` are read there too).

### What the repository already configures

| File | Purpose |
|---|---|
| `vercel.json` | SPA routing (`/* → /index.html`), security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, a strict `Content-Security-Policy`), `/assets/*` cached as immutable and `/sw.js` never cached |
| `public/_redirects` · `public/_headers` | The same routing, headers and caching for Cloudflare Pages / Netlify |
| `dist/precache-manifest.json` (generated) | Lets the service worker precache every lazy chunk, so the whole app works offline after the first visit |

### What visitors get

- **Boots cleanly in Local-First mode** with the demo account (`Probar demo interactiva sin cuenta`): no Firebase keys and no PHP server required, and an empty browser console.
- **The AI assistant uses its deterministic local engine** instead of calling a missing API: on a static host it makes no network request at all, so no errors appear in the UI or the console.
- **HTTPS makes it an installable, offline-capable PWA** automatically.

This is checked locally by `node e2e/despliegue.mjs`, which simulates a static host (it is not a run on Vercel itself): it serves the compiled `dist/` the way Vercel would (same rewrites and headers from `vercel.json`, no PHP, a real hostname) and checks the boot, headers, caching, SPA deep links, the assistant, the service worker offline and the CSP (run `npm run build` first).

### Optional upgrades

| Want | Do |
|---|---|
| Cloud accounts and sync | Set the `VITE_FIREBASE_*` variables (see `.env.example`) in the host's *Environment Variables* and redeploy. The Firebase SDK is only downloaded in that case. |
| Live Gemini answers | Static hosts cannot run PHP. Host `api/gemini.php` elsewhere (any PHP host), add your site to `allowed_origins` in `api/config.php`, and set `VITE_ASSISTANT_URL=https://your-proxy.example/gemini.php`. Without it the local engine keeps answering. |
| Same-origin proxy on your own PHP server | Set `VITE_ASSISTANT=on` (the assistant skips the proxy on remote hosts unless told otherwise). |

> The Content-Security-Policy already allows the Firebase domains used by Auth and Firestore. If you add other third-party services, extend `connect-src` in `vercel.json` and `public/_headers`.

## Project structure

```
src/            React + TypeScript app (backend/, components/, context/, hooks/, lib/, pages/)
api/            PHP proxy to Gemini
electron/       Main process and preload (desktop)
android/        Capacitor project
public/         Web manifest, service worker, icons
tests/  e2e/    Unit tests and browser tests
docs/           Multiplatform guide and architecture diagrams (in Spanish)
scripts/        Icon generation, packaging, Electron launcher, diagram/Word export
```

## Documentation

| Document | Language | Content |
|---|---|---|
| [Multiplatform guide](docs/MULTIPLATAFORMA.md) | Spanish | PWA, Electron and Capacitor step by step |
| [Architecture diagrams](docs/diagramas/) | Spanish | Architecture, data model, authentication and AI flows |
| [Security policy](SECURITY.md) | English | Implemented measures and known limitations |

## Design approach & scope

The project is **Local-First and Offline-First**: data lives on the user's device (IndexedDB), giving data ownership, privacy, zero infrastructure cost
and full offline operation in both the PWA and the Electron app. The **Firebase** and **Capacitor** adapters are implemented as an **extensible
architecture** for a future cloud deployment (cross-device sync, app stores).

Verified scope, stated plainly: the test suites validate the primary local mode (the AI assistant is exercised in its fallback mode; live Gemini calls are checked manually); the cloud adapters (Firebase, Android APK) have **not been validated
against real services** in this release; billing runs as a **sandbox preview** (no payment gateway is connected) and the Free-plan limit is enforced in the UI only; the PHP proxy is designed for
local use. See [SECURITY.md](SECURITY.md).

## Author

[@TenMM2](https://github.com/TenMM2)

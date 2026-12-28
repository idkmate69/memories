# Memories · ذكرياتنا

A private, bilingual (Arabic RTL + English) space for **Hozy** and **Malak**: chat, gifts, surprises, stickers, and memories — as an installable **PWA** on her phone and a **Windows desktop app** (`.exe`) on her PC.

> **Live now:** PWA — **https://idkmate69.github.io/memories/** · Windows installer — **https://github.com/idkmate69/memories/releases/latest** · Source — **https://github.com/idkmate69/memories**
>
> **Current status:** fully working in **local mock mode** (no server or accounts required). Real cloud sync, Web Push and multi-device accounts plug into the same `Backend` interface once Supabase credentials are supplied. See [Going live with Supabase](#going-live-with-supabase).

---

## What's inside

| Area | Details |
| --- | --- |
| **Accounts** | Two accounts only: `hozy_501` (Hozy) and `6oo6il` (Malak). Malak signs in once with a temporary password, then a friendly one-time prompt lets her pick her own password (she can also change it anytime from **Settings → Security**). |
| **Registered devices** | Seeded with the real devices: Hozy's PC (**Memories for Windows**, Windows 10) and Malak's phone (**Redmi Note 14 Pro 5G**, Android). Shown in Notifications → settings → My devices. |
| **Chat (DM)** | Text, photos, videos, files, voice notes, stickers, emoji reactions, quick big-emoji row, sent/read receipts (`مُرسلة` → `مقروءة`), last seen instead of "Active". |
| **Chat appearance (`...`)** | Chat background colour, bubble colour, background photo with blur slider (0–100%), nickname change, theme, language. |
| **"+" sheet** | Files, photos, video, camera, **Sticker Maker**, chat background. |
| **Sticker Maker** | Turn any photo into a pixel-art sticker (dot size, square/circle/heart shape, background removal + tolerance), save to personal library, download PNG, or send straight to chat. |
| **Gifts** | "مني" (created by me) and "من {Nickname}" (received). Types: greeting card, interactive surprise (box opening + confetti), ready page-gift (long letter + photo album), photo/video gift. Both sides can send photos and videos. |
| **GitHub Page gifts** | Every public repo on `idkmate69` with the **`Gift`** topic and GitHub Pages enabled appears automatically in the **Hozy** section for Malak. |
| **Notifications** | OS pop-ups (Windows toast on desktop, Notification API in browser), in-app toast and chime. Per-user toggles: messages, media, gifts, surprises, partner online, sound (all ON by default). |
| **Themes / languages** | Arabic (RTL, default) and English (LTR); light (DM drawing style) and dark theme. |
| **Windows app** | System tray, close-to-tray, single instance, native notifications (hidden window keeps receiving them), "Start with Windows" toggle, external links open in the default browser. |

Calls, message reporting and "Nudge/Share" are intentionally **not** in v1 (per the DM screen drawing). Friends invitations + gifting by user ID are modelled in the data schema but the `friendsGifting` flag is **OFF** (planned ~3 months out). Chat stays between Hozy and Malak only.

---

## Quick start (mock mode)

Requirements: Node.js 24+ and npm.

```bash
npm install
npm run dev        # http://localhost:5173
```

Demo accounts (seeded automatically on first run):

| Account | Username | Password |
| --- | --- | --- |
| Hozy | `hozy_501` | `Hozy@Memories2026` |
| Malak | `6oo6il` | `Malak@2026` (temporary — she picks her own at first sign-in) |

The login screen also has one-click demo buttons. Right after signing in with a temporary password, Malak gets a simple prompt: type the new password twice and save — no need to retype the temporary one. She can postpone it and change it later from **Settings → Security** (now at the top of Settings, with a show/hide eye and the temporary password left optional while it is still active). Once an account picks its own password, its one-click demo button disappears and the real password is required. In mock mode passwords are stored hashed in this browser's `localStorage` only.

### How mock mode behaves

- All data lives in this browser/device: `localStorage` (`memories:db:v1`) + `IndexedDB` (`memories-media`) for large photos/videos/audio.
- If Malak's tab isn't open, sending a message simulates a read receipt after ~0.9s and an auto-reply after ~1.7s (in her chosen language). If she is logged in on another tab of the same browser, real cross-tab sync via `storage` events takes over instead — no fake replies.
- Seed data includes a short chat, sample gifts, stickers and notifications so every screen is populated immediately.
- **Settings → Reset demo data** restores the seed.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (web). |
| `npm run build` | Type-check (`tsc --noEmit`) + production web build into `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm test` | Run the Vitest suite (`src/**/*.test.ts`). |
| `npm run electron:dev` | Run the desktop shell against the Vite dev server. |
| `npm run electron:build` | Build the web app and package the Windows NSIS installer into `release/`. |
| `npm run pages:publish` | Build the web app and force-push `dist/` to the `gh-pages` branch (GitHub Pages). |

---

## Windows desktop app

```bash
npm run electron:build
# → release/Memories-Setup-1.0.0.exe  (NSIS installer, x64)
```

What the Electron shell (`electron/main.cjs` + `electron/preload.cjs`) does:

- Creates a tray icon; **closing the window hides it to the tray** so notifications keep arriving. Quit from the tray menu (or right-click → *Quit Memories*).
- Single-instance lock (launching again focuses the existing window).
- Native Windows notifications through the main process. Clicking one brings the window back and opens chat.
- **Settings → Desktop (Windows)** contains a "Start Memories automatically with Windows" switch (`app.setLoginItemSettings`, launches hidden with `--hidden`).
- The renderer runs context-isolated with no Node access; only a tiny `window.memoriesDesktop` bridge is exposed (notify, auto-launch, open external link, app version).
- The app icon is `build/icon.ico`; tray icon is `electron/assets/tray.ico`.
- Regenerate icons after editing `public/icons/icon.svg` / `maskable.svg` (rendered from headless Edge into PNGs) and `node scripts/make-ico.mjs` for `build/icon.ico`.

The installer is **not code-signed** (no certificate configured), so Windows SmartScreen may show "Windows protected your PC" on first run → *More info → Run anyway*. The built installer is published on GitHub Releases under tag `v1.0.0`; after a rebuild, attach the new `release/Memories-Setup-<version>.exe` with `gh release create` (or upload it to the existing release with `gh release upload`).

In mock mode the desktop app stores its data under its own Electron user-data folder, separate from the browser PWA. Real multi-device sync arrives with Supabase.

---

## PWA on her phone

1. The app is hosted on **GitHub Pages** at **https://idkmate69.github.io/memories/**, served from the **`gh-pages`** branch (root `/`). `npm run pages:publish` rebuilds `dist/` and force-pushes it to `gh-pages` with a `.nojekyll` file. Pages is configured with "Deploy from a branch" → `gh-pages` → `/ (root)`.
2. On the phone, open the HTTPS URL in Chrome → menu → **Add to Home screen / Install app**. The manifest (`public/manifest.webmanifest`) is standalone, portrait, with 192/512/maskable icons and shortcuts to Messages and Gifts.
3. `public/sw.js` caches the app shell and hashed assets for offline/open-again use and already contains `push` / `notificationclick` handlers for when Web Push is connected.

The manifest and service worker use relative paths (`./`), so they work from the GitHub Pages project sub-path (`/memories/`) without configuration.

> Push notifications while the PWA is closed on the phone require Web Push (VAPID keys + a server/Edge Function) and therefore Supabase/cloud mode. Until then: notifications arrive while the app is open, and the Windows desktop app receives them even when hidden in the tray.

---

## GitHub Pages gifts (for Malak)

As described in `AGENTS.md`:

- Any **public**, non-fork, non-archived repository under **`idkmate69`** with the topic **`Gift`** (case-insensitive) **and** GitHub Pages enabled is automatically listed as a gift from Hozy in Malak's app (`src/lib/github.ts` → `filterGiftRepos`, fetched from the public GitHub API, no token needed at runtime).
- The gift opens inside the app via an iframe, with an "open in browser" fallback (`src/screens/GiftViewScreen.tsx`).
- The `idkmate69` token is **never** part of this repository, the bundle, or any commit. If an automation step needs it, it is supplied locally outside git.

---

## Going live with Supabase

The app talks to data only through the `Backend` interface (`src/backend/mock.ts`). The factory in `src/backend/index.ts` currently always returns the mock backend and reports `cloud` mode when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are present. To finish cloud mode we need:

1. **Supabase project URL + anon (publishable) key** — copied into `.env` (never committed; template in `.env.example`).
2. Two auth users (or permission to create them via the admin API): `hozy_501` and `6oo6il`, with first-login temporary passwords (Malak picks her own right after her first sign-in).
3. Recommended Supabase setup the cloud adapter will use:
   - Tables: `profiles`, `messages`, `gifts`, `stickers`, `notifications`, `devices`, `user_settings`, `github_reads` — all protected by Row Level Security so each user only reads their own notifications/settings and the single DM chat between the two accounts.
   - Realtime enabled on `messages`, `gifts`, `notifications`, `profiles`, `user_settings`.
   - Storage bucket `memories-media` for photos, videos, voice notes and files.
   - A small Edge Function + VAPID keys for Web Push to registered devices.

What we still need from you when you're ready: the Supabase URL + anon key, the two account emails/passwords (or a service-role key used once locally to create them — never committed), and real Discord usernames / avatars if you want them shown. Everything else already works locally.

---

## Project structure

```
Memories/
├─ electron/               Electron main + preload + tray/icon assets
├─ electron-builder.yml    Windows NSIS packaging config
├─ public/                 manifest.webmanifest, sw.js, icons
├─ scripts/make-ico.mjs    Builds build/icon.ico from the 256px PNG
├─ scripts/publish-pages.mjs  Builds dist/ and pushes it to the gh-pages branch
├─ src/
│  ├─ backend/             types.ts, seed.ts, mock.ts (Backend impl), index.ts (factory)
│  ├─ components/          Sheet, ConfirmDialog, Avatar, PresenceDot, ScreenHeader, GithubMark, ChangePasswordPrompt
│  ├─ i18n/                ar + en dictionaries, I18nProvider, useI18n
│  ├─ lib/                 mediaStore (IndexedDB), notificationsText, sound, templates,
│  │                       github, pixelate (sticker maker), format, utils, useMediaUrl
│  ├─ screens/             Login, Home, Chat, Gifts, GiftComposer, GiftView, Stickers,
│  │                       Notifications, Settings
│  ├─ store/AppContext.tsx App state/actions, notification delivery, theme/lang sync
│  ├─ App.tsx, main.tsx, index.css
│  └─ types/desktop.d.ts   Typing for the Electron preload bridge
├─ AGENTS.md               Project rules (accounts, GitHub gifts, UI decisions)
└─ build/icon.ico          App icon used by electron-builder
```

### Data & privacy notes

- Mock mode: nothing leaves the device. Passwords are stored as salted hashes in the local demo database.
- `.env`, `secrets/`, `node_modules/`, `dist/`, `release/` are gitignored. `secrets/credentials.txt` is a local-only scratch file for the Supabase keys once provided.
- Content rules: creative/NSFW chat is allowed within the couple's private fiction context; nothing illegal is generated.

---

Made with 💙 for Hozy & Malak.

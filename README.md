# Memories · ذكرياتنا

A private, bilingual (Arabic RTL + English) space for **Hozy** and **Malak**: chat, gifts, surprises, stickers, and memories — as an installable **PWA** on her phone and a **Windows desktop app** (`.exe`) on her PC.

> **Live now:** PWA — **https://idkmate69.github.io/memories/** · Windows installer — **https://github.com/idkmate69/memories/releases/latest** · Source — **https://github.com/idkmate69/memories**
>
> **Current status:** **live in cloud mode** — the PWA (and the v1.2 installer) is connected to Supabase (project `fnsiocjksqxwwlhobvyj`, region `eu-west-1`): real accounts, shared messages/gifts, Realtime sync and private media Storage. Without `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` the app still builds and runs in **local mock mode** (data stays on each device). See [Going live with Supabase](#going-live-with-supabase).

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
| **Stickers 2.0 — three lists** | **استوديو الملصقات (Sticker Studio)**: your creations — photos (pixel-art tools), GIFs (kept as-is, animated, ≤10 MB) and videos (trim-only timeline, max 5 s) → «حفظ» (private) or «حفظ ونشر» (published). **الملصقات المحفوظة (Saved)**: private copies — saved from Community, edited copies, and direct PNG/WebP/JPG/GIF uploads («+ إضافة», no video). **ملصقات المجتمع (Community)**: every published sticker from both members, newest first. Tap, long-press or right-click a tile for its action sheet (save / edit / download / send to chat / report). |
| **Image editor** | Meme captions (top/bottom, bold white with black outline), free text layers (drag, scale, colour, size, stroke), emoji layers (drag, scale, rotate), image overlays (device or Saved stickers), outer masks (square, circle, heart, star, hexagon), overlay shapes, filters (brightness/contrast/saturation/grayscale), zoom/pan crop + 90° rotation, freehand drawing with undo/clear, background removal → **512×512 PNG**. «حفظ» → Saved only; «حفظ ونشر» → Saved + a new published Studio sticker. Editing always creates a private copy — the original never changes. |
| **Video & GIF editor** | Every image-editor tool applied to every frame (GIF/video) plus a two-handle trim timeline (≤5 s) → exports a **silent 512×512 WebM loop** (a GIF edit becomes a video sticker, the original GIF stays untouched). Video/GIF stickers render as `<img>` (GIF) or muted looping inline `<video>` everywhere, including chat. |
| **Sticker reporting** | «إبلاغ» on other people's stickers (from Community or from saved copies linked to a source sticker): sexual/explicit, bullying, hate, violence, spam, or other + optional details. The sticker stays visible to the reporter for a random 3–5 minutes, then hides for that reporter only (Community + copies sourced from it). One open report per sticker per user; a dismissed report makes it visible again. |
| **Admin — Control Panel (Hozy only)** | Hidden from Malak: sidebar item on desktop + a prominent card at the top of Settings. Live reports list (reporter, reason, details, time, preview, owner, status, open-count badge). Actions: **dismiss** or **remove the sticker from Community for everyone** (unpublishes it and resolves its open reports). Only the «الملصقات» tab works now; Messages, Gifts and Accounts (and extra sections) show «قريباً». Admin rights come from `profiles.is_admin` and cannot be self-assigned; all report/admin writes go through security-definer RPCs. |
| **Gifts** | "مني" (created by me) and "من {Nickname}" (received). Types: greeting card, interactive surprise (box opening + confetti), ready page-gift (long letter + photo album), photo/video gift. Both sides can send photos and videos. |
| **GitHub Page gifts** | Every public repo on `idkmate69` with the **`Gift`** topic and GitHub Pages enabled appears automatically in the **Hozy** section for Malak. |
| **Notifications** | OS pop-ups (Windows toast on desktop, Notification API in browser), in-app toast and chime. Per-user toggles: messages, media, gifts, surprises, partner online, sound (all ON by default). |
| **Themes / languages** | Arabic (RTL, default) and English (LTR); light (DM drawing style) and dark theme. |
| **Windows app** | System tray, close-to-tray, single instance, native notifications (hidden window keeps receiving them), "Start with Windows" toggle, external links open in the default browser. |

Calls, message reporting and "Nudge/Share" are intentionally **not** in v1 (per the DM screen drawing) — only sticker reporting is available so far. Friends invitations + gifting by user ID are modelled in the data schema but the `friendsGifting` flag is **OFF** (planned ~3 months out). Chat stays between Hozy and Malak only.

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
# → release/Memories-Setup-<version>.exe  (NSIS installer, x64; built with .env → cloud mode)
```

What the Electron shell (`electron/main.cjs` + `electron/preload.cjs`) does:

- Creates a tray icon; **closing the window hides it to the tray** so notifications keep arriving. Quit from the tray menu (or right-click → *Quit Memories*).
- Single-instance lock (launching again focuses the existing window).
- Native Windows notifications through the main process. Clicking one brings the window back and opens chat.
- **Settings → Desktop (Windows)** contains a "Start Memories automatically with Windows" switch (`app.setLoginItemSettings`, launches hidden with `--hidden`).
- The renderer runs context-isolated with no Node access; only a tiny `window.memoriesDesktop` bridge is exposed (notify, auto-launch, open external link, app version).
- The app icon is `build/icon.ico`; tray icon is `electron/assets/tray.ico`.
- Regenerate icons after editing `public/icons/icon.svg` / `maskable.svg` (rendered from headless Edge into PNGs) and `node scripts/make-ico.mjs` for `build/icon.ico`.

The installer is **not code-signed** (no certificate configured), so Windows SmartScreen may show "Windows protected your PC" on first run → *More info → Run anyway*. The built installer is published on GitHub Releases under tag `v1.2.0`; after a rebuild, attach the new `release/Memories-Setup-<version>.exe` with `gh release create` (or upload it to the existing release with `gh release upload`).

The desktop app stores its data under its own Electron user-data folder. Built with `.env` present (the published installer), it runs in **cloud mode**: it signs in to Supabase and syncs with the phone in real time. Built without `VITE_` keys it falls back to local mock mode.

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

The app talks to data only through the `Backend` interface (`src/backend/mock.ts`). The factory in `src/backend/index.ts` returns:

- **`CloudBackend`** (`src/backend/cloud.ts`) when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set: Supabase Auth, Postgres with Row Level Security, Realtime `postgres_changes`, and the private `memories-media` Storage bucket.
- **`MockBackend`** otherwise (local demo mode, per device).

### One-time setup (≈5 minutes)

1. Create a Supabase project (region close to you) and wait for the database to finish provisioning.
2. Open **SQL Editor** → paste the whole of [`supabase/schema.sql`](supabase/schema.sql) → **Run**. It is idempotent and creates: tables (`profiles` incl. `is_admin`, `user_settings`, `messages`, `gifts`, `stickers` incl. `kind`/`mime`/`duration`/`is_public`/`published_at`, `saved_stickers`, `reports`, `notifications`, `devices`, `github_state`), RLS policies, the `toggle_reaction` / `mark_password_changed` / `notify_partner_online` RPCs, the sticker-moderation RPCs (`is_admin`, `create_sticker_report`, `admin_dismiss_report`, `admin_remove_reported_sticker`), Realtime publication and the private `memories-media` bucket with its storage policies. The Stickers 2.0 block was applied to the live project by re-running `supabase/schema.sql`.
3. In **Project Settings → API Keys**, copy the Project URL and the **anon / publishable** key into `.env` (template: `.env.example`). Also put the **service_role / secret** key there for the next step only.
4. Run `node scripts/supabase-setup.mjs` once. It creates the two auth users, their profiles and default settings:
   - `hozy_501` → `hozy_501@memories.local` (default password `Hozy@Memories2026`, override with `HOZY_PASSWORD`)
   - `6oo6il` → `6oo6il@memories.local` (default temporary password `Malak@2026`, override with `MALAK_PASSWORD`; she is forced to pick her own on first login)
5. Remove `SUPABASE_SERVICE_ROLE_KEY` from `.env` (only the setup script uses it).
6. Build with the two `VITE_` values present: `npm run build` (PWA), `npm run pages:publish` (GitHub Pages) and `npm run electron:build` (Windows installer).
7. In **Authentication → Sign In / Providers**, turn off new user sign-ups: the only two members are the accounts created by the setup script.

### How cloud mode works

- **Sign-in:** the username is mapped to `<username>@memories.local`; the app never asks for an e-mail. Passwords are handled by Supabase Auth; the temporary-password first-login prompt uses `profiles.must_change_password` and the `mark_password_changed()` RPC.
- **Security:** every table has RLS enabled. Members only see the single DM, their own notifications/devices/saved stickers and their own reports; `stickers` are readable by their owner or, when `is_public = true`, by any member (Community); the admin (`profiles.is_admin`, set only by SQL — never self-assigned) sees every report. `reports` is select-only for members and has no insert/update/delete policy — every sticker report, dismissal and removal goes through security-definer RPCs (`create_sticker_report` enforces membership, non-own public targets, valid reasons, one open report per user and a random 3–5 minute `hide_at`; `admin_*` RPCs raise `FORBIDDEN` for non-admins). Gift and surprise notifications can only be created by their sender; anonymous requests get nothing. Reactions are toggled through a row-locked `toggle_reaction()` RPC, and the "your partner is online" notification is created by the `notify_partner_online()` definer RPC (recipient = caller, actor = the other member), so direct notification inserts still require `actor_id = auth.uid()`. The publishable key is safe to ship; the service role key and the Management PAT must never be committed or shipped — locally they live only in gitignored `secrets/`.
- **Realtime:** message sends, read receipts, reactions, gifts, notifications, presence heartbeats and profile/settings edits are pushed to the other device via `postgres_changes`; a debounced snapshot reload keeps the existing synchronous `getDb()` UI working unchanged.
- **Presence / last seen:** `profiles.last_seen_at` is refreshed every 5 s while signed in; "last seen" shows the latest heartbeat.
- **Media:** photos, videos, voice notes, files, stickers and the chat background are uploaded to the private `memories-media` bucket (`sb:<uid>/<key>` refs) and resolved on demand to 1-hour signed URLs; this device's own uploads are also cached in IndexedDB for instant display.
- **Mock-only controls in cloud mode:** the quick demo-login buttons and "Reset demo data" are hidden; signing out is the only way to end a cloud session.

### Still pending

- **Web Push while the app is closed** (phone PWA): needs VAPID keys + a small Edge Function that sends pushes when a notification row is inserted for a device with `push = true`. Until then notifications arrive while the app is open (Realtime), plus Windows toasts from the desktop app.
- **Keep `gh-pages` in sync** whenever the app changes: `npm run pages:publish` rebuilds with the `.env` present on the machine and force-pushes `gh-pages`.

---

## Project structure

```
Memories/
├─ electron/               Electron main + preload + tray/icon assets
├─ electron-builder.yml    Windows NSIS packaging config
├─ public/                 manifest.webmanifest, sw.js, icons
├─ supabase/schema.sql     Cloud schema: tables, RLS, RPCs, Realtime, private Storage bucket
├─ scripts/make-ico.mjs    Builds build/icon.ico from the 256px PNG
├─ scripts/publish-pages.mjs  Builds dist/ and pushes it to the gh-pages branch
├─ scripts/supabase-setup.mjs One-time: creates the two auth users, profiles and settings
├─ src/
│  ├─ backend/             types.ts, seed.ts, mock.ts + cloud.ts (Backend impls),
│  │                       supabaseClient.ts, index.ts (factory / mode switch)
│  ├─ components/          Sheet, ConfirmDialog, Avatar, PresenceDot, ScreenHeader, GithubMark, ChangePasswordPrompt,
│  │                       StickerMedia, ReportDialog, ImageEditor, VideoEditor, editor/* (EditorPanel, EditorStage,
│  │                       TrimTimeline, useLayerAssets), Portal
│  ├─ i18n/                ar + en dictionaries, I18nProvider, useI18n
│  ├─ lib/                 mediaStore (IndexedDB), notificationsText, sound, templates,
│  │                       github, pixelate (sticker maker), stickers (visibility/report rules),
│  │                       download, editor/* (model, compositor/render, frame sources + WebM recorder),
│  │                       format, utils, useMediaUrl
│  ├─ screens/             Login, Home, Chat, Gifts, GiftComposer, GiftView, Stickers,
│  │                       Notifications, Settings, Dashboard (admin Control Panel)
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

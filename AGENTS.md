# Memories — Project Rules

- App name: **Memories** (tagline: ذكرياتنا / Our Memories).
- Two real accounts: Hozy (`hozy_501`, nickname `Hozy`) and Malak (nickname configurable). Chat is strictly between them.
- Friend invitations: schema supports invite codes and gifting to any user by ID, but the feature flag `friendsGifting` is **OFF** for now (planned later, ~3 months).
- **GitHub gift sites:** every public repository under the second account `idkmate69` that has the GitHub topic **`Gift`** and GitHub Pages enabled is a gift dedicated to Malak. It must appear automatically inside the **Hozy** section of her app. The app detects them by topic via the public GitHub API — no manual list required (manual links are a fallback only). Site code lives in that second account, never in this repo.
- The second account's token is fixed and must NEVER be committed, bundled, printed, or stored in any repo file. Keep it in a local secret file outside git only.
- Sticker/emoji maker (from photos) is a **feature under chat tools (the + menu)**, not a gift type.
- Gifts support photos **and videos** from both sides, plus cards, interactive surprises, ready page-gifts, and GitHub Pages gifts.
- UI is bilingual Arabic (RTL, default) + English (LTR). Light theme follows the DM drawing (white / sky-cyan bubbles), plus a dark theme.
- DMs follow the drawing: no report button, no Share/Nudge; "..." opens chat appearance settings; last seen instead of Active; sent/read under own messages ("مُرسلة" until read, then "مقروءة"); big emoji shortcuts; "+" sheet holds files, photos, video, camera, sticker maker and chat background; mic for voice notes. Calls are postponed (not in v1).
- Notifications are per-user toggles (message, media, gift, surprise, partner online) and are delivered to every registered device (desktop pop-ups + web push); missed ones are summarized on next launch.
- Node workflow: `npm run dev` (web preview), `npm run build`, `npm test`, `npm run electron:build` (Windows exe). Never commit `.env`, secrets, `node_modules`, `dist`, `release`.

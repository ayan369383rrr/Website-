# Beast Code — gift-card offers site with a real backend (Vercel)

Public gift-card page (Google Play, Amazon, Xbox, Apple, PayPal) with a
working backend: offers are stored server-side, clicks are recorded before
the visitor is sent to the advertiser, and the owner can manage offers and
see a dashboard — no file re-uploads. Tapping an offer redirects to the
owner's own tracking link, where the visitor signs up / logs in.

## Live

- Vercel project: `topoffers` (team `ayan`, Hobby)
- Production URL: https://topoffers-green.vercel.app/ (also https://topoffers-ayan-e371.vercel.app/)
- GitHub mirror: branch `vercel-deploy` in `ayan369383rrr/Website-`
  (the `main` branch keeps the original static GitHub Pages site live at
  https://ayan369383rrr.github.io/Website-/)

## Sign-up gate — visitors sign up first (real Firebase Auth)

- On first visit, the public page shows a **Sign Up screen, not the offers**.
  Two real options: **Continue with Gmail / Google** (Google Sign-In popup)
  and **Continue with Mobile Number** (SMS OTP code, invisible reCAPTCHA).
  Only after Firebase Auth verifies the account can the visitor see and tap
  the gift-card offers. Signed-in visitors stay signed in (Firebase Auth
  persistence + a local session record); the header shows who is signed in
  and a Sign out button.
- This is real verification, not a form that just saves an email/number:
  Google verifies the Gmail account, and Firebase sends a real SMS code to
  the mobile number. No password or OTP code is ever stored on this site.
  Signed-up visitors are recorded in the backend (`POST /api/auth`,
  stored in the Blob state as `users`: Firebase uid, method, email/phone,
  name, created time) and listed in **Admin → Dashboard → Signed-up users**.
  The public `/api/state` endpoint only exposes `usersCount`, never the
  list of emails/phone numbers.
- **Firebase is NOT connected yet.** The only env var in Vercel today is
  `BLOB_READ_WRITE_TOKEN`. Until the owner adds Firebase, the gate shows
  “Sign-up isn’t connected yet” and the Google / OTP buttons are disabled —
  nobody can get past the gate, and nothing is faked. To connect it:
  1. Create a Firebase project at https://console.firebase.google.com/
     (free Spark plan is enough to start; Phone Auth SMS has a free quota,
     then it is pay-as-you-go on Blaze).
  2. In the Firebase console, **Authentication → Sign-in method**: enable
     **Google** and enable **Phone**.
  3. In **Authentication → Settings → Authorized domains**, add
     `topoffers-green.vercel.app` (and `topoffers-ayan-e371.vercel.app`).
  4. In **Project settings → Your apps → Web app**, copy the Firebase web
     config values.
  5. In Vercel (**topoffers → Settings → Environment Variables**, Production):
     add `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`,
     `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`,
     `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID` with those values,
     then redeploy. The site reads them through `GET /api/config` — the
     values are never hardcoded in the code or in GitHub.
  6. For Phone OTP, Firebase also needs the reCAPTCHA setup it does
     automatically; test with a real number. (In-app browsers such as
     WhatsApp’s can block Google popups — the site falls back to a Google
     redirect in that case; opening the site in Chrome/Safari works best.)
- Server-side note: `POST /api/auth` records the identity the Firebase
  client SDK verified. The ID token itself is not verified server-side
  (that would need a Firebase Admin service account, which is not
  configured), so treat the stored user record as client-verified by
  Firebase Auth.

## How it works

- Frontend: two separate pages, no admin on the public page:
  - `public/index.html` — public Beast Code gift-card page only (hero
    with real brand logos, offers, value picker, how-it-works, FAQ,
    disclosure). No admin buttons, links or sections anywhere on it.
  - `public/admin.html` — separate, distinct admin panel (light,
    clean control-panel style, "Beast Code — Admin"), reachable at
    `/admin.html` (and `/admin`, rewritten to it). Not linked from the
    public site — bookmark the URL. It has Manage offers, ad slots,
    site settings and Dashboard, using the same API and Blob store.
    Edit flow: tap Edit in "All offers" → the form is highlighted,
    scrolled to and focused, its title changes to "Edit offer: …",
    then Save shows a clear success toast and the table updates to
    "link ✓".
  - Logo: original Beast Code mark in `public/images/logo.svg` (indigo
    gift/code mark, drawn in SVG) — no MrBeast logo/likeness.
  - Real brand images: every offer shows its real brand logo, saved
    locally in `public/images/` so they load from the site:
    Google Play (Simple Icons, green), Amazon (Wikimedia Commons
    official Amazon logo), Xbox (Wikimedia Commons official Xbox
    logo), Apple (Simple Icons, black), PayPal (Simple Icons, blue),
    plus Apple Pay (Simple Icons) on the Apple card / hero. Logos are
    shown to identify each gift card; no brand endorses the site.
  - UI/UX (bright store redesign, Dec 2026): light background, white
    cards, large tap targets, real logo tiles on every card, brand
    gradient gift-card visual, value picker, search / brand chips /
    sort. No dark aurora theme, no overlapping badges — the admin
    backend status is its own line. Mobile-first, reduced-motion
    respected.
  - Empty links: a Claim button for an offer with no link yet stays
    tappable, shows an amber "Link not set yet" note on the card, and
    tapping it shows a clear toast — it never fails silently.
- API (Vercel Serverless Functions, Node.js, no framework):
  - `GET /api/state` — whole site state (users are stripped; only `usersCount`).
  - `GET /api/config` — whether Firebase Auth is connected (public config only).
  - `POST /api/auth` — record a Firebase-verified signed-up visitor.
  - `POST /api/click` — records a click, returns the stored tracking link.
    The frontend only opens the link after this call succeeds.
  - `POST /api/admin` — create/update/delete/pause offers, manage Adsterra
    ad slots, record conversions, save settings, load starter offers,
    reset click stats, list/delete signed-up users (`getUsers`, `deleteUser`).

## Persistence — Vercel Blob

- Store: `topoffers-data` (`store_B8vr4ahGCKRl9pfq`, region `iad1`,
  public access), connected to the `topoffers` project.
- The store connection injects `BLOB_READ_WRITE_TOKEN` into the project
  (production + preview + development).
- All state lives in versioned JSON documents in that store,
  `topoffers-data-<milliseconds>.json`. `api/_lib.js` reads the newest
  version by `uploadedAt` (via `list`) and writes a new version on every
  save, pruning older ones (keeps the newest two). Versioned pathnames
  are deliberate: overwriting one fixed pathname worked, but reads kept
  returning the older cached copy of that URL, so a recorded click never
  showed up in a later state read.
- If the token is ever missing, the API falls back to in-memory state and
  the page shows “Backend: NOT saving” — data would not survive a
  redeploy in that case. With the token present, `persisted: true`.
- Known limitation: reads-modify-write are not atomic, so two simultaneous
  admin writes could overwrite each other. Fine for a single owner; a
  Postgres/KV store would be the upgrade path if traffic grows.

## Local test

```bash
npm install
npx vercel dev   # needs BLOB_READ_WRITE_TOKEN in .env.local for persistence
```

## Deploy

Inline-file deployment via the Vercel MCP `create_deployment` tool
(`create_project` first, framework `null`, SSO protection off so the
public URL needs no login). No build step: `package.json` only declares
the `@vercel/blob` dependency, installed by Vercel for the functions.

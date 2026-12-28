# OnebodyMusic frontend

Mobile-first React PWA for the existing OnebodyMusic NestJS/Sequelize backend.
The project directory is `onebodymusic-frontend`; the user-facing product name is
OnebodyMusic.

## Start locally

Use Node.js 22.12+ (Node 24 recommended) and npm. In separate terminals:

```sh
# Repository root: start the existing backend first.
cd onebodymusic-backend
npm ci
# Configure .env as described in the backend README; never commit credentials.
npm run db:migrate
npm run start:dev
```

```sh
# Repository root: start the frontend.
cd onebodymusic-frontend
npm ci
cp .env.example .env
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` to `http://localhost:3000`.
Swagger remains at http://localhost:3000/api/docs. There are no seeded or demo
frontend credentials. Use an ACTIVE backend account. Public registration creates
a PENDING member; an administrator must approve the account before it can sign in.
Use the backend's environment-based seed instructions to create the initial admin.

Production builds:

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

Deploy `dist/` to an HTTPS static host. Configure a history fallback to `index.html`
for frontend routes. Forward `/api` to NestJS **before** the SPA fallback, or set
`VITE_API_BASE_URL=https://your-api.example.org/api/v1` before building. For a separate
API origin, set the backend `CORS_ALLOWED_ORIGINS` to the exact frontend origin.
Vite's development/preview proxy is not a production reverse proxy.

`VITE_*` settings are public build-time values; **never** put JWT secrets,
Cloudinary credentials or database URLs in frontend environment files. Optional
`VITE_AUDIO_MAX_BYTES` and `VITE_IMAGE_MAX_BYTES` should match backend upload limits.
The backend is authoritative for file content validation, access control and limits.

## Structure

```text
public/                    App icons and favicon
src/
  app/                     Router, role-protected routes, responsive shell
  components/              Shared states, headings, covers, pagination,
                           paginated remote selectors, PWA prompt, error boundary
  features/
    auth/                  In-memory access JWT, HttpOnly session restoration, login, registration
    dashboard/             Recent songs and upcoming rehearsals
    library/               Songs, artists, albums, details, lyrics, audio playback
    playlists/             Personal/rehearsal sets, metadata, ordered song controls
    rehearsals/            Church-scoped schedules and ordered setlists
    profile/               Own-name updates and account access
    admin/                 Member approval/status/roles, artist/album/audio creation
  lib/                     Axios, typed API models, TanStack Query, API unit tests
  main.tsx                 Application providers and entry point
  styles.css               Tailwind import, mobile-first tokens and component styles
  vite-env.d.ts            Vite/PWA types
  ...
tests/browser.cjs          Real-backend desktop/mobile/PWA workflow tests
vite.config.ts             React, Tailwind, PWA, development proxy
tsconfig.json              Strict TypeScript and unused-code checks
.env.example               Public configuration only
```

## Screens and routes

| Screen | Route | Access |
| --- | --- | --- |
| Login / registration | `/login`, `/register` | Public |
| Dashboard | `/` | Active accounts |
| Songs / details | `/songs`, `/songs/:id` | Active accounts |
| Artists / details | `/artists`, `/artists/:id` | Active accounts |
| Albums / details | `/albums`, `/albums/:id` | Active accounts |
| Playlists / details | `/playlists`, `/playlists/:id` | Backend enforces ownership/publication |
| Rehearsals / setlist | `/rehearsals`, `/rehearsals/:id` | Published for church members; drafts for that church's admins and super admins |
| Profile | `/profile` | Active accounts |
| Admin dashboard | `/admin` | ADMIN |
| Admin music upload | `/admin/upload` | ADMIN |

Desktop uses a sidebar; mobile uses a fixed five-item bottom navigation. Artists
and albums are also reachable through the library tabs. Admin tools are available
from Profile on mobile. Layouts respect safe areas, reflow without horizontal
scrolling, and use 44px controls where practical. The interface includes visible
focus rings, associated input labels, native form validation, keyboard-accessible
ordering buttons, reduced-motion styling, and light/dark themes. Theme preference
is the only persistent app preference. No external fonts or stock images are
required; artwork loads lazily when supplied by the backend.

## Authentication and data

- Axios attaches a short-lived access JWT held only in memory. The backend keeps a
  rotating refresh token in an HttpOnly cookie. Refreshing/reopening the app restores
  the signed-in user while the 14-day session remains valid; no token or user data is
  saved in localStorage, sessionStorage, IndexedDB, or a service-worker cache.
- Access tokens renew before expiry and a protected API 401 can renew/retry once.
  Current roles/status are checked on focus and every 30 seconds. Logout immediately
  clears local identity, queries, audio and lock-screen metadata, then revokes the
  server session and clears its cookie. Other tabs receive the logout signal.
  A non-secret logout-pending flag is the only additional localStorage value; if
  server logout fails, it prevents automatic restoration until revocation succeeds.
- Session requests use credentials and a custom CSRF header. Web Locks serialize
  refresh-cookie rotation across supported same-origin browser tabs, and a shared
  in-flight request prevents duplicate renewal within a page. A replayed old refresh
  token revokes that session family; simultaneous refreshes from older browsers
  without Web Locks may require signing in again.
- Lists use server pagination. Song/artist/album search is debounced; selector and
  playlist-picker searches are submitted explicitly. Query requests support abort
  signals, use a 60-second stale time, and do not automatically retry failures.
- Registration never sends role/status. Members can create PERSONAL playlists;
  church admins create and publish REHEARSAL sets for their managed churches,
  while super admins can manage all churches. Rehearsal set songs are church-scoped.
  Reordering sends the complete
  permutation to the backend's transactional endpoint. Deleting a playlist keeps
  library songs. Backend reference conflicts are surfaced in the interface.
- Admins can approve, suspend, reactivate and change other accounts' roles. Own
  access fields are not editable; backend last-active-admin protection remains.
- Scheduling accepts local device time and converts it to UTC ISO 8601 before
  submission. Display uses the viewer's device timezone. Publishing the associated
  REHEARSAL playlist controls member visibility.

## Upload and playback

The admin upload screen can create an artist/album, search existing selections,
upload MP3/M4A audio and optional JPEG/PNG/WebP song artwork, and create a song with
category/lyrics. File sizes/extensions are checked client-side for feedback; the
server checks MIME/signatures and stores authenticated audio. Uploads show progress.
If song creation fails, the frontend requests deletion of newly uploaded assets;
if that cleanup fails or a tab closes, the backend's tracked reservations and
reconciliation remain responsible for eventual cleanup. Keep the backend worker
running. Do not navigate away during an upload.

Song details request `/songs/:id/stream?redirect=false` only after **Load audio** is
pressed. The browser receives a short-lived application ticket URL, never a permanent
Cloudinary audio URL. The native audio player uses `preload="none"` and provider-backed
range streaming; it does not fetch full files into React memory. After expiry, use
**Refresh playback access** and seek back to the desired position. Existing legacy
songs without tracked media display an unavailable message. Lyrics are rendered as
plain text, including line breaks, never interpreted as HTML.

## PWA and bandwidth

`vite-plugin-pwa` generates the manifest, 192/512px icons and static-shell precache.
Install through your browser's install action (Android/desktop), or Share → Add to
Home Screen on iOS. HTTPS or localhost is required. Test the service worker with the
production build/preview; it is not enabled in the Vite dev server.

Only versioned build assets and the app shell are precached. API routes are excluded
from navigation fallback, with **no runtime API/audio caching**. No offline music
files, account data, uploads or playback tickets are stored. The offline shell can
open, but sign-in, library access and music require a network connection. Lazy route
chunks, local system fonts, paginated lists, lazy artwork and on-demand playback
reduce network work. An available-update prompt allows deferral; applying an update
reloads; the session is restored when online. Finish uploads before applying an update.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm audit --omit=dev
```

Optional Chromium workflow test:

```sh
# Backend dependencies and compiled output must already exist.
npm --prefix ../onebodymusic-backend run build
# Install browser tooling separately; it is not shipped to app users.
npm install --no-save --package-lock=false playwright
npx playwright install chromium
# Set TEST_DATABASE_URL to a dedicated PostgreSQL test database.
DATABASE_URL="$TEST_DATABASE_URL" npm --prefix ../onebodymusic-backend run db:migrate
npm run test:browser
```

Never use production for this test: it creates and deletes scoped fixtures. The test
starts isolated backend/production-preview servers on available localhost ports,
uses temporary admin/member credentials, and cleans up. `BROWSER_EXECUTABLE_PATH`
can select an existing Chromium executable. All browser screenshots are written to
`/tmp` and are not committed.

Executed during implementation: strict type checking, production/PWA build and
three API unit tests passed. The real NestJS/PostgreSQL Chromium workflow verified
registration/approval, login/logout, required screens, member admin-route blocking,
profile updates, playlist creation/song addition/reordering, responsive navigation at 320/390/768/1440px,
dark theme, static-only service-worker caching and offline-shell loading. The upload
compensation check uses explicitly controlled media responses; **real Cloudinary
uploads/playback were not exercised** without provider credentials. The frontend
production dependency audit reported zero advisories at implementation time.

Frontend MVP scope does not include offline downloads, notifications, attendance,
password recovery or full artist/album/song editing/deletion UIs.
Those backend endpoints remain available through Swagger. The included admin flow
covers creation/upload, account management, playlist management and scheduling.

### Upload waits at 100% or fails with 502/504

Browser transfer progress only measures sending bytes to NestJS. The screen now
shows separate Cloudinary audio/artwork and database-saving stages. No song is
published until all required steps succeed. Failure leaves the entered title and
lyrics available for retry. Check the backend's `npm run media:check` command and
safe stage/failure-code logs; a healthy `/auth/me` does not verify Cloudinary.
Default request deadline is 120 seconds; configure
`VITE_MEDIA_UPLOAD_TIMEOUT_SECONDS` at least 30 seconds above the backend upload
deadline. Restart/rebuild after changing Vite environment variables. See the backend
README troubleshooting section for local Windows networking, credentials and TLS.

### Profile pictures

On Profile, click your picture to open the device image picker. Selecting a valid
JPEG, PNG or WebP uploads immediately, without a preview or save step. Closing the
picker leaves your picture unchanged. **Remove picture** restores your initial
avatar. The saved picture
appears on Profile and in the header/sidebar, including after signing in again.
Broken image links fall back to your initial. The default size limit is 5 MiB;
`VITE_IMAGE_MAX_BYTES` should match the backend limit. Pictures use public image
links. Uploads require the backend profile-picture migration and Cloudinary setup.

The browser workflow also checks picture validation, immediate upload, picker cancellation, upload-error retry,
shared avatar updates and removal using controlled provider responses. Backend
integration tests exercise the real API, database, ownership and cleanup with a
provider test double; live Cloudinary uploads need provider credentials.

### Artist photos

In **Admin workspace → Add to the library**, expand **Add a new artist** and
choose an optional **Artist photo** before selecting **Create artist**. To add
or replace an existing artist’s photo, select the artist above, expand
**Add or replace artist photo**, choose a file, and select **Save artist photo**.
The preview lets you check the image before saving. Artist cards and details
refresh after a successful save. Artist photos are separate from song artwork.

JPEG, PNG and WebP use the configured image limit (5 MiB by default) and require
Cloudinary-enabled media uploads. Photos upload to the fixed artists folder;
failed artist saves request deletion of the unused upload. Replaced images
become unreferenced and are collected by the existing staged-media cleanup worker.

### Album covers

In **Admin workspace → Add to the library**, select an artist, expand
**Create an album**, and choose an optional **Album cover** before creating it.
To add or replace an existing cover, select the artist and album, expand
**Add or replace album cover**, select an image, and choose **Save album cover**.
JPEG, PNG and WebP use the same preview, size limit, and Cloudinary setup as
artist photos. Covers upload to the albums folder and appear on album cards and
details; they are separate from individual song artwork. Failed album saves
request cleanup of their unused uploads.

### Audio returns 206 but the browser refuses playback

The audio element uses anonymous CORS mode so a separately hosted API can keep
Helmet’s `Cross-Origin-Resource-Policy: same-origin` protection. The backend’s
`CORS_ALLOWED_ORIGINS` must include the frontend’s exact origin (for example,
`http://localhost:5173`). `localhost` and `127.0.0.1` are different origins. Restart
the backend after changing that setting. Playback still uses song-scoped tickets;
no cookies or access JWTs are sent by the audio element. A 206 alone does not
confirm that the browser accepted the response or decoded the media.

### Persistent playback

**Load audio** on a song opens the shared player. Press Play in that player; it
stays mounted while navigating between songs, artists, albums, playlists and other
pages. Loading another song replaces the current one. The mini-player offers
play/pause, seeking, position, refresh and close controls, plus native audio
controls for browser compatibility. Refreshing playback access preserves the
current position and resumes if it was playing. An expired ticket is renewed on
resume/seek; an already authorized active stream is not restarted just because
its ticket expires. Closing the player or signing out stops playback, removes
the audio source and clears Media Session metadata. Requests finishing after
close/logout cannot restore a stopped player.

Supported browsers expose the title, artist, artwork and play/pause/seek/stop
controls through Media Session (including lock-screen controls where available).
The app does not pause just because its page becomes hidden. Background playback
still depends on the browser, operating system, battery settings and account
session remaining valid. A PWA does not guarantee uninterrupted playback while
minimized; test on the target phone. Reloading or closing the app stops playback
and clears the in-memory player; login is restored from the session cookie when online. No audio, playback ticket or player session is
persisted for offline use.

### Persistent session deployment

Apply backend migration `010-refresh-sessions` with `npm run db:migrate` before
starting the updated API. Restart both frontend and backend. Sign in once using
the updated frontend to create a persistent session; older access-only logins
cannot be restored. Login lasts up to 14 days, subject to logout, suspension or
revocation. Reload still stops the current audio; player state is not persisted.

Use the same hostname consistently in development (`localhost` versus `127.0.0.1`).
The API’s `CORS_ALLOWED_ORIGINS` must contain the exact frontend origin. Production
requires HTTPS: the cookie is Secure there. Prefer same-origin hosting with an
API proxy or same-site frontend/API domains. If the API is genuinely cross-site,
set backend `AUTH_COOKIE_SAME_SITE=none` with `NODE_ENV=production`; browser
third-party-cookie restrictions can still block it. Development defaults to Lax.

Browser checks cover reload/new-tab restoration, credentialed cookies, renewal
after an API 401, logout across tabs, and prevention of restoration after logout.

### Featured artists

In **Admin workspace → Add to the library**, choose the main **Artist**, then
use **Add featured artist** to select optional guest artists. Selected artists
appear in an ordered list; move them up/down or remove them before publishing.
The main artist cannot also be featured. Create missing artists using the existing
**Add a new artist** form, then select them as needed.

For an existing song, open its detail page and expand **Edit featured artists**
(administrators only). Save an empty selection to remove all guest credits.
Song credits display as “Main artist feat. Guest & Guest”; artist names on song
details link to profiles. Profiles separate **Songs by this artist** and
**Featured on**. Credits also appear in the library, dashboard, album tracks,
playlists, rehearsal setlists, player, and supported lock-screen metadata.
Apply backend migration `011-song-featured-artists` before deploying this frontend.

### Delete songs, albums and artists

Administrators can open an item's detail page and choose **Delete song**,
**Delete album**, or **Delete artist**. The confirmation names the item and warns
that deletion cannot be undone. Cancel leaves the item unchanged. Successful
deletion returns to the corresponding library list with a confirmation message;
deleting the selected song also stops its player.

The API preserves relationship protections: remove a song from playlists first;
empty an album by deleting or moving its songs; remove an artist's albums, main
songs and featured credits first. Blocked deletions display guidance without
removing related records. Members do not see deletion controls, and the API
continues to enforce administrator access independently.

### Play all and automatic progression

On a playlist, album, or rehearsal detail page, choose **Play all** to start its
songs in the displayed order. The shared player shows the current queue position
and offers **Previous song** and **Next song** controls. Supported lock-screen
media controls can also change tracks. Each track requests fresh playback access
when loaded; the player does not download the whole queue in advance.

Playback advances when a song finishes and stops after the final song. There is
no automatic repeat or shuffle. If a song cannot load, playback stops with an
error; retry with **Refresh playback access**, or choose Next/Previous. Browser
autoplay restrictions can require pressing Play again.

The queue continues while browsing. **Load audio** on a different song replaces
it with single-song playback. Closing the player, signing out, or reloading clears
the queue. Play all captures the displayed song order when pressed; press it again
to use changes made to a playlist afterward. Empty collections cannot be played.

The focused queue browser checks use controlled API responses and real decoded
WAV audio, without a database or provider credentials. After `npm run build`, with
Playwright available, run:

```sh
BROWSER_EXECUTABLE_PATH=/usr/bin/chromium node tests/player.browser.cjs
```

Omit `BROWSER_EXECUTABLE_PATH` when using Playwright's installed browser. The test
starts and stops its own Vite preview server. It covers natural song completion,
queue boundaries, Previous/Next, refreshing access, navigation, albums and
rehearsals, request failures and retry, cancellation, mobile overflow, and session
loss. The existing `tests/browser.cjs` separately checks real API/database flows.

## Production PWA

See [PWA deployment and testing](docs/PWA.md) for installation, offline behavior,
privacy rules, HTTPS/cache headers, update deployment, automated checks and the
Android/iOS/desktop release checklist.


### Notifications

Use the bell in the signed-in header to open the inbox. Its badge shows unread
notifications and refreshes every 30 seconds or when the window regains focus.
New unread items arriving while signed in also show a dismissible in-app popup;
existing inbox items do not replay as popups on login.
Choose **View details** to mark an item read and open its destination, or use
**Mark as read** / **Mark all as read**. Existing role and publication checks still
apply to destination screens. Notifications remain available for 90 days.

Profile contains separate settings for rehearsal/setlist changes and 24-hour
reminders. Account alerts remain enabled. **Enable notifications on this device**
asks for browser permission only when pressed, after server Web Push configuration
is available. No permission prompt appears at login. Denying permission leaves the
inbox usable. On iPhone/iPad, use a supported Safari-installed home-screen app.
**Disable push notifications** disables push account-wide and unsubscribes this
device. Signing out keeps push enabled on this device. Signing in to a different
account on the same browser removes the previous account’s browser subscription.
An explicit device opt-in is remembered separately for each account in this
browser. Returning to that account restores its subscription automatically when
browser permission is still granted and account push preferences remain enabled.
Accounts that have not opted in never inherit another account’s subscription.

Rebuild and deploy the frontend and service worker together with migration
`012-notifications` and the updated API. Allow the service worker update to apply.
Keep `push-events.js` deployed beside `sw.js`; notification clicks always navigate
to the same-origin inbox. Push payloads use generic text and never cache private data.

Run `node tests/notifications.browser.cjs` after `npm run build` for controlled
inbox/read-state/preference/error/mobile checks. Existing `npm run test:pwa` covers
service worker caching, offline recovery and update behavior. Live OS push delivery
requires server signing keys, HTTPS, browser permission, and device checks.

# Security review: play.suising.com before Google sign-in is switched on

Date: 2027-01-02. Scope: `src/worker.js`, the shared client scripts, `/admin`, `_headers`, the privacy page, and a read-only audit of the live coin pusher (`pusher-live.html`, 865 KB). Nothing was committed, pushed or deployed.

## Summary

One high finding, and it is fixed in the working tree: the admin API accepted the same kind of Google token that every game page can obtain, so any script running on a game page could have acted as admin. Admin now lives on its own hostname with its own OAuth client id and is off until both are configured.

No way to run script on the site was found: not in the worker's HTML injection, not in the shared scripts, not in the admin page, and not in the coin pusher (static reading of all 30 `innerHTML` sites and every save entry path, plus a hostile-save run; see the pusher section for what that run covered).

Seven medium or low problems in the worker were fixed with tests. The rest are recommendations for the owner and the deployer, listed in priority order at the end.

Tests after the changes: API 38/38 (was 30; 8 new, all 8 fail against the old worker), engine 25/25, start screen 19/19, new browser test `tests/admin.test.mjs` 2/2. `e2e.mjs` could not be run on this machine (see "Could not verify").

## Findings

Severity is for the site as it will be once sign-in is on. "Who" is the least privileged party who could abuse it.

| # | Severity | Finding | Who | Status |
|---|---|---|---|---|
| 1 | High | Admin API accepted a player-audience token, obtainable from any page of the origin | Anyone who gets script onto one game page (XSS, compromised jsDelivr) while the owner's browser is signed in to Google | **Fixed** |
| 2 | Medium | `/api/save/<game>/restore` had no write limit | Signed-in user | **Fixed** |
| 3 | Medium | `/api/marketing` could grow `consent_log` without limit | Signed-in user | **Fixed** |
| 4 | Medium | Requests with a made-up cookie cost one database read each, with no limit outside `/api/me` and `/api/login` | Anonymous visitor | **Partly fixed** (in-worker limit); Cloudflare rule recommended |
| 5 | Medium | jsDelivr scripts load without integrity and are allowed by CSP on every page | Compromised CDN | Recommended (pusher owner + deployer) |
| 6 | Medium | Game pages need `'unsafe-inline'`, so any future HTML injection in any game is script execution with the player's session | Whoever finds such a bug | Design; recommendations |
| 7 | Low | Home, privacy and downloads pages had no fallback CSP if `_headers` is not applied to worker-fetched assets; `/admin` had no fallback `no-store` | Depends on Cloudflare behaviour | **Fixed** |
| 8 | Low | ID token: `nbf`/`iat` not checked, `exp` accepted as a string | Nobody without a Google-signed token | **Fixed** |
| 9 | Low | POST accepted any content type that merely contained `application/json` | Cross-site page (still blocked by the Origin check) | **Fixed** |
| 10 | Low | Sign-out with an already-dead session returned 401 and left the cookie | Nobody; hygiene | **Fixed** |
| 11 | Low | No HSTS, no `X-Frame-Options`, no `Permissions-Policy` | Network attacker on first visit (HSTS) | **HSTS and XFO added**; Permissions-Policy recommended |
| 12 | Low | Auto-mode can still learn a key name from a cloud save when that key is empty on this device | Someone who controls the user's cloud save | Recommended (already in REPORT-13) |
| 13 | Low | Session lasts 180 days with no rotation; cookie is `SameSite=Lax` where `Strict` would work | Someone with a stolen device/cookie | Recommended |
| 14 | Low | Pusher: `?seg=` and `?iters=` are unclamped (a link can crash the tab); share-record strings rely on a single `esc()` | Someone sending a crafted link / save | Pusher section, with patches |
| 15 | Info | Privacy page omits the session cookie, Cloudflare Web Analytics, jsDelivr and backup retention | n/a | Recommended wording |
| 16 | Info | Admin is decided by e-mail, not by Google account id | Someone who takes over the mailbox of a non-Gmail admin address | Recommended |
| 17 | Info | `src/account-api.js` is stale and still contains the old admin code | Deployer error | Delete or regenerate |

### 1. Admin token obtainable from any game page (High, fixed)

**Where:** `adminAuth()` and `verifyGoogle()` in `src/worker.js`; `public/admin/admin.js`.

**What was wrong:** `/api/admin/*` required `Authorization: Bearer <Google ID token>` with `aud` equal to `GOOGLE_CLIENT_ID` and an e-mail in `ADMIN_EMAILS`. That is exactly the token the player sign-in on every game page produces. The strict CSP on `/admin` did not help, because the token could be requested from any page of the same origin.

**Abuse:** script on any of the 48 game pages, in a browser where the owner is signed in to Google, could wrap `google.accounts.id.initialize`, call `prompt()` with `auto_select`, or simply capture the token `account.js` receives when the owner signs in as a player. With it: read every name, e-mail, location and unsubscribe link, and delete every account. `connect-src 'self'` does not stop this because the API is same-origin.

**Proof:** `probe/probe1.mjs` P4 on the old worker: one credential posted to `/api/login` (200) was then accepted as admin Bearer (`GET /api/admin/users` 200, `POST /api/admin/remove` 200).

**Fix made:**
- New env `ADMIN_HOST` (bare hostname) and `ADMIN_CLIENT_ID`. `/admin`, `/admin/admin.js` and `/api/admin/*` exist only when the request host equals `ADMIN_HOST`; on any other host they return 404, including `/Admin`, `/%61dmin`, `//admin`.
- The token's `aud` must equal `ADMIN_CLIENT_ID`. Google only issues a token for a client to that client's authorised JavaScript origins, so a game page can no longer obtain one.
- If `ADMIN_HOST`, `ADMIN_CLIENT_ID` or `ADMIN_EMAILS` is missing, or `ADMIN_CLIENT_ID` equals `GOOGLE_CLIENT_ID`, admin is off on every host (404).
- Admin tokens must carry `iat` and be at most 10 minutes old. A stolen admin token is therefore usable for at most 10 minutes; the page asks the owner to sign in again after that.
- The admin host serves nothing else: game pages, `account.js`, `games.json`, every player API and the unsubscribe link are 404 there; `/` redirects to `/admin`.
- Headers on the admin host come from the worker, not `_headers`: the strict CSP, `Cache-Control: no-store`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, HSTS.
- `admin.js` reads the client id from `GET /api/admin/config` (admin host only). The page no longer loads `account.js`.
- Unsubscribe links in the CSV exports use env `SITE_ORIGIN` (default `https://play.suising.com`), since the admin host has no `/api/unsub`.

**Residual risk:** script injected into the admin host itself would still be admin. That host serves two files under a CSP with no inline script, so the exposure is small. Static files that Cloudflare serves before the worker (`*.js`, icons; see `run_worker_first` in `wrangler.jsonc`) remain fetchable on both hosts. They are public and inert.

**Setup steps** are in "Before sign-in is switched on".

### 2. Restore had no write limit (Medium, fixed)

`POST /api/save/<game>/restore` swapped the current and previous save and bumped `rev` without touching the daily counter. Probe P1: 1500 of 1500 restores accepted in one day (`day_n` stayed at 2). A signed-in user could spend the D1 write quota for everyone. Restore now counts toward the same 1000-per-game daily cap as saving and returns 429 `daily_limit` beyond it.

### 3. Unlimited consent-log rows (Medium, fixed)

Each `explicit`/`off` toggle on `/api/marketing` inserts a `consent_log` row. Probe P2: 600 of 600 toggles accepted, 601 rows. Now at most 20 changes per account per 24 hours (429 `too_many_changes`). Switching **off** is always allowed, and the e-mail unsubscribe link is not limited.

### 4. Unauthenticated requests cost database reads (Medium, partly fixed)

`GET /api/save/<game>`, `POST /api/logout` and similar looked up the session before any limit, so a loop with random cookies cost one D1 read per request. Added in-worker limits: 600 requests per minute per IP for those routes, 90 POSTs per minute per session, 60 per minute per IP on the admin host. These counters live in one isolate's memory, so they are a first line only. The real limit has to be a Cloudflare rule (exact rule in the checklist).

Not changed: a signed-in user can still write up to 1000 times per game per day, which across 48 games is far above D1's free daily write allowance. A per-account daily total would need a schema change; recommended, not done.

### 5. jsDelivr without integrity (Medium, recommended)

The coin pusher imports `three@0.160.0` and `cannon-es@0.20.0` from jsDelivr (import map at line 609, import at line 712). There is no integrity check, and the site CSP allows those two package paths on every page. A compromise of the CDN or of those package versions runs script on the play origin: it could read a signed-in player's e-mail and saves and delete their account. It can no longer reach admin.

Recommended: self-host the three files under `/duvet-coin/` (GAMES.md already says libraries must be local) and then remove both jsDelivr entries from `script-src` in `_headers` and in `SECURITY_HEADERS`. Patch in the pusher section.

### 6. `'unsafe-inline'` on game pages (Medium, design)

It is required today: every game is one HTML file with inline scripts. The consequence is that CSP gives no protection against HTML injection on game pages; each game's own sanitising is the only barrier. `script-src` is already as narrow as it can be otherwise: self, the exact Google sign-in script, two pinned jsDelivr package paths, and Cloudflare Analytics. `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'` and `form-action 'none'` are all present.

What script on a game page can do after fix 1: act as that visitor only (read their e-mail and saves through `/api/me` and `/api/me/export`, overwrite saves, delete the account). The session cookie itself is `HttpOnly`.

Options, none applied:
- The worker already reads each game page in full. It could compute a hash for each inline script and send a per-page CSP with hashes instead of `'unsafe-inline'`. None of the 14 games in this repository has inline `on…=` attributes in its static markup, which is what would block this; the other 34 need checking, and all 48 need testing. Scripts that a game adds at run time with `innerHTML` strings containing handlers would also stop working.
- Keep REPORT-13's hostile-save matrix as a release check for every game that changes.

### 7 to 11. Smaller worker fixes

- **7:** `servePageWithAccount` now adds the same fallback headers that game pages already got. Probe P6b on the old worker: `/`, `/admin`, `/privacy` had `csp=null` when `_headers` was absent.
- **8:** `exp` must be a number; `nbf` and `iat` more than 5 minutes in the future are rejected; `sub` and `email` must be strings. Expiry itself has no leeway. Probe P3: a token with `nbf` one hour ahead was accepted before.
- **9:** content type must be `application/json` with optional parameters. Probe P5: `text/plain; x=application/json` was accepted before. The Origin check already blocked cross-site posts, so this was defence in depth.
- **10:** sign-out with an expired or evicted session returns 200 and clears the cookie.
- **11:** `Strict-Transport-Security: max-age=31536000` (no `includeSubDomains`) and `X-Frame-Options: DENY` added to `_headers` `/*` and to the worker fallback. The CSP text is unchanged.

### 12. Auto-mode key learning (Low, recommended)

REPORT-13's claim holds: `mirror.prepare` only learns a key from a cloud snapshot when that key has no local value. The remaining case is a key that is empty on this device, for example another game's save key the player has not used here. The server does not restrict key names inside `{ls:{…}}` beyond length. The planted value still passes through that game's own sanitiser. Recommendation unchanged: declare `data-keys` for every game in `games.json`, or accept only key names that contain the game's slug.

### 13. Session lifetime and cookie (Low, recommended)

The cookie is `__Host-sp_session`, 256 random bits, `HttpOnly; Secure; SameSite=Lax; Path=/`, stored as SHA-256 in D1, valid 180 days, at most 10 per account. Sign-out deletes that one session. There is no rotation, no idle timeout and no "sign out everywhere" other than deleting the account.

- `SameSite=Strict` would work with no loss: pages are static and only same-site `fetch` calls read the cookie. It would stop a cross-site top-level navigation to `/api/me/export` from carrying the session. No sessions exist yet, so this is the cheapest moment to change it (one line in `setCookie` plus two test strings).
- Consider 30 to 90 days, or refreshing the expiry on use.

### 16. Admin identity by e-mail (Info)

The requirement was "admin by verified e-mail only" and that is what the code does (`email_verified === true`, exact match, case-insensitive). For a Gmail address this is sound. For a custom-domain address, whoever controls that mailbox can create a Google account for it. If the admin address is not Gmail, consider also pinning the Google account id (`sub`) in a second env var.

## Verified and found sound

- **Token verification:** RS256 only; signature against Google's JWKS (cached one hour, refetched at most once a minute for an unknown `kid`); `aud`, `iss`, `exp`, `email_verified` checked before any network call. With no client id configured, sign-in returns 403 without contacting Google, and every admin route is 404.
- **Sign-in CSRF:** there is no nonce or double-submit token. None is needed in this flow: the credential arrives through the Google script's callback, is posted by `fetch` as JSON, and the server requires `Origin` equal to its own origin (or `Sec-Fetch-Site: same-origin` when `Origin` is absent). Each credential can be used once (`login_tokens`). Probe P5: foreign `Origin`, `Origin: null`, no `Origin`, and `same-site` are all 403.
- **Session fixation:** not possible; the token is generated by the server at sign-in and never accepted from the client.
- **IDOR:** every save, export, reward, marketing and delete query takes the user id from the session row. Probe P8: ids in the body or query are ignored.
- **CORS:** no `Access-Control-Allow-Origin` anywhere; `OPTIONS`, `PUT`, `DELETE`, `HEAD`, `PATCH` return 405; no JSONP.
- **GET side effects:** none for players. `GET /api/admin/export` writes one audit row and needs the admin token.
- **SQL:** every statement uses bound parameters; the only concatenation is of constants.
- **REPORT-13's server claims** (`probe/probe2.mjs`): score 0 to 1e60 else empty; more than 64 levels, more than 256 top-level fields, `1e999`, `__proto__` keys and non-string `{ls}` values rejected; 32 KB per save measured in UTF-8 bytes; a 10 MB streamed body with no `content-length` was cut off after the first 64 KB chunk; `playedAt` objects no longer cause a 500. All confirmed.
- **Errors and logs:** a forced database failure returns a fixed message with no SQL or stack. The log line is the path and the error message, no tokens or e-mails.
- **Worker HTML injection:** slugs must match `^[a-z0-9][a-z0-9-]{1,23}$`; every `data-*` value from `games.json` is escaped or matched against a fixed pattern. `probe/shared-fuzz.mjs` loaded the home page and the three games present in both `games.json` and `public/` with markup in every `games.json` field: no script ran, no element was injected.
- **Shared client scripts:** `account.js` has no `innerHTML`; names and e-mails go through `textContent`; the picture URL must start with `https://lh3.googleusercontent.com/`. `sound.js` and `start.js` use `innerHTML` only with fixed icons. No `postMessage` listener, no `next=`/`return=` redirect, no secret in `localStorage` (the avatar URL and sync metadata only). The one `target="_blank"` link (privacy page) has `rel="noopener"`. The same probe with hostile `localStorage`, `sessionStorage` and a hostile `/api/me` reply: nothing ran.
- **Admin page:** rows are built with `textContent`. The browser test registers a user named `<img src=x onerror=…>` and confirms it shows as text. CSV cells starting with `= + - @` are prefixed with a quote.
- **Unsubscribe:** 128 random bits per account, GET shows a confirmation page only, POST sets `off`, and the reply is the same whether or not the token exists. The token is not single-use, which is correct for a link repeated in every e-mail; it can only turn messages off.

## Worker routes

Player routes exist on the games host only; admin routes on `ADMIN_HOST` only. All POSTs except unsubscribe require same-origin `Origin`, `application/json`, and a body of at most 36 KB read with a hard stop. Limits marked (m) are per-isolate memory counters.

| Route | Method | Auth | CSRF check | Limits |
|---|---|---|---|---|
| `/api/status` | GET | none | n/a | 240/min per IP (m) |
| `/api/me` | GET | optional session | n/a | 240/min per IP, 120/min per session (m) |
| `/api/me/export` | GET | session | n/a (read only) | 600/min per IP (m) |
| `/api/save/<game>` | GET | session | n/a | 600/min per IP (m) |
| `/api/login` | POST | Google token, `aud` = player client id | Origin | 20/min per IP (m); token single use; user cap |
| `/api/logout` | POST | session (clears cookie either way) | Origin | 600/min per IP, 90/min per session (m) |
| `/api/save/<game>` | POST | session | Origin | as above; 5 s gap; 1000/day per game; 32 KB; shape checks |
| `/api/save/<game>/restore` | POST | session | Origin | as above; shares the 1000/day cap (new) |
| `/api/reward/<game>` | POST | session + explicit consent | Origin | once per account per game |
| `/api/marketing` | POST | session | Origin | 20 changes per 24 h (new) |
| `/api/delete` | POST | session | Origin | 90/min per session (m) |
| `/api/unsub?t=` | GET, POST | 128-bit token in the link | none by design (one-click unsubscribe) | 30/min per IP (m) |
| `/api/admin/config` | GET | none (returns the admin client id) | n/a | 60/min per IP (m) |
| `/api/admin/users` | GET | admin token | n/a | 60/min per IP (m) |
| `/api/admin/export?list=` | GET | admin token | n/a | same; writes an audit row |
| `/api/admin/remove` | POST | admin token | Origin | same |
| `/api/admin/recount` | POST | admin token | Origin | same |
| `/admin`, `/admin/admin.js` | GET | none (static page; data needs the token) | n/a | admin host only |
| `/<slug>`, `/`, `/privacy`, `/downloads` | GET | none | n/a | static, script tags injected |

"Admin token" means: Bearer Google ID token, `aud` = `ADMIN_CLIENT_ID`, verified e-mail in `ADMIN_EMAILS`, `iat` within 10 minutes. Cookies are never read on admin routes.

## Headers before and after

Games host, HTML pages:

| Header | Before | After |
|---|---|---|
| `Content-Security-Policy` | the `/*` policy in `_headers`; worker fallback for game pages only | same text; fallback now also for home, privacy, downloads |
| `X-Content-Type-Options` | `nosniff` | same |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | same |
| `Strict-Transport-Security` | none | `max-age=31536000` |
| `X-Frame-Options` | none (`frame-ancestors 'none'` in CSP) | `DENY` |
| `Permissions-Policy` | none | none (recommended, see checklist) |
| `Cache-Control` | whatever assets send; `public, max-age=0, must-revalidate` if absent | same |

`/api/*` (both hosts): `Cache-Control: no-store` and `nosniff`, unchanged.

Admin host, every response: the `/admin` CSP from `_headers` (no inline script, no jsDelivr, no analytics), `no-store`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, HSTS, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Resource-Policy: same-origin`. Before, `/admin` relied on `_headers` alone. The `/admin` sections in `_headers` are kept for static files that bypass the worker; a test checks the two CSP strings are identical.

## Coin pusher (for the owner of `public/duvet-coin/index.html`)

Line numbers refer to `pusher-live.html` as given. I did not edit the file.

**Result: no injection found.** Every value that reaches markup is a number passed through `count()`/`fmt()`, an id checked against the game's own table with `hasOwnProperty`, or text from the game's constant tables.

What was checked by reading:
- **All 30 `innerHTML` sites** (the brief said 31 or more; this copy has 30, and no `insertAdjacentHTML` or `outerHTML`)**:** lines 1123, 2623, 2655, 2754, 4391, 4399, 4434, 4441, 4447, 4473, 4493, 4503, 4553, 4567, 4600, 4907, 4986, 5005, 5311, 5594, 5603, 5717, 5825, 5836, 5837, 6625, 7780, 9402, 9440, 9482. (4567 and 4600 also cover the `dataset.h` cache.)
- **Entry paths:** `load()`/`cleanSave()` (978 to 1034), `penLoad` (3843), `WX.load` (5789), `GOALS.repair` (5951), `DAILY.fix` (6209), `SHARE.load` (6441), `xcLoad` (7891), `eqLoad` (9175), the backup-code restore (`check`/`shape`/`vet`, 6288 to 6368), `SuisingGame.set` (5378).
- **Share card:** `navigator.share` is only ever given the generated JPEG file, never text or a URL from the save. Object URLs are revoked in `drop()` (6506). Canvas text cannot inject.
- **`location`:** only `location.search` flags, `location.hostname` to decide whether to load the same-origin `/account.js`, and `location.reload()`.

What was run: `probe/pusher-fuzz.mjs` loads the real page in Chromium with a save in which one field at a time is replaced by a markup payload (plus whole-save cases), through `localStorage` and through `SuisingGame.set`, then opens the equipment, missions and collection sheets, a share card, the weather popup and the queue tips, and looks for executed script or injected elements. A positive control (the same page with `esc()` turned into a no-op) does fire on both routes, so the harness detects what it is meant to.

Runs completed, all with 0 executions, 0 injected elements and 0 page errors:
- 8 whole-save runs (4 saves × 2 routes): every leaf replaced by a payload (two payloads), hostile share records of all seven kinds, and hostile `goals`/`daily`/`weather`/`eq`/`pc`/`pen` blocks plus unknown fields.
- 160 single-field runs through `localStorage`, in save-field order. The machine was heavily loaded (about 10 s per page), so I stopped there: 79 planned single-field cases, covering the fields that come last in the save, were not run one at a time. Those fields are included in the whole-save runs.
- An earlier sample of 14 runs (12 `localStorage`, 2 `SuisingGame.set`).

Findings and patches:

**P-1 (Low). Share records keep free text and rely on one `esc()` call.** `cleanD` (6433 to 6439) keeps any string of up to 24 characters from `S.share.rec[].d`. Those strings are written into markup at 6622 and drawn on the share card. Today `esc()` covers it; the control run shows that dropping that one call makes `<img src onerror=__x()>` (24 characters) execute from a cloud save. A crafted save can also put any 24 characters on a card that carries the site name.

```js
// line 6436, inside cleanD: refuse markup characters in kept strings
if (k.length <= 8 && ((typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && v.length <= 24 && !/[<>&"'`\\\u0000-\u001f\u007f]/.test(v)))) { o[k] = v; n++; }
```

Stricter alternative: for `sleeper` accept `d.n` only if it equals a name in `ALL_CAST`, for `combo` only a name in `COMBOS`.

**P-2 (Low). `esc()` does not escape quotes** (line 1060). Every current use is in text position, so it is safe today. The first use inside an attribute would be injectable.

```js
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
```

**P-3 (Low). URL test switches are unclamped** (line 1279). `?seg=` goes straight into `new CANNON.Cylinder(r, r, h, OPT.seg)` and `?iters=` into the solver. A link with a very large value breaks the page for whoever opens it. Reproduced with `probe/seg.mjs`: the normal page boots in about 9.5 s on this machine; `?seg=20000000` never boots and the tab crashes; `?iters=2000000000` boots and then stops responding (a simple element query timed out after 30 s). Nothing is stolen or saved; it is a nuisance link.

```js
const clampInt = (v, lo, hi, d) => { v = Math.floor(+v); return v >= lo && v <= hi ? v : d; };
const OPT = { seg: clampInt(QS.get('seg'), 3, 32, 8), iters: clampInt(QS.get('iters'), 0, 40, 0), bp: QS.get('bp') === 'naive' ? 'naive' : 'sap', sleep: QS.get('sleep') !== '0', fix: QS.has('fix') };
```

**P-4 (Medium). Libraries from jsDelivr without integrity** (lines 609 to 613 and 712). See finding 5. Copy the three files into `public/duvet-coin/lib/` and point the import map at them:

```html
<script type="importmap">
{"imports":{
  "three":"/duvet-coin/lib/three.module.js",
  "three/addons/":"/duvet-coin/lib/",
  "cannon-es":"/duvet-coin/lib/cannon-es.js"
}}
</script>
```
```js
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';   // file at lib/geometries/RoundedBoxGeometry.js
import * as CANNON from 'cannon-es';
```

SHA-256 of the files jsDelivr served on 2027-01-02, to compare against:
- `three@0.160.0/build/three.module.js` (1,272,972 bytes): `76dea8151bc9352aef3528b4262e249b2604f62543828328db978d060d61a495`
- `three@0.160.0/examples/jsm/geometries/RoundedBoxGeometry.js` (4,625 bytes): `d20aeaf7077c459a8d952d215738d7b44fba028440bb862d84b622a34f0c80bb`
- `cannon-es@0.20.0/dist/cannon-es.js` (346,256 bytes): `f0700cbd3a482954949b9d58c1b0f76dcc74767750297647a39d8c40dd63d37c`

Once the page no longer needs jsDelivr, tell the shared-scripts owner so both CSP entries can be removed.

**P-5 (Info). Unknown object fields pass through `cleanSave`** (line 1000). Any top-level key that is not in `fresh()` and holds an object is kept as is and synced. Nothing reads such fields, so there is no injection, but a save can carry up to about 30 KB of junk, and a save over 32 KB stops cloud sync for that game. The backup-code path already drops large unknown fields (6338). The same rule in `cleanSave`:

```js
// line 1000: keep other teams' fields only when small
for (const k of Object.keys(d)) if ((OPAQUE.includes(k) || !own(F, k)) && !(k in Object.prototype) && d[k] && typeof d[k] === 'object' && (OPAQUE.includes(k) || JSON.stringify(d[k]).length <= 2000)) R[k] = d[k];
```

**P-6 (Info). Raw HTML channel in `notify()`.** `msgRender` (1123 to 1124) writes `m.html` and `m.icon` unescaped. The only `html:` caller is line 2609, with table text through `esc()`. Keep `html:` for constants only; anything derived from `S` should use `t:` / `s:`.

**P-7 (Info). `?debug`** exposes `window.__pusher` and `window.__share`. This is not a security boundary (the player can already do anything in the console), but it is reachable by a link.

## Privacy page against the code

The page matches the code on what is stored (name, e-mail, Google account id, progress, country and city at sign-in, times, marketing choice with wording version and change log), on deletion (everything removed except one row with a keyed hash of the account id, the time and the marketing state), on export, and on unsubscribing. The server does not store the profile picture or the IP address.

Gaps to add to the page:
1. **Cookie.** Signing in sets one cookie, `__Host-sp_session`, for up to 180 days. The page does not mention cookies.
2. **Cloudflare Web Analytics.** The CSP allows `static.cloudflareinsights.com`, so every page loads it. Not mentioned.
3. **jsDelivr.** The coin pusher loads code from `cdn.jsdelivr.net`, which sees the visitor's IP. The page names only Google.
4. **Backups.** "Deleted immediately" is true for the live database. D1's point-in-time recovery keeps earlier states for a period (up to 30 days depending on plan). Say so.
5. **Age band.** If `AGE_GATE` is ever turned on, the server stores a 13-to-17 flag (not the birth year). Add a line before turning it on.
6. **Score.** Each save can carry a self-reported score that the owner sees on the admin page. Covered loosely by "game progress"; one sentence would make it exact.

E-mail list endpoints (`/api/admin/users`, `/api/admin/export`) are admin-only and now on the admin host only. Every export is logged with the admin's address and the row count.

## Before sign-in is switched on

In priority order.

1. **Owner: create the admin OAuth client.** Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → type "Web application". Authorised JavaScript origins: exactly one, `https://admin-play.suising.com` (or whichever hostname is chosen). No redirect URIs. Give the resulting client id to the deployer. Do not add this origin to the player client, and do not add `https://play.suising.com` to the admin client.
2. **Deployer: add the admin hostname and variables.** In `wrangler.jsonc`:
   ```jsonc
   "vars": {
     "ADMIN_HOST": "admin-play.suising.com",
     "ADMIN_CLIENT_ID": "<the new id>.apps.googleusercontent.com",
     // ADMIN_EMAILS stays as it is on the deployer's machine; SITE_ORIGIN is optional (default https://play.suising.com)
   },
   "routes": [
     { "pattern": "play.suising.com", "custom_domain": true },
     { "pattern": "admin-play.suising.com", "custom_domain": true }
   ]
   ```
   In the wrapper, `handleAccount(request, env)` must stay the first call, before `rooms.js` and before any asset fetch: it answers every request on the admin host. Then check: `https://play.suising.com/admin` is 404; `https://admin-play.suising.com/duvet` is 404; `https://admin-play.suising.com/admin` shows the Google button; a player sign-in on a game page does not open the admin list.
3. **Deployer: deploy `src/worker.js` from this tree and delete or regenerate `src/account-api.js`.** The stale copy still has the old admin code.
4. **Owner: add a Cloudflare rate-limiting rule.** Security → WAF → Rate limiting rules. Expression `(http.host eq "play.suising.com" and starts_with(http.request.uri.path, "/api/"))`, counting by IP, 100 requests per 10 seconds, action Block, for the shortest duration the plan offers. If the plan allows more rules: `/api/login` at 10 per minute per IP, and `http.host eq "admin-play.suising.com"` at 30 per minute per IP. The available periods and rule counts depend on the plan; I could not check which plan the zone is on.
5. **Deployer: set `AUDIT_PEPPER`.** `npx wrangler secret put AUDIT_PEPPER`, 32 or more random characters, never changed afterwards. Without it the deletion audit hash uses a fallback built from public values.
6. **Pusher owner: self-host three and cannon-es (P-4), then remove jsDelivr from `script-src`.** Also P-1 to P-3.
7. **Decide on `SameSite=Strict`** (finding 13) before the first real session exists.
8. **Privacy page:** add the six items above.
9. **Permissions-Policy.** Proposed line for `_headers` `/*`:
   `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), browsing-topics=()`
   Not applied because only 14 of the 48 games are in this repository and I could not check the rest. Of those 14, `d-guess` uses device orientation and the screen wake lock, which this line leaves alone. Grep all 48 for `getUserMedia`, `geolocation` and `requestMIDIAccess` first.
10. **Declare `data-keys` for every game** (finding 12).
11. **Update `README.md`, `GAMES.md` and the comments in `wrangler.jsonc`:** they still describe `/admin` on the games host and the account button on the admin page.
12. **Owner habit:** open the admin host in a browser profile that is not used for playing. The fix no longer depends on this, but it keeps extensions and other tabs away from the admin page.

## Files changed

| File | Bytes | Change |
|---|---|---|
| `src/worker.js` | 68224 | admin host and client id, token age, limits, restore and marketing caps, token checks, content type, logout, fallback headers, HSTS/XFO |
| `public/admin/admin.js` | 11486 | reads `/api/admin/config`; no hard-coded id or player API |
| `public/admin/index.html` | 6320 | no `account.js` slot; "back to playground" link is absolute with `rel="noopener noreferrer"` |
| `public/_headers` | 4381 | HSTS and `X-Frame-Options` in `/*`; comments. Only above the marker line |
| `tests/api.test.mjs` | 94958 | 8 new tests; admin tests use the admin host and client id |
| `tests/admin.test.mjs` | 9925 | new browser test for the admin host |
| `tests/start.test.mjs` | 31721 | port can be set with `PORT` |
| `devserver.mjs` | 7765 | request host taken from the `Host` header |
| `e2e.mjs` | 80149 | old admin test removed (replaced by `tests/admin.test.mjs`) |
| `test.sh` | 809 | runs `tests/admin.test.mjs` |

These were committed by the coordinator as `22ddbcf` while the review was still running. SHA-256 for each was sent with the "ready to ship" message. `devserver.mjs`, `e2e.mjs` and `test.sh` were outside my list; I changed them only as far as moving admin required.

## Could not verify

- **Real Google sign-in.** All token tests use a locally generated key and a fake Google script. Not tested: the real GIS button on a second hostname, One Tap / FedCM behaviour, and whether Google really refuses to issue an admin-audience token to the games origin (this is Google's documented behaviour and the fix depends on it).
- **The 10-minute admin token age in practice.** Google sets `iat` at issue time, so a fresh click gives a fresh token. If Google's button ever returns a cached token older than 10 minutes, the owner would see "sign in again" in a loop. The limit is one constant (`ADMIN_TOKEN_MAX_AGE_SEC`).
- **Deployed configuration.** Whether `_headers` is applied to `env.ASSETS.fetch()` responses, whether `/admin` fetched through the binding returns 200 or a redirect under `html_handling: drop-trailing-slash` (the admin page is 404 if it redirects), zone-level HSTS, the Cloudflare plan, existing WAF rules, whether `AUDIT_PEPPER` is set, and the real value of `ADMIN_EMAILS`.
- **The wrapper and `rooms.js`.** Not available. Anything it mounts (WebSocket rooms, `/sw.js`) is out of scope, including whether it calls `handleAccount` first and whether room messages are escaped on output.
- **34 of the 48 games.** Only 14 game folders are in this repository. Permissions-Policy and per-game CSP hashes need the full set.
- **`e2e.mjs`.** It needs copies of live games in `../sync-research/live` and `../live2`, which are not on this machine. It now has 24 tests instead of 25; none were run.
- **Pusher fuzz coverage.** 182 runs in total, not the full matrix: 79 single-field cases were not run individually, single-field cases went through `SuisingGame.set` only twice, and each field got one or two payloads rather than REPORT-13's 18 values. Headless Chromium only. The run opens the sheets and popups but does not play long enough to reach every message the game can show (nightmares, chess, nukes). The backup-code path was reviewed by reading only.
- **Real D1.** Tests run on Node's SQLite. The new restore statement uses only constructs already used by the save statement.

## Other notes

- `public/intro.js`, `nav.js`, `sound.js` and `start.js` were modified by someone else at 12:13 UTC during this review. I did not edit them. I read their diff for new DOM sinks and found none.
- `tests/.shots/*.png` show as modified because `tests/start.test.mjs` rewrites its screenshots on every run.
- I ran `tests/start.test.mjs` twice on its hard-coded port 8931 before noticing it was outside the allowed range. Later runs used `PORT=46132`.
- Probes are in `/tmp/claude-0/s/265808703128/scratchpad/hc-sec/probe/`: `probe1.mjs` (worker suspicions; to see the old behaviour run `node --no-warnings probe1.mjs /tmp/claude-0/s/265808703128/scratchpad/hc-sec/old-tree`, a copy of the tree with the pre-change worker), `probe2.mjs` (REPORT-13 claims), `shared-fuzz.mjs`, `pusher-fuzz.mjs`, `seg.mjs`. The pre-change worker is `/tmp/claude-0/s/265808703128/scratchpad/hc-sec/worker.before.js`.

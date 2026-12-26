# Web app authentication and authorization: implementation guide

**How to use this:** find your app type in section 1, then follow the build section it points to. Do section 8 (authorization) and section 9 (release checks) for every app.

- **Authentication** answers "who are you?" **Authorization** answers "what are you allowed to do?" `[A 1:25]`

**Sources** (channel: Time To Program)

| Tag | Video | What it gives |
|---|---|---|
| `[A m:ss]` | [Stop Choosing JWT by Default! Sessions vs JWT vs OAuth Explained](https://www.youtube.com/watch?v=KKlLRN58Dhw) | Comparison and choice by app type |
| `[B m:ss]` | [Stop Storing JWTs in localStorage (Do This Instead)](https://www.youtube.com/watch?v=7Nn7q5G11jk) | Browser token setup, with code |

**How to read it**

- Text and code with a tag come from the speaker.
- **Reviewer note** blocks are not from the speaker. They are corrections or additions checked against official docs on 2026-12-26.
- **Tested** code passed automated checks with stand-ins for the database, network and browser. **Not run** code was only checked for valid syntax. Neither has run in a real app.
- Example stack is the speaker's: React, Express, MongoDB. `taskly.app` is the speaker's example domain.

---

## 1. Decision table

| App type | Sign-in state | Authorization | Why | Don't use it when | Build |
|---|---|---|---|---|---|
| **Server-rendered site**: dashboard, shop, SaaS `[A 16:07]` | Server-side session + secure cookie | Check user and role on the server | Easy to understand, easy to revoke, suits browsers | Clients can't use cookies | §3 |
| **React app + API, same site** `[B 16:55]` | One `HttpOnly; Secure; SameSite=Lax` cookie holding a token or session ID | Same | No token code in the browser at all | The API also serves mobile or other bearer-token clients | §3 |
| **API serving web + mobile + others** `[B 17:21]` | Web: access token in memory, refresh token in cookie, with rotation | Check on every API call | Works for clients that need a bearer token | You only have one same-site web app: it's needless work | §4 |
| **Mobile app + API** `[A 17:04]` | Short-lived access token + refresh token in the phone's secure storage | Same | Tokens suit native apps; JWT is optional, opaque tokens also work | Never embed a client secret in the app | §5 |
| **Several backend services** `[A 17:59]` | JWT access token from a trusted authorization server | Each service checks audience, scopes and its own rules | Services verify tokens without a session lookup | You just have "many services": decide by trust boundaries | §6 |
| **"Sign in with Google"** `[A 19:06]` | OpenID Connect, then your own session (web) or tokens (mobile) | Your app's own rules | Standard proof of identity | Never use a plain OAuth access token as proof of login | §7 |
| **Access a user's data elsewhere**, e.g. their Google Calendar `[A 10:29]` | OAuth 2.0 | Scopes the user approved | No need to see the user's password | You only need login: use OpenID Connect | §7 |
| **Prototype, hackathon, internal tool** `[B 17:38]` | `localStorage` is acceptable | Same | Quick | The token is long-lived or guards anything valuable | none |

> **Reviewer note: which cookie value to choose.** For the same-site React app the speaker allows "a token or a session ID". Choose the **session ID**. A JWT in a cookie still can't be cancelled early, which is the speaker's own objection to JWTs `[A 8:42]`. RFC 10017 also says OAuth access tokens are often not needed here. [RFC 10017 §7.1](https://www.rfc-editor.org/rfc/rfc10017.html#section-7.1)

> **Reviewer note: `localStorage`.** OWASP makes no prototype exception: don't store tokens or session IDs in `localStorage` or `sessionStorage`. Internal tools often guard valuable data, so I'd use §3 there too. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

## 2. If your app doesn't fit one row

Answer in order and stop at the first match.

1. Do users sign in through Google, Microsoft or similar? Do §7, then continue to choose how your own app remembers them.
2. Do you need a user's data from another service? Add OAuth (§7). It sits beside your login; it doesn't replace it.
3. Is the browser your only client, and can the site and API share a domain? **Use §3.**
4. Is there a native mobile app? Use §5 for it. The website can keep §3.
5. Must third parties or several services verify the caller? Use §6.
6. Must access end immediately, e.g. staff removal or fraud? Prefer sessions or opaque tokens. JWTs need extra server-side tracking `[A 8:20]`.

**Comparison** `[A 12:59–15:20]`

| | Sessions | JWT access tokens | OAuth 2.0 |
|---|---|---|---|
| State lives | On the server; browser holds an ID | In the token the client holds | Authorization server issues tokens |
| Logout / cancel | Straightforward | Needs extra work; short expiry only limits damage | Refresh tokens often can be cancelled; access tokens may last until expiry |
| Scaling | Shared session store | Handy across many services | Built for delegated access |
| Main risk | Stolen cookie, CSRF | Stolen token works until it expires | Protocol implemented wrongly |

---

## 3. Server-side sessions

**Use for:** server-rendered sites, and React apps on the same site as their API.

**Flow** `[A 3:28]`: user sends credentials → server verifies and creates a session → server sends the session ID in a cookie → browser returns the cookie on each request → server looks up the session.

**Pros** `[A 4:00]`: simple; cancel any session at once; natural fit for browsers.
**Cons** `[A 4:36]`: needs a session store (database or Redis), shared if you run several servers. A stolen cookie can impersonate the user.

### Steps

The speaker's checklist `[A 16:40]`: use HTTPS; set secure cookie attributes; regenerate the session ID after login or privilege changes; add CSRF defenses; invalidate the session on logout.

The three cookie flags `[B 6:15–10:50]`:

| Flag | Protects against | Meaning |
|---|---|---|
| `HttpOnly` | Theft | JavaScript can't read the cookie |
| `Secure` | Snooping | Sent only over HTTPS |
| `SameSite` | Forgery (CSRF) | `Strict`: own site only. `Lax`: also when a user clicks a link to you. `None`: always; avoid |

The videos show no session code. This is a **reviewer addition. Not run.**

```js
import express from "express";
import session from "express-session";
import { requireOrigin } from "./csrf.js";

const prod = process.env.NODE_ENV === "production";
const MAX_SESSION_MS = 12 * 60 * 60 * 1000;

const app = express();                          // Express 5: async errors reach the error handler
app.set("trust proxy", 1);                      // number of proxies in front of the app
app.use(express.json());
app.use(session({
  name: prod ? "__Host-sid" : "sid",
  secret: process.env.SESSION_SECRET,
  store: sessionStore,                          // Redis or database, never the default MemoryStore
  resave: false,
  saveUninitialized: false,
  rolling: true,                                // each request restarts the idle timer
  cookie: { httpOnly: true, secure: prod, sameSite: "lax", path: "/", maxAge: 30 * 60 * 1000 },
}));
app.use(requireOrigin(process.env.APP_ORIGIN)); // e.g. https://taskly.app

const regenerate = (req) => new Promise((ok, fail) => req.session.regenerate((e) => (e ? fail(e) : ok())));

app.post("/api/auth/login", loginRateLimit, async (req, res) => {
  const user = await verifyLogin(req.body);
  if (!user) return res.status(401).json({ error: "Invalid email or password" });
  await regenerate(req);                        // stops session fixation
  req.session.userId = user.id;
  req.session.startedAt = Date.now();
  res.json({ user: { name: user.name } });
});

export async function requireAuth(req, res, next) {
  const { userId, startedAt } = req.session;
  if (!userId || Date.now() - startedAt > MAX_SESSION_MS) return res.sendStatus(401);
  req.user = await findActiveUser(userId);      // fresh role and status on every request
  return req.user ? next() : res.sendStatus(401);
}

app.post("/api/auth/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie(prod ? "__Host-sid" : "sid", { path: "/", secure: prod, httpOnly: true, sameSite: "lax" });
    res.sendStatus(204);
  });
});
```

You supply `sessionStore`, `loginRateLimit`, `verifyLogin` and `findActiveUser`. The timeouts are starting points: OWASP suggests 15–30 minutes idle for low-risk apps and 2–5 minutes for high-value ones.

`csrf.js`, a **reviewer addition. Tested.**

```js
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

// Mount on every route that authenticates with a cookie.
export const requireOrigin = (allowedOrigin) => (req, res, next) =>
  SAFE.has(req.method) || req.get("Origin") === allowedOrigin ? next() : res.sendStatus(403);
```

> **Reviewer note: `SameSite` alone is not full CSRF protection.** The speaker says one `Lax` cookie leaves you "protected against forgery" `[B 17:19]`. OWASP calls it an extra layer, because:
> - `Lax` still sends the cookie on `GET` navigations, so a `GET` must never change data.
> - Sibling subdomains count as the same site.
> - The speaker says modern browsers default to `Lax` `[B 10:15]`. Chromium does; Firefox and Safari don't. **Always set it yourself.**
>
> [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

> **Reviewer note: passwords.** Neither video covers them. Hash with Argon2id (at least 19 MiB memory, 2 iterations, 1 thread). Limit login attempts and give the same error for a wrong email or password. [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)

### Tests

- [ ] Cookie shows `HttpOnly`, `Secure`, `SameSite`; `document.cookie` doesn't show it.
- [ ] Session ID changes at login.
- [ ] After logout, replaying the old cookie returns `401`.
- [ ] Idle and maximum timeouts both return `401`.
- [ ] A `POST` with a foreign or missing `Origin` returns `403`.
- [ ] Two server instances accept the same session.

---

## 4. Access token + refresh token in a browser

**Use for:** an API that serves your web app *and* clients needing a bearer token `[B 17:21]`. If you only have a same-site web app, use §3.

| Token | Lifetime | Stored | Job |
|---|---|---|---|
| Access | 15 minutes | Memory only | Sent as `Authorization: Bearer …` on API calls `[B 11:00]` |
| Refresh | 7 days | `HttpOnly; Secure; SameSite=Strict` cookie with a narrow path | Gets a new access token `[B 11:15]` |

**Flow** `[B 12:08–15:20]`

1. Login sets the refresh cookie and returns the access token in the body.
2. A page reload clears memory, so on startup the app calls the refresh endpoint before showing anything.
3. When an API call returns `401`, refresh once, then retry it.
4. Each refresh replaces the refresh token. If an old one is reused, someone has a copy: cancel all that user's sessions.
5. Logout deletes the refresh token and clears the cookie.

**Pros:** a stolen access token dies quickly; CSRF can't use it; one API serves all clients.
**Cons:** much more code; an access token can outlive logout by up to 15 minutes; needs database state for refresh tokens.

### What must change in the speaker's code

| # | Shown on screen | Problem | Fix |
|---|---|---|---|
| 1 | Refresh cookie `path: "/api/auth/refresh"` `[B 11:36, 12:20]`, but logout reads that cookie at `/logout` `[B 15:20]` | **Logout doesn't work.** The browser never sends the cookie to `/logout`, and hashing the missing value throws. Confirmed by test. | `path: "/api/auth"` |
| 2 | One `api` client with a `401` interceptor (code that sees every response first) `[B 14:04]`, also used for `/auth/login` and `/auth/refresh` | If refresh goes through that client and returns `401`, it **waits for itself forever**. With a separate refresh client, a signed-out visitor is sent to `/login`, which reloads the app and can loop. Both confirmed in simulation. | Auth calls use a client with no interceptor |
| 3 | Startup refresh calls the API directly `[B 12:40]`, bypassing the "single refresh" rule | Two refreshes at once look like theft and **sign the user out everywhere**. React Strict Mode and multiple tabs both cause this. | One shared refresh function, locked across tabs |
| 4 | Stored record has only `userId`, `tokenHash`, `expiresAt` `[B 14:40]` | Reuse can't be detected without knowing a token was used. A later slide does show a `used` status `[B 15:00]`. | Store `usedAt` |
| 5 | `jwt.verify(token, secret)` with no options `[B 6:52]` | Algorithm, issuer and audience aren't pinned | Pass all three |
| 6 | `baseURL` with `/api` in one slide `[B 6:48]` and without it in another `[B 16:40]` | The second makes calls to `/auth/refresh` miss the `/api/auth/…` routes | Keep `/api` in `baseURL` |

### Server: rotation logic

**Reviewer addition. Tested**, including reuse, expiry, two refreshes at once, and logout on one device. `rotation.js`:

```js
// Core refresh-token rotation. Node built-ins only; swap `store` for your database.
import { createHash, randomBytes } from "node:crypto";
export const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const WEEK = 7 * 24 * 60 * 60 * 1000;

export async function issue(store, userId, familyId = randomBytes(16).toString("hex"), expiresAt = Date.now() + WEEK) {
  const token = randomBytes(32).toString("base64url");
  await store.insert({ tokenHash: sha256(token), userId, familyId, expiresAt, usedAt: null });
  return { token, expiresAt };
}
export async function rotate(store, token) {
  if (typeof token !== "string" || !token) return null;
  const tokenHash = sha256(token);
  // Must be ONE atomic operation: "mark used only if it is unused and unexpired".
  const row = await store.claim(tokenHash, Date.now());
  if (row) return { userId: row.userId, ...(await issue(store, row.userId, row.familyId, row.expiresAt)) };
  const old = await store.find(tokenHash);
  if (old?.usedAt) await store.deleteUser(old.userId); // reuse: someone else has a copy
  return null;
}
export async function revoke(store, token) {
  if (typeof token !== "string" || !token) return;
  const row = await store.find(sha256(token));
  if (row) await store.deleteFamily(row.familyId);
}
```

`claim` must be a single atomic step. In MongoDB:

```js
const claim = (tokenHash, now) => refreshTokens.findOneAndUpdate(
  { tokenHash, usedAt: null, expiresAt: { $gt: now } },
  { $set: { usedAt: now } },
);
```

Add a unique index on `tokenHash` and delete rows after `expiresAt`. **Known limit:** if reuse is detected between `claim` and `insert`, the new token can survive. For high-risk apps, handle one refresh per user at a time, e.g. by locking the user's row. A plain transaction isn't enough.

### Server: routes

Based on `[B 12:20, 15:20]`, with fixes 1, 4 and 5. **Not run.**

```js
import { Router } from "express";
import jwt from "jsonwebtoken";
import { issue, rotate, revoke } from "./rotation.js";
import { requireOrigin } from "./csrf.js";

const jwtRules = { issuer: "https://api.taskly.app", audience: "taskly-api" };
const createAccessToken = (userId) => jwt.sign({}, process.env.JWT_SECRET,
  { ...jwtRules, subject: String(userId), algorithm: "HS256", expiresIn: "15m" });

const cookieOptions = { httpOnly: true, secure: true, sameSite: "strict", path: "/api/auth" };
const send = (res, userId, { token, expiresAt }) => {
  res.cookie("refreshToken", token, { ...cookieOptions, expires: new Date(expiresAt) });
  res.set("Cache-Control", "no-store").json({ accessToken: createAccessToken(userId) });
};

export const router = Router();                 // mount at /api/auth, after cookieParser() and express.json()
router.use(requireOrigin(process.env.APP_ORIGIN));

router.post("/login", loginRateLimit, async (req, res) => {
  const user = await verifyLogin(req.body);
  if (!user) return res.status(401).json({ error: "Invalid email or password" });
  send(res, user.id, await issue(store, user.id));
});

router.post("/refresh", async (req, res) => {
  const next = await rotate(store, req.cookies.refreshToken);
  if (!next) return res.clearCookie("refreshToken", cookieOptions).sendStatus(401);
  send(res, next.userId, next);
});

router.post("/logout", async (req, res) => {
  await revoke(store, req.cookies.refreshToken);
  res.clearCookie("refreshToken", cookieOptions).sendStatus(204);
});

export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.get("Authorization") ?? "").split(" ");
  let claims;
  try {
    if (scheme !== "Bearer") throw new Error("missing bearer token");
    claims = jwt.verify(token, process.env.JWT_SECRET, { ...jwtRules, algorithms: ["HS256"] });
  } catch {
    return res.sendStatus(401);
  }
  req.user = await findActiveUser(claims.sub);  // drop this lookup only if stale roles are acceptable
  return req.user ? next() : res.sendStatus(401);
}
```

`JWT_SECRET` must be long and random (e.g. `openssl rand -base64 48`). On a password change, delete all the user's refresh tokens. The speaker also rejects older access tokens `[B 5:08]`:

```js
if (payload.iat * 1000 < user.passwordChangedAt) return res.sendStatus(401);
```

### Browser: API client

Based on `[B 14:04]`, with fixes 2, 3 and 6. **Tested**: five `401`s caused one refresh, and a signed-out page load neither hung nor redirected.

```js
import axios from "axios";

const options = { baseURL: "https://api.taskly.app/api", withCredentials: true };
const authClient = axios.create(options);     // login, refresh, logout: no interceptors
export const api = axios.create(options);     // everything else

let accessToken = null;                       // memory only
let refreshPromise = null;
let onSessionExpired = () => {};
export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn; };

export async function login(form) {
  const { data } = await authClient.post("/auth/login", form);
  accessToken = data.accessToken;
}

export function refreshAccessToken() {
  // One refresh per tab (refreshPromise) and one across tabs (Web Locks).
  refreshPromise ??= navigator.locks
    .request("auth-refresh", () => authClient.post("/auth/refresh"))
    .then(({ data }) => { accessToken = data.accessToken; })
    .catch((error) => { accessToken = null; throw error; })
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function logout() {
  await authClient.post("/auth/logout");
  accessToken = null;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use((res) => res, async (error) => {
  const original = error.config;
  if (error.response?.status !== 401 || original._retry) throw error;
  original._retry = true;
  try {
    await refreshAccessToken();
  } catch {
    onSessionExpired();                       // e.g. navigate("/login")
    throw error;
  }
  return api(original);
});
```

### Browser: startup

Based on `[B 12:44]`. **Not run.**

```jsx
const [status, setStatus] = useState("loading");

useEffect(() => {
  setSessionExpiredHandler(() => setStatus("signedOut"));
  refreshAccessToken().then(() => setStatus("signedIn"), () => setStatus("signedOut"));
}, []);

if (status === "loading") return <Spinner />;
```

### Deployment trap `[B 15:33]`

Site and API on different domains (e.g. Vercel and Render) make your cookie third-party. `Lax`/`Strict` won't send it, and Safari blocks it even with `None`. **Put both on one site**, either way:

- One domain: `taskly.app` and `api.taskly.app`
- Or a Vercel rewrite `[B 16:28]`, with the browser's `baseURL` set to `/api`:

```json
{
  "rewrites": [{
    "source": "/api/:path*",
    "destination": "https://taskly-api.onrender.com/api/:path*"
  }]
}
```

With separate subdomains, also set `[B 16:36]`:

```js
app.use(cors({ origin: "https://taskly.app", credentials: true })); // exact URL, never "*"
app.set("trust proxy", 1);
```

> **Reviewer note: `trust proxy`.** The speaker says the secure cookie never gets set without it `[B 16:45]`. That's true for `express-session` (§3), which checks the connection. Express's own `res.cookie()`, used here, sets it regardless. Set it anyway, to your real number of proxies. [Express: behind proxies](https://expressjs.com/en/guide/behind-proxies.html)

> **Reviewer note: memory is safer, not safe.** The speaker says an attacker has "nothing" once the tab closes `[B 7:50]`. In this setup, a malicious script can call the refresh endpoint and copy the new access token, which works elsewhere until it expires. RFC 10017 also shows that in-memory tokens can be captured. For business apps or personal data, prefer §3. [RFC 10017 §8.4](https://www.rfc-editor.org/rfc/rfc10017.html#section-8.4)

### Tests

- [ ] `/api/auth/logout` receives the refresh cookie; `/api/tasks` doesn't.
- [ ] After logout, the old refresh token returns `401`.
- [ ] Reusing a refresh token returns `401` and ends all that user's sessions, but nobody else's.
- [ ] Five expired calls at once cause one refresh.
- [ ] Two tabs reloading together both stay signed in.
- [ ] A signed-out visitor sees the login page with no reload loop.
- [ ] Expired tokens and tokens with a wrong algorithm, issuer or audience return `401`.
- [ ] Login survives a reload on a real iPhone, on the deployed site.

---

## 5. Mobile app calling an API `[A 17:04]`

**Pros:** no reliance on cookies; short-lived access limits damage. **Cons:** you must manage refresh, storage and cancelling tokens.

1. Issue a short-lived access token and a refresh token. JWT or opaque both work; opaque suits central control.
2. Store the refresh token in the operating system's secure storage.
3. Send `Authorization: Bearer <access_token>`.
4. The API checks signature, issuer, audience and expiry, then permissions `[A 7:25]`.
5. For Google, Microsoft or similar, use their supported OAuth or OpenID Connect flow, with PKCE `[A 12:05]`. PKCE is a one-time proof that stops a stolen login code from being used.
6. Never put a client secret in the app.

> **Reviewer notes**
> - Secure storage means Keychain on iOS and Keystore-backed storage on Android.
> - `rotation.js` from §4 works here, but send the refresh token in the request body, on a **separate route** without the browser `Origin` check. Native apps don't send that header.
> - Open OAuth login in the system browser, not an embedded web view. [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.html)
> - The speaker allows a "first-party flow" with your own backend `[A 17:35]`. If you run an OAuth server, don't use its password grant: it must not be used. [RFC 9700 §2.4](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.4)

**Tests**

- [ ] No secret in the built app; no token in logs or plain preferences.
- [ ] Refresh reuse, logout and lost-device sign-out all end access.
- [ ] An expired or wrong-audience token returns `401`.

---

## 6. Several backend services `[A 17:59]`

**Pros:** each service can verify a token without a session lookup. **Cons:** you must manage keys, expiry and cancelling; a JWT isn't automatically faster `[A 8:06]`.

1. One trusted authorization server issues the tokens.
2. **Every** service validates signature, `iss` (issuer), `aud` (audience), `exp` (expiry), and scopes or permissions.
3. Don't forward one token everywhere. Each token is for one receiver, e.g. `aud: orders`, `aud: payments` `[A 18:33]`.
4. Each service enforces its own authorization rules.
5. For service-to-service calls with no user, consider OAuth's client credentials flow (`grant_type=client_credentials`) or workload identity `[A 18:46]`.

A JWT's content is readable by anyone who holds it. Never put passwords, API keys or sensitive personal data in it `[A 6:30]`.

**Reviewer addition. Not run.** Uses the `jose` library:

```js
import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://auth.example.com";
const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`)); // use your server's published address

export async function verifyForOrders(token) {
  const { payload } = await jwtVerify(token, keys, { issuer, audience: "orders", algorithms: ["RS256"] });
  if (!payload.scope?.split(" ").includes("orders:read")) throw new Error("missing scope");
  return payload;
}
```

> **Reviewer note: signing keys.** The slide shows `HS256` `[A 6:11]`, which uses one shared secret. Across services, anyone who can verify could also forge tokens. Use a public/private key pair (e.g. `RS256`), so services hold only the public key. [OWASP JWT](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html), [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html)

**Tests**

- [ ] The payment service refuses a token meant for orders.
- [ ] Missing scope, wrong issuer, expired token and unknown key are all refused.
- [ ] Key rotation works without downtime.
- [ ] A direct call that skips the gateway is still checked.

---

## 7. "Sign in with Google" and access to other services

- **Login:** OpenID Connect. Its **ID token** says who signed in `[A 11:12]`.
- **Access to data:** OAuth 2.0. Its **access token** opens a resource and isn't proof of identity `[A 11:46]`.

**Pros:** no passwords to store; users approve limited access. **Cons:** you depend on the provider, and mistakes in the protocol are serious.

**Flow** `[A 10:42, 19:06]`

1. Redirect the user to Google using the authorization code flow with PKCE.
2. The user signs in and approves the requested permissions.
3. Your server exchanges the returned code for tokens.
4. Validate the ID token: signature, issuer, audience and time claims.
5. **Create your own login state:** a session for web (§3), tokens for mobile (§5).

Always use HTTPS and exactly configured redirect URIs `[A 12:36]`. Use a maintained library; don't write the protocol yourself `[A 21:25]`.

**Reviewer addition. Not run.** Follows the `openid-client` library's [OpenID Connect example](https://github.com/panva/openid-client/blob/main/examples/oidc.ts) and adds to the §3 app:

```js
import * as client from "openid-client";

const redirect_uri = `${process.env.APP_ORIGIN}/api/auth/google/callback`; // register this exact URL
const google = await client.discovery(
  new URL("https://accounts.google.com"), process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);

app.get("/api/auth/google", async (req, res) => {
  const verifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();
  req.session.oidc = { verifier, state, nonce };
  const url = client.buildAuthorizationUrl(google, {
    redirect_uri, scope: "openid email", state, nonce,
    code_challenge: await client.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
  });
  req.session.save((error) => (error ? res.sendStatus(500) : res.redirect(url.href)));
});

app.get("/api/auth/google/callback", async (req, res) => {
  const saved = req.session.oidc;
  if (!saved) return res.sendStatus(400);
  delete req.session.oidc;                      // one use only
  let claims;
  try {
    const tokens = await client.authorizationCodeGrant(google, new URL(req.originalUrl, process.env.APP_ORIGIN), {
      pkceCodeVerifier: saved.verifier, expectedState: saved.state, expectedNonce: saved.nonce, idTokenExpected: true,
    });
    claims = tokens.claims();
  } catch {
    return res.sendStatus(401);
  }
  const user = await findOrCreateUser({ provider: "google", subject: claims.sub, email: claims.email });
  await regenerate(req);
  req.session.userId = user.id;
  req.session.startedAt = Date.now();
  req.session.save((error) => (error ? res.sendStatus(500) : res.redirect("/")));
});
```

> **Reviewer notes**
> - Identify users by `sub`, not email. Google says `sub` never changes; emails can. Don't silently link accounts because emails match. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
> - Keep this session cookie `Lax`. With `Strict`, it won't arrive when Google redirects back, and login fails.
> - The speaker recommends PKCE for browser and mobile apps `[A 12:15]`. Use it on servers too. [OWASP OAuth2](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)
> - For other services' data, request the smallest scope and keep tokens on your server. RFC 10017 strongly recommends this "Backend For Frontend" design for business apps and personal data. [RFC 10017 §6.1](https://www.rfc-editor.org/rfc/rfc10017.html#section-6.1)

**Tests**

- [ ] A changed or missing `state`, or a reused code, is refused.
- [ ] An ID token issued for another app is refused.
- [ ] An access token is refused as proof of login.
- [ ] Changing the Google email keeps the same account.
- [ ] Provider tokens never reach the browser.

---

## 8. Authorization

What the speaker covers:

- A regular user sees their own profile; an admin manages all users `[A 1:50]`.
- Tokens can carry scopes or permissions, and each service enforces its own rules `[A 18:25, 18:40]`.

**The videos stop there. Everything below is a reviewer addition**, based on [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

1. **Refuse by default.** No matching rule means no.
2. **Check on the server, on every request.** Hiding a button isn't a check.
3. **Check the specific record, not just the role.** Being allowed to read tasks doesn't mean *every* task.
4. **Take the user from the verified session or token**, never from the request body or URL.
5. **Choose the simplest model that fits:**

| Model | Rule looks like | Fits |
|---|---|---|
| Role (RBAC) | "admins can delete" | Few, stable roles |
| Relationship (ReBAC) | "the owner can edit" | Shared or user-owned content |
| Attribute (ABAC) | "same team, and the record is open" | Many conditions, multi-company apps |

Most apps need a role *plus* an ownership or team check. **Tested**, `authorize.js`:

```js
const rules = {
  "task:read":   (user, task) => task.teamId === user.teamId,
  "task:update": (user, task) => task.ownerId === user.id,
  "task:delete": (user, task) =>
    task.ownerId === user.id || (user.role === "admin" && task.teamId === user.teamId),
};

export function can(user, action, resource) {
  if (!user || !resource || !Object.hasOwn(rules, action)) return false; // deny by default
  return rules[action](user, resource) === true;
}
```

Using it (**not run**):

```js
app.delete("/api/tasks/:id", requireAuth, async (req, res) => {
  const task = await findTask(req.params.id);
  if (!can(req.user, "task:delete", task)) return res.sendStatus(404); // doesn't reveal that it exists
  await deleteTask(task.id);
  res.sendStatus(204);
});
```

For lists, filter in the database query (`{ teamId: req.user.teamId }`), not after loading.

**Tests**

- [ ] User A can't read, change or delete user B's record by changing the ID.
- [ ] An admin of one team can't touch another team's data.
- [ ] An unknown action is refused.
- [ ] Sending `role: "admin"` in a request changes nothing.
- [ ] Removing a role takes effect at the time you expect.

---

## 9. Checks for every app

**Prevent script injection (XSS).** Where you store a token isn't the defense; stopping injected scripts is `[B 8:01]`.

- Sanitize any HTML you render: `DOMPurify.sanitize(html)`. The risky pattern is Markdown passed to `dangerouslySetInnerHTML` `[B 3:34]`.
- Keep dependencies updated; run `npm audit` `[B 8:12]`.
- Add a Content Security Policy, which tells the browser which scripts may run `[B 8:16]`.

> **Reviewer note: put the policy on the page, not just the API.** The speaker adds `app.use(helmet())` in Express `[B 8:20]`. That protects pages Express serves. If Vercel serves your React app, a policy on API responses **doesn't protect the page**. Add it in `vercel.json`, then test, since it may block scripts you need:
>
> ```json
> {
>   "headers": [{
>     "source": "/(.*)",
>     "headers": [{
>       "key": "Content-Security-Policy",
>       "value": "default-src 'self'; script-src 'self'; connect-src 'self' https://api.taskly.app; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
>     }]
>   }]
> }
> ```

**The speaker's five mistakes** `[A 19:55]`

1. Assuming JWTs are always safer than sessions.
2. Assuming a JWT's content is secret.
3. Using an OAuth access token as proof of login.
4. Forgetting token theft and logout: deleting your copy doesn't cancel a stolen one.
5. Storing credentials carelessly.

Also, never invent your own cryptographic protocol `[A 21:25]`.

---

## 10. What combines, and what conflicts

| Combination | Verdict |
|---|---|
| OpenID Connect login + your own session | Good. The speaker's example for websites `[A 15:50]` |
| Session for the browser + OAuth tokens for other services | Good `[A 22:15]` |
| Sessions for web + tokens for mobile, same API | Good (reviewer view). Apply the `Origin` check only to cookie routes |
| JWT + a server-side list of cancelled tokens | Works, but loses some of the stateless benefit `[A 8:30]` |
| Refresh cookie + site and API on different domains | Breaks, especially in Safari `[B 15:33]` |
| `SameSite=None` without an extra CSRF defense | Unsafe `[B 10:28]` |
| Long-lived JWT + `localStorage` | Unsafe. The main warning of video B |

## 11. Gaps: mentioned or needed, but not explained

- **Authorization design.** Only defined in the videos; §8 fills in the basics.
- **Session code.** Recommended most, never shown. §3 adds it.
- **The refresh endpoint and `refreshAccessToken()`.** Used on screen, never shown. §4 adds both.
- **Google login code** and **mobile code.** Described only. §7 adds the first; §5 stays at step level.
- **Not covered by either video or this guide:** sign-up, email verification, password reset, multi-factor login, passkeys, API keys, audit logs, company single sign-on.

No on-screen code used here was unreadable, so nothing is marked `[unclear]`.

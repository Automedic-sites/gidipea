# OWNER-PORTAL.md: how the Gidipea sites link to the owner portal

For whoever builds or runs the owner portal (another AI or a person). Added 2026-12-06 (task OWNER-LINK-01). No secrets in this file.

## What exists today
- The lesson site (`public/index.html`) and the Shop Bay (`public/sim-preview/`) show an **"Owner portal"** link only to signed-in owners:
  - lesson site: an item in the account menu (top right, `#user-menu`), 46 px tall;
  - Shop Bay: a 46 px button in the top HUD (`#hud-owner`), next to Help.
- Sign-in is **Firebase Authentication with Google**, project **`gidipea-869ee`** (public web config in `public/firebase-config.js`; that config is not a secret and must not be changed for this). Only the lesson site signs in. It remembers the signed-in email for this origin in `localStorage["gdp-auth-email"]` (removed on sign-out) so the Shop Bay, on the same domain, can show the link too.
- The link points to `OWNER_PORTAL_URL`. Default is the placeholder **`/portal/`** (relative to the domain; nothing is served there yet).

## The one file to edit: `public/owner-config.js`
```js
window.GDP_OWNER = {
  OWNER_PORTAL_URL: '/portal/',                 // line 1 to change: the portal address
  OWNER_EMAILS: [
    'ntginvests@gmail.com',
    'automedicflorida1@gmail.com',
    '' // <- FUTURE OWNER EMAIL (empty slot) ... // line 2 to change: put the portal owner's Google email here
  ]
};
```
Exact changes:
1. **Portal address**: replace `'/portal/'` with the portal's path on this domain (for example `'/portal/'` or `'/owner/'`), or, if the portal is on another host of the automedic.autos family, its full `https://...` URL. Keep it relative when it is on the same host (house rule: no hard-coded site hosts).
2. **Owner email**: replace the empty `''` on the `FUTURE OWNER EMAIL` line with the owner's Google sign-in email in lower case, for example `'owner@example.com'`. Add more lines for more owners; remove an email to stop showing the link to that account.
3. Nothing else needs editing: `public/owner-link.js` reads this file; both pages already load it.
4. Run `python3 tests/test_owner.py` (and `scripts/test-all.sh`) before shipping.

## Access control lives on the portal, not here
- The list above **only hides or shows a link** in the browser. Anyone can type the portal URL, and anyone can edit their own browser's copy of these files. Treat it as convenience, never as security.
- The portal must enforce access itself, for example:
  - sign the user in with the same Firebase project (`gidipea-869ee`, Google provider) and check the ID token **server side** (Firebase Admin SDK `verifyIdToken`, then compare the verified `email` with `email_verified == true` against an owner list kept on the server or in a custom claim such as `owner: true`);
  - protect any data with **Firebase / Firestore security rules** keyed on `request.auth.token.email` or a custom claim, never on anything the client sends;
  - or put the portal behind an access gateway (for example Cloudflare Access) that allows only the owner accounts.
- If the portal is on a new domain or subdomain, add it in Firebase console, Authentication, Settings, **Authorized domains**, or Google sign-in will fail there.
- Never put API keys, service-account JSON, tokens or passwords in `public/` (everything there is served to every visitor) or in this repo.

## Files
| File | What |
|---|---|
| `public/owner-config.js` | the config above (the only file to edit) |
| `public/owner-link.js` | shows / hides the link (`window.GDPOwner.set(email)`; called by the lesson site's Firebase block on sign-in / sign-out) |
| `public/index.html` | loads both before `firebase-config.js`; calls `GDPOwner.set(...)` in the Google sign-in block |
| `public/sim-preview/index.html` | loads both (`../owner-config.js`, `../owner-link.js`) |
| `tests/test_owner.py` | tests: hidden for guests and non-owners, shown for owners, relative link, 46 px, cleared on sign-out |

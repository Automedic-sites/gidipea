/* Gidipea site config (OWNER-LINK-01, 2026-12-06). Loaded by index.html and sim-preview/index.html before owner-link.js.
   OWNER_PORTAL_URL: where the "Owner portal" link goes. Keep it relative to the domain (no hard-coded host) unless the portal
   lives on another host of the automedic.autos family; then put the full https URL here. Placeholder until the portal ships.
   OWNER_EMAILS: Google accounts that SEE the link (lower case). This only hides / shows a link in the browser: it is NOT access
   control. The portal itself must check who is signed in on its own server side. */
window.GDP_SITE = window.GDP_SITE || {
  OWNER_PORTAL_URL: '/portal/',
  OWNER_EMAILS: ['ntginvests@gmail.com', 'automedicflorida1@gmail.com']
};

/* Gidipea owner portal config (OWNER-LINK-01, 2026-12-06). THE ONE FILE to edit for the owner portal link.
   Read OWNER-PORTAL.md (repo top) first. Loaded by index.html and sim-preview/index.html before owner-link.js.
   - OWNER_PORTAL_URL: where the "Owner portal" link goes. Relative to the domain by default ('/portal/' is a placeholder
     until the portal ships). If the portal lives on another host of the automedic.autos family, put its full https URL here.
   - OWNER_EMAILS: Google accounts (Firebase Google sign-in, project gidipea-869ee) that SEE the link. Lower case.
     This only shows / hides a link in the browser. It is NOT access control: the portal must check the signed-in user on its
     own side (Firebase security rules and / or its server). No secrets belong in this file; it is served to every visitor. */
window.GDP_OWNER = {
  OWNER_PORTAL_URL: '/portal/',
  OWNER_EMAILS: [
    'ntginvests@gmail.com',
    'automedicflorida1@gmail.com',
    '' // <- FUTURE OWNER EMAIL (empty slot): the portal owner's Google sign-in email, lower case, e.g. 'owner@example.com'
  ]
};

/* Gidipea: "Owner portal" link (OWNER-LINK-01, 2026-12-06).
   What: shows an "Owner portal" link (to GDP_OWNER.OWNER_PORTAL_URL, owner-config.js) only when the Firebase-signed-in user's
   email is in GDP_OWNER.OWNER_EMAILS. Lesson site: a menu item in the account menu (#user-menu); index.html's Firebase block
   calls GDPOwner.set(email) on sign-in and GDPOwner.set(null) on sign-out. The Shop Bay has no sign-in of its own, so the
   lesson site keeps the signed-in email for this origin in localStorage "gdp-auth-email" (removed on sign-out) and the Shop
   Bay shows the link in its HUD from that. CLIENT-SIDE VISIBILITY ONLY: anyone can open the URL; the portal must enforce
   access itself. Who uses it: index.html and sim-preview/index.html (after owner-config.js). Integration notes: OWNER-PORTAL.md. */
(function () {
  'use strict';
  var KEY = 'gdp-auth-email';
  function cfg() { return window.GDP_OWNER || { OWNER_PORTAL_URL: '/portal/', OWNER_EMAILS: [] }; }
  function isOwner(email) {
    var e = String(email || '').trim().toLowerCase(); if (!e) return false; // empty slots in OWNER_EMAILS never match
    return (cfg().OWNER_EMAILS || []).some(function (x) { return String(x).trim().toLowerCase() === e; });
  }
  function url() { return cfg().OWNER_PORTAL_URL || '/portal/'; }
  function stored() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function link(cls, extra) {
    var a = document.createElement('a'); a.href = url(); a.className = cls; a.setAttribute('data-owner-link', ''); a.hidden = true;
    a.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>Owner portal</span>';
    if (extra) extra(a); return a;
  }
  function ensure() {
    var menu = document.getElementById('user-menu');
    if (menu && !menu.querySelector('[data-owner-link]')) {
      var a = link('x-owner', function (el) { el.setAttribute('role', 'menuitem'); });
      var hr = menu.querySelector('hr'); menu.insertBefore(a, hr || null);
    }
    var hud = document.getElementById('hud');
    if (hud && !hud.querySelector('[data-owner-link]')) {
      var b = link('hud-owner', function (el) { el.id = 'hud-owner'; el.title = 'Owner portal'; el.setAttribute('aria-label', 'Owner portal'); });
      hud.insertBefore(b, document.getElementById('b-help'));
    }
  }
  function show(email) {
    ensure(); var on = isOwner(email);
    document.querySelectorAll('[data-owner-link]').forEach(function (a) { a.hidden = !on; a.href = url(); });
    return on;
  }
  // the lesson site's Firebase block reports sign-in / sign-out here
  function set(email) {
    try { if (email) localStorage.setItem(KEY, String(email)); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ }
    return show(email);
  }
  function init() { show(stored()); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('storage', function (e) { if (e.key === KEY) show(e.newValue); });
  window.GDPOwner = { set: set, show: show, isOwner: isOwner, url: url, email: stored };
})();

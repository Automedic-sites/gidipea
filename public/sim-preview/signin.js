/* Gidipea Shop Bay: Sign in / account chip (SIGNIN-SYNC-01, 2026-12-06).
   What: a compact chip in the HUD (#hud-acct, before the help button). Guest: "Sign in" opens a small card with "Continue with
   Google" (the same Firebase project and Google popup as the lesson site, redirect fallback when the popup is blocked).
   Signed in: the avatar initial; tap for name, where progress is saved and "Sign out". While signed in, ../gdp-sync.js keeps
   the Shop Bay profile, lesson progress and the shared player layer in the account (Firestore users/{uid}), merged so nothing
   is lost; localStorage stays the offline copy.
   Loading: Firebase is NOT loaded for guests on page load (guest mode is exactly as before). It loads (../firebase-config.js
   + the compat SDK 10.12.2 from gstatic) when this browser has a signed-in session from the lesson site or this chip
   (localStorage "gdp-auth-email", kept by owner-link.js), or when the player opens the sign-in card.
   Also: reports sign-in / sign-out to GDPOwner (owner portal link) and points "gdp-progress-key" at the signed-in player's
   lesson store (guest store when signed out), the same way index.html does.
   Who uses it: sim-preview/index.html, after sim.js (which reloads its profile on "gdp-sync-merged"). Styles: signin.css.
   window.GDPSignin for tests. */
(function () {
  'use strict';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var chip = document.getElementById('hud-acct'); if (!chip) return;
  var pop = null, auth = null, app = null, user = null, booting = null, wasIn = false, busy = false;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';

  function syncState() { try { return window.GDPSync ? GDPSync.state() : 'off'; } catch (e) { return 'off'; } }
  function syncText(st) { return st === 'synced' ? 'Progress saved to your account' : st === 'syncing' ? 'Saving progress to your account\u2026' : user ? 'Progress saved on this device (account sync unavailable right now)' : 'Progress saved on this device'; }

  function render() {
    var st = syncState();
    chip.setAttribute('data-sync', st);
    if (user) {
      var name = (user.displayName || user.email || 'Member').trim(), first = name.split(/\s+/)[0], ini = esc((first.charAt(0) || 'G').toUpperCase());
      chip.setAttribute('data-state', 'in');
      chip.innerHTML = '<span class="ha-av" aria-hidden="true">' + (user.photoURL ? '<img src="' + esc(user.photoURL) + '" alt="" referrerpolicy="no-referrer">' : ini) + '</span><span class="ha-l">' + esc(first) + '</span>';
      var im = chip.querySelector('img'); if (im) im.addEventListener('error', function () { im.parentNode.textContent = (first.charAt(0) || 'G').toUpperCase(); });
      chip.setAttribute('aria-label', 'Account: ' + name + '. ' + syncText(st));
      chip.title = name + ' \u00b7 ' + syncText(st);
    } else {
      chip.setAttribute('data-state', 'out');
      chip.innerHTML = ICON + '<span class="ha-l">Sign in</span>';
      chip.setAttribute('aria-label', 'Sign in to save your progress');
      chip.title = 'Sign in to save your progress to your account';
    }
    if (pop && !pop.hidden) fill();
  }

  function fill(note) {
    if (!pop) return;
    if (user) {
      var st = syncState();
      pop.innerHTML = '<p class="ha-name">' + esc(user.displayName || 'Signed in') + '</p>' + (user.email ? '<p class="ha-mail">' + esc(user.email) + '</p>' : '') +
        '<p class="ha-sync" data-state="' + esc(st) + '">' + esc(syncText(st)) + '</p>' +
        '<button type="button" class="ghost" id="ha-out">Sign out</button>';
      pop.querySelector('#ha-out').addEventListener('click', signOut);
    } else {
      pop.innerHTML = '<p class="ha-name">Save your progress</p><p class="ha-note">Sign in so your rank, XP, badges and lessons follow you to any device. As a guest, progress stays on this device.</p>' +
        (note ? '<p class="ha-note" role="status">' + esc(note) + '</p>' : '') +
        '<button type="button" id="ha-google"' + (busy ? ' disabled' : '') + '>Continue with Google</button>';
      pop.querySelector('#ha-google').addEventListener('click', signIn);
    }
  }
  function place() {
    var r = chip.getBoundingClientRect(), w = pop.offsetWidth || 260;
    pop.style.top = Math.round(r.bottom + 6) + 'px';
    pop.style.left = Math.round(Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))) + 'px';
  }
  function openPop(note) {
    if (!pop) {
      pop = document.createElement('div'); pop.className = 'ha-pop'; pop.id = 'ha-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Account'); pop.hidden = true;
      document.body.appendChild(pop);
    }
    fill(note); pop.hidden = false; place(); chip.setAttribute('aria-expanded', 'true');
    var f = pop.querySelector('button'); if (f) f.focus();
  }
  function closePop(back) { if (!pop || pop.hidden) return; pop.hidden = true; chip.setAttribute('aria-expanded', 'false'); if (back) chip.focus(); }

  // ---------------------------------------------------------------- Firebase (lazy)
  function script(src) {
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error(src)); }; document.head.appendChild(s); });
  }
  function boot() {
    if (booting) return booting;
    booting = Promise.resolve().then(function () {
      var sandboxed = false;
      try { if (window.origin === 'null') sandboxed = true; localStorage.setItem('__gdp_t', '1'); localStorage.removeItem('__gdp_t'); } catch (e) { sandboxed = true; }
      if (sandboxed) throw new Error('sandboxed');
      if (window.firebase && typeof window.firebase.auth === 'function' && window.GDP_FIREBASE_CONFIG) return;
      return (window.GDP_FIREBASE_CONFIG ? Promise.resolve() : script('../firebase-config.js'))
        .then(function () { return window.firebase && firebase.initializeApp ? null : script(SDK + 'firebase-app-compat.js'); })
        .then(function () { return window.firebase && typeof firebase.auth === 'function' ? null : script(SDK + 'firebase-auth-compat.js'); });
    }).then(function () {
      if (!window.firebase || !window.GDP_FIREBASE_CONFIG) throw new Error('no firebase');
      app = firebase.apps && firebase.apps.length ? firebase.app() : firebase.initializeApp(window.GDP_FIREBASE_CONFIG);
      auth = firebase.auth(app);
      auth.onAuthStateChanged(changed, function () { /* ignore */ });
      try { var rr = auth.getRedirectResult(); if (rr && rr.catch) rr.catch(function () { /* shown on next tap */ }); } catch (e) { /* ignore */ }
      return auth;
    });
    booting.catch(function () { booting = null; });
    return booting;
  }
  function changed(u) {
    try {
      if (u) {
        user = u; wasIn = true;
        try { if (window.GDPOwner) GDPOwner.set(u.email || null); } catch (e) { /* ignore */ }
        lsSet('gdp-progress-key', 'gdp-progress-' + u.uid);
        try { if (window.GDPSync) GDPSync.start(u, app); } catch (e) { /* local only */ }
        closePop();
      } else {
        user = null;
        try { if (window.GDPSync) GDPSync.stop(); } catch (e) { /* ignore */ }
        try { if (window.GDPOwner) GDPOwner.set(null); } catch (e) { /* ignore */ }
        lsSet('gdp-progress-key', 'gdp-progress-guest');
        if (wasIn) { wasIn = false; try { window.dispatchEvent(new CustomEvent('gdp-sync-merged', { detail: { uid: null } })); } catch (e) { /* ignore */ } }
      }
      render();
    } catch (e) { /* never break the game */ }
  }
  function failNote(e) {
    var c = e && e.code;
    if (c === 'auth/unauthorized-domain') return 'Google sign-in isn\u2019t enabled on this web address yet. Your progress is saved on this device.';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return '';
    if (!c) return 'Sign-in isn\u2019t available right now. Your progress is saved on this device.';
    return 'Google sign-in didn\u2019t finish. Please try again.';
  }
  function signIn() {
    if (busy) return;
    var go = function () {
      var provider = new firebase.auth.GoogleAuthProvider();
      return auth.signInWithPopup(provider).catch(function (e) {
        var c = e && e.code;
        if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') return auth.signInWithRedirect(provider);
        throw e;
      });
    };
    busy = true; fill();
    var p;
    try { p = auth ? go() : boot().then(go); } catch (e) { p = Promise.reject(e); }   // already booted: popup opens inside the tap
    p.then(function () { busy = false; render(); }, function (e) { busy = false; if (!user) { var n = failNote(e); if (pop && !pop.hidden) fill(n); } });
  }
  function signOut() {
    closePop(true);
    try { if (auth) auth.signOut().catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
  }

  chip.setAttribute('aria-haspopup', 'dialog'); chip.setAttribute('aria-expanded', 'false'); chip.setAttribute('aria-controls', 'ha-pop');
  chip.addEventListener('click', function (e) {
    e.stopPropagation();
    if (pop && !pop.hidden) { closePop(true); return; }
    openPop();
    if (!user) boot().catch(function () { /* the card says so on tap */ });
  });
  // warm Firebase up before the tap so the Google popup opens inside the gesture (iPad Safari blocks it otherwise)
  ['pointerdown', 'mouseenter', 'focus'].forEach(function (ev) { chip.addEventListener(ev, function () { if (!user && !booting) boot().catch(function () { /* ignore */ }); }, { passive: true }); });
  document.addEventListener('click', function (e) { if (pop && !pop.hidden && !pop.contains(e.target) && e.target !== chip) closePop(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop && !pop.hidden) closePop(true); });
  window.addEventListener('resize', function () { if (pop && !pop.hidden) place(); });
  window.addEventListener('gdp-sync-status', render);
  // another tab signed in or out (lesson site or this chip): follow it
  window.addEventListener('storage', function (e) { if (e.key === 'gdp-auth-email' && (e.newValue ? !user : user)) boot().catch(function () { /* ignore */ }); });

  render();
  if (lsGet('gdp-auth-email') || (window.firebase && typeof window.firebase.auth === 'function')) boot().catch(function () { /* stay a guest */ });

  window.GDPSignin = { boot: boot, open: openPop, close: closePop, user: function () { return user; }, signIn: signIn, signOut: signOut };
})();

/* Gidipea look preferences (CAR-PAINT-01 + THEMES-01, 2026-12-06). Used by the lesson site (index.html) and the Shop Bay.
   One small store in localStorage "gdp-prefs" = { key: { v: value, t: ms } } (keys today: paint = the Shop Bay car paint,
   theme = the site theme). gdp-sync.js carries it to the signed-in player's account (newest choice per key wins), so a paint or
   theme picked on the iPad shows on the laptop too. Guests keep it on the device. Never holds progress. */
(function (root) {
  'use strict';
  var K = 'gdp-prefs';
  function all() { try { var o = JSON.parse(root.localStorage.getItem(K) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function get(k, dflt) { var o = all()[k]; return o && o.v != null ? o.v : dflt; }
  function set(k, v) {
    var o = all(); o[k] = { v: v, t: Date.now() };
    try { root.localStorage.setItem(K, JSON.stringify(o)); } catch (e) { /* private mode: this visit only */ }
    try { root.dispatchEvent(new CustomEvent('gdp-prefs', { detail: { key: k, value: v } })); } catch (e) { /* old browsers */ }
  }
  root.GDPPrefs = { get: get, set: set, all: all };
})(window);

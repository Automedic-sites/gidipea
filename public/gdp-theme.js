/* Gidipea site themes (THEMES-01, 2026-12-06). Loaded in the <head> of the lesson site (index.html) and the Shop Bay
   (sim-preview/index.html), right after gdp-prefs.js, so the page paints in the chosen theme (no flash).
   Founder: "three or more site themes with different colors, fonts and styles to pick from; remove purple; keep orange".
   - Three themes: 1 Garage (default: charcoal + #F6F3EE + Go Mango), 2 Steel (navy + cool grey, IBM Plex, square),
     3 Field (racing green + sage paper, Space Grotesk, rounded). Styles: gdp-themes.css (lesson site + fonts) and
     sim-preview/themes.css (Shop Bay). Orange is the accent in every theme; gold stays on the scan tool only.
   - The attribute is html[data-gdp-theme="1|2|3"] (NOT data-theme: hark-shop.css already uses data-theme).
   - Picked by ?theme=1|2|3 (remembered), the Theme switch in the Shop Bay founder tools, or GDPTheme.set(n).
     Kept in GDPPrefs "theme" (localStorage "gdp-prefs"), which gdp-sync.js carries to a signed-in player's account.
   - Header logos marked data-gdp-logo get the vector wordmark of the theme (gidipea-logo-t1|t2|t3.svg; the original
     gidipea-script-logo.png is unchanged and still used elsewhere). */
(function (root) {
  'use strict';
  var THEMES = [
    { id: '1', name: 'Garage', note: 'Charcoal, warm paper, Go Mango', head: '#16181B' },
    { id: '2', name: 'Steel', note: 'Navy, cool grey, square and technical', head: '#0F1E2E' },
    { id: '3', name: 'Field', note: 'Racing green, sage paper, rounded', head: '#0E2A21' }
  ];
  var K = 'gdp-prefs', doc = root.document, cur = '1';
  function valid(v) { v = String(v == null ? '' : v).replace(/^t/i, ''); return /^[123]$/.test(v) ? v : null; }
  function stored() {
    try { if (root.GDPPrefs) return valid(root.GDPPrefs.get('theme', null)); var o = JSON.parse(root.localStorage.getItem(K) || '{}'); return valid(o && o.theme && o.theme.v); }
    catch (e) { return null; }
  }
  function save(v) {
    if (root.GDPPrefs) { root.GDPPrefs.set('theme', v); return; }
    try { var o = JSON.parse(root.localStorage.getItem(K) || '{}') || {}; o.theme = { v: v, t: Date.now() }; root.localStorage.setItem(K, JSON.stringify(o)); } catch (e) { /* private mode: this visit only */ }
  }
  function logos() {
    [].forEach.call(doc.querySelectorAll('img[data-gdp-logo]'), function (img) {
      var src = img.getAttribute('src') || '', want = src.replace(/gidipea-logo(-t\d)?\.svg$/, 'gidipea-logo-t' + cur + '.svg');
      if (want !== src) img.setAttribute('src', want);
    });
  }
  function apply(v) {
    cur = valid(v) || '1';
    doc.documentElement.setAttribute('data-gdp-theme', cur);
    var m = doc.querySelector('meta[name="theme-color"]'), t = THEMES[+cur - 1];
    if (m && t) m.setAttribute('content', t.head);
    if (doc.body) logos();
    [].forEach.call(doc.querySelectorAll('[data-gdp-theme-pick]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-gdp-theme-pick') === cur ? 'true' : 'false'); });
  }
  // Shop Bay founder tools: a Theme switch (46 px buttons, the pressed one marked)
  function founderSwitch() {
    var box = doc.getElementById('founder-box'); if (!box || doc.getElementById('thm-switch')) return;
    var d = doc.createElement('div'); d.className = 'thm-switch'; d.id = 'thm-switch'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Site theme');
    var dot = { '1': 'background:linear-gradient(135deg,#16181B 50%,#E85920 50%)', '2': 'background:linear-gradient(135deg,#0F1E2E 50%,#E85920 50%)', '3': 'background:linear-gradient(135deg,#0E2A21 50%,#E85920 50%)' };
    d.innerHTML = '<span>Site theme (lessons + Shop Bay)</span>' + THEMES.map(function (t) {
      return '<button type="button" data-gdp-theme-pick="' + t.id + '" title="' + t.note + '" aria-pressed="false"><i aria-hidden="true" style="' + dot[t.id] + '"></i>' + t.id + ' · ' + t.name + '</button>';
    }).join('');
    box.appendChild(d);
    d.addEventListener('click', function (e) { var b = e.target.closest('button[data-gdp-theme-pick]'); if (b) set(b.getAttribute('data-gdp-theme-pick')); });
    apply(cur);
  }
  function set(v) { v = valid(v); if (!v) return cur; save(v); apply(v); try { root.dispatchEvent(new CustomEvent('gdp-theme', { detail: { theme: v } })); } catch (e) { /* old browsers */ } return v; }
  // ?theme=1|2|3 wins and is remembered; then the saved choice; then Garage
  var q = null; try { q = valid(new URLSearchParams(root.location.search).get('theme')); } catch (e) { /* no URLSearchParams */ }
  if (q && q !== stored()) save(q);
  apply(q || stored() || '1');
  function ready() { apply(cur); founderSwitch(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready); else ready();
  // a sync merge (gdp-sync.js) or another tab changed the prefs: follow them
  root.addEventListener('gdp-prefs', function (e) { var d = e && e.detail; if (d && d.key && d.key !== 'theme') return; var s = stored(); if (s && s !== cur) apply(s); });
  root.addEventListener('storage', function (e) { if (e.key === K) { var s = stored(); if (s && s !== cur) apply(s); } });
  root.GDPTheme = { list: THEMES, get: function () { return cur; }, set: set, apply: function () { apply(cur); } };
})(window);

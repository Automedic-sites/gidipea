/* Gidipea Shop Bay: wiring circuit trace (WIRING-TRACE-01, 2026-12-07).
   What: tapping any wire on a wiring sheet lights its WHOLE electrical circuit (net), not just the one drawn segment.
     Root cause of the bug: the sheets tag each drawn wire with ONE circuit id (data-circuit="COL014"), and DIA-01 lit only the
     elements carrying that id. A net is usually several circuit ids joined at a fuse output, a splice, a shared battery post or a
     ground stud (F14 feeds COL014 + COL024 + STR009 + FUE506), and the junction pieces (fuse junction riser, ground symbol,
     inline-connector chevrons) carry no id at all, and vertical <line> wires were never styled. So one short stub lit up.
   How: the net is built from the car data the engine already loaded (E.cm(config).segments: every segment's two nodes), with a
     union-find over nodes. Nodes: connector pins (one node per cavity, so it runs across mating halves and inline connectors),
     splices (CAN splice packs keep H and L apart, as the engine does), grounds, the battery posts, and a fuse's load side
     ("F14:out") vs line side ("MF1:in"). Nothing is hand-listed.
     Full path (second tap, or the Full path button): from the tapped circuit, walk through relay contacts (30<->87) and coil
     (85<->86), fuses (load side -> line side -> feed bus), and non-module parts (switches, loads, sensors) to their other pins;
     stop at control modules, the battery and ground studs. Those extra circuits draw dashed (pattern, not colour only).
     Sheet geometry: untagged junction pieces (fuse junction riser, ground symbol, inline-connector chevrons) are tagged at load
     time with the circuits of the wires they touch (a point on the wire, or a junction dot on the riser); bus-to-fuse stubs get
     data-wt-feed so Full path can light the feed.
   Who uses it: diagram-tools.js (DIA-01) calls GDPWiring.annotate(box) when a sheet loads and GDPWiring.show(...) on a tap;
   wiring-trace.css styles it. Works for #sheet (Wiring tool) and #qv-sheet (quick view). Tests: tests/test_wiring.py. */
(function () {
  'use strict';
  var models = {}, clearTimer = null;
  function eng() { return window.__sim && window.__sim.engine ? window.__sim.engine() : null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function circuitsOf(el) { return (el.getAttribute('data-circuit') || '').split(/\s+/).filter(Boolean); }
  function isPin(n) { return n.indexOf('/') > 0; }

  // ---------------------------------------------------------------- net model from the car data (per build)
  function model(cfgId) {
    if (models[cfgId]) return models[cfgId];
    var E = eng(); if (!E || !cfgId) return null;
    var cm; try { cm = E.cm(cfgId); } catch (e) { return null; }
    var p = {};
    function find(x) { if (!(x in p)) p[x] = x; while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }
    function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) p[ra] = rb; }
    function key(n, cid, isFrom) {
      if (/^SP\d/.test(n)) return n + '#' + cid;               // CAN splice pack: H and L are separate joints (same as the engine)
      if (E.fuses[n]) return n + (isFrom ? ':out' : ':in');    // a fuse: load side (circuit leaves it) vs line side (circuit lands on it)
      return n;
    }
    var segsOf = {}, nodesOf = {}, circAt = {}, rawOf = {};
    cm.segments.forEach(function (s) {
      var a = key(s.rawFrom, s.circuit, true), b = key(s.rawTo, s.circuit, false), cid = s.circuit;
      (segsOf[cid] = segsOf[cid] || []).push(s);
      [a, b].forEach(function (n, i) {
        rawOf[n] = i ? s.rawTo : s.rawFrom;
        var l = nodesOf[cid] = nodesOf[cid] || []; if (l.indexOf(n) < 0) l.push(n);
        var c = circAt[n] = circAt[n] || []; if (c.indexOf(cid) < 0) c.push(cid);
      });
      union(a, b); union('c:' + cid, a);
    });
    var netOf = {}, nets = {};
    Object.keys(segsOf).forEach(function (cid) { var r = find('c:' + cid); netOf[cid] = r; (nets[r] = nets[r] || { circuits: [], nodes: [] }).circuits.push(cid); });
    Object.keys(circAt).forEach(function (n) { var r = find(n), N = nets[r]; if (N && N.nodes.indexOf(n) < 0) N.nodes.push(n); });
    models[cfgId] = { E: E, cm: cm, cfg: cfgId, netOf: netOf, nets: nets, segsOf: segsOf, nodesOf: nodesOf, circAt: circAt, rawOf: rawOf };
    return models[cfgId];
  }
  function netFor(M, cids) {
    var out = { circuits: [], nodes: [] };
    cids.forEach(function (cid) {
      var N = M.nets[M.netOf[cid]];
      if (!N) { if (out.circuits.indexOf(cid) < 0) out.circuits.push(cid); return; } // drawn but not fitted on this build (ghost bus on NET-01): itself only
      N.circuits.forEach(function (c) { if (out.circuits.indexOf(c) < 0) out.circuits.push(c); });
      N.nodes.forEach(function (n) { if (out.nodes.indexOf(n) < 0) out.nodes.push(n); });
    });
    return out;
  }
  // what a node is, for the chip and the path walk
  function nodeKind(M, n) {
    var raw = M.rawOf[n] || n, E = M.E;
    if (/:out$|:in$/.test(n)) return 'fuse';
    if (/^SP\d/.test(raw)) return 'splice';
    if (E.grounds[raw]) return 'ground';
    if (!isPin(raw)) return /^S\d/.test(raw) ? 'splice' : 'node';
    var cn = E.connectors[raw.split('/')[0]]; if (!cn) return 'pin';
    if (cn.kind === 'inline') return 'inline';
    if (cn.kind === 'relay') return 'relay';
    var o = M.cm.connOwner[cn.id];
    if (E.modules[o]) return 'module';
    var comp = E.components[o]; if (comp && comp.type === 'battery') return 'battery';
    return 'device';
  }
  // the other side of a part this node sits on (full path walk). [] = stop here.
  var RELAY_PAIR = { '30': ['87'], '87': ['30'], '85': ['86'], '86': ['85'] };
  function across(M, n) {
    var k = nodeKind(M, n), raw = M.rawOf[n] || n, E = M.E;
    if (k === 'fuse') { var f = raw.replace(/:.*$/, ''); return /:out$/.test(n) ? [f + ':in'] : []; }
    if (k === 'relay') { var c = raw.split('/'); return (RELAY_PAIR[c[1]] || []).map(function (q) { return c[0] + '/' + q; }); }
    if (k === 'device') {
      var cn = E.connectors[raw.split('/')[0]], o = M.cm.connOwner[cn.id], comp = E.components[o];
      if (!comp || /^(ground_point|dlc)$/.test(comp.type)) return [];
      return Object.keys(cn.pins).map(function (q) { return cn.id + '/' + q; }).filter(function (q) { return q !== raw && M.circAt[q]; });
    }
    return []; // module, battery, ground, splice, inline (already one node): stop
  }
  function pathFor(M, cids) {
    var chain = cids.slice(), seen = {}, crossed = [], feeds = [];
    cids.forEach(function (c) { seen[c] = 1; });
    for (var i = 0; i < chain.length; i++) {
      (M.nodesOf[chain[i]] || []).forEach(function (n) {
        across(M, n).forEach(function (q) {
          var raw = M.rawOf[n] || n;
          if (/:in$/.test(q)) { var f = M.E.fuses[raw.replace(/:.*$/, '')]; if (f && feeds.indexOf(f.id) < 0) feeds.push(f.id); }
          var dev = nodeKind(M, n) === 'fuse' ? raw.replace(/:.*$/, '') : raw.split('/')[0]; if (crossed.indexOf(dev) < 0) crossed.push(dev);
          (M.circAt[q] || []).forEach(function (c) { if (!seen[c]) { seen[c] = 1; chain.push(c); } });
        });
      });
    }
    var nodes = []; chain.forEach(function (c) { (M.nodesOf[c] || []).forEach(function (n) { if (nodes.indexOf(n) < 0) nodes.push(n); }); });
    return { circuits: chain, nodes: nodes, crossed: crossed, feeds: feeds };
  }

  // ---------------------------------------------------------------- sheet geometry: tag the untagged junction pieces
  function pts(el) {
    if (el.tagName === 'line') return [[+el.getAttribute('x1'), +el.getAttribute('y1')], [+el.getAttribute('x2'), +el.getAttribute('y2')]];
    var d = el.getAttribute('d') || '', out = [], x = 0, y = 0, re = /([MLHVA])([^MLHVA]*)/g, m;
    while ((m = re.exec(d))) {
      var n = (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
      if (m[1] === 'M' || m[1] === 'L') { for (var i = 0; i + 1 < n.length; i += 2) { x = n[i]; y = n[i + 1]; out.push([x, y]); } }
      else if (m[1] === 'H') { n.forEach(function (v) { x = v; out.push([x, y]); }); }
      else if (m[1] === 'V') { n.forEach(function (v) { y = v; out.push([x, y]); }); }
      else if (m[1] === 'A') { for (var j = 0; j + 6 < n.length; j += 7) { x = n[j + 5]; y = n[j + 6]; out.push([x, y]); } }
    }
    return out;
  }
  function span(el) { var p = pts(el); if (!p.length) return null; var xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; }); return { x1: Math.min.apply(null, xs), x2: Math.max.apply(null, xs), y1: Math.min.apply(null, ys), y2: Math.max.apply(null, ys) }; }
  function onSpan(q, s) { var t = 0.75; return s && ((Math.abs(s.y1 - s.y2) < t && Math.abs(q[1] - s.y1) < t && q[0] >= s.x1 - t && q[0] <= s.x2 + t) || (Math.abs(s.x1 - s.x2) < t && Math.abs(q[0] - s.x1) < t && q[1] >= s.y1 - t && q[1] <= s.y2 + t)); }
  var INSIDE = 'g[data-relay],g[data-fuse],g[data-component],g[data-module],g.tp,g.pen-layer,g.wt-skip';
  function annotate(box) {
    var svg = box && box.querySelector('svg'); if (!svg || svg.getAttribute('data-wt') === '1') return;
    svg.setAttribute('data-wt', '1');
    var wires = [].slice.call(svg.querySelectorAll('path[data-circuit]:not(.wire-hit), line[data-circuit]:not(.wire-hit)')).map(function (w) { return { el: w, s: span(w), c: circuitsOf(w) }; });
    var buses = [].slice.call(svg.querySelectorAll('line[data-bus]')).map(function (b) { return { b: b.getAttribute('data-bus'), s: span(b) }; });
    var dots = [].slice.call(svg.querySelectorAll('circle')).filter(function (c) { return Math.abs(+c.getAttribute('r') - 3.6) < 0.01 && !c.closest(INSIDE); }).map(function (c) { return [+c.getAttribute('cx'), +c.getAttribute('cy')]; });
    var fuses = [].slice.call(svg.querySelectorAll('g[data-fuse] > rect')).map(function (r) { return { f: r.parentNode.getAttribute('data-fuse'), x: +r.getAttribute('x'), y: +r.getAttribute('y') + (+r.getAttribute('height') || 12) / 2 }; });
    svg.querySelectorAll('path:not([data-circuit]):not([data-bus]), line:not([data-circuit]):not([data-bus])').forEach(function (el) {
      if (el.closest(INSIDE) || !el.getAttribute('stroke') || el.getAttribute('stroke') === 'none' || /transparent/.test(el.getAttribute('stroke'))) return;
      var P = pts(el); if (!P.length) return;
      var s = span(el);
      if (el.tagName === 'line' && s && Math.abs(s.x1 - s.x2) < 0.75) dots.forEach(function (d) { if (onSpan(d, s)) P.push(d); }); // a junction riser: its dots
      var got = [];
      P.forEach(function (q) { wires.forEach(function (w) { if (onSpan(q, w.s)) w.c.forEach(function (c) { if (got.indexOf(c) < 0) got.push(c); }); }); });
      if (got.length) { el.setAttribute('data-circuit', got.join(' ')); el.classList.add('wt-join'); return; }
      // bus -> fuse stub (line side of a fuse): remember which fuse it feeds, for Full path
      var bus = null; P.forEach(function (q) { buses.forEach(function (b) { if (onSpan(q, b.s)) bus = b.b; }); });
      if (bus && s && Math.abs(s.y1 - s.y2) < 0.75) fuses.forEach(function (f) { if (Math.abs(f.y - s.y1) < 0.75 && s.x2 <= f.x + 12) { el.setAttribute('data-wt-feed', f.f); el.setAttribute('data-wt-bus', bus); } });
    });
  }

  // ---------------------------------------------------------------- show / clear on a sheet
  function barOf(box) { return box.id === 'qv-sheet' ? document.getElementById('qv-dz-info') : document.getElementById('dz-info'); }
  var LIT = ['wire-hl', 'wt-net', 'wt-tap', 'wt-path', 'wt-pin', 'wt-dev', 'wt-lab', 'wt-feed'];
  function clear(box) {
    if (!box) return;
    LIT.forEach(function (c) { box.querySelectorAll('.' + c).forEach(function (x) { x.classList.remove(c); }); });
    box.classList.remove('has-hl', 'wt-on', 'wt-full'); box.dataset.hl = ''; box.dataset.wtMode = '';
    var bar = barOf(box); if (bar) { bar.classList.add('hidden'); bar.classList.remove('wt-chip'); bar.innerHTML = ''; }
  }
  function nodeLabel(M, n) { return (M.rawOf[n] || n).replace(/:.*$/, ''); }
  function show(box, cids, mode, info) {
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
    clear(box); if (!box || !cids || !cids.length) return 0;
    var svg = box.querySelector('svg'); if (!svg) return 0;
    var M = model(svg.getAttribute('data-config') || (window.__sim && window.__sim.scenario && window.__sim.scenario.cm.id));
    var net = M ? netFor(M, cids) : { circuits: cids.slice(), nodes: [] };
    var path = M && mode === 'path' ? pathFor(M, cids) : null;
    var inNet = {}, inPath = {}, tap = {}, nodeSet = {};
    net.circuits.forEach(function (c) { inNet[c] = 1; }); cids.forEach(function (c) { tap[c] = 1; });
    if (path) path.circuits.forEach(function (c) { if (!inNet[c]) inPath[c] = 1; });
    net.nodes.concat(path ? path.nodes : []).forEach(function (n) { nodeSet[nodeLabel(M, n)] = 1; if (/:out$|:in$/.test(n)) nodeSet[n] = 1; });
    var n = 0, drawn = {};
    svg.querySelectorAll('[data-circuit]:not(.wire-hit)').forEach(function (el) {
      var cs = circuitsOf(el); cs.forEach(function (c) { drawn[c] = 1; });
      if (cs.some(function (c) { return inNet[c]; })) { el.classList.add('wire-hl', 'wt-net'); n++; if (cs.some(function (c) { return tap[c]; })) el.classList.add('wt-tap'); }
      else if (cs.some(function (c) { return inPath[c]; })) { el.classList.add('wire-hl', 'wt-path'); n++; }
    });
    // terminals at the ends: pins, fuses, relays, parts; the labels that name them
    svg.querySelectorAll('rect[data-pin]').forEach(function (r) { if (nodeSet[r.getAttribute('data-pin')]) r.classList.add('wt-pin'); });
    svg.querySelectorAll('g[data-fuse]').forEach(function (g) { var f = g.getAttribute('data-fuse'); if (f && (nodeSet[f + ':out'] || nodeSet[f + ':in'])) g.classList.add('wt-dev'); });
    svg.querySelectorAll('g[data-relay]').forEach(function (g) { var k = g.getAttribute('data-relay'); if (Object.keys(nodeSet).some(function (x) { return x.indexOf(k + '/') === 0; })) g.classList.add('wt-dev'); });
    svg.querySelectorAll('g[data-component], g[data-module]').forEach(function (g) { var cn = g.getAttribute('data-connector') || g.getAttribute('data-module'); if (g.querySelector('.wt-pin') || (path && path.crossed.indexOf(cn) >= 0)) g.classList.add('wt-dev'); });
    if (path) path.feeds.forEach(function (f) { svg.querySelectorAll('[data-wt-feed="' + f + '"]').forEach(function (s) { s.classList.add('wt-feed'); var b = svg.querySelector('line[data-bus="' + s.getAttribute('data-wt-bus') + '"]'); if (b) b.classList.add('wt-feed'); }); });
    svg.querySelectorAll('text').forEach(function (t) { var w = (t.textContent || '').trim().split(/\s+/)[0]; if (w && (inNet[w] || inPath[w] || nodeSet[w])) t.classList.add('wt-lab'); });
    box.classList.toggle('has-hl', n > 0); box.classList.add('wt-on'); box.classList.toggle('wt-full', !!path);
    box.dataset.hl = cids.join(' '); box.dataset.wtMode = mode || 'net';
    chip(box, M, cids, net, path, n, drawn, info);
    return n;
  }
  function chip(box, M, cids, net, path, n, drawn, info) {
    var bar = barOf(box); if (!bar) return;
    var c0 = cids[0], c = info ? info(c0) : null, circ = M && (M.cm.circuits[c0] || M.E.circuits[c0]), fitted = !M || !!M.segsOf[c0];
    if (!c && circ) c = { color: circ.color, fn: circ.function };
    var segs = M && (M.segsOf[c0] || (circ && circ.segments.map(function (x) { return { rawFrom: x.from, rawTo: x.to }; }))) || [], from = segs.length ? segs[0].rawFrom : '', to = segs.length ? segs[segs.length - 1].rawTo : '';
    var ids = (path ? net.circuits.concat(path.circuits.filter(function (x) { return net.circuits.indexOf(x) < 0; })) : net.circuits);
    var off = ids.filter(function (x) { return !drawn[x]; });
    var pins = [];
    (path ? path.nodes : net.nodes).forEach(function (nd) { if (!M) return; var k = nodeKind(M, nd), l = nodeLabel(M, nd); if (/^SP/.test(l)) l = l.replace(/#.*/, ''); if (pins.indexOf(l) < 0 && k !== 'node') pins.push(l); });
    var more = pins.length > 10 ? pins.length - 8 : 0, shown = more ? pins.slice(0, 8) : pins;
    bar.innerHTML =
      '<div class="wt-row1"><span class="dz-c">' + esc(cids.join(' + ')) + '</span>' + (c && c.color ? '<span class="dz-col">' + esc(c.color) + '</span>' : '') +
      '<span class="dz-fn">' + esc(c && c.fn ? c.fn : (circ ? circ.function : 'Circuit on this sheet')) + '</span>' + (fitted ? '' : '<span class="wt-off">not fitted on this build</span>') + '</div>' +
      (from ? '<div class="wt-ft"><span class="wt-k">From</span> <b>' + esc(from) + '</b> <span aria-hidden="true">→</span><span class="sr-only"> to </span> <b>' + esc(to) + '</b></div>' : '') +
      '<div class="wt-net"><span class="wt-k">' + (path ? 'Full path' : 'Whole circuit') + '</span> ' + ids.length + ' wire' + (ids.length === 1 ? '' : 's') + ': ' + esc(ids.join(', ')) +
      (off.length ? ' <span class="wt-off">(' + esc(off.join(', ')) + ' on another sheet)</span>' : '') + '</div>' +
      (pins.length ? '<div class="wt-pins"><span class="wt-k">Connectors / pins</span> ' + shown.map(function (p) { return '<code>' + esc(p) + '</code>'; }).join(' ') + (more ? ' <span class="wt-more">+' + more + ' more</span>' : '') + '</div>' : '') +
      '<div class="wt-act"><span class="dz-n">' + n + ' segment' + (n === 1 ? '' : 's') + ' lit</span>' +
      (path ? '<span class="wt-key"><i class="wt-sw s"></i>circuit <i class="wt-sw d"></i>through parts</span>' : '') +
      '<button type="button" class="wt-full-b" aria-pressed="' + (path ? 'true' : 'false') + '">' + (path ? 'Circuit only' : 'Full path') + '</button>' +
      '<button type="button" class="dz-x" aria-label="Clear the highlighted circuit">✕ Clear</button></div>';
    bar.classList.remove('hidden'); bar.classList.add('wt-chip');
    bar.querySelector('.dz-x').addEventListener('click', function () { clear(box); });
    bar.querySelector('.wt-full-b').addEventListener('click', function () { show(box, cids, path ? 'net' : 'path', info); var b = barOf(box).querySelector('.wt-full-b'); if (b) b.focus(); });
  }
  // a tap cycles: circuit -> full path -> off; another wire starts again
  function tap(box, cids, info) {
    var same = box.dataset.hl === cids.join(' ');
    if (!same) return show(box, cids, 'net', info);
    if (box.dataset.wtMode === 'net') return show(box, cids, 'path', info);
    clear(box); return 0;
  }
  // empty space clears, but wait a beat so a double-tap zoom keeps the highlight
  function clearSoon(box) { if (!box || !box.classList.contains('wt-on')) return; if (clearTimer) clearTimeout(clearTimer); clearTimer = setTimeout(function () { clearTimer = null; clear(box); }, 340); }
  function cancelClear() { if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; } }
  // keyboard: one tab stop per circuit on the sheet; Enter / Space trace, Escape clears
  function keys(box, info) {
    var svg = box.querySelector('svg'); if (!svg) return;
    var seen = {};
    svg.querySelectorAll('.wire-hit[data-circuit]').forEach(function (h) {
      var k = circuitsOf(h).join(' '); if (seen[k]) return; seen[k] = 1;
      var c = info ? info(circuitsOf(h)[0]) : null;
      h.setAttribute('tabindex', '0'); h.setAttribute('role', 'button');
      h.setAttribute('aria-label', 'Wire ' + k + (c && c.color ? ', ' + c.color : '') + (c && c.fn ? ', ' + c.fn : '') + '. Enter lights the whole circuit, again for the full path.');
    });
    if (box.getAttribute('data-wt-keys')) return; box.setAttribute('data-wt-keys', '1');
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && box.classList.contains('wt-on')) { clear(box); e.stopPropagation(); return; }
      var h = e.target.closest && e.target.closest('.wire-hit[data-circuit]');
      if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(box, circuitsOf(h), info); }
    });
  }

  window.GDPWiring = { model: model, netFor: netFor, pathFor: pathFor, annotate: annotate, show: show, clear: clear, tap: tap, clearSoon: clearSoon, cancelClear: cancelClear, keys: keys, nodeKind: nodeKind };
})();

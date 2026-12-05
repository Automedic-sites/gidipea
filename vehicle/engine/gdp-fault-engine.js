/*!
 * Gidipea Fault Engine v0.1.3 (ROADMAP Reference Vehicle step 4, 2026-12-02; v0.1.2 adds lead probing + Power Probe; v0.1.3 wires the sourced 5 V / sensor / idle / GDI / starter specs)
 * Plain JavaScript, no build step, no dependencies. Browser: window.GDPFaultEngine. Node: require().
 *
 * Inputs (all data, no code):
 *   vehicle/gidipea-car.json            the car (configs, circuits, pins, test points, expected values, 8 library faults)
 *   vehicle/engine/fault-templates.json behaviour tables (loads, monitors, drivers, comm) + parameterised fault templates
 *   vehicle/engine/gdp-dtc-subset.json  DTC text cut from data/obdex/gidipea-dtc-en.json (the full file also works)
 *
 * Every reading carries `basis`: sourced | derived | generated | physics | design | qualitative | TBD-unsourced.
 * The engine never invents a number for a TBD-source expected value: it returns value null + basis TBD-unsourced.
 * Educational model. Real vehicles differ: follow the manufacturer's procedure and specs.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GDPFaultEngine = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.3';
  var CONDITIONS = ['key_off', 'KOEO', 'cranking', 'KOER', 'load_test'];

  // ------------------------------------------------------------------ utilities
  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function rngFor(seed, key) { return mulberry32(hashStr(String(seed) + '|' + key)); }
  function gauss(r) { var u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function round(v, d) { var m = Math.pow(10, d); return Math.round(v * m) / m; }
  function presentIf(pi, cfg) {
    if (!pi) return true;
    for (var k in pi) { if (!Object.prototype.hasOwnProperty.call(pi, k)) continue; if (pi[k] && pi[k].indexOf(cfg[k]) < 0) return false; }
    return true;
  }
  function isPin(n) { return typeof n === 'string' && n.indexOf('/') > 0; }
  function connOf(pin) { return pin.split('/')[0]; }
  function digits(s) { var m = String(s).match(/(\d+)$/); return m ? parseInt(m[1], 10) : null; }
  function err(code, msg) { var e = new Error(msg); e.code = code; return e; }

  function UF() { this.p = {}; }
  UF.prototype.find = function (x) { var p = this.p; if (!(x in p)) { p[x] = x; return x; } while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
  UF.prototype.union = function (a, b) { var ra = this.find(a), rb = this.find(b); if (ra !== rb) this.p[ra] = rb; };
  UF.prototype.copy = function () { var u = new UF(); for (var k in this.p) u.p[k] = this.p[k]; return u; };

  // ------------------------------------------------------------------ engine
  function Engine(data) {
    if (!data || !data.car || !data.templates) throw err('BAD_INPUT', 'GDPFaultEngine.create needs {car, templates, dtc}');
    var car = this.car = data.car, T = this.T = data.templates;
    var self = this;
    function idx(list) { var m = {}; (list || []).forEach(function (o) { m[o.id] = o; }); return m; }
    this.circuits = idx(car.circuits); this.components = idx(car.components); this.modules = idx(car.modules);
    this.connectors = idx(car.connectors); this.tps = idx(car.test_points); this.ev = idx(car.expected_values);
    this.fuses = idx(car.fuses); this.relays = idx(car.relays); this.buses = idx(car.buses); this.faults = idx(car.faults);
    this.grounds = idx(car.grounds); this.pids = idx(car.pids);
    this.dtc = {};
    (Array.isArray(data.dtc) ? data.dtc : (data.dtc && data.dtc.codes) || []).forEach(function (d) { self.dtc[d.code] = d; });
    this.engines = idx(car.configs.engines);
    this._cm = {}; this._expand = {};
  }

  Engine.prototype.version = VERSION;
  Engine.prototype.conditions = function () { return clone(this.T.conditions); };
  Engine.prototype.dtcInfo = function (code) {
    var d = this.dtc[code];
    if (!d) return { code: code, title: 'TBD (code not in loaded DTC data)', basis: 'TBD-unsourced' };
    return { code: d.code, title: d.title, category: d.category, description: d.description, causes: d.causes, symptoms: d.symptoms, mil: d.mil, limp_mode: d.limp_mode, related: d.related, difficulty: d.difficulty, hours: d.hours };
  };
  Engine.prototype.configs = function (all) {
    return this.car.configs.list.filter(function (c) { return all || c.phase === 'v1'; }).map(function (c) { return c.id; });
  };

  // ------------------------------------------------------------------ config model
  Engine.prototype.cm = function (configId) {
    if (this._cm[configId]) return this._cm[configId];
    var entry = null; this.car.configs.list.forEach(function (c) { if (c.id === configId) entry = c; });
    if (!entry) throw err('UNKNOWN_CONFIG', 'Unknown config ' + configId);
    if (entry.phase !== 'v1') throw err('FUTURE_CONFIG', configId + ' is a future (stub) config; v1 scenarios never use it');
    var parts = configId.split('-'), cfg = { engine: parts[1], drive: parts[2], trans: parts[3] };
    var self = this, car = this.car, T = this.T;
    var cm = { id: configId, cfg: cfg, eng: this.engines[cfg.engine] };
    function pres(o) { return o && o.phase !== 'future' && presentIf(o.present_if, cfg); }
    cm.pres = pres;
    cm.components = {}; car.components.forEach(function (c) { if (pres(c)) cm.components[c.id] = c; });
    cm.modules = {}; car.modules.forEach(function (m) { if (pres(m)) cm.modules[m.id] = m; });
    cm.circuits = {}; car.circuits.forEach(function (c) { if (pres(c)) cm.circuits[c.id] = c; });
    cm.buses = {}; car.buses.forEach(function (b) { if (pres(b)) cm.buses[b.id] = b; });
    cm.tps = {}; car.test_points.forEach(function (t) { if (pres(t)) cm.tps[t.id] = t; });
    cm.connOwner = {}; car.connectors.forEach(function (c) { if (c.owner) cm.connOwner[c.id] = c.owner; });
    car.modules.forEach(function (m) { (m.connectors || []).forEach(function (cn) { cm.connOwner[cn] = m.id; }); });
    function connPresent(cn) {
      var o = cm.connOwner[cn]; if (!o) return !!self.connectors[cn];
      return !!(cm.components[o] || cm.modules[o] || self.relays[o]);
    }
    cm.connPresent = connPresent;
    cm.nodeId = function (n, circuit) { return /^SP\d/.test(n) ? n + '#' + circuit : n; };
    cm.segments = []; cm.segById = {}; cm.pinCircuit = {};
    Object.keys(cm.circuits).forEach(function (cid) {
      var c = cm.circuits[cid];
      c.segments.forEach(function (s) {
        if (s.present_if && !presentIf(s.present_if, cfg)) return;
        var ok = [s.from, s.to].every(function (n) { return !isPin(n) || connPresent(connOf(n)); });
        if (!ok) return;
        var seg = { seg: s.seg, circuit: cid, from: cm.nodeId(s.from, cid), to: cm.nodeId(s.to, cid), rawFrom: s.from, rawTo: s.to, branch: !!s.present_if, feed: c.feed_type };
        cm.segments.push(seg); cm.segById[s.seg] = seg;
        [s.from, s.to].forEach(function (n) { if (isPin(n)) cm.pinCircuit[n] = cid; });
        cm.nodeCircuit = cm.nodeCircuit || {}; cm.nodeCircuit[seg.from] = cid; cm.nodeCircuit[seg.to] = cid;
      });
    });
    // modules: supply / ign / ground / bus pins
    cm.mod = {};
    Object.keys(cm.modules).forEach(function (mid) {
      var m = cm.modules[mid], info = { id: mid, conns: m.connectors || [], supply: null, ign: null, gnd: null, supplyCircuit: null, gndCircuit: null, bus: {} };
      info.conns.forEach(function (cn) {
        var c = self.connectors[cn]; if (!c) return;
        Object.keys(c.pins).forEach(function (p) {
          var pin = cn + '/' + p, cid = (c.pins[p].circuits || [])[0], circ = cid && cm.circuits[cid]; if (!circ) return;
          if (circ.feed_type === 'BATT' && !info.supply) { info.supply = pin; info.supplyCircuit = cid; }
          else if (circ.feed_type === 'IGN-RUN' && !info.ign) info.ign = pin;
          else if (circ.feed_type === 'GND' && !info.gnd) { info.gnd = pin; info.gndCircuit = cid; }
          else if (circ.feed_type === 'CAN') {
            Object.keys(cm.buses).forEach(function (b) { var bc = cm.buses[b].circuits; if (bc.H === cid) (info.bus[b] = info.bus[b] || {}).H = pin; if (bc.L === cid) (info.bus[b] = info.bus[b] || {}).L = pin; });
          }
        });
      });
      if (!info.supply && info.ign) { info.supply = info.ign; info.supplyCircuit = cm.pinCircuit[info.ign]; info.ignOnly = true; }
      cm.mod[mid] = info;
    });
    cm.moduleOfConn = {}; Object.keys(cm.mod).forEach(function (mid) { cm.mod[mid].conns.forEach(function (cn) { cm.moduleOfConn[cn] = mid; }); });
    // drivers: module end pin + load end
    cm.drivers = {};
    Object.keys(T.drivers).forEach(function (cid) {
      var c = cm.circuits[cid]; if (!c) return;
      var segs = cm.segments.filter(function (s) { return s.circuit === cid; }); if (!segs.length) return;
      var mpin = null; segs.forEach(function (s) { [s.rawFrom, s.rawTo].forEach(function (n) { if (isPin(n) && cm.moduleOfConn[connOf(n)]) mpin = n; }); });
      if (!mpin) return;
      var side = c.feed_type === 'driver_high_side' ? 'high' : 'low';
      cm.drivers[cid] = { circuit: cid, pin: mpin, module: cm.moduleOfConn[connOf(mpin)], side: side, def: T.drivers[cid] };
    });
    // loads
    cm.loads = [];
    T.loads.forEach(function (l, i) {
      if (!cm.components[l.component] && !self.relays[l.component]) return;
      if (self.relays[l.component] && !(cm.circuits[(self.connectors[l.component].pins[l.a].circuits || [])[0]])) return;
      var a = l.a.charAt(0) === '@' ? l.a.slice(1) : l.component + '/' + l.a, b = l.b.charAt(0) === '@' ? l.b.slice(1) : l.component + '/' + l.b;
      if (isPin(a) && !cm.pinCircuit[a]) return; if (isPin(b) && !cm.pinCircuit[b]) return;
      cm.loads.push({ key: l.component + ':' + l.a + '-' + l.b, component: l.component, a: a, b: b, kind: l.kind, cyl: l.cyl, label: l.label, driver: l.driver, conn: l.component });
    });
    Object.keys(cm.mod).forEach(function (mid) { var mi = cm.mod[mid]; if (mi.supply && mi.gnd) cm.loads.push({ key: mid + ':internal', module: mid, a: mi.supply, b: mi.gnd, kind: 'module_internal', label: mid + ' internal supply', conn: connOf(mi.supply) }); });
    cm.monitors = T.monitors.filter(function (m) { return cm.circuits[m.circuit] && cm.drivers[m.circuit] && (cm.components[m.load] || self.relays[m.load]); });
    cm.sensorMonitors = T.sensor_monitors.filter(function (s) { return cm.components[s.component] && cm.pinCircuit[s.component + '/' + s.supply_pin]; });
    cm.fuseList = car.fuses.filter(function (f) { return true; });
    // fuses fitted on this build: the fuse node starts at least one wire segment present here
    cm.fuseById = {}; cm.fuseCircuits = {};
    cm.fuseList.forEach(function (f) { var cs = []; cm.segments.forEach(function (s) { if ((s.from === f.id || s.to === f.id) && cs.indexOf(s.circuit) < 0) cs.push(s.circuit); }); if (cs.length) { cm.fuseById[f.id] = f; cm.fuseCircuits[f.id] = cs; } });
    cm.relayById = {}; Object.keys(self.relays).forEach(function (r) { if (cm.loads.some(function (l) { return l.component === r; })) cm.relayById[r] = self.relays[r]; });
    this._cm[configId] = cm;
    return cm;
  };

  // ------------------------------------------------------------------ fault compilation
  function emptyMods() { return { openSeg: {}, edges: [], noLoad: {}, mod: {}, hr: {}, extraTerm: null, battery: null, gen: null, mech: {}, busShort: null, fuseOpen: {} }; }

  Engine.prototype.compileFault = function (cm, f, params) {
    var m = emptyMods(); if (!f) return m;
    var t = f.target || {}, segId = t.segment || (params && params.segment);
    function seg() {
      var s = segId && cm.segById[segId];
      if (!s && t.circuit) s = cm.segments.filter(function (x) { return x.circuit === t.circuit; })[0];
      if (!s) throw err('BAD_FAULT', 'Fault ' + f.id + ' target segment not present in ' + cm.id);
      return s;
    }
    switch (f.type) {
      case 'open':
        if (t.fuse) { if (!cm.fuseById[t.fuse]) throw err('BAD_FAULT', 'Fault ' + f.id + ' fuse ' + t.fuse + ' not on ' + cm.id); m.fuseOpen[t.fuse] = true; break; } // fuse element open, nothing shorted behind it
        m.openSeg[seg().seg] = seg().circuit; break;
      case 'short_to_ground': m.edges.push([seg().to, 'CHASSIS', 'short_gnd', seg().circuit]); break;
      case 'short_to_power': m.edges.push([seg().to, 'BAT/POS', 'short_pwr', seg().circuit]); break;
      case 'high_resistance': m.hr[seg().seg] = { circuit: seg().circuit }; break;
      case 'component_internal':
        if (f.mode === 'open_winding') { cm.loads.forEach(function (l) { if (l.component === t.component) m.noLoad[l.key] = true; }); }
        else if (t.component === 'BAT') m.battery = f.mode;
        else if (t.component === 'GEN') m.gen = f.mode;
        else m.mech[t.component] = f.mode;
        break;
      case 'module_offline': m.mod[t.module] = (params && params.mode === 'internal_failure') ? 'dead' : 'unplugged'; break;
      case 'bus_short':
        var b = cm.buses[t.bus], loc = (params && params.location) || b.backbone[1];
        m.edges.push([cm.nodeId(loc, b.circuits.H), cm.nodeId(loc, b.circuits.L), 'bus_short', t.bus]); m.busShort = t.bus; break;
      case 'extra_terminator': m.extraTerm = { bus: t.bus, module: params && params.module }; break;
      case 'mechanical': m.mech[t.component] = f.mode; break;
      default: throw err('BAD_FAULT', 'Unknown fault type ' + f.type);
    }
    return m;
  };

  // ------------------------------------------------------------------ electrical solve
  Engine.prototype.solve = function (cm, mods, cond, opts) {
    opts = opts || {};
    var T = this.T, self = this;
    var key = (T.conditions[cond] || {}).key || 'off';
    var keyOn = key === 'run' || key === 'start';
    var unplug = {}; (opts.unplug || []).forEach(function (c) { unplug[c] = true; });
    var commands = {}; (opts.command || []).forEach(function (c) { commands[c] = true; });
    var batteryConnected = !opts.batteryDisconnected;
    var relayClosed = {}, blown = Object.assign({}, mods.fuseOpen || {}), awake = {}, powered = {}, driverOn = {}, comm = null, start = false, prot = {};
    var modState = mods.mod;
    function plugged(conn) { return !unplug[conn]; }
    function loadPresent(l) {
      if (mods.noLoad[l.key]) return false;
      if (l.module) return modState[l.module] !== 'unplugged' && modState[l.module] !== 'dead' && plugged(l.conn);
      return plugged(l.conn);
    }
    var res;
    for (var iter = 0; iter < 16; iter++) {
      var uf0 = new UF();
      cm.segments.forEach(function (s) {
        if (mods.openSeg[s.seg]) return;
        uf0.union(s.from, s.to);
      });
      Object.keys(self.grounds).forEach(function (g) { var G = self.grounds[g]; if (G.phase === 'future') return; uf0.union(g, G.harness === 'ENG' ? 'BLOCK' : 'CHASSIS'); });
      uf0.union('ENGBLK/GND', 'BLOCK');
      if (keyOn && plugged('IGNSW')) { uf0.union('IGNSW/2', 'IGNSW/3'); if (key === 'start') uf0.union('IGNSW/1', 'IGNSW/3'); }
      mods.edges.forEach(function (e) { uf0.union(e[0], e[1]); });
      (opts.inject || []).forEach(function (e) { uf0.union(e[0], e[1]); }); // Power Probe: battery + or - applied to one node
      Object.keys(relayClosed).forEach(function (r) { if (relayClosed[r]) uf0.union(r + '/30', r + '/87'); });
      uf0.union('K08/87', 'IGNBUS');
      // SIG-RTN pins tie to module ground when the module is powered
      Object.keys(cm.mod).forEach(function (mid) {
        if (!powered[mid]) return; var mi = cm.mod[mid];
        mi.conns.forEach(function (cn) { var c = self.connectors[cn]; if (!c || !plugged(cn)) return; Object.keys(c.pins).forEach(function (p) { var cid = (c.pins[p].circuits || [])[0]; if (cid && cm.circuits[cid] && cm.circuits[cid].feed_type === 'SIG-RTN') uf0.union(cn + '/' + p, mi.gnd); }); });
      });
      // sources
      var info0 = classify(uf0);
      // drivers
      var uf = uf0.copy(), newDriverOn = {}, newProt = {};
      Object.keys(cm.drivers).forEach(function (cid) {
        var d = cm.drivers[cid], mi = cm.mod[d.module];
        if (!awake[d.module] || !plugged(connOf(d.pin))) return;
        var want = commands[cid] || (d.def.active_in.indexOf(cond) >= 0);
        if (d.def.logic === 'start_request') want = cond === 'cranking' && start;
        if (d.def.logic === 'run_sense') want = keyOn && info0.grounded(uf0.find('BCM-A/4'));
        if (!want) return;
        var n = uf0.find(d.pin);
        if (d.side === 'low') { if (info0.sourced(n)) { newProt[cid] = 'high'; return; } uf.union(d.pin, mi.gnd); }
        else { if (info0.grounded(n)) { newProt[cid] = 'low'; return; } uf.union(d.pin, mi.supply); }
        newDriverOn[cid] = true;
      });
      var info = classify(uf);
      // fuses blow when their output net is grounded
      var changed = false;
      cm.fuseList.forEach(function (f) { if (!blown[f.id] && info.fuseLive(f) && info.groundedRaw(uf.find(f.id))) { blown[f.id] = true; changed = true; } });
      // modules
      var newPowered = {}, newAwake = {};
      Object.keys(cm.mod).forEach(function (mid) {
        var mi = cm.mod[mid];
        if (modState[mid] === 'unplugged' || modState[mid] === 'dead' || !mi.supply || !mi.gnd) return;
        if (!mi.conns.every(plugged)) return;
        var p = info.sourced(uf.find(mi.supply)) && info.grounded(uf.find(mi.gnd));
        if (!p) return; newPowered[mid] = true;
        if (keyOn && (!mi.ign || info.sourced(uf.find(mi.ign)))) newAwake[mid] = true;
      });
      // relays
      var newRelay = {};
      cm.loads.forEach(function (l) {
        if (l.kind !== 'relay_coil' || !loadPresent(l)) return;
        var a = uf.find(l.a), b = uf.find(l.b);
        if (a !== b && info.sourced(a) && !info.grounded(a) && info.grounded(b)) newRelay[l.component] = true;
      });
      var newComm = self.commModel(cm, mods, uf, newAwake, unplug);
      var newStart = !!(newAwake.ECM && newAwake.BCM && info.grounded(uf.find('BCM-A/3')) && newComm.exchange('ECM', 'BCM'));
      var same = !changed && JSON.stringify([newPowered, newAwake, newRelay, newDriverOn, newStart, newProt]) === JSON.stringify([powered, awake, relayClosed, driverOn, start, prot]);
      powered = newPowered; awake = newAwake; relayClosed = newRelay; driverOn = newDriverOn; start = newStart; comm = newComm; prot = newProt;
      res = { uf: uf, uf0: uf0, info: info, info0: info0 };
      if (same) break;
    }
    function classify(u) {
      var batt = {}, five = {}, gnd = {}, gndRaw = {};
      if (batteryConnected) { batt[u.find('BAT/POS')] = true; gnd[u.find('BAT/NEG')] = true; }
      gndRaw[u.find('CHASSIS')] = true; gndRaw[u.find('BLOCK')] = true; gndRaw[u.find('BAT/NEG')] = true;
      function fuseInputLive(f) { return batteryConnected && !blown[f.id] && (f.supply === 'BATT' || ignLive); }
      // BATT fuses first, then IGN bus
      cm.fuseList.forEach(function (f) { if (f.supply === 'BATT' && fuseInputLive(f)) batt[u.find(f.id)] = true; });
      var ignLive = !!batt[u.find('IGNBUS')];
      cm.fuseList.forEach(function (f) { if (f.supply === 'IGN-RUN' && fuseInputLive(f)) batt[u.find(f.id)] = true; });
      // a net holding a source and ground: ground wins (blown fuse or protected driver)
      Object.keys(cm.mod).forEach(function (mid) {
        if (!awake[mid]) return; var mi = cm.mod[mid];
        mi.conns.forEach(function (cn) { var c = self.connectors[cn]; if (!c || unplug[cn]) return; Object.keys(c.pins).forEach(function (p) { var cid = (c.pins[p].circuits || [])[0]; if (cid && cm.circuits[cid] && cm.circuits[cid].feed_type === '5VREF') five[u.find(cn + '/' + p)] = true; }); });
      });
      return {
        sourced: function (n) { return !!(batt[n] || five[n]) && !gnd[n]; },
        battSourced: function (n) { return !!batt[n] && !gnd[n]; },
        five: function (n) { return !!five[n] && !batt[n] && !gnd[n]; },
        grounded: function (n) { return !!gnd[n]; },
        groundedRaw: function (n) { return !!gndRaw[n] || !!gnd[n]; },
        fuseLive: fuseInputLive
      };
    }
    res.awake = awake; res.powered = powered; res.relayClosed = relayClosed; res.driverOn = driverOn; res.blown = blown; res.comm = comm;
    res.start = start; res.prot = prot; res.cond = cond; res.keyOn = keyOn; res.unplug = unplug; res.loadPresent = loadPresent;
    // load adjacency (by net) for pull-up reasoning
    var adj = {};
    cm.loads.forEach(function (l) {
      if (!loadPresent(l)) return;
      var a = res.uf.find(l.a), b = res.uf.find(l.b); if (a === b) return;
      (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a);
    });
    res.adj = adj;
    return res;
  };

  // node state: 'gnd' | 'batt' | '5v' | 'pullup' | 'divider' | 'float'
  Engine.prototype.nodeState = function (res, node) {
    var n = res.uf.find(node), inf = res.info;
    if (inf.grounded(n)) return 'gnd';
    if (inf.battSourced(n)) return 'batt';
    if (inf.five(n)) return '5v';
    var nb = res.adj[n] || [];
    var up = nb.some(function (x) { return inf.battSourced(x) || inf.five(x); }), dn = nb.some(function (x) { return inf.grounded(x); });
    if (up && !dn) return 'pullup';
    if (up && dn) return 'divider';
    return 'float';
  };

  Engine.prototype.loadWorks = function (cm, res, l) {
    if (!l || !res.loadPresent(l)) return false;
    var a = res.uf.find(l.a), b = res.uf.find(l.b);
    return a !== b && res.info.sourced(a) && res.info.grounded(b);
  };

  // ------------------------------------------------------------------ CAN model
  Engine.prototype.commModel = function (cm, mods, uf, awake, unplug) {
    var buses = cm.buses, out = {};
    function busPins(mid, b) { return cm.mod[mid] && cm.mod[mid].bus[b]; }
    function canTalk(a, bmod, b) {
      var pa = a === 'DLC' ? dlcPins(b) : busPins(a, b), pb = bmod === 'DLC' ? dlcPins(b) : busPins(bmod, b);
      if (!pa || !pb) return false;
      if (a !== 'DLC' && (!awake[a] || unplug[connOf(pa.H)])) return false;
      if (bmod !== 'DLC' && (!awake[bmod] || unplug[connOf(pb.H)])) return false;
      var ha = uf.find(pa.H), la = uf.find(pa.L), hb = uf.find(pb.H), lb = uf.find(pb.L);
      if (ha === la) return false;                    // H shorted to L somewhere on this side
      if (ha !== hb || la !== lb) return false;        // open between them
      var gnd = [uf.find('CHASSIS'), uf.find('BLOCK'), uf.find('BAT/NEG'), uf.find('BAT/POS')];
      if (gnd.indexOf(ha) >= 0 || gnd.indexOf(la) >= 0) return false;
      return true;
    }
    function dlcPins(b) { var bus = buses[b]; if (!bus || !bus.on_dlc) return null; return { H: 'DLC/' + bus.dlc_pins[0], L: 'DLC/' + bus.dlc_pins[1] }; }
    function sharedBus(a, bmod) { var out2 = []; Object.keys(buses).forEach(function (b) { if ((a === 'DLC' ? dlcPins(b) : busPins(a, b)) && (bmod === 'DLC' ? dlcPins(b) : busPins(bmod, b))) out2.push(b); }); return out2; }
    out.canTalk = canTalk;
    out.exchange = function (a, bmod) {
      if (a === bmod) return true;
      var direct = sharedBus(a, bmod).some(function (b) { return canTalk(a, bmod, b); });
      if (direct) return true;
      if (a === 'GWM' || bmod === 'GWM' || !awake.GWM) return false;
      var ba = Object.keys(buses).filter(function (b) { return a === 'DLC' ? dlcPins(b) : busPins(a, b); });
      var bb = Object.keys(buses).filter(function (b) { return bmod === 'DLC' ? dlcPins(b) : busPins(bmod, b); });
      return ba.some(function (x) { return canTalk(a, 'GWM', x); }) && bb.some(function (y) { return canTalk('GWM', bmod, y); });
    };
    out.dlcPins = dlcPins;
    return out;
  };

  // ------------------------------------------------------------------ template expansion
  function subst(obj, b) {
    if (typeof obj === 'string') {
      var whole = obj.match(/^\{(\w+)\}$/);
      if (whole && Array.isArray(b[whole[1]])) return b[whole[1]].slice();
      var bad = false;
      var s = obj.replace(/\{(\w+)\}/g, function (_, k) { if (b[k] === undefined || b[k] === null) { bad = true; return '{' + k + '}'; } return String(b[k]); });
      if (bad) throw err('UNBOUND', 'unbound placeholder in "' + obj + '"');
      return s;
    }
    if (Array.isArray(obj)) { var out = []; obj.forEach(function (x) { var v = subst(x, b); if (Array.isArray(v) && typeof x === 'string') out.push.apply(out, v); else out.push(v); }); return out; }
    if (obj && typeof obj === 'object') { var o = {}; Object.keys(obj).forEach(function (k) { o[k] = subst(obj[k], b); }); return o; }
    return obj;
  }

  Engine.prototype.circuitEnds = function (cm, cid) {
    var segs = cm.segments.filter(function (s) { return s.circuit === cid; });
    if (!segs.length) return null;
    var froms = {}, tos = {}; segs.forEach(function (s) { froms[s.from] = (froms[s.from] || 0) + 1; tos[s.to] = (tos[s.to] || 0) + 1; });
    var start = segs[0].from, leaves = segs.filter(function (s) { return !froms[s.to]; }).map(function (s) { return s.to; });
    return { start: start, leaves: leaves, segs: segs };
  };

  Engine.prototype.downstreamPin = function (cm, node, cid) {
    if (isPin(node)) return node;
    var segs = cm.segments.filter(function (s) { return s.circuit === cid && s.from === node; });
    for (var i = 0; i < segs.length; i++) { var p = this.downstreamPin(cm, segs[i].to, cid); if (p) return p; }
    return null;
  };

  Engine.prototype.loadOnCircuit = function (cm, cid) {
    var ends = this.circuitEnds(cm, cid); if (!ends) return null;
    var nodes = {}; ends.segs.forEach(function (s) { nodes[s.from] = 1; nodes[s.to] = 1; });
    var hit = null;
    cm.loads.forEach(function (l) { if (hit || l.kind === 'module_internal' || l.kind === 'relay_coil') return; if (nodes[l.a]) hit = { load: l, pin: l.a }; else if (nodes[l.b]) hit = { load: l, pin: l.b }; });
    return hit;
  };

  Engine.prototype.activationFor = function (cm, l) {
    var T = this.T, self = this;
    if (!l) return null;
    if (l.component === 'STARTER') return { condition: 'cranking', command: [] };
    if (l.driver) return { condition: 'KOEO', command: [l.driver] };
    if (l.kind === 'heater') { var mon = cm.monitors.filter(function (m) { return m.load === l.component; })[0]; return { condition: 'KOEO', command: mon ? [mon.circuit] : [] }; }
    var feedCircuit = cm.pinCircuit[l.a];
    var seg0 = feedCircuit && cm.segments.filter(function (s) { return s.circuit === feedCircuit; })[0];
    if (seg0 && /^K\d\d\/87$/.test(seg0.rawFrom)) {
      var relay = connOf(seg0.rawFrom), m = cm.monitors.filter(function (x) { return x.load === relay; })[0];
      return { condition: 'KOEO', command: m ? [m.circuit] : [] };
    }
    var mm = cm.monitors.filter(function (x) { return x.load === l.component; })[0];
    if (mm) return { condition: 'KOEO', command: [mm.circuit] };
    return { condition: 'KOEO', command: [] };
  };

  Engine.prototype.expandTemplate = function (t, cm) {
    var self = this, out = [], sel = t.over || {}, binds = [];
    function monBinds(m) {
      var d = cm.drivers[m.circuit], ends = self.circuitEnds(cm, m.circuit);
      var loadPin = null; ends.segs.forEach(function (s) { [s.rawFrom, s.rawTo].forEach(function (n) { if (isPin(n) && connOf(n) === m.load) loadPin = n; }); });
      return { circuit: m.circuit, component: m.load, module_pin: d.pin, module_conn: connOf(d.pin), load_conn: m.load, load_pin: loadPin,
        code_open: m.codes.open, code_low: m.codes.low, code_high: m.codes.high, drives: m.drives || m.load, system: cm.circuits[m.circuit].system,
        segment: ends.segs[0].seg, n: m.cyl || digits(m.load) };
    }
    if (sel.components) {
      Object.keys(cm.components).forEach(function (cid) {
        if (cm.components[cid].type !== sel.components.type) return;
        var m = cm.monitors.filter(function (x) { return x.load === cid; })[0];
        var b = m ? monBinds(m) : { component: cid };
        b.component = cid; b.n = digits(cid); binds.push(b);
      });
    } else if (sel.monitors) {
      cm.monitors.forEach(function (m) {
        if (sel.monitors.kind && m.kind !== sel.monitors.kind) return;
        if (sel.monitors.exclude_loads && sel.monitors.exclude_loads.indexOf(m.load) >= 0) return;
        var b = monBinds(m);
        if (sel.segments === 'each') {
          self.circuitEnds(cm, m.circuit).segs.forEach(function (s) { var bb = clone(b); bb.segment = s.seg; bb.seg_from = s.from; bb.seg_to = s.to; binds.push(bb); });
        } else binds.push(b);
      });
    } else if (sel.circuits) {
      sel.circuits.ids.forEach(function (cid) {
        if (!cm.circuits[cid]) return;
        var ends = self.circuitEnds(cm, cid); if (!ends) return;
        var lo = self.loadOnCircuit(cm, cid);
        var segs = ends.segs.filter(function (s) {
          if (sel.segments === 'first') return s === ends.segs[0];
          if (sel.segments === 'trunk') return !s.branch;
          if (sel.segments === 'leaf') return s.branch && isPin(s.to) && cm.components[connOf(s.to)];
          return true;
        });
        segs.forEach(function (s) {
          var b = { circuit: cid, segment: s.seg, seg_from: s.from, seg_to: s.to, function: cm.circuits[cid].function, system: cm.circuits[cid].system,
            seg_to_pin: self.downstreamPin(cm, s.to, cid) };
          if (cm.fuseById[ends.start]) { b.fuse = ends.start; b.fuse_rating = cm.fuseById[ends.start].rating_a; }
          var l = lo && lo.load;
          if (sel.segments === 'leaf') { b.load_component = connOf(s.to); }
          else if (l) {
            var act = self.activationFor(cm, l);
            b.load_component = l.component; b.load_pin = lo.pin; b.active_condition = act.condition; b.command = act.command;
          }
          binds.push(b);
        });
      });
    } else if (sel.modules) {
      Object.keys(cm.mod).forEach(function (mid) {
        var m = cm.modules[mid], mi = cm.mod[mid];
        if (!m.lost_comm_dtc || (sel.modules.exclude || []).indexOf(mid) >= 0) return;
        var bus = Object.keys(mi.bus)[0]; if (!bus) return;
        var b = { module: mid, lost_comm_dtc: m.lost_comm_dtc, module_conn: mi.conns[0], bus: bus, bus_tp: bus === 'HS' ? 'TP-NET-01' : 'TP-NET-02',
          bus_tp_expect: (m.terminates || []).indexOf(bus) >= 0 ? 'abnormal' : 'normal', supply_pin: mi.supply, ground_pin: mi.gnd };
        if (sel.modules.feed === 'supply') { b.circuit = mi.supplyCircuit; b.segment = self.circuitEnds(cm, mi.supplyCircuit).segs[0].seg; }
        if (sel.modules.feed === 'ground') { b.circuit = mi.gndCircuit; b.segment = self.circuitEnds(cm, mi.gndCircuit).segs[0].seg; }
        binds.push(b);
      });
    } else if (sel.buses) {
      Object.keys(cm.buses).forEach(function (b) { if ((sel.buses.exclude || []).indexOf(b) >= 0 || !cm.buses[b].on_dlc) return; binds.push({ bus: b, bus_tp: b === 'HS' ? 'TP-NET-01' : 'TP-NET-02' }); });
    } else if (sel.bus_backbone) {
      Object.keys(cm.buses).forEach(function (b) {
        var bus = cm.buses[b]; if (!bus.on_dlc) return;
        ['H', 'L'].forEach(function (w) {
          var cid = bus.circuits[w], a = cm.mod[bus.backbone[0]].bus[b][w], z = cm.mod[bus.backbone[bus.backbone.length - 1]].bus[b][w];
          self.pathSegs(cm, cid, a, z).forEach(function (s) {
            binds.push({ bus: b, wire: w, circuit: cid, segment: s.seg, seg_from: s.from, seg_to: s.to, bus_tp: b === 'HS' ? 'TP-NET-01' : 'TP-NET-02' });
          });
        });
      });
    } else if (sel.fuses) {
      (sel.fuses.ids || Object.keys(cm.fuseById)).forEach(function (fid) {
        var fu = cm.fuseById[fid]; if (!fu) return;
        var cid = cm.fuseCircuits[fid][0];
        binds.push({ fuse: fid, fuse_rating: fu.rating_a, fuse_desc: fu.description, fuse_supply: fu.supply, circuit: cid, system: cm.circuits[cid].system });
      });
    } else if (sel.list) { sel.list.forEach(function (b) { binds.push(clone(b)); }); }

    binds.forEach(function (b) {
      if (t.library_equivalent) {
        var skip = Object.keys(t.library_equivalent).some(function (fid) { var eq = t.library_equivalent[fid]; return Object.keys(eq).every(function (k) { return b[k] === eq[k]; }); });
        if (skip) return;
      }
      try {
        var inst = {
          id: t.id + ':' + ((t.target && t.target.fuse) ? b.fuse : (t.target && t.target.component) ? b.component : (t.target && t.target.module) ? b.module : (t.target && t.target.bus) ? b.bus : (b.segment || b.component || b.module || b.bus || b.circuit)),
          template: t.id, name: subst(t.name, b), type: t.type, mode: t.mode, system: subst(t.system || '', b),
          target: subst(t.target, b), bindings: b, applies_to: t.applies_to || {},
          dtcs: subst(t.dtcs || [], b), expect_required: subst(t.expect_required || [], b), symptoms_extra: subst(t.symptoms || [], b),
          effects: subst(t.effects || [], b), path: subst(t.solution_path || [], b), fix: subst(t.fix || [], b), repair: subst(t.repair || '', b),
          notes: t.notes || null, source: 'template'
        };
        out.push(inst);
      } catch (e) { if (e.code !== 'UNBOUND') throw e; }
    });
    return out;
  };

  Engine.prototype.pathSegs = function (cm, cid, a, z) {
    var segs = cm.segments.filter(function (s) { return s.circuit === cid; }), adj = {};
    segs.forEach(function (s) { (adj[s.from] = adj[s.from] || []).push([s.to, s]); (adj[s.to] = adj[s.to] || []).push([s.from, s]); });
    var prev = {}, q = [a], seen = {}; seen[a] = true;
    while (q.length) { var n = q.shift(); if (n === z) break; (adj[n] || []).forEach(function (e) { if (!seen[e[0]]) { seen[e[0]] = true; prev[e[0]] = [n, e[1]]; q.push(e[0]); } }); }
    var out = [], cur = z; while (prev[cur]) { out.unshift(prev[cur][1]); cur = prev[cur][0]; }
    return out;
  };

  // all fault instances that apply to a config: library + template-generated
  Engine.prototype.faultsFor = function (configId) {
    if (this._expand[configId]) return this._expand[configId];
    var cm = this.cm(configId), self = this, out = [];
    this.car.faults.forEach(function (f) { if (self.libraryApplies(cm, f)) out.push(self.libraryInstance(f)); });
    (this.T.templates || []).forEach(function (t) { self.expandTemplate(t, cm).forEach(function (i) { if (presentIf(i.applies_to, cm.cfg)) out.push(i); }); });
    this._expand[configId] = out;
    return out;
  };

  Engine.prototype.libraryApplies = function (cm, f) {
    if (!presentIf(f.applies_to, cm.cfg)) return false;
    var t = f.target || {};
    if (t.component && !cm.components[t.component]) return false;
    if (t.circuit && !cm.circuits[t.circuit]) return false;
    if (t.module && !cm.modules[t.module]) return false;
    if (t.bus && !cm.buses[t.bus]) return false;
    return true;
  };

  Engine.prototype.libraryInstance = function (f) {
    var ov = (this.T.library_overlays || {})[f.id] || {};
    var inst = clone(f);
    inst.source = 'library'; inst.overlay = ov; inst.symptoms_extra = f.symptoms_extra || [];
    inst.path = ov.path || (f.solution_path || []).map(function (tp) { return { tp: tp, expect: 'abnormal' }; });
    inst.fix = ov.fix || [];
    if (ov.segment) inst.target = Object.assign({}, inst.target, { segment: ov.segment });
    return inst;
  };

  Engine.prototype.findFault = function (configId, faultId) {
    var list = this.faultsFor(configId);
    for (var i = 0; i < list.length; i++) if (list[i].id === faultId) return list[i];
    if (this.faults[faultId]) throw err('NOT_APPLICABLE', 'Fault ' + faultId + ' does not apply to ' + configId);
    var tid = String(faultId).split(':')[0];
    if ((this.T.templates || []).some(function (t) { return t.id === tid; })) throw err('NOT_APPLICABLE', 'Fault ' + faultId + ' does not apply to ' + configId);
    throw err('UNKNOWN_FAULT', 'Unknown fault ' + faultId);
  };

  // ------------------------------------------------------------------ scenarios
  Engine.prototype.newScenario = function (configId, faultId, seed, opts) {
    opts = opts || {};
    var cm = this.cm(configId);
    if (seed === undefined || seed === null) seed = 1;
    var fault = null;
    if (faultId === 'random') {
      var list = this.faultsFor(configId), r = rngFor(seed, 'pick:' + configId);
      fault = list[Math.floor(r() * list.length)];
    } else if (faultId) fault = this.findFault(configId, faultId);
    return new Scenario(this, cm, fault, seed, opts);
  };

  function Scenario(engine, cm, fault, seed, opts) {
    this.E = engine; this.cm = cm; this.fault = fault ? clone(fault) : null; this.seed = seed;
    this.params = this.resolveParams(opts.params || {});
    this.repaired = !fault; this.log = []; this.repairs = []; this._cache = {}; this._counts = {}; this.pprobes = []; this.unsafe = [];
    this.codes = {}; this.cycles = 0; this.cleared = false;
    this.mods = engine.compileFault(cm, this.fault, this.params);
    this.healthyMods = emptyMods();
    this.codes = this.deriveCodes(true);
  }

  Scenario.prototype.resolveParams = function (given) {
    var f = this.fault, p = {}, r = rngFor(this.seed, 'params'), cm = this.cm, E = this.E;
    if (!f) return p;
    var ov = f.overlay || {};
    Object.keys(f.params || {}).forEach(function (k) {
      var v = f.params[k];
      if (given[k] !== undefined) p[k] = given[k];
      else if (ov.default_params && ov.default_params[k] !== undefined) p[k] = ov.default_params[k];
      else if (Array.isArray(v)) p[k] = v[Math.floor(r() * v.length)];
    });
    if (ov.location_param === 'segment' && f.target.bus) { var bb = cm.buses[f.target.bus].backbone.filter(function (n) { return /^SP/.test(n); }); p.location = given.location || bb[Math.floor(r() * bb.length)]; }
    if (ov.location_param === 'module') {
      var bus = f.target.bus, cands = Object.keys(cm.mod).filter(function (m) { return cm.mod[m].bus[bus] && (cm.modules[m].terminates || []).indexOf(bus) < 0; });
      p.module = given.module || cands[Math.floor(r() * cands.length)];
    }
    Object.keys(given).forEach(function (k) { if (p[k] === undefined) p[k] = given[k]; });
    return p;
  };

  Scenario.prototype.active = function () { return !this.repaired && !!this.fault; };
  Scenario.prototype.curMods = function () { return this.active() ? this.mods : this.healthyMods; };

  Scenario.prototype.solve = function (cond, opts, healthy) {
    opts = opts || {};
    var mods = healthy ? this.healthyMods : this.curMods();
    var k = (healthy ? 'H|' : (this.active() ? 'F|' : 'R|')) + cond + '|' + (opts.unplug || []).slice().sort().join(',') + '|' + (opts.command || []).slice().sort().join(',') + '|' + (opts.batteryDisconnected ? 'bd' : '');
    if (!this._cache[k]) this._cache[k] = this.E.solve(this.cm, mods, cond, opts);
    return this._cache[k];
  };

  // ---- vehicle state: crank, start, misfire, monitors
  Scenario.prototype.vehicle = function (healthy) {
    var k = 'veh|' + (healthy ? 'H' : (this.active() ? 'F' : 'R'));
    if (this._cache[k]) return this._cache[k];
    var E = this.E, cm = this.cm, self = this, mods = healthy ? this.healthyMods : this.curMods();
    var koeo = this.solve('KOEO', {}, healthy), crank = this.solve('cranking', {}, healthy);
    var v = { monitors: {}, sensors: {}, deadCyl: [], symptoms: [] };
    // driver monitors (KOEO, driver off, read on the wiring without driver links)
    cm.monitors.forEach(function (m) {
      var d = cm.drivers[m.circuit];
      if (!koeo.awake[m.module]) { v.monitors[m.id] = 'no_module'; return; }
      var n = koeo.uf.find(d.pin), st;
      if (koeo.info.grounded(n)) st = 'low';
      else if (koeo.info.battSourced(n)) st = 'high';
      else { var nb = koeo.adj[n] || []; st = nb.some(function (x) { return koeo.info.battSourced(x); }) ? 'ok' : 'open'; }
      v.monitors[m.id] = st;
    });
    cm.sensorMonitors.forEach(function (s, i) {
      var key = s.component + ':' + s.supply_pin;
      if (!koeo.awake.ECM) { v.sensors[key] = 'no_module'; return; }
      var sp = koeo.uf.find(s.component + '/' + s.supply_pin), rp = koeo.uf.find(s.component + '/' + s.return_pin);
      var supOk = s.supply === '5V' ? koeo.info.five(sp) : koeo.info.battSourced(sp);
      var retOk = koeo.info.grounded(rp);
      v.sensors[key] = !supOk ? 'supply_lost' : (!retOk ? 'return_lost' : 'ok');
    });
    var starterS = cm.loads.filter(function (l) { return l.component === 'STARTER' && l.kind === 'solenoid'; })[0];
    var starterM = cm.loads.filter(function (l) { return l.component === 'STARTER' && l.kind === 'starter_motor'; })[0];
    v.cranks = !!(starterS && E.loadWorks(cm, crank, starterS) && E.loadWorks(cm, crank, starterM));
    var hrStarter = Object.keys(mods.hr).some(function (s) { return ['STR002', 'STR010', 'STR011'].indexOf(mods.hr[s].circuit) >= 0; });
    v.slowCrank = v.cranks && (hrStarter || mods.battery === 'weak');
    var fp = cm.loads.filter(function (l) { return l.component === 'FP'; })[0];
    v.fuelPump = !!(fp && E.loadWorks(cm, crank, fp));
    var ckpKey = 'CKP:2', ckpSig = crank.uf.find('CKP/1') === crank.uf.find('ECM-C/7');
    v.ckp = v.sensors[ckpKey] === 'ok' && ckpSig;
    var ncyl = cm.eng.cylinders, inj = cm.eng.injection;
    for (var n = 1; n <= ncyl; n++) {
      var coil = cm.loads.filter(function (l) { return l.component === 'COIL' + n; })[0];
      var spark = coil && E.loadWorks(cm, crank, coil) && v.monitors['MON-COIL' + n] === 'ok';
      var fuel = true, pfiDead = false;
      if (inj.indexOf('PFI') >= 0) {
        var injL = cm.loads.filter(function (l) { return l.component === 'INJ' + n; })[0];
        var injOk = injL && E.loadWorks(cm, crank, injL) && v.monitors['MON-INJ' + n] === 'ok';
        if (!injOk) { pfiDead = true; if (inj.indexOf('GDI') < 0) fuel = false; }
        if (v.monitors['MON-INJ' + n] === 'low') fuel = false; // held open: cylinder floods
      }
      if (!spark || !fuel) v.deadCyl.push(n);
      else if (pfiDead) (v.pfiOnly = v.pfiOnly || []).push(n);
    }
    v.ecm = !!koeo.awake.ECM;
    v.starts = v.cranks && v.fuelPump && v.ckp && v.ecm && v.deadCyl.length < ncyl / 2;
    v.runs = v.starts;
    v.mafDead = v.sensors['MAF:1'] && v.sensors['MAF:1'] !== 'ok';
    v.reducedPower = ['ETB:5', 'APP:3', 'APP:5'].some(function (k2) { return v.sensors[k2] && v.sensors[k2] !== 'ok'; });
    v.koeo = koeo;
    this._cache[k] = v;
    return v;
  };

  // ---- DTC derivation
  Scenario.prototype.deriveCodes = function (initial) {
    var E = this.E, cm = this.cm, self = this, f = this.active() ? this.fault : null;
    var v = this.vehicle(false), koeo = v.koeo, comm = koeo.comm;
    var out = {}; // code -> {code, set, modules, origin}
    function add(code, set, mods, origin) {
      if (!code) return;
      if (Array.isArray(code)) { code.forEach(function (c) { add(c, set, mods, origin); }); return; }
      var o = out[code] || (out[code] = { code: code, set: set, modules: [], origin: origin });
      if (set === 'required') o.set = 'required';
      (mods || []).forEach(function (m) { if (o.modules.indexOf(m) < 0) o.modules.push(m); });
    }
    if (f) {
      cm.monitors.forEach(function (m) { var st = v.monitors[m.id]; if (st === 'open' || st === 'low' || st === 'high') add(m.codes[st], 'required', ['ECM'], 'monitor ' + m.id); });
      cm.sensorMonitors.forEach(function (s) { var st = v.sensors[s.component + ':' + s.supply_pin]; if (st === 'supply_lost') add(s.code_supply_lost, 'required', ['ECM'], 'sensor ' + s.component); if (st === 'return_lost') add(s.code_return_lost, 'required', ['ECM'], 'sensor ' + s.component); });
      if (v.runs) v.deadCyl.concat(v.pfiOnly || []).forEach(function (n) { add('P030' + n, 'possible', ['ECM'], 'misfire'); });
      // lost communication, by the comm-expectation table
      var exp = E.T.comm_expects || {};
      Object.keys(exp).forEach(function (a) {
        if (!cm.modules[a] || !koeo.awake[a]) return;
        exp[a].forEach(function (b) {
          if (!cm.modules[b] || !cm.modules[b].lost_comm_dtc) return;
          if (!comm.exchange(a, b)) add(cm.modules[b].lost_comm_dtc, 'required', [a], 'lost comm ' + a + '->' + b);
        });
      });
      // bus-level codes when a bus is shorted or split
      Object.keys(cm.buses).forEach(function (b) {
        var bc = (E.T.bus_codes || {})[b]; if (!bc) return;
        var bus = cm.buses[b], h = koeo.uf.find(cm.mod[bus.backbone[0]].bus[b].H), l = koeo.uf.find(cm.mod[bus.backbone[0]].bus[b].L);
        if (h === l || self.mods.busShort === b) { var keeper = koeo.awake.GWM ? 'GWM' : 'ECM'; add(bc.bus, 'possible', [keeper], 'bus ' + b + ' short'); if (bc.bus_off) add(bc.bus_off, 'possible', [keeper], 'bus off'); }
      });
      // fault-declared codes (library and template)
      (f.dtcs || []).forEach(function (d) {
        if (d.if && !presentIf(d.if, cm.cfg)) return;
        if (d.if_param && !Object.keys(d.if_param).every(function (k) { return self.params[k] === d.if_param[k]; })) return;
        add(d.code, d.set || 'required', null, 'fault');
      });
      // place codes and resolve 'possible'
      var r = rngFor(this.seed, 'dtc:' + (f.id || ''));
      Object.keys(out).sort().forEach(function (code) {
        var o = out[code];
        if (!o.modules.length) o.modules = self.placeCode(code, koeo);
        if (o.set === 'possible') o.present = r() < 0.6; else o.present = true;
        if (!o.modules.length) o.present = false;
      });
    }
    var codes = {};
    Object.keys(out).forEach(function (c) { if (out[c].present) codes[c] = { code: c, set: out[c].set, modules: out[c].modules, status: initial ? 'confirmed' : 'pending', origin: out[c].origin }; });
    this._derived = out;
    return codes;
  };

  Scenario.prototype.placeCode = function (code, koeo) {
    var cm = this.cm, E = this.E, comm = koeo.comm;
    var lost = null; Object.keys(cm.modules).forEach(function (m) { if (cm.modules[m].lost_comm_dtc === code) lost = m; });
    if (lost) {
      var exp = E.T.comm_expects || {}, alive = Object.keys(cm.modules).filter(function (a) { return koeo.awake[a] && a !== lost && !comm.exchange(a, lost); });
      var pref = alive.filter(function (a) { return (exp[a] || []).indexOf(lost) >= 0; });
      return (pref.length ? pref : alive.slice(0, 1));
    }
    if (/^U/.test(code)) return koeo.awake.GWM ? ['GWM'] : (koeo.awake.ECM ? ['ECM'] : []);
    if (/^P/.test(code)) return koeo.awake.ECM ? ['ECM'] : [];
    if (/^C/.test(code)) return koeo.awake.EBCM ? ['EBCM'] : [];
    if (/^B/.test(code)) return koeo.awake.BCM ? ['BCM'] : [];
    return [];
  };

  Scenario.prototype.requiredCodes = function () {
    var out = this._derived || {}, f = this.fault, res = [];
    Object.keys(out).forEach(function (c) { if (out[c].set === 'required' && out[c].modules.length) res.push(c); });
    return res.sort();
  };

  // ---- scan tool
  Scenario.prototype.scanCodes = function () {
    this.log.push({ tp: 'SCAN', t: this.log.length });
    var E = this.E, cm = this.cm, self = this, res = this.solve('KOEO', {});
    var dlc16 = res.info.battSourced(res.uf.find('DLC/16')), dlcGnd = res.info.grounded(res.uf.find('DLC/4')) || res.info.grounded(res.uf.find('DLC/5'));
    if (!dlc16 || !dlcGnd) return { tool_powered: false, note: 'Scan tool does not power up: no battery voltage or ground at the DLC (pins 16 / 4-5).', modules: [], mil: this.mil() };
    var mods = Object.keys(cm.modules).map(function (mid) {
      var responds = res.comm.exchange('DLC', mid);
      var dt = [];
      if (responds) Object.keys(self.codes).forEach(function (c) { var o = self.codes[c]; if (o.modules.indexOf(mid) >= 0) { var info = E.dtcInfo(c); dt.push({ code: c, title: info.title, status: o.status, mil: !!info.mil }); } });
      return { module: mid, name: cm.modules[mid].name, bus: Object.keys(cm.mod[mid].bus).join('+'), responds: responds, dtcs: dt };
    });
    return { tool_powered: true, condition: 'KOEO', modules: mods, mil: this.mil(), freeze_frame: this.freezeFrame() };
  };

  Scenario.prototype.mil = function () {
    var E = this.E, self = this, on = false, reason = [];
    Object.keys(this.codes).forEach(function (c) { var o = self.codes[c]; if (o.status === 'confirmed' && o.modules.indexOf('ECM') >= 0 && E.dtcInfo(c).mil) { on = true; reason.push(c); } });
    var k = this.solve('KOEO', {});
    if (k.awake.IPC && !k.comm.exchange('IPC', 'ECM')) { on = true; reason.push('cluster lost ECM data (lamp defaults on; design choice)'); }
    return { on: on, reason: reason };
  };

  // Freeze frame: only values the model can stand behind. A PID with no sourced or physics value is left out (listed in `hidden`), never shown as a placeholder.
  Scenario.prototype.freezeFrame = function () {
    var self = this, ecmCodes = Object.keys(this.codes).filter(function (c) { return /^P/.test(c) && self.codes[c].status === 'confirmed' && self.codes[c].modules.indexOf('ECM') >= 0; }).sort();
    if (!ecmCodes.length) return null;
    var v = this.vehicle(false), cond = v.runs ? 'KOER' : (v.cranks ? 'cranking' : 'KOEO');
    var ff = { dtc: ecmCodes[0], condition: cond, values: {}, hidden: [] };
    if (cond === 'KOEO') ff.values.RPM = { value: 0, unit: 'rpm', basis: 'physics', note: 'engine not turning when the code set' };
    else if (cond === 'KOER' && this.cm.tps['TP-IGN-04']) { var ir = this.idleRpm('ff:RPM'); if (typeof ir.value === 'number') ff.values.RPM = { value: ir.value, unit: 'rpm', basis: ir.basis, ref: ir.ref }; else ff.hidden.push('RPM'); }
    else ff.hidden.push('RPM'); // cranking rpm is not sourced
    var tps = { ECT_F: 'TP-COL-01', MAF_GPS: 'TP-AIR-01', FUEL_TRIM_TOTAL: 'TP-FUE-06' };
    Object.keys(tps).forEach(function (k) {
      if (!self.cm.tps[tps[k]]) return;
      if (cond !== 'KOER') {
        if (k === 'MAF_GPS' && cond === 'KOEO') ff.values[k] = { value: 0, unit: 'g/s', basis: 'physics', note: 'engine not turning: no airflow' };
        else ff.hidden.push(k);
        return;
      }
      var r = self.reading(tps[k], 'KOER', {}, 'ff');
      if (r.value == null || typeof r.value !== 'number') { ff.hidden.push(k); return; }
      ff.values[k] = { value: r.value, unit: r.unit, basis: r.basis };
    });
    var bv = this.supplyV(cond);
    ff.values.ECM_BATT_V = { value: round(bv.value, 1), unit: 'V', basis: bv.basis, ref: bv.ref };
    return ff;
  };

  Scenario.prototype.clearCodes = function () {
    var self = this, res = this.solve('KOEO', {}), cleared = [], kept = [];
    Object.keys(this.codes).forEach(function (c) {
      var o = self.codes[c], reach = o.modules.some(function (m) { return res.comm.exchange('DLC', m); });
      if (reach) { cleared.push(c); delete self.codes[c]; } else kept.push(c);
    });
    this.cleared = true; this.cycles = 0;
    this.log.push({ tp: 'CLEAR', t: this.log.length });
    return { cleared: cleared, not_reachable: kept, mil: this.mil() };
  };

  Scenario.prototype.drive = function (cycles) {
    cycles = cycles || 1; var self = this;
    for (var i = 0; i < cycles; i++) {
      this.cycles++;
      var fresh = this.deriveCodes(false);
      Object.keys(fresh).forEach(function (c) {
        var o = self.codes[c];
        if (!o) { fresh[c].status = /^U/.test(c) ? 'confirmed' : 'pending'; self.codes[c] = fresh[c]; }
        else if (o.status === 'pending') o.status = 'confirmed';
      });
    }
    return { cycles: this.cycles, codes: Object.keys(this.codes).map(function (c) { return { code: c, status: self.codes[c].status, modules: self.codes[c].modules }; }), mil: this.mil() };
  };

  // ---- symptoms
  Scenario.prototype.symptoms = function () {
    var E = this.E, cm = this.cm, self = this, v = this.vehicle(false), out = [];
    function add(text, source) { if (!out.some(function (s) { return s.text === text; })) out.push({ text: text, source: source }); }
    if (!v.cranks) add('No crank', 'derived');
    else if (v.slowCrank) add('Slow crank', 'derived');
    else if (!v.starts) add('Cranks but does not start', 'derived');
    if (v.runs) {
      v.deadCyl.forEach(function (n) { add('Misfire cylinder ' + n, 'derived'); });
      if (v.deadCyl.length) add('Rough idle', 'derived');
      if (v.mafDead) add('Hesitation; engine runs on MAP fallback', 'derived');
      if (v.reducedPower) add('Reduced engine power (limp mode)', 'derived');
    }
    var koer = v.runs ? this.solve('KOER', {}) : null, koeo = v.koeo;
    cm.loads.forEach(function (l) {
      if (l.kind === 'motor' && /^FAN/.test(l.component) && koer && !E.loadWorks(cm, koer, l)) add(l.label + ' inoperative; engine may overheat in traffic', 'derived');
      if (l.kind === 'motor' && /^FAN/.test(l.component) && E.loadWorks(cm, koeo, l)) add(l.label + ' runs whenever the key is on', 'derived');
      if (l.component === 'FP' && E.loadWorks(cm, koeo, l)) add('Fuel pump runs continuously with the key on', 'derived');
      if (l.kind === 'lamp') { var on = self.solve('KOEO', { command: [l.driver] }); if (!E.loadWorks(cm, on, l)) add(l.label + ' inoperative', 'derived'); }
    });
    var silent = Object.keys(cm.modules).filter(function (m) { return !koeo.comm.exchange('DLC', m); });
    if (silent.length) add('No communication at the DLC with: ' + silent.join(', '), 'derived');
    var dead = Object.keys(cm.modules).filter(function (m) { return !koeo.awake[m]; });
    dead.forEach(function (m) { ((E.T.module_symptoms || {})[m] || []).forEach(function (s) { if (!/No crank/.test(s) || !v.cranks) add(s, 'module ' + m); }); });
    if (this.mil().on) add('Check engine light on', 'derived');
    if (this.active()) (this.fault.symptoms_extra || []).forEach(function (s) { add(s, 'fault'); });
    var codeSym = [];
    Object.keys(this.codes).forEach(function (c) { (E.dtcInfo(c).symptoms || []).forEach(function (s) { codeSym.push({ code: c, text: s, source: 'OBDex' }); }); });
    return { complaint: out.length ? out[0].text : 'No complaint: the car works normally', symptoms: out, code_symptoms: codeSym };
  };

  // ---- readings
  Scenario.prototype.supplyV = function (cond, healthy) {
    var sv = this.E.T.supply_voltage, mods = healthy ? this.healthyMods : this.curMods();
    if (cond === 'KOER') {
      if (mods.gen) { var ef = this.effectFor('TP-CHG-01', 'KOER'); if (ef && ef.reading) return { value: ef.reading.value, basis: ef.basis, ref: ef.ref }; }
      return sv.charging;
    }
    if (cond === 'cranking') return mods.battery === 'weak' ? sv.cranking_weak : sv.cranking;
    if (cond === 'load_test') return mods.battery === 'weak' ? { value: 8.9, basis: 'generated', ref: 'BAT-4' } : sv.load_test;
    return mods.battery === 'weak' ? sv.rest_weak : sv.rest;
  };

  Scenario.prototype.noise = function (unit, key) {
    var n = this.E.T.noise[unit] || 0; this._counts[key] = (this._counts[key] || 0) + 1;
    var r = rngFor(this.seed, key + '#' + this._counts[key]);
    return gauss(r) * n;
  };

  Scenario.prototype.effectFor = function (tp, cond) { return this.effectsFor(tp, cond)[0] || null; };

  Scenario.prototype.effectsFor = function (tp, cond) {
    if (!this.active()) return [];
    var f = this.fault, self = this;
    return (f.effects || []).filter(function (e) {
      if (e.tp !== tp) return false;
      var ec = typeof e.condition === 'string' ? { condition: e.condition } : self.whenToCondition(e.when, tp);
      if (ec.condition !== cond) return false;
      if (ec.param && self.params[ec.param[0]] !== ec.param[1]) return false;
      e._variant = ec.variant; return true;
    });
  };

  Scenario.prototype.whenToCondition = function (when, tp) {
    var t = this.cm.tps[tp], base = preToCond(t ? t.precondition : 'KOEO');
    if (!when) return { condition: base };
    var w = String(when);
    var pm = w.match(/^(\w+)=(\S+)$/); if (pm) return { condition: base, param: [pm[1], pm[2]] };
    if (/crank/.test(w)) return { condition: 'cranking' };
    if (/2,?500/.test(w)) return { condition: 'KOER', variant: 'rpm2500' };
    if (/idle|driv|running/.test(w)) return { condition: 'KOER', variant: 'idle' };
    return { condition: base };
  };

  function preToCond(p) {
    p = String(p || '');
    if (/cranking/.test(p)) return 'cranking';
    if (/KOER/.test(p)) return 'KOER';
    if (/KOEO/.test(p)) return 'KOEO';
    if (/battery >= 70|load/.test(p)) return 'load_test';
    return 'key_off';
  }

  Scenario.prototype.measure = function (tp, condition, opts) {
    opts = opts || {};
    var r = this.reading(tp, condition, opts, 'm');
    this.log.push({ tp: tp, condition: r.condition, t: this.log.length });
    return r;
  };

  Scenario.prototype.healthyReading = function (tp, condition, opts) {
    var save = { repaired: this.repaired, counts: this._counts };
    this.repaired = true; this._counts = {};
    try { return this.reading(tp, condition, opts || {}, 'h'); } finally { this.repaired = save.repaired; this._counts = save.counts; }
  };

  Scenario.prototype.reading = function (tp, condition, opts, stream) {
    opts = opts || {};
    var cm = this.cm, t = cm.tps[tp];
    if (!t && /^TP-/.test(tp)) { if (this.E.tps[tp]) return na(tp, condition, tp + ' does not exist on ' + cm.id); throw err('UNKNOWN_TP', 'Unknown test point ' + tp); }
    var cond = condition || (t ? preToCond(t.precondition) : 'KOEO');
    if (CONDITIONS.indexOf(cond) < 0) throw err('BAD_CONDITION', 'Condition must be one of ' + CONDITIONS.join(', '));
    var key = stream + ':' + tp + '@' + cond + '|' + (opts.unplug || []).join(',') + '|' + (opts.command || []).join(',');
    var r;
    if (/^R:/.test(tp)) r = this.readResistance(tp.slice(2), cond, key);
    else if (/^PIN:/.test(tp)) r = this.readPin(tp.slice(4), cond, opts, key);
    else if (/^CONT:/.test(tp)) r = this.readCont(tp.slice(5), cond, key);
    else if (/^GND:/.test(tp)) r = this.readGnd(tp.slice(4), cond, key);
    else if (/^INSPECT:/.test(tp)) r = this.readInspect(tp.slice(8));
    else if (/^FUSE:/.test(tp)) r = this.readFuse(tp.slice(5), cond, key);
    else if (/^RELAY:/.test(tp)) r = this.readRelay(tp.slice(6), cond);
    else r = this.readTP(t, cond, opts, key);
    r.tp = tp; r.condition = cond;
    var sref = (r.spec && r.spec.ref) || r.ref, sev = typeof sref === 'string' && this.E.ev[sref];
    if (sev && sev.source_urls && sev.source_urls.length) { r.source_urls = sev.source_urls.slice(); if (r.spec && !r.spec.source_urls) r.spec.source_urls = sev.source_urls.slice(); }
    if (opts.unplug && opts.unplug.length) r.unplugged = opts.unplug.slice();
    if (opts.command && opts.command.length) r.commanded = opts.command.slice();
    r.display = display(r);
    return r;
  };

  function na(tp, cond, note) { return { tp: tp, condition: cond, available: false, value: null, unit: null, basis: 'physics', note: note }; }
  function display(r) {
    if (r.available === false) return 'n/a';
    if (r.text && r.value == null) return r.text;
    if (r.value === 'OL') return 'OL';
    if (r.value == null) return r.basis === 'TBD-unsourced' ? 'TBD' : '--';
    var d = (r.unit === 'ohm' && r.value >= 1000) || r.unit === 'rpm' ? 0 : (Math.abs(r.value) < 10 ? 2 : 1);
    return r.value.toFixed(d) + ' ' + r.unit;
  }

  Scenario.prototype.vReading = function (state, cond, key, healthy) {
    var sv = this.supplyV(cond, healthy);
    if (state === 'gnd') return { value: round(Math.abs(this.noise('V', key)) * 0.5, 3), unit: 'V', basis: 'physics', note: 'node is wired to ground' };
    if (state === 'batt' || state === 'pullup') return { value: round(sv.value + this.noise('V', key), 2), unit: 'V', basis: sv.basis, ref: sv.ref, note: state === 'pullup' ? 'pulled up to supply through the load (no current flows into a 10 MOhm meter)' : 'wired to supply' };
    if (state === '5v') { var f5 = this.E.T.supply_voltage.five_volt_ref; return { value: round(f5.value + this.noise('V', key), 2), unit: 'V', basis: f5.basis, ref: f5.ref, note: f5.note }; }
    if (state === 'divider') return { value: null, unit: 'V', basis: 'TBD-unsourced', note: 'voltage divider between two loads: depends on load resistances that are not sourced' };
    return { value: round(Math.abs(this.noise('V', key)) * 0.5, 3), unit: 'V', basis: 'physics', note: 'no path to supply (switch, relay or driver off, or the circuit is open)' };
  };

  // a fuse is open when it arrived open, or when powering its circuit in any key position blows it (a short to ground behind it)
  Engine.prototype.fuseBlows = function (cm, mods, fuseId) {
    if (mods.fuseOpen && mods.fuseOpen[fuseId]) return true;
    var self = this;
    return ['key_off', 'KOEO', 'cranking'].some(function (c) { return !!self.solve(cm, mods, c).blown[fuseId]; });
  };

  // FUSE:<id> ohms across the pulled fuse; FUSE:<id>/in and FUSE:<id>/out volts to ground on each side, fuse fitted
  Scenario.prototype.readFuse = function (spec, cond, key) {
    var cm = this.cm, parts = spec.split('/'), id = parts[0], side = parts[1] || null, f = cm.fuseById[id];
    if (!f) throw err('UNKNOWN_FUSE', id + ' is not fitted on ' + cm.id);
    var desc = f.rating_a + ' A, ' + f.description;
    var mods = this.curMods(), open = this.E.fuseBlows(cm, mods, id);
    if (!side) {
      if (cond !== 'key_off') return na('FUSE:' + id, cond, 'Pull the fuse with the key off to ohm it');
      if (open) return { value: 'OL', unit: 'ohm', basis: 'physics', note: 'fuse element open (' + desc + ')', judgement: 'out_of_spec', spec: { text: 'continuity (close to 0 ohm); OL means the fuse is open' } };
      var g = this.E.T.generated_healthy.continuity;
      return { value: round(Math.max(0.05, g.value + this.noise('mV', key) * 0.1), 2), unit: 'ohm', basis: g.basis, note: 'fuse element intact (' + desc + ')', judgement: 'in_spec', spec: { text: 'continuity (close to 0 ohm); OL means the fuse is open' } };
    }
    if (side !== 'in' && side !== 'out') throw err('UNKNOWN_TP', 'FUSE side must be in or out');
    if (cond === 'KOER' && !this.vehicle(false).runs) return na('FUSE:' + spec, cond, 'Engine does not run in this scenario');
    var res = this.solve(cond, {}), ign = res.info.battSourced(res.uf.find('IGNBUS'));
    var inLive = f.supply === 'BATT' || ign;
    var inState = inLive ? 'batt' : 'float';
    if (side === 'in') {
      var a = this.vReading(inState, cond, key);
      a.note = (f.supply === 'BATT' ? 'battery-fed side of the fuse' : 'IGN-RUN bus side of the fuse: live only with the key on') + ' (' + desc + ')';
      var expectIn = f.supply === 'BATT' || ['KOEO', 'cranking', 'KOER'].indexOf(cond) >= 0;
      a.judgement = expectIn ? (inLive ? 'in_spec' : 'out_of_spec') : 'unknown';
      a.spec = expectIn ? { text: 'battery voltage' } : { text: 'IGN-RUN fuses are dead with the key off' };
      return a;
    }
    var b = this.vReading(this.E.nodeState(res, id), cond, key);
    b.note = 'load side of the fuse (' + desc + ')' + (res.blown[id] ? ': fuse is open' : '');
    if (inLive) { b.judgement = b.value != null && b.value > 9 ? 'in_spec' : 'out_of_spec'; b.spec = { text: 'same as the input side: battery voltage' }; }
    else { b.judgement = 'unknown'; b.spec = { text: 'no voltage expected: the input side is dead with the key off' }; }
    return b;
  };

  // RELAY:<id> bench test: pull the relay, put 12 V across the coil (85/86) and check 30 to 87
  Scenario.prototype.readRelay = function (id, cond) {
    var cm = this.cm, r = cm.relayById[id];
    if (!r) throw err('UNKNOWN_RELAY', id + ' is not fitted on ' + cm.id);
    if (cond !== 'key_off') return na('RELAY:' + id, cond, 'Pull the relay with the key off to bench-test it');
    var mods = this.curMods(), dead = cm.loads.some(function (l) { return l.component === id && l.kind === 'relay_coil' && mods.noLoad[l.key]; });
    var healthy = 'clicks with 12 V on 85/86; 30 to 87 closes';
    return dead ? { value: null, unit: null, basis: 'qualitative', text: 'no click with 12 V on 85/86; coil reads OL (open)', judgement: 'out_of_spec', spec: { text: healthy } }
      : { value: null, unit: null, basis: 'qualitative', text: healthy, judgement: 'in_spec', spec: { text: healthy } };
  };

  Scenario.prototype.readPin = function (spec, cond, opts, key) {
    var parts = spec.split('~'), self = this;
    if (cond === 'KOER' && !this.vehicle(false).runs) return na('PIN:' + spec, cond, 'Engine does not run in this scenario');
    var res = this.solve(cond, { unplug: opts.unplug, command: opts.command });
    var st = this.E.nodeState(res, parts[0]);
    if (cond === 'KOER' || cond === 'cranking') {
      var pc = this.cm.pinCircuit[parts[0]], d = pc && this.cm.drivers[pc];
      if (d && d.def.pulsed && res.driverOn[pc]) return { value: null, unit: 'V', basis: 'qualitative', text: 'switching (pulsed driver): use a scope', note: 'DC average not sourced' };
    }
    var a = this.vReading(st, cond, key);
    var circ = this.cm.circuits[this.cm.nodeCircuit[parts[0]]], ft = circ && circ.feed_type;
    if ((st === 'float' || st === 'pullup') && ['signal', 'CAN', 'driver_h_bridge', 'srs_squib', 'HV'].indexOf(ft) >= 0) {
      if (ft === 'srs_squib' || ft === 'HV') return { value: null, unit: 'V', basis: 'qualitative', text: 'not probed: ' + (ft === 'HV' ? 'HV lock-out sequence required' : 'never back-probe SRS squib circuits'), note: 'safety rule' };
      if (parts.length === 1 && ft === 'signal') { var sg = this.sensorSignal(circ.id, parts[0], res, cond, opts, key); if (sg) return sg; }
      return { value: null, unit: 'V', basis: 'TBD-unsourced', note: ft + ' circuit: the live level depends on sensor/transceiver output that is not sourced yet' };
    }
    if (parts.length === 1 && ft === '5VREF' && ['KOEO', 'cranking', 'KOER'].indexOf(cond) >= 0 && typeof a.value === 'number') {
      var b5 = this.E.T.supply_voltage.five_volt_ref.band;
      a.spec = { band: b5, ref: 'SEN-1', note: 'ECM 5 V sensor reference, key on' };
      a.judgement = a.value >= b5[0] && a.value <= b5[1] ? 'in_spec' : 'out_of_spec';
    }
    if (parts.length === 1) return a;
    var b = this.vReading(this.E.nodeState(res, parts[1]), cond, key + 'b');
    if (a.value == null || b.value == null) return { value: null, unit: 'V', basis: 'TBD-unsourced' };
    return { value: round(a.value - b.value, 2), unit: 'V', basis: a.basis === b.basis ? a.basis : 'physics' };
  };

  // Sensor signal volts at a powered, intact sensor circuit (fault-templates.json sensor_signals). Returns null when the level
  // would depend on an unsourced ECM pull-up/pull-down (sensor unplugged, supply or return lost, signal wire open).
  Scenario.prototype.sensorSignal = function (cid, node, res, cond, opts, key) {
    var T = this.E.T, ss = (T.sensor_signals || {})[cid], cm = this.cm, E = this.E;
    if (!ss || typeof ss !== 'object' || !cm.components[ss.component]) return null;
    if (['KOEO', 'cranking', 'KOER'].indexOf(cond) < 0 || !res.awake.ECM) return null;
    var comp = cm.components[ss.component], conn = comp.connector || ss.component;
    if ((opts.unplug || []).indexOf(conn) >= 0) return null;
    var uf = res.uf, inf = res.info, n = uf.find(node), ends = E.circuitEnds(cm, cid);
    if (!ends || [ends.start].concat(ends.leaves).some(function (x) { return uf.find(x) !== n; })) return null;
    if (uf.find(conn + '/' + ss.pin) !== n) return null;
    if (ss.supply_pin && !inf.five(uf.find(conn + '/' + ss.supply_pin))) return null;
    if (!inf.grounded(uf.find(conn + '/' + ss.return_pin))) return null;
    var ev = E.ev[ss.ref], val, basis, band, note, specNote;
    if (ss.kind === 'tp' || ss.kind === 'app') {
      band = ss.range;
      if (ss.kind === 'tp' && cond === 'KOER') {
        var pct = ev.idle_throttle_pct ? (ev.idle_throttle_pct[0] + ev.idle_throttle_pct[1]) / 200 : 0;
        val = ss.closed + (ss.wot - ss.closed) * pct; basis = 'derived';
        note = ss.label + ' at warm idle: throttle about ' + Math.round(pct * 1000) / 10 + ' % open, on the line from ' + ss.closed + ' V closed to ' + ss.wot + ' V wide open';
      } else {
        val = ss.kind === 'tp' ? ss.closed : ss.released; basis = 'sourced';
        note = ss.label + (ss.kind === 'tp' ? ' with the throttle closed' : ' with the pedal released');
      }
      specNote = ss.kind === 'tp' ? 'TP1 falls 4.5 to 0.5 V and TP2 rises 0.5 to 4.5 V as the throttle opens; TP1 + TP2 = 5.0 V' : 'APP1 0.5 to 3.5 V, APP2 1.5 to 4.5 V (APP1 + 1.0 V) from released to floored';
    } else {
      var pts = ev.volts_5v_pullup_c, warm = ss.warm_when_running && cond === 'KOER';
      if (warm) {
        var tev = E.ev[(this.cm.tps['TP-COL-01'] || {}).expected_ref && typeof this.cm.tps['TP-COL-01'].expected_ref === 'object' ? this.cm.tps['TP-COL-01'].expected_ref[cm.cfg.engine] : 'COL-2'];
        var tf = (tev.start_open + tev.full_open) / 2, tc = (tf - 32) / 1.8;
        val = pts['80'] + (pts['100'] - pts['80']) * (tc - 80) / 20; basis = 'derived'; band = ss.warm_band;
        note = ss.label + ' at about ' + Math.round(tc) + ' C (warm, thermostat open): between the sourced 1.25 V at 80 C and 0.75 V at 100 C';
        specNote = ss.warm_band_note;
      } else {
        var amb = T.generated_healthy.ambient_c.value;
        val = pts[String(amb)]; basis = 'sourced'; band = ss.cold_band;
        note = ss.label + ' at ' + amb + ' C shop ambient (NTC with the ECM 5 V pull-up)';
        specNote = ss.cold_band_note;
      }
    }
    val = Math.min(band[1], Math.max(band[0], round(val + this.noise('V', key), 2)));
    return { value: val, unit: 'V', basis: basis, ref: ss.ref, note: note, spec: { band: band, ref: ss.ref, note: specNote }, judgement: 'in_spec' };
  };

  Scenario.prototype.readResistance = function (comp, cond, key) {
    var cm = this.cm, E = this.E, c = cm.components[comp];
    if (!c) throw err('UNKNOWN_COMPONENT', comp + ' not present on ' + cm.id);
    if (/^srs_/.test(c.type)) return { value: null, unit: 'ohm', basis: 'qualitative', text: 'not measured: never ohm-test SRS squibs or the clock spring', note: 'safety rule' };
    if (cond !== 'key_off') return na('R:' + comp, cond, 'Resistance checks need the key off and the part unplugged');
    var mods = this.curMods(), opened = cm.loads.some(function (l) { return l.component === comp && mods.noLoad[l.key]; });
    var ex = (c.expected || []).filter(function (e) { return /resistance/.test(e.param) && e.between; })[0];
    var evx = ex && E.ev[typeof ex.ref === 'string' ? ex.ref : ex.ref[cm.cfg.engine]], bandx = evx && evx.usable && (evx.healthy || evx.healthy_at_20c) ? { band: evx.healthy || evx.healthy_at_20c } : null;
    if (opened) return { value: 'OL', unit: 'ohm', basis: 'physics', note: 'open winding', ref: ex && ex.ref, judgement: bandx ? 'out_of_spec' : undefined, spec: bandx || undefined };
    if (!ex) return { value: null, unit: 'ohm', basis: 'TBD-unsourced', note: 'no sourced resistance for ' + comp };
    var ev = E.ev[typeof ex.ref === 'string' ? ex.ref : ex.ref[cm.cfg.engine]];
    if (ev && ev.usable && ev.healthy_at_20c) {
      var amb = E.T.generated_healthy.ambient_c.value, r20 = ev.points_c[String(amb)], hb = ev.healthy_at_20c;
      var vr = Math.min(hb[1], Math.max(hb[0], r20 * (1 + this.noise('ohm_rel', key))));
      return { value: round(vr, 0), unit: 'ohm', basis: 'sourced', ref: ev.id, note: 'NTC thermistor at ' + amb + ' C shop ambient (cold engine)', spec: { band: hb, ref: ev.id, note: ev.healthy_at_20c_note }, judgement: 'in_spec' };
    }
    if (!ev || !ev.usable || !ev.healthy) return { value: null, unit: 'ohm', basis: 'TBD-unsourced', ref: ev && ev.id, note: (ev && ev.status) || 'TBD-source' };
    var mid = (ev.healthy[0] + ev.healthy[1]) / 2, v = mid * (1 + this.noise('ohm_rel', key));
    v = Math.min(ev.healthy[1], Math.max(ev.healthy[0], v));
    return { value: round(v, mid > 100 ? 0 : 2), unit: 'ohm', basis: 'derived', ref: ev.id, note: 'midpoint of the sourced band', spec: { band: ev.healthy }, judgement: 'in_spec' };
  };

  Scenario.prototype.contNodes = function (spec) {
    var cm = this.cm;
    if (spec.indexOf('~') > 0) return spec.split('~');
    var cid = spec, ends = this.E.circuitEnds(cm, cid);
    if (!ends) throw err('UNKNOWN_CIRCUIT', cid + ' not present on ' + cm.id);
    return [ends.start, ends.leaves[0]];
  };

  Scenario.prototype.readCont = function (spec, cond, key) {
    var sc0 = this.cm.circuits[this.cm.nodeCircuit[this.contNodes(spec)[0]]];
    if (sc0 && (sc0.feed_type === 'srs_squib' || sc0.feed_type === 'HV')) return { value: null, unit: 'ohm', basis: 'qualitative', text: 'not measured: ' + (sc0.feed_type === 'HV' ? 'HV lock-out sequence required' : 'never ohm-test SRS squib circuits'), note: 'safety rule' };
    if (cond !== 'key_off') return na('CONT:' + spec, cond, 'Continuity checks need the key off, battery disconnected and both ends unplugged');
    var nodes = this.contNodes(spec), uf = new UF(), mods = this.curMods(), cm = this.cm, hr = false;
    var path = this.E.pathSegsAny(cm, nodes[0], nodes[1]);
    cm.segments.forEach(function (s) { if (!mods.openSeg[s.seg]) uf.union(s.from, s.to); });
    var wired = path.length > 0, cspec = { text: 'close to 0 ohm (a good wire); OL means open' };
    if (uf.find(nodes[0]) !== uf.find(nodes[1])) return wired ? { value: 'OL', unit: 'ohm', basis: 'physics', note: 'open between the two points', judgement: 'out_of_spec', spec: cspec } : { value: 'OL', unit: 'ohm', basis: 'physics', note: 'these two points are not wired to each other on this vehicle', judgement: 'unknown', spec: { text: 'no wire joins these two points, so OL is normal' } };
    path.forEach(function (s) { if (mods.hr[s.seg]) hr = true; });
    if (hr) return { value: null, unit: 'ohm', basis: 'TBD-unsourced', note: 'a high-resistance joint reads only fractions of an ohm on a DMM; added resistance is not sourced. Use a voltage-drop test under load.' };
    var g = this.E.T.generated_healthy.continuity;
    return { value: round(Math.max(0.05, g.value + this.noise('mV', key) * 0.1), 2), unit: 'ohm', basis: g.basis, note: g.note, judgement: wired ? 'in_spec' : 'unknown', spec: wired ? cspec : undefined };
  };

  Scenario.prototype.readGnd = function (cid, cond, key) {
    if (cond !== 'key_off') return na('GND:' + cid, cond, 'Short-to-ground checks need the key off, battery disconnected and the circuit unplugged at both ends');
    var cm = this.cm, mods = this.curMods(), uf = new UF();
    cm.segments.forEach(function (s) { if (!mods.openSeg[s.seg]) uf.union(s.from, s.to); });
    mods.edges.forEach(function (e) { if (e[2] === 'short_gnd') uf.union(e[0], e[1]); });
    var ends = this.E.circuitEnds(cm, cid); if (!ends) throw err('UNKNOWN_CIRCUIT', cid);
    var hit = ends.segs.some(function (s) { return uf.find(s.from) === uf.find('CHASSIS') || uf.find(s.to) === uf.find('CHASSIS'); });
    if (cm.circuits[cid].feed_type === 'GND') return { value: null, unit: 'ohm', basis: 'qualitative', text: 'ground circuit: reads continuity to chassis by design' };
    var gspec = { text: 'OL to chassis (no short); a few ohms or less means a short to ground' };
    if (!hit) return { value: 'OL', unit: 'ohm', basis: 'physics', note: 'no path to chassis', judgement: 'in_spec', spec: gspec };
    var g = this.E.T.generated_healthy.short_to_ground_ohm;
    return { value: round(g.value + Math.abs(this.noise('mV', key)) * 0.1, 2), unit: 'ohm', basis: g.basis, note: g.note, judgement: 'out_of_spec', spec: gspec };
  };

  Scenario.prototype.readInspect = function (conn) {
    var mods = this.curMods(), owner = this.cm.moduleOfConn[conn] || this.cm.connOwner[conn];
    if (owner && mods.mod[owner] === 'unplugged') return { value: null, unit: null, basis: 'qualitative', text: conn + ' is unplugged / not latched' };
    return { value: null, unit: null, basis: 'qualitative', text: conn + ' fully seated, terminals look clean' };
  };

  Engine.prototype.pathSegsAny = function (cm, a, z) {
    var adj = {};
    cm.segments.forEach(function (s) { (adj[s.from] = adj[s.from] || []).push([s.to, s]); (adj[s.to] = adj[s.to] || []).push([s.from, s]); });
    var prev = {}, q = [a], seen = {}; seen[a] = 1;
    while (q.length) { var n = q.shift(); if (n === z) break; (adj[n] || []).forEach(function (e) { if (!seen[e[0]]) { seen[e[0]] = 1; prev[e[0]] = [n, e[1]]; q.push(e[0]); } }); }
    var out = [], cur = z; while (prev[cur]) { out.unshift(prev[cur][1]); cur = prev[cur][0]; } return out;
  };

  // the 29 data-model test points
  Scenario.prototype.readTP = function (t, cond, opts, key) {
    var E = this.E, cm = this.cm, self = this, v = this.vehicle(false), id = t.id;
    var effs = this.effectsFor(id, cond);
    var eff = effs.filter(function (e) { return !e._variant || e._variant === 'idle'; })[0] || effs[0];
    function evById(ref) { if (ref && typeof ref === 'object') ref = ref[cm.cfg.engine]; return E.ev[ref]; }
    function fromEffect(e, unitNoise) {
      var rd = e.reading || (e.per_config && e.per_config[cm.cfg.engine]);
      if (!rd) return null;
      var out = { basis: e.basis, ref: typeof e.ref === 'object' ? (e.ref || {})[cm.cfg.engine] : e.ref, note: e.note || rd.note, unit: rd.unit || null };
      if (rd.text) { out.value = rd.text === 'OL' ? 'OL' : null; out.text = rd.text === 'OL' ? null : rd.text; out.basis = out.basis || 'qualitative'; return out; }
      if (rd.value != null) { out.value = round(rd.value + self.noise(unitNoise || rd.unit, key), 2); return out; }
      if (rd.below_band) {
        var ev = evById(e.ref), band = ev.per_config ? ev.per_config[cm.cfg.engine].healthy : ev.healthy, fac = ((E.T.library_overlays[self.fault.id] || {}).below_band_factor) || { value: 0.85 };
        out.value = round(band[0] * fac.value + self.noise(rd.unit, key), 2); out.basis = 'generated'; out.note = (rd.note || '') + ' (' + (fac.note || '') + ')'; return out;
      }
      if (rd.max != null) {
        var m = rd.max - (rd.unit === 'degF' ? E.T.generated_healthy.stuck_open_tstat_margin_f.value : rd.max * 0.6);
        out.value = round(m + self.noise(rd.unit === 'degF' ? 'degF' : 'ohm_rel', key) * (rd.unit === 'degF' ? 1 : 0.2), 2); out.basis = 'generated'; return out;
      }
      return null;
    }
    var pre = preToCond(t.precondition);
    var needsRun = /KOER/.test(t.precondition);
    if (needsRun && cond !== 'KOER') {
      if (t.id === 'TP-AIR-02') return { value: 0, unit: 'inHg', basis: 'physics', note: 'engine not running: no manifold vacuum' };
      if (t.id === 'TP-AIR-01') return { value: 0, unit: 'g/s', basis: 'physics', note: 'engine not running: no airflow' };
      if (t.id === 'TP-IGN-04' && cond !== 'cranking') return { value: 0, unit: 'rpm', basis: 'physics', note: 'engine not turning' };
      return na(id, cond, id + ' needs the engine running (KOER)');
    }
    if (cond === 'KOER' && !v.runs) return na(id, cond, 'Engine does not run in this scenario (' + (!v.cranks ? 'no crank' : 'cranks, no start') + ')');
    if (eff && id !== 'TP-FUE-06') { var fe = fromEffect(eff, /^TP-NET-0[12]$/.test(id) ? 'can_ohm' : null); if (fe) return this.judge(t, fe); }
    var r, ev;
    switch (id) {
      case 'TP-STR-01': case 'TP-CHG-01': {
        if (cond === 'load_test') return na(id, cond, 'use TP-STR-02 for the load test');
        var sv = this.supplyV(cond === 'key_off' ? 'key_off' : cond);
        if (cond === 'cranking' && !v.cranks) sv = this.supplyV('key_off');
        if (id === 'TP-CHG-01' && cond !== 'KOER') return na(id, cond, 'charging voltage needs the engine running');
        r = { value: round(sv.value + this.noise('V', key), 2), unit: 'V', basis: sv.basis, ref: sv.ref, note: sv.note };
        break;
      }
      case 'TP-STR-02': {
        if (cond !== 'load_test') return na(id, cond, 'battery load test: choose condition load_test');
        var lv = this.supplyV('load_test'); r = { value: round(lv.value + this.noise('V', key), 2), unit: 'V', basis: lv.basis, ref: lv.ref, note: lv.note }; break;
      }
      case 'TP-STR-03': case 'TP-STR-04': {
        if (cond !== 'cranking' || !v.cranks) { r = { value: round(Math.abs(this.noise('mV', key)) / 1000, 3), unit: 'V', basis: 'physics', note: cond !== 'cranking' ? 'no current flowing: a voltage-drop test needs the starter loaded (crank the engine)' : 'starter does not engage: no current, no drop' }; break; }
        var g = E.T.generated_healthy[id]; r = { value: round(g.value + this.noise('V', key) * 0.5, 2), unit: 'V', basis: g.basis, ref: g.ref, note: g.note }; break;
      }
      case 'TP-STR-05': {
        if (cond !== 'key_off') return na(id, cond, 'parasitic draw: key off, modules asleep');
        var gp = E.T.generated_healthy['TP-STR-05']; r = { value: round(gp.value + this.noise('mA', key), 1), unit: 'mA', basis: gp.basis, ref: gp.ref, note: gp.note }; break;
      }
      case 'TP-NET-01': case 'TP-NET-02': r = this.readBusOhm(id === 'TP-NET-01' ? 'HS' : 'MS', cond, key); break;
      case 'TP-NET-03': case 'TP-NET-04': r = this.readBusVolts(id === 'TP-NET-03' ? 'HS' : 'MS', cond); break;
      case 'TP-IGN-02': r = this.readResistance('COIL1', cond, key); break;
      case 'TP-FUE-05': r = this.readResistance('INJ1', cond, key); break;
      case 'TP-IGN-03': {
        if (cond !== 'key_off') return na(id, cond, 'coil removed, key off');
        ev = E.ev['IGN-2']; var mid = (ev.healthy[0] + ev.healthy[1]) / 2;
        r = { value: round(mid * (1 + this.noise('ohm_rel', key)), 0), unit: 'ohm', basis: 'derived', ref: 'IGN-2', note: 'midpoint of the sourced band' }; break;
      }
      case 'TP-FUE-07': r = this.readResistance('DI1', cond, key); break;
      case 'TP-IGN-04': r = this.idleRpm(key); break;
      case 'TP-FUE-01': {
        if (cond !== 'KOER' && cond !== 'cranking') return { value: null, unit: 'bar', basis: 'TBD-unsourced', note: 'residual pressure after shut-off is not sourced; read it running or cranking', condition: cond };
        if (!v.fuelPump) { r = { value: 0, unit: 'bar', basis: 'physics', note: 'fuel pump not running' }; break; }
        ev = E.ev['FUE-3']; var m3 = (ev.healthy[0] + ev.healthy[1]) / 2;
        r = { value: round(m3 * (1 + this.noise('bar_rel', key)), 2), unit: 'bar', basis: 'derived', ref: 'FUE-3', note: 'midpoint of the sourced band (maker values differ)', alt: { psi: round(m3 * 14.504, 0) } }; break;
      }
      case 'TP-FUE-02': {
        ev = E.ev['FUE-4']; var m4 = (ev.healthy[0] + ev.healthy[1]) / 2;
        r = { value: round(m4 * (1 + this.noise('bar_rel', key)), 1), unit: 'bar', basis: 'derived', ref: 'FUE-4', note: 'midpoint of the sourced band; real rail pressure varies with load' }; break;
      }
      case 'TP-FUE-06': r = this.readTrims(effs, key); break;
      case 'TP-AIR-01': {
        if (v.mafDead) { r = { value: 0, unit: 'g/s', basis: 'physics', note: 'MAF has no power: signal reads zero' }; break; }
        ev = E.ev['AIR-1']; var pc = ev.per_config[cm.cfg.engine];
        r = { value: round(pc.nominal + this.noise('g/s', key), 2), unit: 'g/s', basis: 'sourced', ref: 'AIR-1', note: ev.rule }; break;
      }
      case 'TP-AIR-02': { ev = E.ev['AIR-2']; r = { value: round(20 + this.noise('inHg', key), 1), unit: 'inHg', basis: 'derived', ref: 'AIR-2', note: 'midpoint of the sourced band' }; break; }
      case 'TP-AIR-03': {
        if (v.sensors['MAP:2'] !== 'ok') { r = { value: null, unit: 'kPa', basis: 'TBD-unsourced', note: 'MAP sensor unpowered: the ECM substitute value is maker-specific' }; break; }
        var vac = 20 + this.noise('inHg', key + 'v'); r = { value: round(101.3 - vac * 3.386, 1), unit: 'kPa', basis: 'derived', ref: 'AIR-3', note: '101.3 kPa minus manifold vacuum (AIR-2) x 3.386' }; break;
      }
      case 'TP-AIR-04': {
        if (cond !== 'KOEO') return na(id, cond, 'MAP key-on engine-off reading');
        if (!v.koeo.awake.ECM) return na(id, cond, 'ECM not communicating');
        if (v.sensors['MAP:2'] !== 'ok') { r = { value: null, unit: 'kPa', basis: 'TBD-unsourced', note: 'MAP sensor unpowered: substitute value is maker-specific' }; break; }
        r = { value: round(101 + this.noise('kPa', key), 1), unit: 'kPa', basis: 'sourced', ref: 'AIR-4', note: 'equals barometric pressure at sea level' }; break;
      }
      case 'TP-AIR-05': r = { value: null, text: t.qualitative.replace(/^healthy:\s*/, ''), basis: 'qualitative' }; if (cond !== 'key_off') return na(id, cond, 'smoke test with the key off'); break;
      case 'TP-EVP-01': case 'TP-EVP-02': {
        if (cond !== 'key_off') return na(id, cond, 'EVAP smoke test with the key off (vent commanded closed first)');
        var leak = this.active() && this.curMods().mech.VENT_HOSE;
        r = leak ? { value: null, text: 'smoke exits at the vent hose crack', basis: 'qualitative', ref: 'EVAP-3', note: 'same sealed volume from either port' } : { value: null, text: 'no smoke escapes; system holds the test pressure', basis: 'qualitative', ref: 'EVAP-3' };
        break;
      }
      case 'TP-EVP-03': {
        if (cond !== 'KOEO') return na(id, cond, 'bidirectional valve commands at KOEO');
        var pl = cm.loads.filter(function (l) { return l.component === 'PURGE_V'; })[0], vl = cm.loads.filter(function (l) { return l.component === 'VENT_V'; })[0];
        var pOk = E.loadWorks(cm, this.solve('KOEO', { command: ['EVP002'] }), pl), vOk = E.loadWorks(cm, this.solve('KOEO', { command: ['EVP004'] }), vl);
        if (!v.koeo.awake.ECM) return na(id, cond, 'ECM not communicating');
        r = { value: null, basis: 'qualitative', text: (pOk && vOk) ? 'purge and vent valves click when commanded; FTP responds' : ((pOk ? '' : 'purge valve does not click when commanded. ') + (vOk ? '' : 'vent valve does not click when commanded.')).trim() };
        break;
      }
      case 'TP-EXH-01': case 'TP-EXH-02': {
        ev = E.ev['EXH-1'];
        r = { value: round(ev.crossing + this.noise('V', key), 2), unit: 'V', basis: 'derived', ref: 'EXH-1', text: null, note: 'average of a signal switching ' + ev.healthy[0] + '-' + ev.healthy[1] + ' V around ' + ev.crossing + ' V', detail: { min: ev.healthy[0], max: ev.healthy[1], switching: true } };
        break;
      }
      case 'TP-COL-01': {
        ev = evById(t.expected_ref);
        r = { value: round((ev.start_open + ev.full_open) / 2 + this.noise('degF', key), 1), unit: 'degF', basis: 'derived', ref: ev.id, note: 'between start-to-open and full-open of the fitted thermostat' }; break;
      }
      case 'TP-COL-02': {
        if (cond !== 'key_off') return na(id, cond, 'test the cap cold, engine off');
        ev = E.ev['COL-3']; r = { value: round((ev.healthy[0] + ev.healthy[1]) / 2 + this.noise('psi', key), 1), unit: 'psi', basis: 'derived', ref: 'COL-3', note: 'cap holds pressure; midpoint of sourced band' }; break;
      }
      default: r = { value: null, basis: 'TBD-unsourced', note: 'no handler' };
    }
    return this.judge(t, r);
  };

  // warm idle rpm: a design pick per engine inside the sourced IDLE-1 band (generated_healthy.idle_rpm)
  Scenario.prototype.idleRpm = function (key) {
    var g = this.E.T.generated_healthy.idle_rpm, nom = g.per_engine[this.cm.cfg.engine], band = this.E.ev['IDLE-1'].healthy;
    if (nom == null) return { value: null, unit: 'rpm', basis: 'TBD-unsourced', note: 'no idle value for this engine' };
    var v = Math.min(band[1], Math.max(band[0], Math.round(nom + this.noise('rpm', key))));
    return { value: v, unit: 'rpm', basis: g.basis, ref: g.ref, note: g.note };
  };

  Scenario.prototype.readTrims = function (effs, key) {
    var cm = this.cm, banks = cm.eng.banks, self = this;
    var idle = effs.filter(function (e) { return e._variant !== 'rpm2500'; })[0], hi = effs.filter(function (e) { return e._variant === 'rpm2500'; })[0];
    function val(e) { return e ? e.reading.value : 0; }
    var out = { unit: '%', basis: idle ? idle.basis : 'derived', ref: idle ? idle.ref : 'FUE-5', note: idle ? idle.note : 'centre of the FUE-5 healthy band' };
    var b1 = round(val(idle) + this.noise('%', key), 1);
    out.value = b1;
    out.detail = { idle_B1: b1, rpm2500_B1: round(val(hi) + this.noise('%', key + 'h'), 1) };
    if (banks > 1) { out.detail.idle_B2 = round(val(idle) + this.noise('%', key + 'b2'), 1); out.detail.rpm2500_B2 = round(val(hi) + this.noise('%', key + 'b2h'), 1); }
    out.text = null;
    return out;
  };

  Scenario.prototype.busOhm = function (bus, healthy) {
    var cm = this.cm, mods = healthy ? this.healthyMods : this.curMods(), b = cm.buses[bus], uf = new UF();
    cm.segments.forEach(function (s) { if (!mods.openSeg[s.seg] && (s.circuit === b.circuits.H || s.circuit === b.circuits.L)) uf.union(s.from, s.to); });
    mods.edges.forEach(function (e) { if (e[2] === 'bus_short') uf.union(e[0], e[1]); });
    var dh = 'DLC/' + b.dlc_pins[0], dl = 'DLC/' + b.dlc_pins[1];
    if (uf.find(dh) === uf.find(dl)) return { short: true };
    var terms = [];
    this.E.car.terminators.forEach(function (t) {
      if (t.bus !== bus || !cm.modules[t.module]) return;
      if (mods.mod[t.module] === 'unplugged') return;
      terms.push(t.module);
    });
    if (mods.extraTerm && mods.extraTerm.bus === bus) terms.push(mods.extraTerm.module);
    var k = 0;
    terms.forEach(function (m) { var p = cm.mod[m].bus[bus]; if (uf.find(p.H) === uf.find(dh) && uf.find(p.L) === uf.find(dl)) k++; });
    return { k: k };
  };

  Scenario.prototype.readBusOhm = function (bus, cond, key) {
    if (cond !== 'key_off') return { available: false, value: null, unit: 'ohm', basis: 'physics', note: 'Measure bus resistance with the battery disconnected (key off): a powered bus gives a meaningless ohm reading' };
    var o = this.busOhm(bus), E = this.E;
    if (o.short) { var g = E.T.generated_healthy.bus_short_ohm; return { value: round(Math.max(0.2, g.value + this.noise('can_ohm', key) * 0.4), 1), unit: 'ohm', basis: g.basis, ref: g.ref, note: g.note }; }
    if (o.k === 0) return { value: 'OL', unit: 'ohm', basis: 'sourced', ref: 'NET-8' };
    var val = 120 / o.k, ref = o.k === 2 ? 'NET-3' : (o.k === 1 ? 'NET-4' : (o.k === 3 ? 'NET-9' : null));
    return { value: round(val + this.noise('can_ohm', key), 1), unit: 'ohm', basis: o.k <= 3 ? 'sourced' : 'derived', ref: ref, note: o.k + ' x 120 ohm terminator(s) in parallel seen from the DLC' };
  };

  Scenario.prototype.readBusVolts = function (bus, cond) {
    if (cond !== 'KOEO' && cond !== 'KOER') return na('TP-NET', cond, 'bus voltages need the key on');
    var res = this.solve(cond, {}), cm = this.cm, b = cm.buses[bus], ev = this.E.ev['NET-5'].points;
    var dh = res.uf.find('DLC/' + b.dlc_pins[0]), dl = res.uf.find('DLC/' + b.dlc_pins[1]);
    var talkers = Object.keys(cm.modules).filter(function (m) { return cm.mod[m].bus[bus] && res.comm.canTalk('DLC', m, bus); });
    if (dh === dl) return { value: 2.5, unit: 'V', basis: 'derived', ref: 'NET-5', text: null, note: 'H and L shorted together: both sit near the 2.5 V recessive level with no differential; scope shows no dominant bits', detail: { H: 2.5, L: 2.5, traffic: false } };
    if (!talkers.length) return { value: null, unit: 'V', basis: 'qualitative', text: 'no traffic on the bus at the DLC', detail: { traffic: false } };
    return { value: ev.recessive_H, unit: 'V', basis: 'sourced', ref: 'NET-5', note: 'recessive H/L about 2.5 V; dominant H 3.5 V / L 1.5 V', detail: { recessive_H: ev.recessive_H, recessive_L: ev.recessive_L, dominant_H: ev.dominant_H, dominant_L: ev.dominant_L, traffic: true, talkers: talkers.length } };
  };

  // spec judgement against the cited expected value
  Scenario.prototype.judge = function (t, r) {
    var E = this.E, cm = this.cm, ref = r.ref || (t.expected_ref && typeof t.expected_ref === 'object' ? t.expected_ref[cm.cfg.engine] : t.expected_ref);
    var ev = ref && E.ev[ref], spec = null, j = 'unknown';
    if (r.basis === 'TBD-unsourced') return Object.assign(r, { judgement: 'TBD-unsourced' });
    if (/^TP-NET-0[34]$/.test(t.id) && r.available !== false) { j = r.detail && r.detail.traffic ? 'in_spec' : 'out_of_spec'; return Object.assign(r, { judgement: j, spec: { text: 'traffic switching between recessive and dominant levels', ref: 'NET-5' } }); }
    if ((r.basis === 'qualitative' && r.value !== 'OL') || r.value == null) {
      if (t.id === 'TP-EVP-03') { j = /does not/.test(r.text || '') ? 'out_of_spec' : 'in_spec'; spec = { text: 'valves respond to commands' }; }
      else if (t.qualitative) { var h = t.qualitative.replace(/^healthy:\s*/, ''); j = r.text && r.text === h ? 'in_spec' : 'out_of_spec'; spec = { text: h }; }
      else if (t.id === 'TP-EVP-03') { j = /does not/.test(r.text || '') ? 'out_of_spec' : 'in_spec'; spec = { text: 'valves respond to commands' }; }
      else if (/^TP-EVP-0[12]$/.test(t.id)) { j = /no smoke/.test(r.text || '') ? 'in_spec' : 'out_of_spec'; spec = { text: 'no smoke escapes' }; }
      else if (/^TP-NET-0[34]$/.test(t.id)) { j = r.detail && r.detail.traffic ? 'in_spec' : 'out_of_spec'; spec = { text: 'traffic switching between recessive and dominant levels' }; }
      return Object.assign(r, { judgement: j, spec: spec });
    }
    var tev = t.expected_ref && E.ev[typeof t.expected_ref === 'object' ? t.expected_ref[cm.cfg.engine] : t.expected_ref];
    var base = tev || ev;
    if (t.id === 'TP-STR-01') spec = { min: E.ev['BAT-2'].points['75%'], ref: 'BAT-1/BAT-2', note: 'at or near 12.6 V when fully charged; 12.4 V is 75 %' };
    else if (t.id === 'TP-CHG-01') spec = { band: E.ev['CHG-1'].healthy, ref: 'CHG-1' };
    else if (t.id === 'TP-AIR-04') spec = { band: [98, 104], ref: 'AIR-4', note: 'design tolerance around the sourced 101 kPa' };
    else if (t.id === 'TP-AIR-03') spec = { band: base.healthy, ref: 'AIR-3' };
    else if (t.id === 'TP-COL-01') spec = { band: [base.start_open, base.full_open + 5], ref: base.id, note: 'running ECT should reach the thermostat rating' };
    else if (t.id === 'TP-NET-01' || t.id === 'TP-NET-02') spec = { band: E.ev['NET-3'].healthy, ref: 'NET-3' };
    else if (t.id === 'TP-EXH-01' || t.id === 'TP-EXH-02') spec = { band: base.healthy, ref: 'EXH-1' };
    else if (base && base.per_config) spec = { band: base.per_config[cm.cfg.engine].healthy, ref: base.id };
    else if (base && base.healthy) spec = { band: base.healthy, ref: base.id };
    else if (base && base.max != null) spec = { max: base.max, ref: base.id };
    else if (base && base.min != null) spec = { min: base.min, ref: base.id };
    if (spec) {
      var v = r.value;
      if (v === 'OL') j = 'out_of_spec';
      else if (spec.band) j = (v >= spec.band[0] && v <= spec.band[1]) ? 'in_spec' : 'out_of_spec';
      else if (spec.max != null) j = v <= spec.max ? 'in_spec' : 'out_of_spec';
      else if (spec.min != null) j = v >= spec.min ? 'in_spec' : 'out_of_spec';
    }
    if (t.id === 'TP-FUE-06' && r.detail) { var all = Object.keys(r.detail).map(function (k) { return r.detail[k]; }); j = all.every(function (x) { return x >= -10 && x <= 10; }) ? 'in_spec' : 'out_of_spec'; }
    return Object.assign(r, { judgement: j, spec: spec });
  };

  // ---- comparison helper (used by tests and the catalog generator)
  Engine.prototype.differs = function (a, b) {
    if (!a || !b) return true;
    if ((a.available === false) !== (b.available === false)) return true;
    if (a.value === 'OL' || b.value === 'OL') return a.value !== b.value;
    if ((a.value == null || b.value == null) && a.judgement && b.judgement && /spec$/.test(a.judgement) && /spec$/.test(b.judgement)) return a.judgement !== b.judgement;
    if (typeof a.value === 'number' && typeof b.value === 'number') {
      var abs = { V: 0.15, mA: 6, '%': 4, 'g/s': 0.2, degF: 4, kPa: 2, inHg: 1, psi: 0.5 }[b.unit];
      var tol = abs != null ? abs : Math.max(0.5, Math.abs(b.value) * 0.05);
      if (b.unit === 'ohm') tol = Math.max(0.5, Math.abs(b.value) * 0.1);
      if (Math.abs(a.value - b.value) > tol) return true;
      if (a.detail && b.detail) return Object.keys(a.detail).some(function (k) { return typeof a.detail[k] === 'number' && Math.abs(a.detail[k] - (b.detail[k] || 0)) > 5; });
      return false;
    }
    return (a.text || a.value) !== (b.text || b.value);
  };

  // ---- repair and scoring
  Scenario.prototype.fixList = function () {
    var f = this.fault; if (!f) return [];
    var ov = f.overlay || {}, self = this;
    if (ov.fix_by_param) { var k = Object.keys(ov.fix_by_param).filter(function (x) { var p = x.split('='); return self.params[p[0]] === p[1]; })[0]; if (k) return ov.fix_by_param[k]; }
    if (ov.fix_param === 'replace_module') return [{ action: 'replace', target: this.params.module }];
    return f.fix || [];
  };

  Scenario.prototype.solutionPath = function () {
    var f = this.fault; if (!f) return [];
    var ov = f.overlay || {}, self = this;
    if (ov.path_by_param) { var k = Object.keys(ov.path_by_param).filter(function (x) { var p = x.split('='); return self.params[p[0]] === p[1]; })[0]; if (k) return clone(ov.path_by_param[k]); }
    return clone(f.path || []);
  };

  // ------------------------------------------------------------------ lead probing (v0.1.2)
  // Points: a pin 'CONN/pin' (relay sockets too: 'K02/87'), 'BAT/POS', 'BAT/NEG', 'CHASSIS', or a fuse side 'F10:in' / 'F10:out'.
  // resolveProbe maps where the RED and BLACK leads sit (and the meter mode) onto the canonical test id the engine already measures,
  // so a lead placement and the matching list test are the same check (same reading, same score credit).
  function isGndRef(p) { return p === 'CHASSIS' || p === 'BAT/NEG'; }
  Scenario.prototype.resolveProbe = function (red, black, mode) {
    var cm = this.cm, path = this.solutionPath().map(function (s) { return s.tp; }), cands = [];
    function fuseSide(p) { var m = /^([A-Z0-9]+):(in|out)$/.exec(String(p)); return m && cm.fuseById[m[1]] ? { id: m[1], side: m[2] } : null; }
    function done(list) { if (!list.length) return null; var hit = list.filter(function (c) { return path.indexOf(c.tp) >= 0; })[0]; return hit || list[0]; }
    if (!red || !black) return { error: 'Place both leads first.' };
    if (red === black) return { error: 'Both leads are on the same point: the meter reads zero. Move one lead.' };
    var fr = fuseSide(red), fb = fuseSide(black);
    // test points whose two bound pins match the lead positions
    var tool = mode === 'R' ? 'dmm_ohm' : 'dmm_v';
    Object.keys(cm.tps).forEach(function (id) {
      var t = cm.tps[id], b = (t.binds || []).map(function (x) { return x.pin; });
      if (b.length !== 2 || (t.tools || []).indexOf(tool) < 0) return;
      if (b[0] === red && b[1] === black) cands.push({ tp: id, sign: 1, pre: t.precondition });
      else if (b[0] === black && b[1] === red) cands.push({ tp: id, sign: mode === 'R' ? 1 : -1, pre: t.precondition });
    });
    if (mode === 'V') {
      if (fr || fb) {
        var f = fr || fb, other = fr ? black : red;
        if (fr && fb) return { error: 'Put one lead on a fuse test slot and the other on ground.' };
        if (!isGndRef(other)) return { error: 'For a fuse voltage check, put the other lead on chassis ground or battery negative.' };
        return { tp: 'FUSE:' + f.id + '/' + f.side, sign: fr ? 1 : -1 };
      }
      if (cands.length) return cands.length > 1 ? { multi: cands } : cands[0];
      if (isGndRef(black) && !isGndRef(red)) return done([{ tp: 'PIN:' + red, sign: 1 }]);
      if (isGndRef(red) && !isGndRef(black)) return done([{ tp: 'PIN:' + black, sign: -1 }]);
      return done([{ tp: 'PIN:' + red + '~' + black, sign: 1 }, { tp: 'PIN:' + black + '~' + red, sign: -1 }]);
    }
    if (mode !== 'R') return { error: 'Unknown meter mode ' + mode };
    if (fr || fb) {
      if (fr && fb && fr.id === fb.id && fr.side !== fb.side) return { tp: 'FUSE:' + fr.id, sign: 1 };
      return { error: 'To ohm a fuse, pull it and put one lead on each blade.' };
    }
    var pair = [red, black];
    if (pair.indexOf('BAT/POS') >= 0) return { error: 'Never measure ohms on a battery post: the meter is not built for a live source. Switch to volts.' };
    if (isGndRef(red) && isGndRef(black)) return { tp: 'CONT:BAT/NEG~CHASSIS', sign: 1 };
    var list = cands.slice();
    if (isPin(red) && isPin(black) && connOf(red) === connOf(black)) {
      var cn = connOf(red), pa = red.split('/')[1], pb = black.split('/')[1], c = cm.components[cn];
      if (cm.relayById[cn] && [pa, pb].sort().join() === '85,86') list.push({ tp: 'RELAY:' + cn, sign: 1 });
      if (c && (c.expected || []).some(function (e) { return /resistance/.test(e.param) && e.between && [e.between[0], e.between[1]].sort().join() === [pa, pb].sort().join(); })) list.push({ tp: 'R:' + cn, sign: 1 });
      if (c && cm.loads.some(function (l) { return l.component === cn && [l.a, l.b].sort().join() === [red, black].sort().join(); })) list.push({ tp: 'R:' + cn, sign: 1 });
    }
    var g = isGndRef(red) ? black : isGndRef(black) ? red : null;
    if (g) {
      var gc = cm.pinCircuit[g] || cm.nodeCircuit[g];
      if (gc && cm.circuits[gc]) {
        if (cm.circuits[gc].feed_type === 'GND') { var ends = this.E.circuitEnds(cm, gc), gnode = ends && [ends.start].concat(ends.leaves).filter(function (n) { return /^G\d{3}$/.test(n); })[0]; list.push({ tp: 'CONT:' + g + '~' + (gnode || 'CHASSIS'), sign: 1 }); }
        else list.push({ tp: 'GND:' + gc, sign: 1 });
      } else list.push({ tp: 'CONT:' + g + '~CHASSIS', sign: 1 });
      return done(list);
    }
    var ca = cm.pinCircuit[red] || cm.nodeCircuit[red], cb = cm.pinCircuit[black] || cm.nodeCircuit[black];
    if (ca && ca === cb) { var e2 = this.E.circuitEnds(cm, ca); if (e2 && [e2.start, e2.leaves[0]].sort().join() === [red, black].sort().join()) list.push({ tp: 'CONT:' + ca, sign: 1 }); }
    list.push({ tp: 'CONT:' + red + '~' + black, sign: 1 }); list.push({ tp: 'CONT:' + black + '~' + red, sign: 1 });
    return done(list);
  };

  // probe(red, black, mode 'V'|'R', condition, {unplug, command}): a DMM reading between the two lead positions. Logged like measure().
  Scenario.prototype.probe = function (red, black, mode, condition, opts) {
    var rs = this.resolveProbe(red, black, mode), cond = condition || 'key_off';
    if (rs.multi) { var byCond = rs.multi.filter(function (c) { return preToCond(c.pre) === cond; })[0]; rs = byCond || rs.multi[0]; }
    if (rs.error) { var n = na('PROBE', cond, rs.error); n.display = 'n/a'; n.probe = { red: red, black: black, mode: mode, tp: null }; return n; }
    var r = this.measure(rs.tp, cond, opts);
    if (rs.sign < 0 && typeof r.value === 'number') { r.value = -r.value; r.display = display(r); r.note = 'leads reversed (red on the lower potential): the meter shows a minus sign. ' + (r.note || ''); }
    r.probe = { red: red, black: black, mode: mode, tp: rs.tp };
    return r;
  };

  // ------------------------------------------------------------------ Power Probe (v0.1.2)
  // powerProbe(point, 'power'|'ground', condition, {unplug, command}): clamp the probe to the battery and touch one node with battery + or -.
  // Real semantics from the circuit solver: whatever newly gets a complete path runs (pump, fan, relay, lamp, injector), current is summed per load,
  // a dead short (power onto a grounded net, or ground onto a live feed) trips the probe's breaker, and touching a module pin or a sensor/data
  // circuit is flagged as a way to damage parts (counted in score() as unsafe_probes). Limits: damage is flagged, not simulated; currents are
  // design values unless a sourced resistance gives Ohm's law; pulsed/PWM behaviour is not modelled.
  var PP_VERB = { lamp: 'lights up', coil: 'clicks (primary energised)', injector_pfi: 'clicks', relay_coil: 'clicks', heater: 'warms up', solenoid: 'clicks', starter_motor: 'cranks', horn: 'sounds' };
  Scenario.prototype.powerProbe = function (point, mode, condition, opts) {
    opts = opts || {}; var cond = condition || 'key_off', cm = this.cm, E = this.E, PP = E.T.power_probe || {}, self = this;
    if (mode !== 'power' && mode !== 'ground') throw err('BAD_MODE', 'Power Probe mode must be power or ground');
    var node = String(point), fm = /^([A-Z0-9]+):(in|out)$/.exec(node);
    if (fm && cm.fuseById[fm[1]]) { if (fm[2] === 'in') return { applied: false, point: point, mode: mode, result: 'refused', note: 'That is the fuse-box feed side. Probe the load side of the fuse (or a pin) to command a circuit.' }; node = fm[1]; }
    var unplug = {}; (opts.unplug || []).forEach(function (c) { unplug[c] = 1; });
    var conn = isPin(node) ? connOf(node) : null, mod = conn && cm.moduleOfConn[conn];
    var cid = cm.pinCircuit[node] || cm.nodeCircuit[node], circ = cid && cm.circuits[cid], ft = circ && circ.feed_type;
    var out = { applied: true, point: point, node: node, mode: mode, condition: cond, circuit: cid || null, result: 'no_response', ran: [], amps: 0, amps_basis: 'physics', breaker_tripped: false, damage_risk: false, warning: null };
    if (ft === 'srs_squib' || ft === 'HV') {
      out.applied = false; out.result = 'refused'; out.damage_risk = true;
      out.warning = ft === 'HV' ? 'Never touch the high-voltage system with a Power Probe.' : 'Never put power or ground on an airbag (SRS) circuit: it can deploy the airbag.';
      this.unsafe.push({ point: point, mode: mode, why: out.warning }); this.pprobes.push(out); return out;
    }
    var drv = cid && cm.drivers[cid], drvPlugged = drv && !unplug[connOf(drv.pin)];
    if (mod && !unplug[conn]) out.warning = 'That is a ' + mod + ' module pin. Power or ground straight onto a module pin can burn out its driver or input. Unplug the module and probe the harness side instead.';
    else if (['signal', '5VREF', 'SIG-RTN', 'CAN'].indexOf(ft) >= 0) out.warning = 'That is a ' + (ft === 'CAN' ? 'network (CAN) wire' : ft === '5VREF' ? '5 V reference' : 'sensor ' + (ft === 'SIG-RTN' ? 'return' : 'signal')) + ' circuit. Battery power or ground there can damage the sensor and the module input. Use a meter, not a Power Probe.';
    else if (drvPlugged && ((mode === 'power' && drv.side === 'low') || (mode === 'ground' && drv.side === 'high'))) out.warning = 'That wire is switched by the ' + drv.module + ' (' + (drv.side === 'low' ? 'low-side' : 'high-side') + ' driver). Putting ' + mode + ' on it fights the driver and can burn it out. Unplug the module first.';
    if (out.warning) { out.damage_risk = true; this.unsafe.push({ point: point, mode: mode, why: out.warning }); }
    var res0 = this.solve(cond, opts), n0 = res0.uf.find(node), breaker = PP.breaker_a || 20;
    var dead = mode === 'power' ? (res0.info.grounded(n0) || res0.info.groundedRaw(n0)) : res0.info.battSourced(n0);
    if (dead) {
      out.result = 'breaker_trip'; out.breaker_tripped = true; out.amps = null; out.amps_text = '> ' + breaker + ' A';
      out.note = mode === 'power' ? 'Dead short: that point is connected straight to ground, so the probe\'s breaker tripped. On a feed wire that means a short to ground; on a ground wire it is normal.' : 'Dead short: that point is a live battery feed, so grounding it tripped the probe\'s breaker.';
      this.pprobes.push(out); return out;
    }
    var already = mode === 'power' ? res0.info.battSourced(n0) : res0.info.grounded(n0);
    var res1 = E.solve(cm, this.curMods(), cond, { unplug: opts.unplug, command: opts.command, inject: [[node, mode === 'power' ? 'BAT/POS' : 'BAT/NEG']] });
    var cur = PP.current_a || {}, sv = this.supplyV(cond).value;
    cm.loads.forEach(function (l) {
      if (l.kind === 'module_internal' || l.kind === 'sensor_power') return;
      if (E.loadWorks(cm, res0, l) || !E.loadWorks(cm, res1, l)) return;
      var c = cm.components[l.component], amps = null, basis = 'design';
      var ex = c && (c.expected || []).filter(function (e) { return /^resistance|primary_resistance/.test(e.param) && e.between; })[0], ev = ex && E.ev[typeof ex.ref === 'string' ? ex.ref : ex.ref[cm.cfg.engine]];
      if (ev && ev.usable && ev.healthy && /^injector_(pfi|gdi)$/.test(l.kind)) { amps = sv / ((ev.healthy[0] + ev.healthy[1]) / 2); basis = 'derived'; }
      if (l.kind === 'starter_motor' && E.ev['STR-3'] && E.ev['STR-3'].usable) { var s3 = (E.ev['STR-3'].per_config || {})[cm.cfg.engine]; if (s3) { amps = s3.typical_below; basis = 'sourced'; } }
      if (amps == null) amps = cur[l.component] != null ? cur[l.component] : cur[l.kind] != null ? cur[l.kind] : 1;
      var name = l.label || (c ? String(c.name).replace(/\s*\(.*\)\s*$/, '') : l.component + ' relay');
      var verb = l.component === 'FP' ? 'runs (you hear it hum)' : /^FAN/.test(l.component) ? 'spins' : l.kind === 'motor' ? 'runs' : (PP_VERB[l.kind] || 'works');
      out.ran.push({ component: l.component, kind: l.kind, label: name, verb: verb, amps: round(amps, 1), basis: basis });
      out.amps += amps; if (basis === 'design') out.amps_basis = 'design';
    });
    var blown = Object.keys(res1.blown).filter(function (f) { return !res0.blown[f]; });
    out.amps = round(out.amps, 1);
    if (out.amps > breaker) { out.result = 'breaker_trip'; out.breaker_tripped = true; out.amps_text = '> ' + breaker + ' A'; out.note = 'That load draws more than the probe can supply (' + breaker + ' A breaker), so the breaker tripped. Command the relay or solenoid that switches it instead.'; }
    else if (out.ran.length) { out.result = 'runs'; out.amps_text = out.amps.toFixed(1) + ' A'; out.note = out.ran.map(function (x) { return x.label + ' ' + x.verb; }).join('; ') + '.'; }
    else { out.amps_text = '0.0 A'; out.note = already ? 'That point already has ' + (mode === 'power' ? 'battery power' : 'ground') + ' from the car, so the probe changed nothing.' : 'Nothing ran and no current flowed: the circuit is open somewhere past this point, or the other side of the load has no ' + (mode === 'power' ? 'ground' : 'power') + '.'; }
    if (blown.length) { out.blew = blown; out.note += ' Fuse ' + blown.join(', ') + ' blew.'; }
    this.pprobes.push(out);
    return out;
  };

  // Repairs act on the car physically: each action undoes only the fault mods it really touches.
  Engine.prototype.applyRepair = function (cm, mods, action) {
    var m = clone(mods), a = action.action, tgt = String(action.target || ''), T = tgt.toUpperCase(), changed = false;
    function del(o, k) { if (o && Object.prototype.hasOwnProperty.call(o, k)) { delete o[k]; changed = true; } }
    if (a === 'replace' || a === 'repair') {
      Object.keys(m.noLoad).forEach(function (k) { if (k.split(':')[0].toUpperCase() === T) del(m.noLoad, k); });
      // a weak battery or a dead generator is replaced (or charged and re-tested), never "repaired"
      if (a === 'replace' && T === 'BAT' && m.battery) { m.battery = null; changed = true; }
      if (a === 'replace' && T === 'GEN' && m.gen) { m.gen = null; changed = true; }
      Object.keys(m.mech).forEach(function (k) { if (k.toUpperCase() === T) del(m.mech, k); });
      if (a === 'replace') { Object.keys(m.mod).forEach(function (k) { if (k.toUpperCase() === T) del(m.mod, k); }); if (m.extraTerm && String(m.extraTerm.module).toUpperCase() === T) { m.extraTerm = null; changed = true; } }
      if (a === 'replace' && cm.fuseById[T]) del(m.fuseOpen, T); // a new fuse; it blows again if a short is still there (Scenario.repair checks)
    }
    if (a === 'clean_terminal' && !cm.circuits[T] && !cm.buses[T] && this.connectors[tgt]) {
      // clean and re-seat the terminals of one connector: undoes a corroded (high-resistance) joint on a wire segment that lands on one of its pins.
      // Cleaning never mends a broken or chafed wire (v0.1.2).
      cm.segments.forEach(function (s) { if (!(isPin(s.rawFrom) && connOf(s.rawFrom) === tgt) && !(isPin(s.rawTo) && connOf(s.rawTo) === tgt)) return; del(m.hr, s.seg); });
    }
    if ((a === 'clean_terminal' || a === 'repair') && /^G\d{3}$/.test(T)) {
      // clean and tighten a ground point: undoes an open or a corroded joint on the wire segment that lands on that ground
      cm.segments.forEach(function (s) { if (s.to !== T && s.from !== T) return; del(m.openSeg, s.seg); del(m.hr, s.seg); });
    }
    if (a === 'clean_terminal' && (cm.circuits[T] || cm.buses[T])) {
      // "Clean the terminals" of a wire: fixes corrosion / high resistance only, never an open or a chafed short (founder decision 2026-12-02)
      var cb = cm.buses[T], cc = cb ? [cb.circuits.H, cb.circuits.L] : [T];
      Object.keys(m.hr).forEach(function (k) { if (cc.indexOf(m.hr[k].circuit.toUpperCase()) >= 0) del(m.hr, k); });
    }
    if (a === 'repair_wire') {
      var bus = cm.buses[T], circuits = bus ? [bus.circuits.H, bus.circuits.L] : [T];
      Object.keys(m.openSeg).forEach(function (k) { if (circuits.indexOf(String(m.openSeg[k]).toUpperCase()) >= 0) del(m.openSeg, k); });
      Object.keys(m.hr).forEach(function (k) { if (circuits.indexOf(m.hr[k].circuit.toUpperCase()) >= 0) del(m.hr, k); });
      // a chafed CAN pair (bus_short edge tagged with the bus id) is mended by repairing the pair or either of its two wires
      var busOf = function (e) { var bb = cm.buses[e[3]]; return e[2] === 'bus_short' && bb && (circuits.indexOf(bb.circuits.H) >= 0 || circuits.indexOf(bb.circuits.L) >= 0); };
      var keep = m.edges.filter(function (e) { var hit = circuits.indexOf(String(e[3]).toUpperCase()) >= 0 || String(e[3]).toUpperCase() === T || busOf(e); if (hit) changed = true; return !hit; });
      m.edges = keep; if (m.busShort && !m.edges.some(function (e) { return e[2] === 'bus_short'; })) m.busShort = null;
    }
    if (a === 'reconnect') { var mod = cm.moduleOfConn[tgt]; if (mod && m.mod[mod] === 'unplugged') del(m.mod, mod); }
    return { mods: m, changed: changed };
  };
  function modsEmpty(m) {
    return !Object.keys(m.fuseOpen || {}).length && !Object.keys(m.openSeg).length && !m.edges.length && !Object.keys(m.noLoad).length && !Object.keys(m.mod).length && !Object.keys(m.hr).length &&
      !m.extraTerm && !m.battery && !m.gen && !Object.keys(m.mech).length;
  }

  Scenario.prototype.repair = function (action) {
    if (typeof action === 'string') { var p = action.split(/\s+/); action = { action: p[0], target: p[1] }; }
    if (!this.active()) { this.repairs.push({ action: action.action, target: action.target, correct: false, t: this.log.length }); return { fixed: false, note: 'Nothing to repair: no active fault.', comeback: false }; }
    var r = this.E.applyRepair(this.cm, this.mods, action), fixed = r.changed && modsEmpty(r.mods);
    var fuseId = action.action === 'replace' && this.cm.fuseById[String(action.target || '').toUpperCase()] ? String(action.target).toUpperCase() : null;
    var blewAgain = !!(fuseId && this.E.fuseBlows(this.cm, r.mods, fuseId));
    if (blewAgain) fixed = false;
    this.repairs.push({ action: action.action, target: action.target, correct: fixed, t: this.log.length });
    if (r.changed) { this.mods = r.mods; this._cache = {}; }
    if (blewAgain) return { fixed: false, comeback: true, blew_again: true, fuse: fuseId, note: 'The new ' + fuseId + ' fuse blew again as soon as its circuit was powered: something it feeds is still shorted to ground. Find and repair the short before fitting another fuse.' };
    if (fuseId && !r.changed) return { fixed: false, comeback: true, wasted_part: true, fuse: fuseId, note: 'The old ' + fuseId + ' fuse was good: a new one changed nothing. The complaint is still there: ' + this.symptoms().complaint };
    if (!fixed) return { fixed: false, comeback: true, note: (r.changed ? 'Part of the fault was repaired, but ' : 'Repair done, but ') + 'the complaint is still there: ' + this.symptoms().complaint };
    this.repaired = true; this._cache = {};
    var self = this, verify = this.solutionPath().filter(function (s) { return s.tp !== 'SCAN'; }).map(function (s) {
      var rd = self.reading(s.tp, s.condition, { unplug: s.unplug, command: s.command }, 'verify');
      return { tp: s.tp, condition: rd.condition, display: rd.display, judgement: rd.judgement || null };
    });
    var veh = this.vehicle(false);
    return { fixed: true, verification: verify, runs: veh.runs, note: 'Fault repaired. Stored codes stay until you clear them; drive the car to confirm they do not return.' };
  };

  function lcs(a, b) { var m = []; for (var i = 0; i <= a.length; i++) { m.push([]); for (var j = 0; j <= b.length; j++) m[i].push(i && j ? (a[i - 1] === b[j - 1] ? m[i - 1][j - 1] + 1 : Math.max(m[i - 1][j], m[i][j - 1])) : 0); } return m[a.length][b.length]; }

  Scenario.prototype.score = function (order) {
    var path = this.solutionPath().map(function (s) { return s.tp; }), seen = {}, checks = [];
    (order || this.log.map(function (l) { return l.tp; })).forEach(function (tp) { if (tp === 'CLEAR') return; if (!seen[tp]) { seen[tp] = 1; checks.push(tp); } });
    var hit = path.filter(function (tp) { return seen[tp]; });
    var coverage = path.length ? hit.length / path.length : 1;
    var orderScore = path.length ? lcs(path, checks.filter(function (tp) { return path.indexOf(tp) >= 0; })) / path.length : 1;
    var wasted = checks.filter(function (tp) { return path.indexOf(tp) < 0; }).length;
    var correct = this.repairs.some(function (r) { return r.correct; }), wrong = this.repairs.filter(function (r) { return !r.correct; }).length;
    var unsafe = (this.unsafe || []).length;
    var total = 50 * coverage + 20 * orderScore + (correct ? 30 : 0) - Math.min(30, wasted * 3) - wrong * 10 - unsafe * 10;
    return { score: Math.max(0, Math.min(100, Math.round(total))), coverage: round(coverage, 2), order: round(orderScore, 2), wasted_checks: wasted, wrong_repairs: wrong, unsafe_probes: unsafe, repaired: correct,
      expected_order: path, student_order: checks, weights: 'coverage 50, order 20, correct repair 30, -3 per wasted check (max -30), -10 per wrong repair, -10 per unsafe Power Probe use (design choice)' };
  };

  Scenario.prototype.reveal = function () {
    var f = this.fault;
    return { config: this.cm.id, seed: this.seed, fault: f ? { id: f.id, name: f.name, type: f.type, mode: f.mode, target: f.target, source: f.source, template: f.template || null } : null,
      params: this.params, required_codes: this.requiredCodes(), solution_path: this.solutionPath(), fix: this.fixList(), repair: f ? f.repair : null, safety: this.safety() };
  };

  Scenario.prototype.safety = function () {
    var s = this.E.car.safety, out = (s.general || []).slice(), f = this.fault;
    var sys = f && ((f.target && f.target.circuit && this.cm.circuits[f.target.circuit] && this.cm.circuits[f.target.circuit].system) || f.system);
    if (sys === 'SRS') out = out.concat(s.SRS || []);
    if (sys === 'HVS') out = out.concat(s.HV || []);
    return out;
  };

  Scenario.prototype.info = function () {
    var cm = this.cm, self = this;
    return { config: cm.id, engine: cm.eng.name, drive: cm.cfg.drive, trans: cm.cfg.trans, seed: this.seed,
      test_points: Object.keys(cm.tps), conditions: CONDITIONS.slice(), commands: Object.keys(cm.drivers),
      complaint: this.symptoms().complaint, disclaimer: this.E.car.meta.disclaimer };
  };

  // ------------------------------------------------------------------ catalog (template expansion across configs)
  Engine.prototype.catalog = function (opts) {
    opts = opts || {}; var self = this, rows = [];
    this.configs().forEach(function (cid) {
      self.faultsFor(cid).forEach(function (f) {
        var variants = [{}];
        if (f.source === 'library' && f.params) {
          variants = [];
          Object.keys(f.params).forEach(function (k) { if (Array.isArray(f.params[k])) f.params[k].forEach(function (v) { var o = {}; o[k] = v; variants.push(o); }); });
          if (!variants.length) variants = [{}];
        }
        variants.forEach(function (p) { rows.push({ config: cid, fault: f.id, template: f.template || null, source: f.source, params: p }); });
      });
    });
    return rows;
  };

  // ------------------------------------------------------------------ factory / loaders
  var API = {
    VERSION: VERSION,
    CONDITIONS: CONDITIONS.slice(),
    create: function (data) { return new Engine(data); },
    load: function (base) {
      base = base || 'vehicle/';
      function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('GET ' + u + ' ' + r.status); return r.json(); }); }
      return Promise.all([get(base + 'gidipea-car.json'), get(base + 'engine/fault-templates.json'), get(base + 'engine/gdp-dtc-subset.json')])
        .then(function (a) { return new Engine({ car: a[0], templates: a[1], dtc: a[2] }); });
    },
    loadNode: function (projectRoot) {
      var fs = require('fs'), path = require('path');
      var v = path.join(projectRoot, 'vehicle');
      var sub = path.join(v, 'engine', 'gdp-dtc-subset.json');
      var dtc = fs.existsSync(sub) ? JSON.parse(fs.readFileSync(sub, 'utf8')) : JSON.parse(fs.readFileSync(path.join(projectRoot, 'data', 'obdex', 'gidipea-dtc-en.json'), 'utf8'));
      return new Engine({ car: JSON.parse(fs.readFileSync(path.join(v, 'gidipea-car.json'), 'utf8')), templates: JSON.parse(fs.readFileSync(path.join(v, 'engine', 'fault-templates.json'), 'utf8')), dtc: dtc });
    },
    _internals: { hashStr: hashStr, mulberry32: mulberry32, presentIf: presentIf }
  };
  return API;
});

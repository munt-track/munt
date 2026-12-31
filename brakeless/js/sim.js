// Rules of the chase: rider, traffic, police, pickups. No rendering in here.
import { M, rng, at, nearest, edgesNear, collide, sees, field, parked, zoneAt, inBuilding, passAt, passage, props, under } from './map.js';
import { KINDS, COPS } from './models.js';

const R = Math.random, cl = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const GRID = -61 * Math.PI / 180; // compass of the avenues in this frame
export const LANDMARKS = [['Times Square', 40.7580, -73.9855], ['Grand Central', 40.7522, -73.9780], ['Flatiron', 40.7411, -73.9897], ['Union Square', 40.7359, -73.9906], ['Washington Square', 40.7318, -73.9972], ['Bryant Park', 40.7540, -73.9841], ['Penn Station', 40.7502, -73.9925], ['Herald Square', 40.7497, -73.9878], ['Columbus Circle', 40.7681, -73.9819], ['Lincoln Center', 40.7722, -73.9826], ['Rockefeller Center', 40.7586, -73.9780], ['The Met', 40.7793, -73.9626], ['The Guggenheim', 40.7829, -73.9590], ['Natural History Museum', 40.7809, -73.9729], ['Carnegie Hall', 40.7650, -73.9799], ['MoMA', 40.7612, -73.9776], ['United Nations', 40.7497, -73.9692], ['Hudson Yards', 40.7537, -74.0007], ['Chelsea Market', 40.7424, -74.0059], ['The Whitney', 40.7394, -74.0087], ['Stonewall', 40.7338, -74.0021], ['Astor Place', 40.7300, -73.9910], ['Tompkins Square', 40.7265, -73.9817], ['Tenement Museum', 40.7188, -73.9900], ['Canal Street', 40.7192, -74.0010], ['City Hall', 40.7127, -74.0059], ['Wall Street', 40.7069, -74.0093], ['The Battery', 40.7041, -74.0137], ['Seaport', 40.7066, -74.0034], ['World Trade Center', 40.7120, -74.0110], ['Stuy Town', 40.7317, -73.9790], ['Gramercy Park', 40.7378, -73.9860], ['Madison Square', 40.7425, -73.9876], ['Port Authority', 40.7566, -73.9905], ['Bloomingdale’s', 40.7620, -73.9668], ['Hunter College', 40.7686, -73.9648], ['Gracie Mansion', 40.7750, -73.9443], ['Columbia University', 40.8067, -73.9632], ['Grant’s Tomb', 40.8133, -73.9620], ['St. John the Divine', 40.8036, -73.9627], ['Apollo Theater', 40.8101, -73.9500], ['Marcus Garvey Park', 40.8052, -73.9447], ['City College', 40.8200, -73.9493], ['Hamilton Grange', 40.8214, -73.9470], ['Yankee Ferry Landing', 40.7936, -73.9345], ['Highbridge', 40.8425, -73.9345], ['GW Bridge', 40.8487, -73.9390], ['The Cloisters', 40.8640, -73.9290], ['Dyckman Street', 40.8655, -73.9270], ['El Museo del Barrio', 40.7931, -73.9514], ['The Dakota', 40.7766, -73.9762], ['Zabar’s', 40.7848, -73.9795], ['Katz’s corner', 40.7222, -73.9874], ['Cooper Union', 40.7290, -73.9906], ['Koch Theater', 40.7717, -73.9835]]
  .filter(l => !l[0].startsWith('Yankee')).map(([name, la, lo]) => ({ name, x: (lo + 73.9855) * 111320 * Math.cos(40.78 * Math.PI / 180), z: -(la - 40.7580) * 111050 }));

/** Cards offered after each drop. They last for one ride and stack. */
export const CARDS = [
  { k: 'speed', n: 'Fresh legs', d: 'Top speed up', v: 1.3, max: 3 }, { k: 'turn', n: 'Sticky tires', d: 'Turn tighter', v: .12, max: 3 },
  { k: 'kick', n: 'Big gear', d: 'Skids launch you further', v: .4, max: 3 }, { k: 'helmet', n: 'Helmet', d: 'Survive your next crash', v: 1, max: 9 },
  { k: 'magnet', n: 'Magnet', d: 'Cash flies to you', v: 3, max: 2 }, { k: 'combo', n: 'Flow state', d: 'Combos last longer', v: 1.3, max: 3 },
  { k: 'tank', n: 'Double espresso', d: 'Boost drains slower', v: .28, max: 2 }, { k: 'cash', n: 'Big tipper', d: 'Everything pays 25% more', v: .25, max: 4 },
  { k: 'shock', n: 'Shockwave', d: 'Skid release shoves cops away', v: 1, max: 2 }, { k: 'bail', n: 'Bail money', d: 'Keep 40% of the bag if busted', v: .4, max: 2 },
  { k: 'red', n: 'Hot head', d: 'Redline lasts 3 seconds longer', v: 3, max: 2 }, { k: 'ghost', n: 'Lights off', d: 'Lose the cops faster', v: 1.7, max: 2 },
];
const snapTo = l => { for (const r of [0, 25, 50]) for (let a = 0; a < 6.3; a += .8) { const n = nearest(l.x + Math.cos(a) * r, l.z + Math.sin(a) * r); if (n && !n.e.hwy) return n; } return null; };
/** The same course for everyone on a given day. */
export function dailyCourse(seed) {
  const r = rng(seed); for (let i = 0; i < 9; i++) r();
  for (let tries = 0; tries < 60; tries++) {
    const pts = [LANDMARKS[Math.floor(r() * LANDMARKS.length)]];
    while (pts.length < 4) { const p = pts.at(-1), c = LANDMARKS.filter(l => { const d = Math.hypot(l.x - p.x, l.z - p.z); return d > 380 && d < 850 && !pts.includes(l) && (pts.length < 2 || Math.hypot(l.x - pts.at(-2).x, l.z - pts.at(-2).z) > 500); }); if (!c.length) break; pts.push(c[Math.floor(r() * c.length)]); }
    if (pts.length < 4) continue; const sp = pts.map(snapTo); if (sp.some(s => !s)) continue;
    let len = 0; for (let i = 1; i < 4; i++) { const D = field([[sp[i].e.a, sp[i].s], [sp[i].e.b, sp[i].e.len - sp[i].s]]); len += Math.min(D[sp[i - 1].e.a] + sp[i - 1].s, D[sp[i - 1].e.b] + sp[i - 1].e.len - sp[i - 1].s); }
    if (isFinite(len)) return { pts, len, medals: [len / 23, len / 19.5, len / 15.5] };
  }
}

export const PAINT = [0xe8e8e6, 0xdcdcda, 0x7a1212, 0x565a60, 0x16305e, 0x7d8891, 0x0b0c0e, 0xaeb2b7, 0xf0f0ee, 0x23272c, 0x5c0d12, 0x3b3f45];
export const green = (n, ang, t) => { const ave = Math.abs(Math.cos(ang - GRID)) > .7, ph = (t + (M.nx[n] * .5 - M.nz[n] * .87) / 60) % 15; return ave ? ph < 8 : ph > 9 && ph < 14; };

/** Circle against an oriented box. Returns gap (negative when overlapping) and normal toward the circle. */
const hb = { d: 0, nx: 0, nz: 0 };
export function boxGap(c, x, z, r) {
  const co = Math.cos(c.h), si = Math.sin(c.h), dx = x - c.x, dz = z - c.z, lx = dx * co + dz * si, lz = -dx * si + dz * co;
  const qx = cl(lx, -c.L, c.L), qz = cl(lz, -c.W, c.W); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
  if (d < 1e-4) { const px = c.L - Math.abs(lx), pz = c.W - Math.abs(lz); if (px < pz) { ex = Math.sign(lx) || 1; ez = 0; d = -px; } else { ex = 0; ez = Math.sign(lz) || 1; d = -pz; } } else { ex /= d; ez /= d; }
  hb.d = d - r; hb.nx = ex * co - ez * si; hb.nz = ex * si + ez * co; return hb;
}

/** What is in the bag. pay: what it does to the fee when it goes right; bad: when it does not. */
export const JOBS = [{ n: '', pay: 1, bad: 1 }, { n: 'Fragile', say: 'Don’t break it', pay: 2.4, bad: .5, won: 'Not a scratch', lost: 'Broken' }, { n: 'Hot food', say: 'Get there before it’s cold', pay: 2.4, bad: .6, won: 'Still hot', lost: 'Cold' }, { n: 'On camera', say: 'Land 3 tricks on the way', pay: 2.6, bad: .6, won: 'Great footage', lost: 'Nothing to show' }, { n: 'Stolen', say: 'The police want it back', pay: 2.1, bad: 1, won: 'Got away with it' }];
/** Walls close by on most sides. */
const inPocket = (x, z) => { let n = 0; for (let i = 0; i < 8; i++) for (const r of [2.5, 5]) if (inBuilding(x + Math.cos(i * .785) * r, z + Math.sin(i * .785) * r)) { n++; break; } return n > 4; };
const TRICK = [{ n: 'Tailwhip', t: .42, v: 110 }, { n: 'Barspin', t: .36, v: 100 }, { n: 'Superman', t: .55, v: 190 }];
export class Sim {
  constructor(emit) { this.emit = emit; this.traffic = []; this.cops = []; this.coins = []; this.peds = []; this.t = 0; this.far = 170; this.parked = []; this.runId = 0; this.reset({ x: 0, z: 0 }); }
  reset(o = {}) {
    this.runId++; this.emitOn = !o.bot; this.bot = !!o.bot; this.perk = o.perk || {}; this.up = {}; this.race = o.race || null; this.redM = 0; this.red = 0; this.pitT = 6; this.boxT = 8; this.boxOn = 0; this.boxed = 0; this.sayT = 0; this.lostS = 0; this.heliS = false; { const wet = !this.race && R() < .3; this.wetOn = wet; this.rain = this.wet = wet ? 1 : 0; this.wxT = wet ? 45 + R() * 40 : 35 + R() * 80; } this.splits = []; this.log = []; this.logT = 0; this.offer = null; this.peak = 0;
    const n = nearest(o.x ?? 0, o.z ?? 0) || nearest(M.nx[0], M.nz[0]), e = n.e, d = e.dir === 2 ? -1 : 1, q = at(e, e.len / 2, 0);
    this.p = { x: q.x, z: q.z, y: 0, vy: 0, h: Math.atan2(q.tz * d, q.tx * d), va: 0, v: 12, steer: 0, skid: 0, slip: 0, boost: .5, burst: 0, down: 0, inv: 2, edge: e, road: n, air: 0, lean: 0, cleared: 0, draft: 0, kick: 0, tumble: 0, tk: -1, tu: 0, tl: [], hp: 0, sx: 0, sz: 0, st: 0, fr: 0, flat: 0, lb: -9, bn: 0, hall: null, wob: 0, wt: 0, dip: 0, dv: 0, on: 0, sk: 0, wh: 0 }; for (const q of this.hits || []) q.hit = 0; this.hits = []; this.fly = []; this.booms = []; this.propsN = []; this.pn = []; this.propT = 0; this.smashN = 0; this.smashT = -9; this.pile = 0; this.pileT = -9; this.passes = []; this.p.va = this.p.h;
    Object.assign(this, { pot: 0, bank: 0, mult: 1, combo: 0, comboT: 0, heat: 1, wave: 1, bust: 0, evade: 0, calm: 0, seen: true, alive: true, time: 0, drops: 0, dist: 0, near: 0, takedowns: 0, escapes: 0, topMult: 1, lastSeen: { x: q.x, z: q.z }, blockT: 14, spawnT: 0, heli: null, trace: [q.x, q.z], fieldT: 0, coinT: 0, zone: null, cause: '', taxis: 0, best: 0, coinN: 0, coinL: -9, stName: null, blockS: 0, near2: null, reds: 0, airs: 0, tricks: 0, jobs: 0, lastJob: 0, strips: [], stripT: 20 });
    for (const q of this.satT || []) q.sat = 0; this.satT = []; this.cops = []; this.coins = []; this.traffic = []; this.peds = []; this.dropCount = 0; this.used = new Set(); this.pf = null; this.pN = null;
    this.fillTraffic(true); this.newDrop(); { const r = this.routeFrom(); if (r && r.to !== null && (r.to === e.a) === (d > 0)) this.p.h = this.p.va = this.p.h + Math.PI; }
    if (!o.bot) this.spawnCop('car', 46); this.refreshParked(true);
  }
  // ---- objective
  newDrop() {
    const p = this.p, lo = 240 + Math.min(6, this.drops) * 60, hi = lo + 420, ahead = (x, z) => this.time < 1 ? 1e9 : (x - p.x) * Math.cos(p.h) + (z - p.z) * Math.sin(p.h);
    const c = LANDMARKS.filter(l => { const d = Math.hypot(l.x - p.x, l.z - p.z); return d > lo && d < hi && !this.used.has(l.name) && ahead(l.x, l.z) > -.25 * d; });
    let name, n; const leg = this.race && this.race.pts[this.drops + 1]; if (leg) { name = leg.name; n = snapTo(leg); } else
    if (c.length && R() < .75) { const l = c[Math.floor(R() * c.length)]; this.used.add(l.name); name = l.name; n = snapTo(l); }
    if (!n || n.e.hwy) { const es = edgesNear(p.x, p.z, hi).filter(e => !e.hwy && e.len > 30 && Math.hypot(e.mx - p.x, e.mz - p.z) > lo && Math.hypot(e.mx - p.x, e.mz - p.z) < hi); const e = es[Math.floor(R() * es.length)] || M.edges[0]; n = { e, s: e.len / 2 }; const x = M.adj[e.a].map(i => M.edges[i]).find(o => o.name !== e.name); name = x ? `${e.name} & ${x.name}` : e.name; }
    const q = at(n.e, n.s, 0); this.drop = { x: q.x, z: q.z, name, e: n.e, s: n.s, id: this.runId * 100 + this.drops, d0: Math.hypot(q.x - p.x, q.z - p.z) };
    this.df = field([[n.e.a, n.s], [n.e.b, n.e.len - n.s]], 60000, this.df); this.drop.par = (p.road ? Math.min(this.df[p.road.e.a] + p.road.s, this.df[p.road.e.b] + p.road.e.len - p.road.s) : 600) / 15.5 + 4; this.drop.t0 = this.time; { let k = 0; if (!this.race && !this.bot && this.drops) do k = this.drops === 1 ? 1 + Math.floor(R() * 4) : Math.floor(R() * 4.99); while (k && k === this.lastJob); this.lastJob = k; this.job = { k, hp: 100, tr: 0 }; if (k === 2) this.drop.par *= .8; if (k === 4) { this.heat = Math.min(5, this.heat + 1); this.say('That package is stolen. All units.', 2); } } this.coins = this.coins.filter(c => c.kind === 1);
  }
  /** Next node toward the drop from the rider's street. */
  routeFrom() {
    const r = this.p.road; if (!r || !this.drop) return null; if (r.e === this.drop.e) return { e: r.e, to: null };
    const da = this.df[r.e.a] + r.s, db = this.df[r.e.b] + r.e.len - r.s, f = Math.cos(this.p.h) * r.tx + Math.sin(this.p.h) * r.tz; // favour the way you are already pointing
    return { e: r.e, to: da + f * 14 < db - f * 14 ? r.e.a : r.e.b };
  }
  step1(n) { let b = null, bd = this.df[n]; for (const i of M.adj[n]) { const e = M.edges[i], m = e.a === n ? e.b : e.a; if (this.df[m] < bd) { bd = this.df[m]; b = { e, to: m }; } } return b; }
  routePoints(max = 200) {
    const o = [], r = this.routeFrom(); if (!r) return o; if (r.to === null) return [[this.drop.x, this.drop.z]];
    let n = r.to, d = 0; for (let i = 0; i < 30 && d < max; i++) { o.push([M.nx[n], M.nz[n]]); if (n === this.drop.e.a || n === this.drop.e.b) { o.push([this.drop.x, this.drop.z]); break; } const s = this.step1(n); if (!s) break; d += s.e.len; n = s.to; } return o;
  }
  layCoins() {
    const r = this.routeFrom(); if (!r) return; let e = r.e, to = r.to, d = 0;
    for (let i = 0; i < 9 && d < 190; i++) {
      if (e.coined !== this.drop.id) {
        e.coined = this.drop.id; const fw = to === null ? this.drop.s > this.p.road.s : to === e.b, U = (e.hi - e.lo) / 2 - 1, mid = (e.hi + e.lo) / 2, ph = R() * 6;
        const s0 = i ? 9 : (fw ? this.p.road.s : e.len - this.p.road.s) + 16;
        for (let s = s0; s < e.len - 7; s += 5) if (Math.sin(s / 26 + ph) > -.55) { const q = at(e, fw ? s : e.len - s, mid + Math.sin(s / 17 + ph) * U * .75); this.coins.push({ x: q.x, z: q.z, kind: 0, got: 0, ph: s * .3 }); }
        if (R() < .3 && e.len > 50) { const q = at(e, e.len * .5, e.lo + 1); this.coins.push({ x: q.x, z: q.z, kind: 1, got: 0, ph: 0 }); }
      }
      d += e.len; if (to === null || to === this.drop.e.a && false) break; const s = this.step1(to); if (!s) { if (this.drop.e.a === to || this.drop.e.b === to) { e = this.drop.e; to = null; if (e.coined !== this.drop.id) continue; } break; } e = s.e; to = s.to;
    }
  }
  // ---- scoring
  add(v, label, big) { v = Math.round(v * this.mult * (this.perk.cash || 1) * (1 + (this.up.cash || 0)) * (this.rain > .5 ? 1.25 : 1)); this.pot += v; if (label) this.emit('score', { label, v, big, combo: this.combo }); return v; }
  chain(n = 1) { this.combo += n; this.comboT = 4.2 + (this.perk.combo || 0) + (this.up.combo || 0); this.heatUp(.022 * n); const m = Math.min(12, 1 + Math.floor(this.combo / 3)); if (m > this.mult) this.emit('mult', m); this.mult = m; this.topMult = Math.max(m, this.topMult); }
  /** Fills the Redline meter; at the top you smash through everything for a few seconds. */
  heatUp(v) { if (this.red > 0 || this.bot) return; this.redM = Math.min(1, this.redM + v); if (this.redM >= 1) { this.redM = 0; this.red = this.redMax = 7 + (this.up.red || 0); this.p.boost = 1; this.emit('redline'); } }
  offerCards() { const c = CARDS.filter(c => (this.up[c.k] || 0) < c.v * c.max - .01), o = []; while (o.length < 3 && c.length) o.push(c.splice(Math.floor(R() * c.length), 1)[0]); return this.offer = o; }
  take(i) { const c = this.offer?.[i]; if (!c) return; this.up[c.k] = (this.up[c.k] || 0) + c.v; this.offer = null; this.p.inv = Math.max(this.p.inv, 1.2); return c; }
  // ---- traffic
  laneOff(e, dir, lane) { const u = (e.hi - e.lo) / e.lanes; if (e.dir) { const i = lane % e.lanes; return e.lo + u * (i + .5); } const h = e.lanes / 2, i = lane % h; return dir > 0 ? e.lo + u * (h + i + .5) : e.lo + u * (h - 1 - i + .5); }
  fillTraffic(first) {
    const p = this.p, N = this.far > 200 ? 120 : 95, D = this.far + 60; let tries = first ? 900 : 12; const es = this.near2 && !first && this.near2T > this.t ? this.near2 : (this.near2T = this.t + 1, this.near2 = edgesNear(p.x, p.z, D));
    while (this.traffic.length < N && tries--) {
      const e = es[Math.floor(R() * es.length)]; if (!e || e.len < 24 || R() > (e.w * e.len) / 1500 + .15) continue;
      const dir = e.dir === 1 ? 1 : e.dir === 2 ? -1 : R() < .5 ? 1 : -1, lane = Math.floor(R() * 6), s = R() * (e.len - 16) + 8, q = at(e, s, this.laneOff(e, dir, lane)), d = Math.hypot(q.x - p.x, q.z - p.z);
      const ahead = (q.x - p.x) * Math.cos(p.h) + (q.z - p.z) * Math.sin(p.h);
      if (d > D || d < (first ? 24 : ahead > 0 ? this.far - 5 : 90)) continue;
      if (this.traffic.some(c => Math.hypot(c.x - q.x, c.z - q.z) < 9)) continue;
      let r = R(), k = r < .3 ? 0 : r < .62 ? 1 : r < .8 ? 2 : r < .9 ? 3 : r < .95 ? 4 : 5; if (k > 3 && e.w < 12) k = 1; const K = KINDS[k];
      this.traffic.push({ x: q.x, z: q.z, h: Math.atan2(q.tz * dir, q.tx * dir), e, dir, lane, s: dir > 0 ? s : e.len - s, v: 7, vm: 8 + R() * 4, kind: k, col: k === 1 ? 0xf2a900 : k === 4 ? 0xe4e6e8 : PAINT[Math.floor(R() * PAINT.length)], L: K.L, W: K.W, vx: 0, vz: 0, y: 0, vy: 0, rol: 0, rv: 0, pit: 0, ax: 0, sigs: 0, turn: 0, off: 0, oe: null, lt: R(), lcT: 0, lcJ: -1, sd: 0, yld: 0, bs: 0, bt: 0, held: 0, spin: 0, k: 0, pd: 999, loose: 0, next: null, gap: 9, nearT: 0, honk: 0 });
    }
  }
  pickNext(c) {
    const n = c.dir > 0 ? c.e.b : c.e.a, d = at(c.e, c.dir > 0 ? c.e.len : 0), hx = d.tx * c.dir, hz = d.tz * c.dir; let best = null, bs = -9;
    for (const i of M.adj[n]) { const e = M.edges[i]; if (e === c.e || e.len < 8) continue; const dir = e.a === n ? 1 : -1; if (e.dir === 1 && dir < 0 || e.dir === 2 && dir > 0) continue; const q = at(e, dir > 0 ? 0 : e.len), dot = (q.tx * hx + q.tz * hz) * dir; if (dot < -.6) continue; const s = dot + R() * .9; if (s > bs) { bs = s; best = { e, dir }; } }
    return best;
  }
  /** Clear road ahead of car c in lane j of its street, or -1 if there is no room to move over. */
  laneGap(c, j, lanes) {
    const p = this.p; let g = 80; for (const o of lanes.get(c.e.id * 64 + (c.dir > 0 ? 32 : 0) + j) || []) { const ds = o.s - c.s; if (Math.abs(ds) < o.L + c.L + 3 || ds < 0 && ds > -16 && o.v > c.v + 3) return -1; if (ds > 0) g = Math.min(g, ds - o.L - c.L); }
    if (c.pd < 26) { const dx = p.x - c.x, dz = p.z - c.z, f = dx * Math.cos(c.h) + dz * Math.sin(c.h); if (f > -c.L - 16 && f < c.L + 5) return -1; } // never cut off the rider
    return g;
  }
  updTraffic(dt) {
    const S = this.cops.filter(c => c.state === 'chase' && c.v > 6), X = this.xing || [], p = this.p, lanes = new Map(), T = this.traffic, W = T.filter(c => c.loose).concat(this.cops.filter(c => c.state === 'wreck'));
    for (const c of T) if (!c.loose) { const k = c.e.id * 64 + (c.dir > 0 ? 32 : 0) + c.lane % (c.e.dir ? c.e.lanes : c.e.lanes / 2); c.k = k; const a = lanes.get(k); a ? a.push(c) : lanes.set(k, [c]); }
    for (let i = T.length - 1; i >= 0; i--) {
      const c = T[i], d = Math.hypot(c.x - p.x, c.z - p.z); c.pd = d;
      if (d > this.far + 100 || c.dead) { T.splice(i, 1); continue; }
      if (c.loose) { c.loose += dt; this.slide(c, dt); if (Math.hypot(c.vx, c.vz) > 5) for (const o of T) if (o !== c && !o.loose && Math.abs(o.x - c.x) < 7 && Math.abs(o.z - c.z) < 7) { const g = boxGap(o, c.x, c.z, 1.1); if (g.d < 0) { const im = -((c.vx - o.vx) * g.nx + (c.vz - o.vz) * g.nz); if (im > 3) { const ma = c.kind > 2 ? 3 : 1, mb = o.kind > 2 ? 3 : 1, J = im * 1.25 / (1 / ma + 1 / mb), nx = g.nx, nz = g.nz; c.vx += nx * J / ma; c.vz += nz * J / ma; this.knock(o, o.vx - nx * J / mb, o.vz - nz * J / mb, c.x, c.z); if (c.by > this.t - 5) { o.by = this.t; this.pile = this.t - this.pileT < 4 ? this.pile + 1 : 2; this.pileT = this.t; this.chain(1); this.add(70 * this.pile, `Pile-up ×${this.pile}`, this.pile > 2 ? 2 : 1); if (im > 9 && this.booms.length < 2 && R() < .3) this.booms.push({ t: .35 + R() * .5, c }); } } } } if (c.loose > 9 && d > 60) T.splice(i, 1); continue; }
      let lead = 1e9; for (const o of lanes.get(c.k)) if (o !== c && o.s > c.s) lead = Math.min(lead, o.s - c.s - o.L - c.L);
      const rem = c.e.len - c.s; if (!c.next) { c.next = this.pickNext(c) || { dead: 1 }; c.turn = 0; if (!c.next.dead) { const a = at(c.e, c.dir > 0 ? c.e.len : 0), ax = a.tx * c.dir, az = a.tz * c.dir, b = at(c.next.e, c.next.dir > 0 ? 0 : c.next.e.len), k = (ax * b.tz - az * b.tx) * c.next.dir; c.turn = k > .4 ? 1 : k < -.4 ? -1 : 0; }
        // buses pull in at stops, vans double-park, cabs pick up
        const nl = c.e.dir ? c.e.lanes : c.e.lanes / 2, kerb = c.e.dir && c.dir < 0 ? 0 : nl - 1; c.bs = 0; if (nl > 1 && !c.e.hwy && c.e.len > 80 && c.s < 25 && R() < [0, .07, 0, .14, .5, .1][c.kind] && (c.lane % nl === kerb || this.laneGap(c, kerb, lanes) > 0)) { c.lane = kerb; c.bs = c.e.len * (.4 + R() * .25); c.bt = [0, 3.5, 0, 14, 5 + R() * 3, 12][c.kind]; } }
      const nl = c.e.dir ? c.e.lanes : c.e.lanes / 2, li = c.lane % nl, rr = c.e.dir && c.dir < 0 ? -1 : 1; // rr: which way lane numbers run, 1 when higher is to the right
      if (c.lcT > 0) { c.lcT -= dt; if (c.lcT <= 0) { if (c.lcJ < nl && rem > 18 && this.laneGap(c, c.lcJ, lanes) > 0) c.lane = c.lcJ; else c.sd = 0; } }
      else if (nl > 1 && !c.bs && (c.lt -= dt) < 0) {
        c.lt = .4 + R() * .5; let j = -1; if (rem > 28 && c.s > 8 && c.v > .2) {
          if (c.turn && rem < 100) { const goal = c.turn * rr > 0 ? nl - 1 : 0; if (goal !== li) { j = li + Math.sign(goal - li); if (this.laneGap(c, j, lanes) < 0) j = -1; } }
          else if (lead < 18 && c.v < c.vm * .8) { let bg = lead + 8; for (const k of [li - 1, li + 1]) if (k >= 0 && k < nl) { const g = this.laneGap(c, k, lanes); if (g > bg) { bg = g; j = k; } } } }
        if (j >= 0) { c.lcJ = j; c.lcT = .75; c.sd = (j - li) * rr; }
      }
      c.yld = Math.max(0, c.yld - dt); if (d < 140 && S.length && c.yld < .5) for (const o of S) { const dx = o.x - c.x, dz = o.z - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h), f = dx * ch + dz * sh; if (f < -2 && f > -42 && Math.abs(-dx * sh + dz * ch) < 6 && Math.cos(o.h - c.h) > .5) { c.yld = 1.4; break; } }
      let stop = 1e9;
      if (!c.next.dead) {
        const n = c.dir > 0 ? c.e.b : c.e.a, line = rem - ((c.dir > 0 ? c.e.bb : c.e.ba) || 8) - c.L + .8;
        if (M.adj[n].length > 2 && !c.e.hwy && line > -1.5 && line < 45 && !green(n, c.h, this.t)) stop = Math.max(0, line);
        const kn = c.next.e.id * 64 + (c.next.dir > 0 ? 32 : 0) + c.lane % (c.next.e.dir ? c.next.e.lanes : c.next.e.lanes / 2); for (const o of lanes.get(kn) || []) { const g = rem + o.s - o.L - c.L; if (g < lead) lead = g; if (o.s < 12 && o.v < 2 && line > -1 && line < 20) stop = Math.min(stop, Math.max(0, line)); }
      }
      if (d < 30) { const dx = p.x - c.x, dz = p.z - c.z, f = dx * Math.cos(c.h) + dz * Math.sin(c.h), l = Math.abs(-dx * Math.sin(c.h) + dz * Math.cos(c.h)); if (f > c.L && f < c.L + 13 && l < 1.6) { stop = Math.min(stop, f - c.L - 2); if (!c.honk && Math.abs(p.v) < 26) { c.honk = 5; this.emit('honk', c); } } }
      for (const o of W) { const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 20 || Math.abs(dz) > 20) continue; const f = dx * Math.cos(c.h) + dz * Math.sin(c.h), l = Math.abs(-dx * Math.sin(c.h) + dz * Math.cos(c.h)); if (f > 0 && f < c.L + 14 && l < 2.1) { stop = Math.min(stop, Math.max(0, f - c.L - 3.2)); if (c.v < 1 && (c.held = (c.held || 0) + dt) > 2) { c.held = 0; c.lane++; if (!c.honk && d < 60) { c.honk = 4; this.emit('honk', c); } } } }
      if (d < 80) for (const q of X) { const dx = q.x - c.x, dz = q.z - c.z; if (Math.abs(dx) > 18 || Math.abs(dz) > 18) continue; const f = dx * Math.cos(c.h) + dz * Math.sin(c.h), l = Math.abs(-dx * Math.sin(c.h) + dz * Math.cos(c.h)); if (f > c.L && f < c.L + 12 && l < c.W + 1.3) stop = Math.min(stop, Math.max(0, f - c.L - 1.5)); }
      if (c.bs) { const g = c.bs - c.s; stop = Math.min(stop, Math.max(0, g)); if (g < 2 && c.v < .4 && (c.bt -= dt) < 0) c.bs = 0; }
      if (c.turn && rem < 38) stop = Math.min(stop, Math.max(3.2, rem - 1)); // slow into corners
      c.honk = Math.max(0, c.honk - dt);
      const free = Math.min(lead - 1.6, stop), want = Math.min(c.yld > 0 ? 4.6 : c.vm, free > 40 ? 99 : Math.sqrt(Math.max(0, 2 * (5 - 1.4 * this.wet) * free)));
      const v0 = c.v; c.v += cl(want - c.v, -12 * dt, 3.4 * dt); c.v = Math.max(0, c.v); c.ax = (c.ax || 0) + ((c.v - v0) / dt - (c.ax || 0)) * Math.min(1, dt * 7); c.pit = c.ax * .0075; c.sigs = (c.ax < -1 || c.v < .4 ? 1 : 0) + (c.bs && c.bs - c.s < 25 ? 6 : c.yld > 0 ? 4 : c.sd ? c.sd < 0 ? 2 : 4 : rem < 40 && c.turn ? c.turn < 0 ? 2 : 4 : 0); c.s += c.v * dt;
      if (c.s > c.e.len) { if (c.next.dead) { T.splice(i, 1); continue; } c.s -= c.e.len; c.e = c.next.e; c.dir = c.next.dir; c.next = null; }
      const lo = this.laneOff(c.e, c.dir, c.lane) + (c.yld > 0 ? .4 * c.dir : 0); if (c.oe !== c.e) { c.oe = c.e; c.off = lo; c.sd = 0; c.lcT = 0; } else { c.off += cl((lo - c.off) * 1.7, -1.8, 1.8) * cl(c.v / 3, .3, 1) * dt; if (c.sd && c.lcT <= 0 && Math.abs(lo - c.off) < .35) c.sd = 0; }
      const q = at(c.e, c.dir > 0 ? c.s : c.e.len - c.s, c.off), k = 1 - Math.exp(-dt * (3 + c.v * .25)), ox = c.x, oz = c.z;
      c.x += (q.x - c.x) * k; c.z += (q.z - c.z) * k; c.vx = (c.x - ox) / dt; c.vz = (c.z - oz) / dt;
      if (c.v > .6) { const s = Math.hypot(c.vx, c.vz), ta = s > 2 ? Math.atan2(c.vz, c.vx) : Math.atan2(q.tz * c.dir, q.tx * c.dir); const dh = wrap(ta - c.h) * Math.min(1, dt * 6); c.h += dh; c.rol = (c.rol || 0) + (cl(-dh / dt * c.v * .011, -.12, .12) - (c.rol || 0)) * Math.min(1, dt * 6); }
    }
    this.fillTraffic(false);
  }
  /** Sends a car sliding. The spin comes from where on the body it was struck, (cx, cz). */
  knock(c, vx, vz, cx = c.x, cz = c.z) {
    const dx = vx - c.vx, dz = vz - c.vz, q = boxGap(c, cx, cz, 0), rx = cx - q.nx * q.d - c.x, rz = cz - q.nz * q.d - c.z, k2 = (c.L * c.L + c.W * c.W) / 3 * 4 / 4 + .6, dv = Math.hypot(dx, dz);
    c.loose = .01; c.vx = vx; c.vz = vz; c.spin = cl((rx * dz - rz * dx) / k2 * .75, -9, 9); const side = -dx * Math.sin(c.h) + dz * Math.cos(c.h); c.y = c.y || 0; c.rv = side * (c.kind > 2 ? .16 : .34); c.vy = dv > 9 ? Math.min(5.5, dv * .24) : 0; c.sigs = 0; this.dent(c, rx, rz, dv); this.emit('smash', c);
  }
  /** Which end took the hit, and how badly. */
  dent(c, rx, rz, dv) { const f = (rx * Math.cos(c.h) + rz * Math.sin(c.h)) / (c.L || 2.3); if (Math.abs(f) < .3) return; const k = f > 0 ? 'dF' : 'dB'; c[k] = Math.min(3, (c[k] || 0) + (dv > 13 ? 2 : 1)); }
  /** A car with no one in control: tires roll easily forwards, scrub hard sideways, and grip nothing in the air. */
  slide(c, dt) {
    c.x += c.vx * dt; c.z += c.vz * dt; c.h += (c.spin || 0) * dt; const y = c.y || 0; c.rol = c.rol || 0;
    if (y > 0 || c.vy > 0) { c.vy = (c.vy || 0) - 12 * dt; c.y = Math.max(0, y + c.vy * dt); c.rol += (c.rv || 0) * dt; if (c.y <= 0) { c.vy = c.vy < -3 ? -c.vy * .28 : 0; c.rv *= .5; if (c.pd < 60) this.emit('thud', c); } }
    else {
      const co = Math.cos(c.h), si = Math.sin(c.h), over = Math.cos(c.rol) < .3; let f = c.vx * co + c.vz * si, s = -c.vx * si + c.vz * co; const cut = (v, a) => Math.abs(v) <= a ? 0 : v - Math.sign(v) * a;
      f = cut(f, (over ? 6 : 3.4) * dt); s = cut(s, (over ? 6 : 10.5) * dt); c.vx = f * co - s * si; c.vz = f * si + s * co; c.spin = cut(c.spin || 0, 4.2 * dt) * Math.exp(-.7 * dt);
      const rest = Math.round(c.rol / Math.PI) * Math.PI; c.rol += (rest - c.rol) * Math.min(1, dt * 7); if (Math.abs(s) > 5 && c.pd < 70 && R() < dt * 25) this.emit('tyre', c);
    }
    const w = collide(c.x, c.z, 1.3); if (w.hit) { const im = -(c.vx * w.nx + c.vz * w.nz); c.x = w.x; c.z = w.z; if (im > 0) { c.vx += w.nx * im * 1.3; c.vz += w.nz * im * 1.3; c.spin += (R() - .5) * im * .2; if (im > 6) { this.dent(c, -w.nx * c.L, -w.nz * c.L, im); this.emit('smash', c); } } }
  }
  refreshParked(force) {
    const p = this.p; if (!force && this.pk && Math.hypot(this.pk.x - p.x, this.pk.z - p.z) < 25) return;
    this.pk = { x: p.x, z: p.z }; this.parked = []; this.ramps = []; this.propsN = []; this.passes = [];
    for (const e of edgesNear(p.x, p.z, this.far)) {
      const P = passage(e); if (P) { this.passes.push(P); this.ramps.push(...P.ramps); this.propsN.push(...P.props); if (P.coined !== this.drop?.id && this.drop) { P.coined = this.drop.id; for (let f = 6; f < P.len - 7; f += 5) this.coins.push({ x: P.x + P.dx * f, z: P.z + P.dz * f, kind: 0, got: 0, ph: f * .3 }); } }
      for (const c of parked(e)) if (Math.hypot(c.x - p.x, c.z - p.z) < this.far) this.parked.push(c); this.propsN.push(...props(e));
      for (const r of e.ramps) { if (r.x === undefined) { const q = at(e, r.s, e.w / 2 + (e.park ? -1.6 : 1.8)); Object.assign(r, { x: q.x, z: q.z, h: Math.atan2(q.tz * r.dir, q.tx * r.dir) }); } this.ramps.push(r); }
    }
    if (this.passes.length) { const clear = q => !this.passes.some(P => { const dx = q.x - P.x, dz = q.z - P.z, f = dx * P.dx + dz * P.dz; return f > -15 && f < P.len + 15 && Math.abs(-dx * P.dz + dz * P.dx) < 4.6; }); this.parked = this.parked.filter(clear); this.ramps = this.ramps.filter(r => r.hall || clear(r)); this.propsN = this.propsN.filter(q => this.passes.some(P => P.props.includes(q)) || clear(q)); }
    this.parkV = (this.parkV || 0) + 1;
  }
  // ---- police
  spawnCop(type, dist = 0) {
    const p = this.p; let spot = null;
    if (dist) { const r = p.road, e = r.e, q = at(e, r.s, 0), x = p.x - Math.cos(p.h) * dist, z = p.z - Math.sin(p.h) * dist; const n = nearest(x, z); if (n) { const k = at(n.e, n.s, 0); spot = { x: k.x, z: k.z }; } else spot = { x: q.x, z: q.z }; }
    else {
      const es = edgesNear(p.x, p.z, 170);
      for (let i = 0; i < 40 && !spot; i++) { const e = es[Math.floor(R() * es.length)]; if (!e) break; const q = at(e, e.len / 2, 0), d = Math.hypot(q.x - p.x, q.z - p.z), a = ((q.x - p.x) * Math.cos(p.h) + (q.z - p.z) * Math.sin(p.h)) / d; if (d < 75 || d > 165 || a > .5 && d < 130 || a > .3 && sees(p.x, p.z, q.x, q.z)) continue; spot = { x: q.x, z: q.z }; }
    }
    if (!spot) return null; const K = COPS[type];
    const c = { cop: true, type, x: spot.x, z: spot.z, h: Math.atan2(p.z - spot.z, p.x - spot.x), v: 10, vx: 0, vz: 0, L: K.L, W: K.W, hp: type === 'suv' ? 5 : type === 'moto' ? 2 : 3, state: 'chase', nearT: 0, see: false, seeT: R() * .3, stuck: 0, rev: 0, age: 0, wt: 0, bias: (R() - .5) * 5, spin: 0, mv: 0, mt: 0, ms: 1, out: 0, pd: Math.hypot(spot.x - p.x, spot.z - p.z) };
    c.vx = Math.cos(c.h) * 10; c.vz = Math.sin(c.h) * 10; this.cops.push(c); return c;
  }
  roadblock() {
    const p = this.p, r = p.road; if (!r || r.d > r.e.w / 2 + 2) return; let e = r.e, dir = Math.cos(p.h) * r.tx + Math.sin(p.h) * r.tz > 0 ? 1 : -1, d = dir > 0 ? e.len - r.s : r.s;
    for (let i = 0; i < 6; i++) {
      const n = this.straight(e, dir); if (!n) return; e = n.e; dir = n.dir;
      if (d + e.len * .5 > 130 && e.len > 34 && e.w > 8) { const s = dir > 0 ? Math.max(14, Math.min(e.len * .5, 170 - d)) : e.len - Math.max(14, Math.min(e.len * .5, 170 - d)), U = e.w, n = Math.max(1, Math.floor((U - 2.6) / 5.2)), gap = Math.floor(R() * (n + 1)); let o = -U / 2 + 2.3; const q0 = at(e, s, 0), H = Math.atan2(q0.tz, q0.tx);
        for (let k = 0; k <= n; k++) { if (k === gap) { o += 3.2; continue; } const q = at(e, s, o + .1); const c = this.spawnCop('car', 1); if (!c) return; Object.assign(c, { x: q.x, z: q.z, h: H + Math.PI / 2 + (R() - .5) * .35, v: 0, vx: 0, vz: 0, state: 'block', hp: 2 }); o += 5; }
        this.emit('block'); this.say(`Roadblock is set on ${e.name}.`, 1); return; }
      d += e.len;
    }
  }
  /** Spikes across the road ahead, with a way round on one side. Hop them, find the gap, or lead the police over them. */
  spikes() {
    const p = this.p, r = p.road; if (!r || r.d > r.e.w / 2 + 2 || p.hall) return false; let e = r.e, dir = Math.cos(p.h) * r.tx + Math.sin(p.h) * r.tz > 0 ? 1 : -1, d = dir > 0 ? e.len - r.s : r.s;
    for (let i = 0; i < 5; i++) {
      if (i) { const n = this.straight(e, dir); if (!n) return false; e = n.e; dir = n.dir; }
      const from = i ? d : 0, a = Math.max(12, 85 - from), end = i ? e.len - 12 : d - 12; // a: metres into this block, or from here on the one you are in
      if (a < end && e.w > 8 && !e.hwy) { const s = i ? dir > 0 ? a : e.len - a : r.s + dir * a, gap = 3.4, hw = (e.w - gap) / 2, side = R() < .5 ? 1 : -1, q = { ...at(e, s, side * gap / 2) }, h = Math.atan2(q.tz, q.tx); if (this.ramps.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 26)) return false;
        this.strips.push({ x: q.x, z: q.z, h, hw, n: 0, got: 0, warn: 0, pd: 99 }); if (this.strips.length > 3) this.strips.shift(); this.emit('spikes'); this.say(`Spike strip going down on ${e.name}.`, 1); return true; }
      if (i) d += e.len; if (d > 170) return false;
    }
    return false;
  }
  updSpikes(dt) {
    const p = this.p; if (p.flat > 0) { p.flat -= dt; if (p.y <= 0 && p.v > 5 && (this.flT = (this.flT || 0) - dt) < 0) { this.flT = .09; p.dv += .5 + R() * .5; this.emit('rim'); } if (p.flat <= 0 || p.down) { p.flat = 0; if (!p.down) this.emit('sealed'); } }
    for (let i = this.strips.length - 1; i >= 0; i--) {
      const q = this.strips[i], c = Math.cos(q.h), s = Math.sin(q.h), side = o => { const dx = o.x - q.x, dz = o.z - q.z; return [dx * c + dz * s, -dx * s + dz * c]; }, [f, l] = side(p); q.pd = Math.hypot(f, l); if (q.pd > 190) { this.strips.splice(i, 1); continue; }
      const to = -f * (Math.cos(p.va) * c + Math.sin(p.va) * s); if (!q.warn && !p.down && to > 0 && to < p.v * 1.5 && Math.abs(l) < q.hw + 3) { q.warn = 1; this.emit('spikewarn'); }
      if (q.lf !== undefined && q.lf * f <= 0 && Math.abs(f) < 3 && !p.down) {
        const on = Math.abs(l) < q.hw + .15;
        if (on && p.y < .12) { if (this.red > 0 || p.inv > 0 || p.flat > 0) { } else { p.flat = 7; p.v *= .8; p.sk = .4; p.sd = R() < .5 ? -1 : 1; this.harm(15); this.emit('spiked'); this.say('Got the tire! They’re on the rim!', 2); } }
        else if (!q.got && Math.abs(l) < q.hw + 4) { q.got = 1; this.chain(on ? 2 : 1); this.add(on ? 180 : 70, on ? 'Over the spikes' : 'Round the spikes', on ? 2 : 1); if (on) p.boost = Math.min(1, p.boost + .15); }
      }
      q.lf = f;
      for (const o of this.cops) { if (o.state === 'wreck' || o.state === 'block' || o.pd > 90) continue; const [a, b] = side(o), k = o.stp === q ? o.stf : undefined; o.stp = q; o.stf = a; if (k !== undefined && k * a <= 0 && Math.abs(a) < 3 && Math.abs(b) < q.hw + .8 && q.n < 2 && R() < .6) { q.n++; o.hitT = 0; o.out = 2; o.sp = (R() < .5 ? -1 : 1) * (4 + R() * 3); o.vx *= .6; o.vz *= .6; this.damage(o, 1); this.emit('spiked', o); if (!p.down && this.t - (this.ownT || -9) > 3) { this.ownT = this.t; this.chain(2); this.add(160, 'Their own spikes', 2); this.say('That was OUR strip!', 2); } } }
    }
  }
  /** Police radio. Ordinary lines wait their turn; urgent ones cut in. */
  say(s, now) { if (this.bot || !this.alive || this.sayT - (now ? now > 1 ? 9 : 5 : 0) > this.t) return; this.sayT = this.t + 8.5; this.emit('radio', s); }
  way() { const a = this.p.va - GRID, c = Math.cos(a); return c > .7 ? 'uptown' : c < -.7 ? 'downtown' : Math.sin(a) > 0 ? 'eastbound' : 'westbound'; }
  /** Teamwork: one car goes for your back wheel, or several pen you in. c.mv: 1 lining up, 2 about to swing, 3 swinging; 5 ahead, 6 beside. */
  tactics(dt) {
    const p = this.p, H = this.heat; this.pitT -= dt; this.boxT -= dt;
    if (this.boxOn > 0) {
      this.boxOn -= dt; const B = this.cops.filter(c => c.mv >= 5 && c.state === 'chase'), front = B.some(c => c.mv === 5 && c.pd < 15 && c.fc > 1), side = B.filter(c => c.pd < 9).length; if (front && side > 1 && !p.down) this.boxed += dt;
      const over = this.boxOn <= 0 || p.down || B.length < 2; if (over || this.boxed > .45 && B.every(c => c.pd > 13 || c.fc < -5)) { if (this.boxed > .45 && !p.down && B.every(c => c.pd > 9 || c.fc < -3)) { this.chain(3); this.add(250, 'Broke the box', 2); p.boost = Math.min(1, p.boost + .3); this.say('They got through. They got through!', 2); } for (const c of B) c.mv = 0; this.boxOn = 0; this.boxT = 21 - H * 2; }
      return;
    }
    if (p.down || this.time < 20 || !this.seen || p.v < 12 || this.red > 0 || this.bust > 0) return;
    const near = this.cops.filter(c => c.state === 'chase' && c.see && !c.mv && !c.out && c.pd < 45).sort((a, b) => a.pd - b.pd);
    if (H >= 3 && this.boxT < 0 && near.length > 2) { this.boxOn = 8; this.boxed = 0; near.slice(0, 3).forEach((c, i) => { c.mv = i === 0 ? 5 : 6; c.ms = i === 1 ? 1 : -1; }); this.say('Box them in. Get in front.', 2); this.emit('box'); this.pitT = Math.max(this.pitT, 5); return; }
    if (H >= 2 && this.pitT < 0) { const c = near.find(c => c.type !== 'moto' && c.pd < 26); if (c) { const l = -(c.x - p.x) * Math.sin(p.va) + (c.z - p.z) * Math.cos(p.va); c.mv = 1; c.mt = 7; c.ms = l >= 0 ? 1 : -1; this.pitT = 15 - H * 1.4; this.say(R() < .5 ? 'Going for the back wheel.' : 'PIT is authorized. Take it.', 2); } }
  }
  /** The car caught your back wheel: the bike snakes, and it is on you to hold it. */
  pitHit(c) { const p = this.p; c.mv = 0; c.out = .5; p.wob = .95; p.ws = -c.ms; p.v *= .74; p.skid = 0; p.kick = 0; this.combo = Math.floor(this.combo / 2); this.emit('pit', c); this.say('Contact!', 2); }
  straight(e, dir) { const n = dir > 0 ? e.b : e.a, d = at(e, dir > 0 ? e.len : 0), hx = d.tx * dir, hz = d.tz * dir; let b = null, bs = .6; for (const i of M.adj[n]) { const o = M.edges[i]; if (o === e) continue; const k = o.a === n ? 1 : -1, q = at(o, k > 0 ? 0 : o.len), s = (q.tx * hx + q.tz * hz) * k; if (s > bs) { bs = s; b = { e: o, dir: k }; } } return b; }
  updCops(dt) {
    const p = this.p, H = this.heat; let any = false, close = 0;
    const want = this.calm > 0 || this.bot ? 0 : this.race ? 2 : [0, 2, 3, 5, 6, 8][H], chasing = this.cops.filter(c => c.state === 'chase').length;
    this.spawnT -= dt; if (chasing < want && this.spawnT < 0) { this.spawnT = H > 3 ? 1 : 2.2; const r = R(); this.spawnCop(H >= 4 && r < .35 ? 'suv' : H >= 2 && r > .68 ? 'moto' : 'car'); }
    this.blockT -= dt; if (H >= 3 && this.blockT < 0 && this.seen && p.v > 12) { this.blockT = 15 - H; this.roadblock(); }
    this.stripT -= dt; if (H >= 3 && !this.bot && this.stripT < 0 && this.seen && p.v > 12 && !p.down && !(p.flat > 0)) this.stripT = this.spikes() ? 25 - H * 2 : 1.5; this.updSpikes(dt);
    this.fieldT -= dt; if (this.fieldT < 0 && p.road) { this.fieldT = .35; const r = this.seen ? p.road : nearest(this.lastSeen.x, this.lastSeen.z) || p.road; this.pN = r; this.pf = field([[r.e.a, r.s], [r.e.b, r.e.len - r.s]], 700, this.pf); }
    this.tactics(dt); const pc = Math.cos(p.va), ps = Math.sin(p.va);
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i], dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); c.pd = d; c.age += dt; c.nearT = Math.max(0, c.nearT - dt);
      if (d > 300 || c.state === 'wreck' && c.wt > 5 && d > 50 || c.state === 'leave' && (d > 130 || c.age > 12)) { this.cops.splice(i, 1); continue; }
      if (c.state === 'wreck') { c.wt += dt; this.slide(c, dt); if (R() < dt * 14 && d < 90) this.emit('smoke', c); continue; }
      c.seeT -= dt; if (c.seeT < 0) { c.seeT = .22; c.see = d < 105 && sees(c.x, c.z, p.x, p.z); }
      if (c.see && c.state !== 'leave') any = true;
      if (c.state === 'block') { if (d < 5.5 && p.v < 5) close++; if (c.passed) { if (d > 22) c.state = 'chase'; } else if (d < 9) c.passed = true; if (c.passed && !c.scored && d > 8 && !p.down) { c.scored = true; if (!this.blockS || this.t - this.blockS > 3) { this.blockS = this.t; this.chain(2); this.add(150, 'Roadblock threaded', 1); } } }
      else {
        let tx = p.x, tz = p.z, sp;
        if (c.state === 'leave') { tx = c.x - dx; tz = c.z - dz; }
        else if (c.see && d < 60 || !this.pf) { const L = cl(d / 30, .1, .7); tx = p.x + Math.cos(p.va) * p.v * L - Math.sin(p.va) * c.bias * cl(d / 15, 0, 1); tz = p.z + Math.sin(p.va) * p.v * L + Math.cos(p.va) * c.bias * cl(d / 15, 0, 1); }
        else { const n = nearest(c.x, c.z); if (n) {
          let to; if (this.pN && n.e === this.pN.e) { const q = at(n.e, this.pN.s); tx = q.x; tz = q.z; } else {
            to = this.pf[n.e.a] + n.s < this.pf[n.e.b] + n.e.len - n.s ? n.e.a : n.e.b; const rem = to === n.e.a ? n.s : n.e.len - n.s;
            if (rem < 13) { let bd = this.pf[to], b = null; for (const i of M.adj[to]) { const e = M.edges[i], m = e.a === to ? e.b : e.a; if (this.pf[m] < bd) { bd = this.pf[m]; b = e; } } if (!b && this.pN && (this.pN.e.a === to || this.pN.e.b === to)) b = this.pN.e; if (b) { const q = at(b, b.a === to ? Math.min(16, b.len) : Math.max(0, b.len - 16)); tx = q.x; tz = q.z; } else { tx = M.nx[to]; tz = M.nz[to]; } }
            else { const q = at(n.e, to === n.e.a ? n.s - 14 : n.s + 14); tx = q.x; tz = q.z; } } } }
        c.fc = -dx * pc - dz * ps; const lc = dx * ps - dz * pc; let form = 0; // where the car is in the rider's frame: ahead, and to the right
        if (c.out > 0) c.out -= dt;
        if (c.mv && (c.state !== 'chase' || p.down || d > 60 || p.v < 7 || this.red > 0)) { if (c.mv < 3) this.pitT = Math.min(this.pitT, 3); c.mv = 0; }
        if (c.mv) {
          let ox = -2, oy = c.ms * 2.8, push = 7; c.mt -= dt;
          if (c.mv === 1) { if (Math.abs(c.fc + 2) < 2.8 && Math.abs(lc - oy) < 1.7) { c.mv = 2; c.mt = .6; this.emit('pitwarn', c); } else if (c.mt < 0) { c.mv = 0; this.pitT = Math.min(this.pitT, 3); } }
          else if (c.mv === 2) { ox = -1.8; if (c.mt < 0) { c.mv = 3; c.mt = .75; } }
          else if (c.mv === 3) { ox = -1; oy = -c.ms * 1.6; push = 5; if (c.mt < 0) { c.mv = 0; c.out = 1.3; c.sp = c.ms * -(3 + R() * 2); if (!p.down && d < 25) { this.chain(2); this.add(180, 'Dodged the PIT', 2); p.boost = Math.min(1, p.boost + .2); this.say('Missed! I’m spinning out!', 2); } } }
          else if (c.mv === 5) { ox = 9.5 - Math.min(3.5, (this.boxed || 0) * 1.5); oy = 0; if (c.fc < 4) oy = (lc >= 0 ? 1 : -1) * 3; if (this.boxed > .5) push = 3; }
          else { ox = .5; oy = c.ms * 3.1; }
          form = 1; const fx = c.fc + 9; tx = p.x + pc * fx - ps * oy; tz = p.z + ps * fx + pc * oy; c.want = p.v + cl((ox - c.fc) * 1.2, -8, push) - (c.mv === 5 && c.fc > 6 ? Math.min(7, this.boxed * 4) : 0);
        }
        // swerve around whatever is parked in front
        let av = 0; const ch = Math.cos(c.h), sh = Math.sin(c.h);
        for (const list of [this.traffic, this.cops, this.parked]) for (const o of list) { if (o === c) continue; const ox = o.x - c.x, oz = o.z - c.z; if (Math.abs(ox) > 14 || Math.abs(oz) > 14) continue; const f = ox * ch + oz * sh, s = -ox * sh + oz * ch; if (f > 0 && f < 13 && Math.abs(s) < 2.5) av -= (s >= 0 ? 1 : -1) * (1 - f / 14) * (c.type === 'suv' ? .25 : .7); }
        const err = wrap(Math.atan2(tz - c.z, tx - c.x) - c.h + cl(av, -.8, .8)), top = { car: 23, suv: 24, moto: 25.5 }[c.type] + H * .7;
        sp = top + (d > 60 ? 5 : 0); if (c.see && d >= 13) sp = Math.max(sp, p.v + .8 + H * .8); if (d < 13) sp = Math.min(sp, p.v < 7 ? Math.max(1.5, (d - 3) * 1.6) : p.v + 3.4); sp *= cl(1.25 - Math.abs(err) * .85, .28, 1); if (c.age < 1.5 && this.time < 4) sp = 13;
        if (form) sp = Math.min(c.want, top + 9) * cl(1.25 - Math.abs(err) * .6, .4, 1);
        if (c.out > 0) { sp = Math.min(sp, 6); c.h += (c.sp || 0) * Math.min(1, c.out) * dt; }
        if (c.rev > 0) { c.rev -= dt; sp = -8; }
        const rate = (c.type === 'moto' ? 3.6 : 2.7) * cl(Math.abs(c.v) / 8, .25, 1); c.h += cl(err * 4, -rate, rate) * dt * (c.rev > 0 ? -1 : 1);
        c.v += cl(sp - c.v, -20 * dt, 11 * dt);
        { const v1 = c.v; c.sigs = sp < c.v - 3 ? 1 : 0; c.pit = (c.pit || 0) + (cl((sp - v1) * .009, -.07, .05) - (c.pit || 0)) * Math.min(1, dt * 6); c.rol = (c.rol || 0) + (cl(-err * Math.abs(c.v) * .012, -.13, .13) * (c.type === 'moto' ? -4 : 1) - (c.rol || 0)) * Math.min(1, dt * 7); }
        const g = 1 - Math.exp(-dt * (c.type === 'moto' ? 6 : 3.7) * (1 - .32 * this.wet)); c.vx += (Math.cos(c.h) * c.v - c.vx) * g; c.vz += (Math.sin(c.h) * c.v - c.vz) * g; c.x += c.vx * dt; c.z += c.vz * dt;
        if (Math.hypot(c.vx, c.vz) < 2 && d > 8 && c.age > 1.5) { c.stuck += dt; if (c.stuck > .9) { c.stuck = 0; c.rev = .8; c.stucks = (c.stucks || 0) + 1; if (c.stucks > 4 && d > 45) { this.cops.splice(i, 1); continue; } } } else c.stuck = 0;
        const w = collide(c.x, c.z, 1.05); if (w.hit) { const im = -(c.vx * w.nx + c.vz * w.nz); c.x = w.x; c.z = w.z; if (im > 0) { c.vx += w.nx * im * 1.2; c.vz += w.nz * im * 1.2; c.v *= .75; if (im > 16) this.damage(c, 1); } }
        if (this.cops[i] !== c) continue;
        for (const o of this.traffic) if (Math.abs(o.x - c.x) < 9 && Math.abs(o.z - c.z) < 9) this.carHit(c, o);
        for (const o of this.parked) if (Math.abs(o.x - c.x) < 4 && Math.abs(o.z - c.z) < 4) { const g = boxGap(o, c.x, c.z, 1.05); if (g.d < 0) { const im = -(c.vx * g.nx + c.vz * g.nz); c.x -= g.nx * g.d; c.z -= g.nz * g.d; if (im > 0) { c.vx += g.nx * im; c.vz += g.nz * im; if (im > 14) this.damage(c, 1); } } }
        for (const o of this.cops) if (o !== c && Math.abs(o.x - c.x) < 5 && Math.abs(o.z - c.z) < 5) { const g = boxGap(o, c.x, c.z, 1.1); if (g.d < 0) { const im = Math.hypot(c.vx - o.vx, c.vz - o.vz); c.x -= g.nx * g.d * .6; c.z -= g.nz * g.d * .6; if (o.state !== 'block') { o.x += g.nx * g.d * .4; o.z += g.nz * g.d * .4; } if (im > 13) { this.damage(c, 1); this.damage(o, 1); } } }
        if (d < (p.down ? 9 : 5.6) && c.state === 'chase') close++;
      }
    }
    // helicopter: its light keeps you visible
    if (H >= 4 && !this.calm && !this.bot) { const h = this.heli ||= { x: p.x - 120, z: p.z - 90, a: 0 }, k = 1 - Math.exp(-dt * 1.15); h.a += dt; h.x += (p.x + Math.cos(p.va) * p.v * .75 + Math.sin(h.a * .9) * 9 - h.x) * k; h.z += (p.z + Math.sin(p.va) * p.v * .75 + Math.cos(h.a * .7) * 9 - h.z) * k; h.on = Math.hypot(h.x - p.x, h.z - p.z) < 9; if (h.on) any = true; } else this.heli = null;
    if (!this.calm) { if (!any && this.evade > 2.4 && !this.lostS) { this.lostS = 1; this.say(`No visual. Last seen on ${nearest(this.lastSeen.x, this.lastSeen.z)?.e.name || 'the last block'}.`, 1); } else if (any && this.lostS && !this.evade) { this.lostS = 0; this.say('Visual! I have a visual.', 1); } if (!!this.heli !== !!this.heliS) { this.heliS = !!this.heli; if (this.heli) this.say('Air unit overhead. Light’s on them.', 1); } }
    this.seen = any; if (any) this.lastSeen = { x: p.x, z: p.z };
    if (this.bot) return;
    // losing them
    if (this.calm > 0) { this.calm -= dt; if (this.calm <= 0) { this.calm = 0; this.heat = this.race ? 2 : Math.max(1, this.wave - 1); this.emit('spotted'); this.say(`Got them! ${p.road?.e.name || 'Off the street'}, ${this.way()}.`, 1); this.spawnCop('car'); this.spawnCop('car'); } }
    else if (!any && this.time > 6) { this.evade += dt; if (this.evade > 6 - (this.up.ghost || 0)) { this.evade = 0; this.escapes++; this.chain(3); this.add(200 * this.heat, 'Lost ’em', 2); this.emit('escaped'); this.say('We lost them. All units, spread out.', 1); this.lostS = 0; this.calm = 11; this.heat = 0; for (const c of this.cops) if (c.state !== 'wreck') { c.state = 'leave'; c.age = 0; } } }
    else this.evade = Math.max(0, this.evade - dt * 3);
    // getting caught
    if (close && (p.v < 6.5 || p.down)) this.bust += dt * (p.down ? .75 + close * .3 : .4 + close * .25) * (this.time < 15 ? .35 : .5 + this.heat * .12); else { this.bust = Math.max(0, this.bust - dt * .9); if (this.bustHi && !this.bust) { this.bustHi = 0; this.chain(2); this.add(150, 'Slipped the cuffs', 1); } } if (this.bust > .45) this.bustHi = 1; if (p.down) this.bustHi = 0;
    if (this.bust > 1) { this.alive = false; this.emit('busted'); }
  }
  carHit(c, o) {
    const g = boxGap(o, c.x + Math.cos(c.h) * c.L * .55, c.z + Math.sin(c.h) * c.L * .55, 1); let d = g.d, nx = g.nx, nz = g.nz; if (d >= 0) { const k = boxGap(o, c.x - Math.cos(c.h) * c.L * .5, c.z - Math.sin(c.h) * c.L * .5, 1); if (k.d >= 0) return; d = k.d; nx = k.nx; nz = k.nz; }
    const im = -((c.vx - o.vx) * nx + (c.vz - o.vz) * nz); c.x -= nx * d; c.z -= nz * d; if (im < 2) return;
    const heavy = o.kind > 2; c.vx += nx * im * (heavy ? 1.1 : .7); c.vz += nz * im * (heavy ? 1.1 : .7); c.v *= heavy ? .4 : .7;
    if (im > 6 && !heavy) this.knock(o, o.vx - nx * im * .7, o.vz - nz * im * .7, c.x, c.z); if (im > (c.type === 'suv' ? 16 : 11)) this.damage(c, heavy ? 2 : 1);
  }
  damage(c, n) {
    if (c.state === 'wreck' || c.hitT > this.t) return; c.hitT = this.t + .5; c.hp -= n; c.dF = Math.min(3, (c.dF || 0) + n); this.emit('smash', c); if (c.hp > 0) return;
    c.state = 'wreck'; c.wt = 0; c.spin = (R() - .5) * 7; c.vy = Math.min(5, Math.hypot(c.vx, c.vz) * .16); c.rv = (R() - .5) * 7; if (c.pd < 75) { this.takedowns++; this.chain(3); this.add(300, 'Cop wrecked', 2); this.emit('wreck', c); if (R() < .55) this.booms.push({ t: .25 + R() * .5, c }); this.say(['Unit down! Unit down!', 'I’m out. Keep after them.', 'There goes another car.'][Math.floor(R() * 3)], 1); }
  }
  // ---- rider
  crash(nx, nz, sp, why) {
    const p = this.p; if (p.inv > 0 || p.down) return; if (this.red > 0) { p.v *= .8; return; } if (this.up.helmet >= 1) { this.up.helmet--; p.tk = -1; p.tl = []; p.inv = 1.6; p.v = Math.max(8, p.v * .6); this.emit('helmet'); this.harm(25); return; } { const vx = Math.cos(p.va) * p.v, vz = Math.sin(p.va) * p.v, vn = vx * nx + vz * nz, wall = why === 'a wall', k = wall ? -1.25 : -.35; // over the hood of a car, off the face of a wall
      p.kx = (vx + nx * vn * k) * .7; p.kz = (vz + nz * vn * k) * .7; p.vy = wall ? 2.8 : 4 + Math.min(4.5, sp * .16); p.y = .05; p.ta = 0; p.tw = 5 + sp * .22; p.bx = p.x; p.bz = p.z; p.bvx = (vx - nx * vn * 1.5) * .4; p.bvz = (vz - nz * vn * 1.5) * .4; p.bh = p.h; p.bs = (R() < .5 ? -1 : 1) * (4 + sp * .25); p.body = 0; }
    p.down = 1.45; p.tumble = 0; p.tk = -1; p.tl = []; p.skid = 0; p.v = 0; this.cause = why;
    const lost = Math.round(this.pot * .3); this.pot -= lost; this.combo = 0; this.mult = 1; this.comboT = 0; this.emit('crash', { lost }); this.harm(45); this.say('Rider is down. Move in!', 2);
  }
  /** In the air: skid whips the bike round, skid with steering spins the bars, skid with boost lays you out flat. Let go in time to land it. */
  tricks_(dt, inp) {
    const p = this.p; if (inp.boost) p.lb = this.t; if (p.air < .12) return;
    if (p.tk < 0) { if (!inp.skid) return; const k = this.t - p.lb < .3 ? 2 : Math.abs(inp.steer) > .35 ? 1 : 0, left = (p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 32 * p.y))) / 16; if (left < TRICK[k].t * .35) return; p.tk = k; p.tu = 0; }
    p.tu += dt / TRICK[p.tk].t; if (p.tu >= 1) { p.tl.push(p.tk); p.tk = -1; p.tu = 0; this.emit('trick', p.tl.length); }
  }
  landTricks() {
    const p = this.p; if (p.tk >= 0 && p.tu > .78) p.tl.push(p.tk); const bad = p.tk >= 0 && p.tu > .25 && p.tu <= .78, L = p.tl, n = L.length; p.tk = -1; p.tu = 0; p.tl = [];
    if (bad) { p.v *= .84; p.sk = .36; p.sd = R() < .5 ? -1 : 1; this.emit('sketchy'); this.harm(12); if (!n) return; }
    if (!n) return; const kinds = [...new Set(L)], c = L.reduce((q, k, i) => q + TRICK[k].v * (L.indexOf(k) === i ? 1 : .7), 0) * (1 + .5 * (kinds.length - 1)) * (bad ? .4 : 1) * (p.hp ? .3 : 1); this.tricks += n; if (this.job.k === 3) { this.job.tr += n; } this.chain(bad || p.hp ? 1 : 1 + n); // a hop on the flat pays less than a real jump
    this.add(c, (bad ? 'Sketchy ' : '') + (kinds.length > 1 ? kinds.map(k => TRICK[k].n).join(' + ') : TRICK[L[0]].n + (n > 1 ? ` ×${n}` : '')), n > 2 || kinds.length > 1 ? 2 : 1); if (!bad) { p.burst = Math.max(p.burst, .3 + .12 * n); p.boost = Math.min(1, p.boost + .06 * n); }
  }
  /** Coming down on a roof kicks you straight back up. */
  bounce(c, roof) {
    const p = this.p; c.bnT = this.t + .45; p.dv += 2.5; p.bn = (p.bn || 0) + 1; p.hp = 0; p.vy = 7.4 + Math.min(2.4, p.bn * .5); p.y = roof + .02; p.v = Math.min(34, p.v * 1.04); p.boost = Math.min(1, p.boost + .1); this.chain(2);
    this.add(90 * p.bn, p.bn > 1 ? `Roof bounce ×${p.bn}` : 'Off the roof', p.bn > 2 ? 2 : 1); if (!c.parked) { c.pit = -.14; c.v *= .6; } if (this.red > 0 && !c.parked) { const a = p.va, k = 9; if (c.cop) { c.hitT = 0; c.hp = 0; this.damage(c, 1); } else if (!c.loose) { this.knock(c, c.vx + Math.cos(a) * k, c.vz + Math.sin(a) * k, p.x, p.z); this.add(40, 'Smash'); } } else if (c.cop) this.damage(c, 1); else if (!c.parked && !c.loose && R() < .5) this.panic(c); this.emit('bounce', c);
  }
  /** A driver you scared loses it. */
  panic(c) { if (c.loose || c.cop || c.parked || c.v < 3) return; const k = R() < .5 ? 1 : -1, s = Math.sin(c.h), o = Math.cos(c.h); c.by = this.t; this.knock(c, c.vx - s * k * 5.5, c.vz + o * k * 5.5, c.x + o * c.L * .8 + s * k, c.z + s * c.L * .8 - o * k); c.vy = 0; if (c.pd < 60) this.emit('screech', c); }
  /** Something goes up. Cars are thrown, police are hurt, and you ride the shove. */
  blast(x, z, src) {
    const p = this.p, d = Math.hypot(p.x - x, p.z - z); this.emit('boom', { x, z, pd: d }); if (src) src.fire = 7;
    for (const c of this.traffic) { const dx = c.x - x, dz = c.z - z, r = Math.hypot(dx, dz) || 1; if (r < 9 && c !== src) { const k = 13 * (1.1 - r / 9); this.knock(c, c.vx + dx / r * k, c.vz + dz / r * k, x, z); c.by = this.t; } }
    for (const c of this.cops) { const dx = c.x - x, dz = c.z - z, r = Math.hypot(dx, dz) || 1; if (r < 9 && c !== src && c.state !== 'wreck') { c.vx += dx / r * 12; c.vz += dz / r * 12; this.damage(c, 1); } }
    if (d < 14 && !p.down) { p.burst = Math.max(p.burst, .7); this.chain(1); if (p.y <= 0 && d < 8) { p.vy = 5; p.y = .05; p.air = 0; } }
  }
  updProps(dt) {
    const p = this.p; this.propT -= dt; if (this.propT < 0) { this.propT = .2; this.pn = this.propsN.filter(q => !q.hit && Math.abs(q.x - p.x) < 45 && Math.abs(q.z - p.z) < 45); }
    const near = (x, z, vx, vz, r, me) => { for (const q of this.pn) { if (q.hit) continue; const dx = q.x - x, dz = q.z - z; if (Math.abs(dx) > r || Math.abs(dz) > r || dx * dx + dz * dz > r * r) continue; q.hit = 1; this.hits.push(q); const v = Math.hypot(vx, vz); this.fly.push({ k: q.k, x: q.x, y: .4, z: q.z, h: q.h, a: 0, vx: vx * (.6 + R() * .5) + (R() - .5) * 5, vy: 3 + R() * 3 + v * .1, vz: vz * (.6 + R() * .5) + (R() - .5) * 5, w: 5 + R() * 9, l: 2.6 }); if (this.fly.length > 50) this.fly.shift(); if (me) { this.smashN = this.t - this.smashT < 1.5 ? this.smashN + 1 : 1; this.smashT = this.t; this.comboT = Math.max(this.comboT, this.combo ? 2.4 : 0); this.heatUp(.012); if (this.smashN % 5 === 0) { this.chain(1); this.add(20 * this.smashN, `Smashed ${this.smashN}`, 1); } else this.add(8); p.boost = Math.min(1, p.boost + .02); } this.emit('prop', { x: q.x, z: q.z, k: q.k, me, pd: Math.hypot(q.x - p.x, q.z - p.z) }); } };
    if (!p.down && p.y < 1) near(p.x, p.z, Math.cos(p.va) * p.v, Math.sin(p.va) * p.v, 1.25, 1); for (const c of this.cops) if (c.pd < 45 && Math.abs(c.vx) + Math.abs(c.vz) > 4) near(c.x + Math.cos(c.h), c.z + Math.sin(c.h), c.vx, c.vz, 1.9); for (const c of this.traffic) if (c.loose && c.pd < 45 && Math.abs(c.vx) + Math.abs(c.vz) > 3) near(c.x, c.z, c.vx, c.vz, 2.1);
    for (let i = this.fly.length - 1; i >= 0; i--) { const f = this.fly[i]; f.l -= dt; if (f.l < 0) { this.fly.splice(i, 1); continue; } f.vy -= 18 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.a += f.w * dt; if (f.y < .25) { f.y = .25; f.vy *= -.42; f.vx *= .72; f.vz *= .72; f.w *= .6; } }
    for (let i = this.booms.length - 1; i >= 0; i--) { const b = this.booms[i]; b.t -= dt; if (b.t < 0) { this.booms.splice(i, 1); this.blast(b.c.x, b.c.z, b.c); } }
  }
  /** Knocks to a fragile package. */
  harm(x) { const j = this.job; if (!j || j.k !== 1 || !j.hp) return; j.hp = Math.max(0, Math.round(j.hp - x)); this.emit('harm', j.hp); }
  jobDone(gr) { const j = this.job; return j.k === 1 ? j.hp > 0 : j.k === 2 ? gr > 0 : j.k === 3 ? j.tr >= 3 : true; }
  shock() { if (!this.up.shock) return; const p = this.p, r = 9 + this.up.shock * 4; this.emit('shock', r); for (const c of this.cops) { const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < r && c.state === 'chase') { c.vx += dx / d * 24; c.vz += dz / d * 24; c.v *= .2; c.h += (R() - .5) * 2; } } }
  updRider(dt, inp) {
    if (this.red > 0) { this.red -= dt; if (this.red <= 0) { this.red = 0; this.p.inv = 1; this.emit('redend'); } }
    const p = this.p; p.inv = Math.max(0, p.inv - dt);
    if (p.down) { p.down -= dt; p.tumble += dt; const w = collide(p.x + p.kx * dt, p.z + p.kz * dt, .6); p.x = w.x; p.z = w.z; if (w.hit) { const im = -(p.kx * w.nx + p.kz * w.nz); if (im > 0) { p.kx += w.nx * im * 1.3; p.kz += w.nz * im * 1.3; } }
      if (p.y > 0 || p.vy > 0) { p.vy -= 15 * dt; p.y = Math.max(0, p.y + p.vy * dt); p.ta += p.tw * dt; if (p.y <= 0) { this.emit('thud', { x: p.x, z: p.z, pd: 0 }); p.vy = p.vy < -3 ? -p.vy * .32 : 0; p.kx *= .72; p.kz *= .72; p.tw *= .55; } }
      else { const s = Math.hypot(p.kx, p.kz), f = s > 0 ? Math.max(0, s - 9 * dt) / s : 0; p.kx *= f; p.kz *= f; const lie = Math.round((p.ta - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; p.ta += (lie - p.ta) * Math.min(1, dt * 9); }
      { const b = collide(p.bx + p.bvx * dt, p.bz + p.bvz * dt, .5), s = Math.hypot(p.bvx, p.bvz), f = s > 0 ? Math.max(0, s - 7 * dt) / s : 0; p.bx = b.x; p.bz = b.z; p.bvx *= f; p.bvz *= f; p.bh += p.bs * dt; p.bs *= Math.exp(-2.4 * dt); } if (p.down <= 0) { p.down = 0; p.y = 0; p.vy = 0; p.inv = 1.8; p.v = 9; if (p.road && !p.hall && p.road.d > p.road.e.w / 2 + 9 && inPocket(p.x, p.z)) { this.free(); p.inv = 1.8; return; } const r = p.road; if (r) { const f = Math.cos(p.h) * r.tx + Math.sin(p.h) * r.tz > 0 ? 1 : -1; p.h = Math.atan2(r.tz * f, r.tx * f); } p.va = p.h; } return; }
    p.steer += (inp.steer - p.steer) * Math.min(1, dt * 20);
    const skid = inp.skid && p.y <= 0 && p.v > 5; if (skid) { p.skid += dt; } else if (p.skid) { p.va += wrap(p.h - p.va) * .75; if (p.skid < .17 && !inp.skid && p.y <= 0 && p.v > 6) { p.vy = 5.6; p.hp = 1; p.y = .05; p.air = 0; p.cleared = 0; p.bn = 0; p.kick = 0; this.emit('hop'); } if (p.kick > .28) { const k = Math.min(1.1, p.kick) * (1 + (this.up.kick || 0)); this.shock(); p.burst = Math.max(p.burst, k); this.emit('kick', k); this.chain(1); this.add(20 + 40 * k, k > .8 ? 'Clean skid' : null); } p.skid = 0; p.kick = 0; }
    const v0 = p.v, flow = Math.min(1, (this.mult - 1) / 9), boosting = inp.boost && p.boost > .01 && !skid; if (boosting) p.boost = Math.max(0, p.boost - dt * .36 * (1 - (this.up.tank || 0))); p.boosting = boosting;
    p.burst = Math.max(0, p.burst - dt);
    let top = 21 + flow * 5 + (this.perk.speed || 0) + (boosting ? 10.5 : 0) + (p.burst > 0 ? 8 : 0) + (this.up.speed || 0) + (this.red > 0 ? 6 : 0); this.peak = Math.max(this.peak, p.v); if (p.draft) top += 1.5; if (p.flat > 0) top -= 5;
    const offs = p.road && p.road.d > p.road.e.w / 2; if (offs !== p.offs && p.y <= 0 && p.v > 8) { p.v *= .97; p.dv += 1.6; this.emit('kerb'); } p.offs = offs; const off = p.road && p.road.d < p.road.e.w / 2 + .5 ? 0 : 1; if (off && !boosting && !p.hall) top -= .7;
    if (skid) p.v += (Math.max(9, p.v * .5) - p.v) * dt * 1.1; else p.v += cl(top - p.v, -9 * dt, (p.burst > 0 || boosting ? 34 : 13) * dt);
    { // weight goes back when you push and forward when you brake; hard enough and the front wheel lifts
      const a = dt ? (p.v - v0) / dt : 0; p.wt += (cl(a / 24, -1, 1) - p.wt) * Math.min(1, dt * 9); const w = p.y > 0 || skid ? 0 : cl((p.wt - .3) * .75, 0, .42); p.wh += (w - p.wh) * Math.min(1, dt * (w > p.wh ? 13 : 6));
      p.dv += (-150 * p.dip - 17 * p.dv) * dt; p.dip = cl(p.dip + p.dv * dt, -.2, .5); }
    if (p.y <= 0 && p.road && !p.hall) { // steel and paint: a clank when dry, a slip when wet
      const u = under(p.road, p.x, p.z); if (u !== p.on) { p.on = u; if (u > 1 && p.v > 6) { p.dv += u > 2 ? 1.5 : .7; this.emit('steel', u); } }
      if (u && this.wet > .45 && !(p.sk > 0) && p.v > 13 && Math.abs(p.steer) > .55 && !skid && !(this.skT > this.t)) { this.skT = this.t + 3; p.sk = .34; p.sd = Math.sign(p.steer) || 1; this.emit('slick', u); } }
    if (p.sk > 0) { p.sk -= dt; p.h += p.sd * .55 * dt; if (p.sk <= 0) { p.sk = 0; this.chain(1); this.add(30, 'Caught it'); } }
    const turn = (skid ? 3.35 : 2.35) * (1 - .06 * this.wet) * (1 - p.v * .008) * (p.y > 0 ? .5 : 1) * (this.perk.turn || 1) * (1 + (this.up.turn || 0)); p.h += p.steer * turn * dt;
    const O = p.y <= 0 && passAt(p.x, p.z, 17, 2.6), ma = O && Math.atan2(O.P.dz, O.P.dx); let guided = false;
    if (O && !skid) { const s = Math.cos(p.h - ma) > 0 ? 1 : -1, ax = s > 0 ? ma : wrap(ma + Math.PI), e = wrap(ax - p.h), ahead = s > 0 ? O.f < O.P.len - 1 : O.f > 1; if (ahead && Math.abs(e) < (Math.abs(inp.steer) < .05 ? .8 : 1.15) && (Math.abs(inp.steer) < .05 || e * inp.steer > 0 && Math.abs(e) > .12)) { const lat = (1.45 * s - O.l) * s; p.h += wrap(ax + cl(lat * .13, -.35, .35) - p.h) * Math.min(1, dt * 5.5); guided = true; } }
    if (!guided && !skid && p.y <= 0 && Math.abs(inp.steer) < .6) for (const r of this.ramps) { // a ramp ahead draws you onto it
      const dx = r.x - p.x, dz = r.z - p.z; if (Math.abs(dx) > 34 || Math.abs(dz) > 34 || Math.cos(p.h - r.h) < .8) continue; const c = Math.cos(r.h), s = Math.sin(r.h), f = dx * c + dz * s, l = -dx * s + dz * c;
      if (f > 3 && f < 34 && Math.abs(l) < 3.6 && l * inp.steer >= 0) { p.h += wrap(r.h + Math.atan2(l, Math.max(6, f * .6)) - p.h) * Math.min(1, dt * 4.5); guided = true; break; }
    }
    if (!guided && !p.hall && Math.abs(inp.steer) < .05 && p.road && p.road.d < p.road.e.w / 2 + 4) { const r = p.road, a = Math.atan2(r.tz, r.tx); let e = wrap(a - p.h); if (Math.abs(e) > Math.PI / 2) e = wrap(e + Math.PI); if (Math.abs(e) < .55) p.h += e * Math.min(1, dt * 3.4); }
    p.slip = wrap(p.h - p.va); p.va += p.slip * (1 - Math.exp(-dt * (p.y > 0 ? 2.5 : skid ? 7 - 1.5 * this.wet : p.sk > 0 ? 3 : p.wob > 0 ? 2.6 : 17 - 6 * this.wet))); if (!(p.wob > 0) && p.y <= 0) { const mx = p.sk > 0 ? .2 : .33 + .1 * this.wet; p.slip = wrap(p.h - p.va); if (Math.abs(p.slip) > mx) p.va = p.h - Math.sign(p.slip) * mx; } // the back end steps out, but you go where you point
    if (p.wob > 0) { p.wob -= dt; p.h += Math.cos((.95 - p.wob) * 8.5) * p.ws * 5.2 * Math.max(0, p.wob) * dt; p.va += p.ws * .5 * p.wob * dt; }
    if (skid) { p.kick += dt * (1 + .25 * this.wet) * cl(Math.abs(p.steer) * 1.15 + Math.abs(p.slip) * .8, .15, 1.5); }
    { const yr = p.steer * turn, want = Math.atan(p.v * yr / (skid ? 46 : 50)); p.lean += (want - p.lean) * Math.min(1, dt * 10); if (!skid && p.y <= 0) p.v -= Math.abs(yr) * p.v * .045 * dt; } // lean balances the cornering force, and hard corners cost speed
    // air
    if (p.y > 0 || p.vy > 0) { p.vy -= 16 * dt; p.y += p.vy * dt; p.air += dt; this.tricks_(dt, inp); if (p.y <= 0) { if (p.vy < -9.5) this.harm(6); p.dv += Math.min(5.5, -p.vy * .42); p.y = 0; p.vy = 0; this.airs++; this.chain(1 + p.cleared); if (p.air > .55 || p.cleared) this.add(60 * p.air + 90 * p.cleared, p.cleared > 1 ? `Cleared ${p.cleared} cars` : p.cleared ? 'Cleared a car' : p.air > 1.1 ? 'Huge air' : 'Air', p.cleared > 1 || p.air > 1.1 ? 2 : 1); this.landTricks(); p.bn = 0; p.boost = Math.min(1, p.boost + Math.min(.25, p.air * .2)); p.cleared = 0; this.emit('land'); } }
    else for (const r of this.ramps) { const dx = p.x - r.x, dz = p.z - r.z; if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue; const lx = dx * Math.cos(r.h) + dz * Math.sin(r.h), lz = -dx * Math.sin(r.h) + dz * Math.cos(r.h); if (Math.abs(lx) < 3.2 && Math.abs(lz) < (r.big ? 2.4 : 1.9) && Math.cos(p.va - r.h) > .6 && p.v > 9) { p.hp = 0; p.vy = (r.big ? 10.2 : r.hall ? 6.4 : 8) + p.v * .1; p.y = .05; p.air = 0; p.cleared = 0; p.bn = 0; p.skid = 0; p.kick = 0; this.emit('jump', r.big ? 2 : 1); break; } }
    const n = Math.max(1, Math.ceil(p.v * dt / .35)), vx = Math.cos(p.va) * p.v, vz = Math.sin(p.va) * p.v;
    for (let k = 0; k < n; k++) {
      p.x += vx * dt / n; p.z += vz * dt / n; const w = collide(p.x, p.z, .55);
      if (w.hit) { p.x = w.x; p.z = w.z; const im = -(vx * w.nx + vz * w.nz); if (im > 15 && p.inv <= 0 && !this.red && !p.hall && !passAt(p.x, p.z, 6, 3.4)) { this.crash(w.nx, w.nz, im, 'a wall'); return; } if (im > 0) { let tx = vx + w.nx * im * 1.05, tz = vz + w.nz * im * 1.05; const a = Math.atan2(tz, tx); if (p.v > 2) { p.va = a; p.h += wrap(a - p.h) * .5; } p.v = Math.max(3.5, p.v * (1 - Math.min(.6, im / 26))); if (im > 3 && !(this.scT > this.t)) { this.scT = this.t + .3; this.emit('scrape', { x: p.x, z: p.z }); this.harm(5); } } break; }
    }
    // vehicles: contact, near misses, drafting, hops
    p.draft = 0; const vx2 = Math.cos(p.va) * p.v, vz2 = Math.sin(p.va) * p.v; let sideL = false, sideR = false;
    for (const L of [this.traffic, this.cops, this.parked]) for (const c of L) {
      const dx = c.x - p.x, dz = c.z - p.z; if (dx > 11 || dx < -11 || dz > 11 || dz < -11) continue;
      const g = boxGap(c, p.x, p.z, .42), d = g.d, nx = g.nx, nz = g.nz;
      const roof = c.kind > 2 ? 3 : c.type === 'moto' ? .9 : 1.35, low = !(c.kind > 2);
      if (d < 0 && p.y > (low ? .28 : 2.1) && p.y <= roof + .1 && c.state !== 'wreck') { if (!(c.bnT > this.t)) this.bounce(c, roof); continue; }
      if (p.y > roof) { if (d < 0 && c.hop !== this.airs) { c.hop = this.airs; p.cleared++; } continue; }
      const rx = vx2 - c.vx, rz = vz2 - c.vz, rel = Math.hypot(rx, rz);
      if (d < .5 && this.red > 0 && !c.parked && c.state !== 'wreck') { const vx3 = vx2 * 1.1 - nx * 8, vz3 = vz2 * 1.1 - nz * 8; if (c.cop) { c.vx = vx3; c.vz = vz3; c.hitT = 0; c.hp = 0; this.damage(c, 1); } else if (!c.loose) { this.knock(c, vx3, vz3, p.x, p.z); this.comboT = Math.max(this.comboT, 3); this.add(40, 'Smash'); } continue; }
      if (d < 0) {
        p.x -= nx * d; p.z -= nz * d; const im = -(rx * nx + rz * nz); if (p.inv > 0) continue;
        const why = c.cop ? 'a cop car' : c.parked ? 'a parked car' : c.kind === 1 ? 'a taxi' : c.kind === 4 ? 'a bus' : c.kind > 2 ? 'a truck' : 'traffic';
        if (c.mv === 3 && im > -3) { this.pitHit(c); c.touch = this.t; continue; }
        const end = Math.abs(nx * Math.cos(c.h) + nz * Math.sin(c.h)); if (low && c.type !== 'moto' && end > .74 && im > 6 && im < 32 && p.v > 13 && !(p.wob > 0)) { c.bnT = this.t + .5; p.hp = 0; p.vy = 7.6 + im * .06; p.y = .35; p.air = 0; p.cleared = 0; p.bn = 1; p.skid = 0; p.v *= .95; p.boost = Math.min(1, p.boost + .1); this.chain(2); this.harm(10); this.add(80, 'Over the hood', 1); if (!c.parked) c.pit = .13; this.emit('bounce', c); continue; } // up the hood and over
        if (im > (c.cop ? 14.5 : 13) + (this.perk.tough || 0)) { this.crash(nx, nz, im, why); return; }
        if (im > 0) { const tx = vx2 + nx * im * 1.1, tz = vz2 + nz * im * 1.1; p.va = Math.atan2(tz, tx); p.v = Math.max(2, Math.hypot(tx, tz) * .93); p.h += wrap(p.va - p.h) * .4; if (im > 2.5 && !(this.scT > this.t)) { this.scT = this.t + .3; this.emit('scrape', { x: p.x, z: p.z }); this.harm(5); c.nearT = 1.5; } }
        c.touch = this.t; continue;
      }
      if (c.parked || c.state === 'wreck') continue;
      const lat = (-dx * -Math.sin(p.va) + -dz * Math.cos(p.va)) < 0; if (d < 1.5) { if (lat) sideL = true; else sideR = true; }
      if (d < 1.55 && rel > 6.5) c.min = Math.min(c.min ?? 9, d); else if (c.min !== undefined && c.min < 9) {
        const m = c.min; c.min = 9; if (c.nearT > this.t || c.touch > this.t - 1) continue; c.nearT = this.t + 2.2; this.near++; if (c.kind === 1) this.taxis++; const on = Math.cos(p.va - c.h) < -.5, tight = m < .55; this.chain(on || tight ? 2 : 1); p.boost = Math.min(1, p.boost + (tight ? .13 : .08) * (this.perk.boost || 1)); this.heatUp(tight ? .05 : .028);
        const split = this.splitT > this.t; this.add((c.cop ? 50 : 25) * (tight ? 2 : 1) * (on ? 1.6 : 1) * (split ? 1.5 : 1), split ? 'Split the lane' : on && tight ? 'Salmon!' : on ? 'Oncoming' : tight ? 'Paper thin' : 'Close', tight || on ? 1 : 0); this.emit('near', { tight, x: c.x, z: c.z }); if (tight && !c.cop && R() < .24) this.panic(c); }
      if (!c.cop && c.v > 4) { const f = dx * Math.cos(p.va) + dz * Math.sin(p.va), s = Math.abs(-dx * Math.sin(p.va) + dz * Math.cos(p.va)); if (f > 0 && f - c.L < 7 && s < 1.3) p.draft = 1; }
    }
    if (sideL && sideR) this.splitT = this.t + .5; if (p.draft) p.boost = Math.min(1, p.boost + dt * .22);
  }
  updPeds(dt) {
    const p = this.p; if (this.peds.length < 80) { const es = edgesNear(p.x, p.z, 90); for (let k = 0; k < 4; k++) { const e = es[Math.floor(R() * es.length)]; if (!e || e.hwy || e.len < 25) continue; const sd = R() < .5 ? 1 : -1, off = sd * (e.w / 2 + 1.4 + R() * 1.6), s = 6 + R() * (e.len - 12), q = at(e, s, off), d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 110 || d < 45 && this.time > 1 || inBuilding(q.x, q.z)) continue; const mk = (x, z, h, o) => { const w = { e, s, off, dir: R() < .5 ? 1 : -1, v: 1 + R(), x, z, h, y: 0, vy: 0, jx: 0, jz: 0, col: Math.floor(R() * 8), ph: R() * 6, pit: 0, g: 1, down: 0, side: 1, to: null, wait: null, jay: R() < .15, umb: R() < .65, act: 0, dog: 0, ...o }; this.peds.push(w); return w; };
        if (R() < .14) { const h = R() * 6.283, c = Math.cos(h) * .52, z = Math.sin(h) * .52, a = mk(q.x - c, q.z - z, h, { act: 1, th: h + .12, tk: 0 }), b = mk(q.x + c, q.z + z, h + Math.PI, { act: 1, th: h + Math.PI - .15, tk: 3.14, mate: a }); a.mate = b; } // two people talking
        else mk(q.x, q.z, 0, R() < .13 ? { dog: 1, v: 1 + R() * .5, jay: false } : {}); } }
    if (this.peds.length < 84) for (const t of this.propsN) if (t.k === 3 && !t.hit && !t.sat) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d > 105 || d < 40 && this.time > 1) continue; t.sat = 1; const r = nearest(t.x, t.z); if (!r || R() < .2) continue; const a = at(r.e, r.s, 0), off = (t.x - a.x) * -a.tz + (t.z - a.z) * a.tx; this.satT = (this.satT || []).filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 140 || (q.sat = 0)); this.satT.push(t); // guests at the cafe
        for (const k of [1, -1]) if (R() < .8) this.peds.push({ e: r.e, s: r.s, off, dir: k, v: 1 + R(), x: t.x + Math.cos(t.h) * .97 * k, z: t.z + Math.sin(t.h) * .97 * k, h: t.h + (k > 0 ? Math.PI : 0), th: t.h + (k > 0 ? Math.PI : 0), y: 0, vy: 0, jx: 0, jz: 0, col: Math.floor(R() * 8), ph: 0, pit: 0, g: 0, down: 0, side: 1, to: null, wait: null, jay: false, umb: false, act: 2, dog: 0, tk: k > 0 ? 0 : 3.14, tab: t }); }
    // whatever is coming at them: you, the police, cars out of control
    const thr = [], X = this.xing = []; if (p.v > 5 && !p.down && p.y < 1) thr.push([p.x, p.z, Math.cos(p.va) * p.v, Math.sin(p.va) * p.v, p.v, 1]);
    for (const c of this.cops) { const v = Math.hypot(c.vx, c.vz); if (v > 5) thr.push([c.x, c.z, c.vx, c.vz, v, 0]); } for (const c of this.traffic) if (c.loose) { const v = Math.hypot(c.vx, c.vz); if (v > 4) thr.push([c.x, c.z, c.vx, c.vz, v, 0]); }
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const q = this.peds[i]; if (Math.hypot(q.x - p.x, q.z - p.z) > 130) { this.peds.splice(i, 1); continue; }
      if (q.vy || q.y > 0) { q.vy -= 14 * dt; q.y += q.vy * dt; q.x += q.jx * dt; q.z += q.jz * dt; q.pit = Math.min(1.45, q.pit + dt * 4.5); const w = collide(q.x, q.z, .4); q.x = w.x; q.z = w.z; if (q.y <= 0) { q.y = 0; q.vy = 0; q.down = .8 + R() * .7; } continue; }
      if (q.down > 0) { q.down -= dt; const f = Math.exp(-6 * dt); q.jx *= f; q.jz *= f; q.x += q.jx * dt; q.z += q.jz * dt; q.pit += ((q.down < .45 ? 0 : 1.45) - q.pit) * Math.min(1, dt * 7); if (q.down <= 0) { q.pit = 0; const a = at(q.e, q.s, q.off); q.to = { x: a.x, z: a.z, e: q.e, s: q.s, off: q.off, dir: q.dir, back: 1 }; q.wait = null; } continue; }
      let hit = null; for (const t of thr) { const dx = q.x - t[0], dz = q.z - t[1]; if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue; const f = (dx * t[2] + dz * t[3]) / t[4], l = (dz * t[2] - dx * t[3]) / t[4]; if (f > -1 && f < cl(t[4] * .5, 4, 13) && Math.abs(l) < (t[5] ? 1.7 : 2.2)) { hit = t; q.side = l >= 0 ? 1 : -1; break; } }
      if (hit) { const k = q.side / hit[4]; q.vy = 3.6; q.y = .01; q.pit = 0; q.jx = -hit[3] * k * 6; q.jz = hit[2] * k * 6; q.h = Math.atan2(q.jz, q.jx); q.g = 1.6; q.act = 0; if (hit[5]) { this.add(5, null); this.emit('ped', q); } continue; }
      if (q.act) { q.g = 0; if (q.tab?.hit || q.mate && !q.mate.act) { q.act = 0; q.to = { x: q.x + Math.cos(q.h + 1.6) * .9, z: q.z + Math.sin(q.h + 1.6) * .9, e: q.e, s: q.s, off: q.off, dir: q.dir, back: 1 }; if (!q.tab) q.to = { ...at(q.e, q.s, q.off), e: q.e, s: q.s, off: q.off, dir: q.dir, back: 1 }; } else { q.h += wrap(q.th - q.h) * Math.min(1, dt * 5); continue; } }
      let th = q.h; q.g = 1;
      if (q.wait) { // at the kerb, watching the light
        const w = q.wait; w.t += dt; q.g = 0; th = w.a; if (w.free || green(w.n, w.a, this.t) && green(w.n, w.a, this.t + 2.6) || q.jay && w.t > 2) { q.to = w; q.wait = null; } }
      else if (q.to) { const o = q.to, dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz), late = o.cross && !green(o.n, o.a, this.t), v = o.cross ? late ? 3.4 : Math.max(2.1, q.v) : o.back ? 2 : q.v; th = Math.atan2(dz, dx); q.g = v > 3 ? 1.6 : 1.1; if (o.cross) X.push(q); if (d < v * dt + .15) { q.e = o.e; q.s = o.s; q.off = o.off; q.dir = o.dir; q.to = null; } else { q.x += dx / d * v * dt; q.z += dz / d * v * dt; } }
      else {
        const e = q.e, end = q.dir > 0 ? e.len - (e.bb || 8) + 1.6 : (e.ba || 8) - 1.6; q.s += q.v * q.dir * dt; const a = at(e, q.s, q.off); q.x = a.x; q.z = a.z; th = Math.atan2(a.tz * q.dir, a.tx * q.dir);
        if ((end - q.s) * q.dir <= 0) { // reached the corner: carry on over the side street, cross this one, or turn back
          q.s = cl(end, 1, e.len - 1); const n = q.dir > 0 ? e.b : e.a, big = M.adj[n].length > 2, nx = R() < .62 && this.straight(e, q.dir); let w = null;
          if (nx && !nx.e.hwy && nx.e.len > 25) { const o = nx.e, s = nx.dir > 0 ? (o.ba || 8) - 1.6 : o.len - (o.bb || 8) + 1.6, off = Math.sign(q.off * q.dir * nx.dir) * (o.w / 2 + 1.4 + R() * 1.6), b = at(o, s, off); w = { x: b.x, z: b.z, e: o, s, off, dir: nx.dir }; }
          else if (big) { const b = at(e, q.s, -q.off); w = { x: b.x, z: b.z, e, s: q.s, off: -q.off, dir: -q.dir }; }
          if (w && Math.hypot(w.x - q.x, w.z - q.z) < 45 && !inBuilding(w.x, w.z)) { w.n = n; w.a = Math.atan2(w.z - q.z, w.x - q.x); w.t = 0; w.free = !big; w.cross = big; q.wait = w; } else q.dir *= -1;
        }
      }
      q.h += wrap(th - q.h) * Math.min(1, dt * 7);
    }
  }
  /** wd: time for the street to move on, once a frame; 0 on the finer steps the bike takes in between. */
  step(dt, inp, wd = dt) {
    if (!this.alive) return; this.t += dt; this.time += dt; const p = this.p;
    if (this.bot) inp = this.botInput(); this.updProps(dt);
    if (!this.race) { this.wxT -= dt; if (this.wxT < 0) { this.wetOn = !this.wetOn; this.wxT = this.wetOn ? 45 + R() * 40 : 60 + R() * 70; this.emit(this.wetOn ? 'rain' : 'dry'); } } // showers pass through; races stay dry so times compare
    this.rain = cl(this.rain + (this.wetOn ? dt / 6 : -dt / 6), 0, 1); this.wet = cl(this.wet + (this.rain > .3 ? dt / 9 : -dt / 28), 0, 1); if (this.rain > .7 && R() < dt / 17) this.emit('thunder', .4 + R() * 1.8);
    const ox = p.x, oz = p.z; this.updRider(dt, inp); this.dist += Math.hypot(p.x - ox, p.z - oz);
    const r = nearest(p.x, p.z); if (r) {
      if (r.e !== p.edge) { const shared = [r.e.a, r.e.b].find(n => n === p.edge.a || n === p.edge.b); if (shared !== undefined && M.adj[shared].length > 2 && !p.edge.hwy && !green(shared, p.va, this.t) && p.v > 14 && Math.abs(wrap(p.va - Math.atan2(r.tz, r.tx))) % Math.PI < .5) { this.reds++; if (this.reds % 3 === 0) this.add(40, 'Ran the red'); let k = 0; for (const c of this.traffic) if (k < 2 && !c.loose && c.v > 4.5 && c.pd < 32 && Math.abs(Math.cos(c.h - p.va)) < .6 && (Math.cos(c.h) * (p.x - c.x) + Math.sin(c.h) * (p.z - c.z)) > 0 && R() < .6) { k++; this.panic(c); } }  p.edge = r.e; this.emit('edge', r.e); }
      if (r.e.name !== this.stName && Math.abs(Math.cos(p.va) * r.tx + Math.sin(p.va) * r.tz) > .75) { this.stName = r.e.name; this.emit('street', r.e); if (this.seen && !this.calm && this.time > 4) this.say(R() < .6 ? `Turning onto ${r.e.name}, ${this.way()}.` : `${r.e.name}, ${this.way()}. ${p.v > 24 ? 'They’re flying.' : 'Staying with them.'}`); }
      p.road = r;
    }
    if (p.down || p.y > 0 || Math.hypot(p.x - p.sx, p.z - p.sz) > 3.2) { p.sx = p.x; p.sz = p.z; p.st = this.t; } // wedged against something: work free, unless it is the police holding you
    else if (this.t - p.st > 1.2 && p.road && !p.hall && !this.cops.some(c => c.pd < 7)) this.free();
    { // through the block
      const O = passAt(p.x, p.z, 0), P = O && O.f > .4 && O.f < O.P.len - .4 ? O.P : null;
      if (P && !p.hall) { p.hall = P; const end = O.f < P.len / 2 ? 0 : 1; p.hallIn = end; P.broke[end] = 1; this.passes.includes(P) || this.passes.push(P); this.chain(1); this.emit('glass', { x: p.x, z: p.z, h: p.va }); this.emit('hall', P.kind); this.say('They went INTO the building!', 1); }
      else if (!P && p.hall) { const H = p.hall, end = (p.x - H.x) * H.dx + (p.z - H.z) * H.dz < H.len / 2 ? 0 : 1; p.hall = null; if (end !== p.hallIn) { H.broke[end] = 1; this.chain(3); this.add(200, ['Through the market', 'Through the arcade', 'Through the garage'][H.kind], 2); p.burst = Math.max(p.burst, .5); this.emit('glass', { x: p.x, z: p.z, h: p.va }); this.halls = (this.halls || 0) + 1; } }
    }
    const l = this.trace.length; if (Math.hypot(this.trace[l - 2] - p.x, this.trace[l - 1] - p.z) > 12) this.trace.push(p.x, p.z);
    if (wd) this.updTraffic(wd); this.updCops(dt); if (!this.alive) return; if (wd) { this.updPeds(wd); this.refreshParked(); }
    if (this.combo && !p.down) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 0; if (this.mult > 1) this.emit('drop'); this.mult = 1; } }
    this.coinT -= dt; if (this.coinT < 0) { this.coinT = .4; this.layCoins(); const z = zoneAt(p.x, p.z); if (z && z !== this.zone) { this.zone = z; this.emit('zone', z); } }
    for (let i = this.coins.length - 1; i >= 0; i--) { const c = this.coins[i], d = Math.hypot(c.x - p.x, c.z - p.z); if (d > 260) { this.coins.splice(i, 1); continue; } const rad = 2.5 + (this.perk.magnet || 0) + (this.up.magnet || 0); if (d < rad + 2.5 && !p.down) { c.x += (p.x - c.x) * dt * 9; c.z += (p.z - c.z) * dt * 9; } if (d < rad * .75 && !p.down) { this.coins.splice(i, 1); if (c.kind) { p.boost = Math.min(1, p.boost + .5); this.emit('coffee'); } else { this.add(5); this.coinN = (this.t - this.coinL < 1.2 ? this.coinN + 1 : 0); this.coinL = this.t; if (this.combo) this.comboT = Math.min(4.2, this.comboT + .25); this.emit('coin', this.coinN); } } }
    if (Math.hypot(this.drop.x - p.x, this.drop.z - p.z) < Math.max(9, this.drop.e.w * .7) && !p.down) {
      const took = this.time - this.drop.t0, gr = took < this.drop.par * .78 ? 2 : took < this.drop.par ? 1 : 0; this.drops++; this.splits.push(this.time); this.chain(3 + gr); this.heatUp(.1 + gr * .08); const J = JOBS[this.job.k], won = this.jobDone(gr), jb = this.job.k && { n: won ? J.won : J.lost, won }; if (jb && won) this.jobs++; const bonus = this.add((150 + this.drops * 50) * [1, 1.6, 2.5][gr] * (won ? this.job.k === 1 ? 1 + (J.pay - 1) * this.job.hp / 100 : J.pay : J.bad)), v = this.pot; this.bank += v; this.pot = 0; if (p.flat > 0) p.flat = .01; this.wave = Math.min(5, 1 + Math.floor(this.drops * .7) + Math.floor(this.time / 150)); if (!this.calm) this.heat = Math.max(this.heat, this.wave); p.boost = 1; this.emit('deliver', { v, bonus, gr, took, job: jb, name: this.drop.name }); if (this.race && this.drops >= this.race.pts.length - 1) { this.alive = false; this.emit('finish', this.time); return; } this.newDrop(); if (!this.race && !this.bot) this.emit('cards', this.offerCards());
    }
    if (this.race) { this.heat = this.calm ? 0 : 2; this.logT -= dt; if (this.logT <= 0) { this.logT += .1; this.log.push(Math.round(p.x * 10), Math.round(p.z * 10), Math.round(p.h * 100)); } } else if (!this.calm && this.time > 40 * this.heat && this.heat < this.wave + 1 && this.heat < 5) { this.heat++; this.emit('heat', this.heat); }
  }
  /** Rides the attract mode, and the automated test rides. */
  /** Out of a gap between buildings and back to the street, or round the open side of whatever is in the way. */
  free() {
    const p = this.p, { e, s, tx, tz } = p.road, f = Math.cos(p.h) * tx + Math.sin(p.h) * tz >= 0 ? 1 : -1, mid = ((e.lo ?? 0) + (e.hi ?? 0)) / 2; let c = at(e, s, mid), d = Math.hypot(c.x - p.x, c.z - p.z), far = d > e.w / 2 + 3;
    if (!far) { let w = null, wd = 5; for (const L of [this.traffic, this.parked]) for (const o of L) { const q = Math.hypot(o.x - p.x, o.z - p.z) - o.L; if (q < wd) { wd = q; w = o; } } const side = w && (w.x - c.x) * -tz + (w.z - c.z) * tx > 0 ? -1 : 1; if (w) c = at(e, s, mid + side * Math.min(2.6, e.w / 4)); d = Math.hypot(c.x - p.x, c.z - p.z) || 1; }
    const k = far ? 1 : Math.min(1, 2.4 / d); p.x += (c.x - p.x) * k; p.z += (c.z - p.z) * k; p.h = p.va = Math.atan2(tz * f, tx * f); p.v = 8; p.skid = 0; p.kick = 0; p.fr = this.t + 2.2; p.st = this.t; p.inv = Math.max(p.inv, far ? 1.2 : .5); if (far) this.emit('back');
  }
  botInput() {
    const p = this.p, r = this.routePoints(90); let tx = p.x + Math.cos(p.h) * 10, tz = p.z + Math.sin(p.h) * 10;
    if (r.length) { let i = 0; if (Math.hypot(r[0][0] - p.x, r[0][1] - p.z) < 11 && r[1]) i = 1; [tx, tz] = r[i]; const n = p.road; if (n && Math.hypot(tx - p.x, tz - p.z) > 22) { const f = (tx - p.x) * n.tx + (tz - p.z) * n.tz > 0 ? 1 : -1, q = at(n.e, n.s + f * 13, (n.e.lo + n.e.hi) / 2); tx = q.x; tz = q.z; } }
    if (p.fr > this.t && p.road) { const n = p.road, f = Math.cos(p.h) * n.tx + Math.sin(p.h) * n.tz > 0 ? 1 : -1, q = at(n.e, n.s + f * 12, (n.e.lo + n.e.hi) / 2); tx = q.x; tz = q.z; } // just worked free: along the street first
    let e = wrap(Math.atan2(tz - p.z, tx - p.x) - p.h), av = 0; const c = Math.cos(p.h), s = Math.sin(p.h);
    for (const L of [this.traffic, this.cops, this.parked]) for (const o of L) { const dx = o.x - p.x, dz = o.z - p.z; if (Math.abs(dx) > 20 || Math.abs(dz) > 20) continue; const f = dx * c + dz * s, l = -dx * s + dz * c; if (f > -1 && f < 17 + o.L && Math.abs(l) < 1.9 + (o.L > 4 ? .6 : 0)) av -= (l > 0 ? 1 : -1) * (1.25 - f / 24); }
    return { steer: cl(e * 2.4 + cl(av, -1.3, 1.3), -1, 1), skid: Math.abs(e) > .9 && p.v > 9, boost: p.boost > .6 && Math.abs(e) < .15 };
  }
}

// Real Manhattan: decoding, spatial lookups, collision and routing.
// x = east, z = south, metres. A heading h points along (cos h, sin h).
export const M = { edges: [], nx: null, nz: null, adj: [], names: [], buildings: [], parks: [], lakes: [], land: [], paths: [], zones: [], totalLen: 0 };
export const CELL = 200;
const key = (i, j) => (i + 500) * 1000 + (j + 500);
export const chunkKey = key;
const segGrid = new Map(), bGrid = new Map(), wallGrid = new Map(), midGrid = new Map();
const SC = 40, BC = 25, MC = 100;
const put = (g, k, v) => { const a = g.get(k); a ? a.push(v) : g.set(k, [v]); };
export const chunkEdges = new Map(), chunkBuildings = new Map();

function dec(a, from = 0) {
  const o = new Float32Array(a.length - from); let x = 0, y = 0;
  for (let i = from; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i - from] = x / 10; o[i - from + 1] = y / 10; }
  return o;
}
function poly(a, from = 0) {
  const p = dec(a, from); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return { p, x0, z0, x1, z1 };
}
export function inside(q, x, z) {
  if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) return false;
  const p = q.p; let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}
export function nice(s) {
  return s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\bAve\b/g, 'Av').replace(/^Av Of The Americas/, '6 Av').replace(/\bDr M L King Jr\b.*/, 'Martin Luther King Jr Blvd').replace(/\bFranklin D Roosevelt Dr/, 'FDR Drive');
}

export function decode(d) {
  M.names = d.names.map(nice);
  const n = dec(d.nodes), N = n.length / 2;
  M.nx = new Float32Array(N); M.nz = new Float32Array(N);
  for (let i = 0; i < N; i++) { M.nx[i] = n[2 * i]; M.nz[i] = n[2 * i + 1]; M.adj.push([]); }
  d.edges.forEach((r, id) => {
    const [a, b, w, dir, lanes, park, name, hwy, bike] = r, mid = dec(r, 9);
    const p = [M.nx[a], M.nz[a], ...mid, M.nx[b], M.nz[b]], cum = [0];
    for (let i = 2; i < p.length; i += 2) cum.push(cum.at(-1) + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    const e = { id, a, b, w: w / 10, dir, name: M.names[name], hwy, bike, p, cum, len: cum.at(-1), coined: -1 };
    e.park = hwy ? 0 : Math.min(2, park || (e.w > 8 ? 1 : 0)); if (e.w < 8.5) e.park = Math.min(e.park, 1);
    // usable carriageway once the kerb lanes are full of parked cars
    e.lo = -e.w / 2 + (e.park > 1 ? 2.3 : .2); e.hi = e.w / 2 - (e.park > 0 ? 2.3 : .2);
    const u = e.hi - e.lo;
    e.lanes = Math.max(1, Math.min(lanes, Math.floor(u / 2.7))); if (!dir) e.lanes = Math.max(2, e.lanes - e.lanes % 2);
    M.edges.push(e); M.adj[a].push(id); M.adj[b].push(id); M.totalLen += e.len;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const i0 = Math.floor(Math.min(p[i], p[i + 2]) / SC), i1 = Math.floor(Math.max(p[i], p[i + 2]) / SC), j0 = Math.floor(Math.min(p[i + 1], p[i + 3]) / SC), j1 = Math.floor(Math.max(p[i + 1], p[i + 3]) / SC);
      for (let q = i0; q <= i1; q++) for (let s = j0; s <= j1; s++) put(segGrid, key(q, s), [e, i]);
    }
    const mx = (p[0] + p.at(-2)) / 2, mz = (p[1] + p.at(-1)) / 2; e.mx = mx; e.mz = mz;
    put(midGrid, key(Math.floor(mx / MC), Math.floor(mz / MC)), e);
    put(chunkEdges, key(Math.floor(mx / CELL), Math.floor(mz / CELL)), e);
  });
  for (const r of d.buildings) {
    const b = poly(r, 1); b.h = r[0];
    b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2;
    M.buildings.push(b);
    for (let i = Math.floor(b.x0 / BC); i <= Math.floor(b.x1 / BC); i++) for (let j = Math.floor(b.z0 / BC); j <= Math.floor(b.z1 / BC); j++) put(bGrid, key(i, j), b);
    put(chunkBuildings, key(Math.floor(b.cx / CELL), Math.floor(b.cz / CELL)), b);
  }
  M.parks = d.parks.map(p => poly(p)); M.lakes = d.lakes.map(p => poly(p)); M.land = d.land.map(p => poly(p));
  M.zones = d.zones.map(([name, p]) => Object.assign(poly(p), { name }));
  M.paths = d.paths.map(p => dec(p));
  for (const q of [...M.land, ...M.lakes]) for (let i = 0, j = q.p.length - 2; i < q.p.length; j = i, i += 2) {
    const s = [q.p[j], q.p[j + 1], q.p[i], q.p[i + 1]];
    for (let a = Math.floor(Math.min(s[0], s[2]) / BC); a <= Math.floor(Math.max(s[0], s[2]) / BC); a++) for (let b = Math.floor(Math.min(s[1], s[3]) / BC); b <= Math.floor(Math.max(s[1], s[3]) / BC); b++) put(wallGrid, key(a, b), s);
  }
}

const P = { x: 0, z: 0, tx: 0, tz: 0 };
/** Point at distance s along edge e, shifted `off` metres to the right of the a->b direction. Reuses one object. */
export function at(e, s, off = 0, o = P) {
  const c = e.cum; let i = 1; s = s < 0 ? 0 : s > e.len ? e.len : s;
  while (i < c.length - 1 && c[i] < s) i++;
  const p = e.p, k = i * 2, l = c[i] - c[i - 1] || 1, t = (s - c[i - 1]) / l;
  o.tx = (p[k] - p[k - 2]) / l; o.tz = (p[k + 1] - p[k - 1]) / l;
  o.x = p[k - 2] + (p[k] - p[k - 2]) * t - o.tz * off; o.z = p[k - 1] + (p[k + 1] - p[k - 1]) * t + o.tx * off;
  return o;
}
/** Nearest street: {e, s, d, side, tx, tz}, or null beyond about 40 m. */
export function nearest(x, z) {
  let best = null, bd = 1e9;
  const ci = Math.floor(x / SC), cj = Math.floor(z / SC);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const [e, k] of segGrid.get(key(i, j)) || []) {
    const p = e.p, ax = p[k], az = p[k + 1], dx = p[k + 2] - ax, dz = p[k + 3] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.hypot(ex, ez) - e.w * .25;
    if (d < bd) { bd = d; const l = Math.sqrt(l2); best = { e, s: e.cum[k / 2] + t * l, d: d + e.w * .25, tx: dx / l, tz: dz / l, side: (-dz * ex + dx * ez) / l }; }
  }
  return best;
}
export function edgesNear(x, z, r) {
  const o = [];
  for (let i = Math.floor((x - r) / MC); i <= Math.floor((x + r) / MC); i++) for (let j = Math.floor((z - r) / MC); j <= Math.floor((z + r) / MC); j++) { const a = midGrid.get(key(i, j)); if (a) for (const e of a) o.push(e); }
  return o;
}
// ---- shortcuts: markets, arcades and garages that run straight through a block
const PC = 40, pGrid = new Map(), rawIn = (x, z) => { for (const b of bGrid.get(key(Math.floor(x / BC), Math.floor(z / BC))) || []) if (inside(b, x, z)) return true; return false; };
/** The shortcut a point is in or at the mouth of, with `f` metres along it and `l` to its right. */
const pO = { P: null, f: 0, l: 0 };
export function passAt(x, z, out = 1.6, side = 0) {
  for (const P of pGrid.get(key(Math.floor(x / PC), Math.floor(z / PC))) || []) { const dx = x - P.x, dz = z - P.z, f = dx * P.dx + dz * P.dz, l = -dx * P.dz + dz * P.dx; if (f > -out && f < P.len + out && Math.abs(l) < P.hw + side) { pO.P = P; pO.f = f; pO.l = l; return pO; } }
  return null;
}
/** Finds this street's shortcut to the next one, once. Always the same ones. */
export function passage(e) {
  if (e.pass !== undefined) return e.pass; e.pass = null; if (e.hwy || e.len < 60 || e.w > 24) return null; const r = rng(e.id * 3 + 11); for (let i = 0; i < 4; i++) r(); if (r() > .92) return null;
  for (let k = 0; k < 5; k++) {
    const s = e.len * (.2 + .6 * r()), q = at(e, s), x0 = q.x, z0 = q.z, tx = q.tx, tz = q.tz, nx = -tz, nz = tx; let t0 = 0, t1 = 0, inb = 0, end = 0, to = null;
    for (let d = e.w / 2 + 1; d < 135; d += 1.5) { const x = x0 + nx * d, z = z0 + nz * d; if (rawIn(x, z)) { if (!t0) t0 = d; t1 = d; inb++; } else if (t0 && d > t1 + 2) { const n = nearest(x, z); if (n && n.e !== e && n.d < n.e.w / 2 + .5) { if (Math.abs(n.tx * tx + n.tz * tz) > .85 && !n.e.hwy) { end = d; to = n.e; } break; } } }
    if (!end || t1 - t0 < 20 || inb * 1.5 / (t1 - t0) < .5 || end - t1 > 13 || t0 > e.w / 2 + 11) continue;
    const P = { id: e.id, x: x0 + nx * (t0 - 1.2), z: z0 + nz * (t0 - 1.2), dx: nx, dz: nz, len: t1 - t0 + 3.2, hw: 3.1, W: 4, h: 5, kind: Math.floor(r() * 3), e, to, broke: [0, 0], ramps: [], props: [] };
    let clash = false; for (let f = 0; f <= P.len; f += 8) for (const l of [-5, 5]) if (passAt(P.x + nx * f - nz * l, P.z + nz * f + nx * l, 4, 4)) clash = true; if (clash) continue;
    const h = Math.atan2(nz, nx), pt = (f, l) => ({ x: P.x + nx * f - nz * l, z: P.z + nz * f + nx * l });
    // a ramp on the way out at either end, each on its own side of the hall
    if (P.len > 26) P.ramps.push({ ...pt(P.len - 5.5, 1.45), h, hall: 1 }, { ...pt(5.5, -1.45), h: h + Math.PI, hall: 1 });
    for (let f = 9; f < P.len - 9; f += 4 + r() * 4) P.props.push({ ...pt(f, (r() - .5) * 4.6), k: [0, 5, 2][P.kind], h: r() * 6, hit: 0 });
    const seen = new Set(); for (let f = -18; f <= P.len + 18; f += 6) for (const l of [-4, 0, 4]) { const a = pt(f, l), c = key(Math.floor(a.x / PC), Math.floor(a.z / PC)); if (!seen.has(c)) { seen.add(c); const g = pGrid.get(c); g ? g.push(P) : pGrid.set(c, [P]); } }
    return e.pass = P;
  }
  return null;
}
/** Things on the sidewalk that burst when you ride through them: 0 crate, 1 trash bag, 2 cone, 3 cafe table, 4 fruit stand, 5 machine. */
export function props(e) {
  if (e.props) return e.props; const o = e.props = []; if (e.hwy || e.len < 40) return o; const r = rng(e.id * 5 + 3); for (let i = 0; i < 4; i++) r();
  const put = (s, off, k) => { const q = at(e, s, off); if (!rawIn(q.x, q.z)) o.push({ x: q.x, z: q.z, k, h: Math.atan2(q.tz, q.tx) + (k === 4 && off < 0 ? Math.PI : 0), hit: 0 }); };
  if (r() < .2 && e.len > 70) { const sd = r() < .5 ? 1 : -1, s0 = 16 + r() * 10; for (let i = 0; i < 9 && s0 + i * 3.6 < e.len - 14; i++) put(s0 + i * 3.6, sd * (e.w / 2 + 2.9), i % 4 === 3 ? 0 : 4); } // street market
  for (let s = 13; s < e.len - 13; s += 9 + r() * 14) { const sd = r() < .5 ? 1 : -1, t = r(); if (t < .4) { for (let i = 0; i < 2 + r() * 3; i++) put(s + r() * 2, sd * (e.w / 2 + .9 + r()), 1); } else if (t < .62) { put(s, sd * (e.w / 2 + 2.6), 3); put(s + 2.3, sd * (e.w / 2 + 2.6), 3); } else if (t < .85) { put(s, sd * (e.w / 2 + 1.5), 0); put(s + 1.2, sd * (e.w / 2 + 1.7), 0); } else for (let i = 0; i < 4; i++) put(s + i * 1.5, sd * (e.w / 2 - 2.7), 2); }
  return o;
}
const hitO = { x: 0, z: 0, nx: 0, nz: 0, hit: false };
/** Push a circle out of buildings and off the waterfront. */
export function collide(x, z, r) {
  hitO.hit = false; const O = passAt(x, z);
  if (O) { const P = O.P; if (O.f > .6 && O.f < P.len - .6) { const m = P.hw - r, l = O.l; if (Math.abs(l) > m) { const s = Math.sign(l), k = Math.abs(l) - m; hitO.nx = P.dz * s; hitO.nz = -P.dx * s; x += hitO.nx * k; z += hitO.nz * k; hitO.hit = true; } } hitO.x = x; hitO.z = z; return hitO; }
  for (let pass = 0; pass < 2; pass++) {
    let any = false; const ci = Math.floor(x / BC), cj = Math.floor(z / BC);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const b of bGrid.get(key(i, j)) || []) {
      if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue;
      const p = b.p; let bd = 1e9, bx = 0, bz = 0;
      for (let k = 0, l = p.length - 2; k < p.length; l = k, k += 2) {
        const dx = p[k] - p[l], dz = p[k + 1] - p[l + 1], t = Math.max(0, Math.min(1, ((x - p[l]) * dx + (z - p[l + 1]) * dz) / (dx * dx + dz * dz || 1)));
        const ex = x - p[l] - dx * t, ez = z - p[l + 1] - dz * t, d = ex * ex + ez * ez;
        if (d < bd) { bd = d; bx = ex; bz = ez; }
      }
      const inn = inside(b, x, z), d = Math.sqrt(bd) || .001;
      if (!inn && d >= r) continue;
      const s = inn ? -1 : 1, push = inn ? d + r : r - d;
      hitO.nx = bx / d * s; hitO.nz = bz / d * s; x += hitO.nx * push; z += hitO.nz * push; hitO.hit = any = true;
    }
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const s of wallGrid.get(key(i, j)) || []) {
      const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
      const ex = x - s[0] - dx * t, ez = z - s[1] - dz * t, d = Math.hypot(ex, ez) || .001;
      if (d < r) { hitO.nx = ex / d; hitO.nz = ez / d; x += hitO.nx * (r - d); z += hitO.nz * (r - d); hitO.hit = any = true; }
    }
    if (!any) break;
  }
  hitO.x = x; hitO.z = z; return hitO;
}
export function inBuilding(x, z) { if (passAt(x, z)) return false; for (const b of bGrid.get(key(Math.floor(x / BC), Math.floor(z / BC))) || []) if (inside(b, x, z)) return true; return false; }
export function sees(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) if (inBuilding(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false;
  return true;
}
export const inPark = (x, z) => M.parks.some(q => inside(q, x, z)) && !M.lakes.some(q => inside(q, x, z));
export function zoneAt(x, z) { for (const q of M.zones) if (inside(q, x, z)) return q.name; return null; }

/** Dijkstra from a set of [node, startCost]. Returns distance per node (Infinity past `max`). */
export function field(starts, max = 1e9, out) {
  const D = out || new Float64Array(M.nx.length); D.fill(Infinity);
  const h = [], push = (d, n) => { let i = h.length; h.push([d, n]); while (i) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break;[h[p], h[i]] = [h[i], h[p]]; i = p; } };
  const pop = () => { const r = h[0], l = h.pop(); if (h.length) { h[0] = l; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[i][0] <= h[c][0]) break;[h[c], h[i]] = [h[i], h[c]]; i = c; } } return r; };
  for (const [n, d] of starts) if (d < D[n]) { D[n] = d; push(d, n); }
  while (h.length) {
    const [d, n] = pop(); if (d > D[n]) continue; if (d > max) break;
    for (const id of M.adj[n]) { const e = M.edges[id], m = e.a === n ? e.b : e.a, nd = d + e.len; if (nd < D[m]) { D[m] = nd; push(nd, m); } }
  }
  return D;
}
export const rng = seed => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
/** How far the crossing streets eat into each end: [near a, near b]. */
export function ends(e) {
  if (e.ends) return e.ends; const back = n => { if (M.adj[n].length < 3) return .5; let w = 0; const d = at(e, n === e.a ? 1 : e.len - 1), tx = d.tx, tz = d.tz; for (const i of M.adj[n]) { const o = M.edges[i]; if (o === e) continue; const q = at(o, o.a === n ? 1 : o.len - 1); if (Math.abs(q.tx * tx + q.tz * tz) < .8) w = Math.max(w, o.w / 2); } return w + 1.2; };
  return e.ends = [back(e.a), back(e.b)];
}
/** Steel in the road: manhole covers, and now and then a construction plate. Always the same ones. */
export function steel(e) {
  if (e.steel) return e.steel; const o = e.steel = []; if (e.hwy || e.len < 40) return o; const r = rng(e.id * 7 + 5), [A, B] = ends(e); for (let i = 0; i < 4; i++) r();
  for (let s = A + 7 + r() * 14; s < e.len - B - 7; s += 17 + r() * 26) { const l = e.lo + 1.2 + r() * Math.max(0, e.hi - e.lo - 2.4), q = at(e, s, l); o.push({ x: q.x, z: q.z, tx: q.tx, tz: q.tz, plate: r() < .2 ? 1 : 0 }); }
  return o;
}
/** What the tire is on: 0 asphalt, 1 crosswalk paint, 2 a cover, 3 a plate. */
export function under(n, x, z) {
  const e = n.e; if (e.hwy || n.d > e.w / 2) return 0;
  for (const c of steel(e)) { const dx = x - c.x, dz = z - c.z; if (dx > 2 || dx < -2 || dz > 2 || dz < -2) continue; if (c.plate ? Math.abs(dx * c.tx + dz * c.tz) < 1.6 && Math.abs(-dx * c.tz + dz * c.tx) < 1.05 : dx * dx + dz * dz < .5) return c.plate ? 3 : 2; }
  if (e.len > 26) { const [A, B] = ends(e); if (M.adj[e.a].length > 2 && Math.abs(n.s - A - 1.4) < 1.5 || M.adj[e.b].length > 2 && Math.abs(e.len - n.s - B - 1.4) < 1.5) return 1; }
  return 0;
}
/** Parked cars along an edge, always the same ones. */
export function parked(e) {
  if (e.parked) return e.parked; const o = e.parked = [], r = rng(e.id + 7);
  e.ramps = []; if (!e.hwy && e.w > 7 && e.len > 58) { const d0 = e.dir === 2 ? -1 : 1; if (r() < .72) e.ramps.push({ s: e.len * (.28 + r() * .16), dir: d0, big: r() < .3 }); if (e.len > 130 && r() < .75) e.ramps.push({ s: e.len * (.62 + r() * .14), dir: d0, big: r() < .45 }); }
  for (let side = 1; side >= (e.park > 1 ? -1 : 1); side -= 2) for (let s = 15; s < e.len - 15; s += 5.9 + r() * 1.4) {
    if (r() < .3 || (side > 0 && e.park && e.ramps.some(q => (s - q.s) * q.dir > -9 && (s - q.s) * q.dir < 8))) continue;
    const p = at(e, s, side * (e.w / 2 - 1.15)), rev = e.dir === 2 || (e.dir === 0 && side < 0);
    o.push({ x: p.x, z: p.z, h: Math.atan2(p.tz, p.tx) + (rev ? Math.PI : 0), kind: r() < .62 ? 0 : r() < .75 ? 2 : 3, col: Math.floor(r() * 12), L: 2.25, W: .95, parked: true, vx: 0, vz: 0 });
  }
  return o;
}

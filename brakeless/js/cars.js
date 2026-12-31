// Cars: one smooth skin per type, with glass, lamps, grilles and door gaps kept as sharp maps, and a cabin worked out behind the glass.
import * as THREE from 'three';

/** A smooth curve through points [x, y], x falling, without overshoot. */
const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); return x => { if (x >= P[0][0]) return P[0][1]; if (x <= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x < P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * P[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * P[i + 1][1] + (b - a) * h * m[i + 1]; }; };
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// top: the silhouette. belt: the shoulder. ws/wh: foot and head of the windshield. bh/bb: the same at the back. win: how far back side glass goes. pil: pillars. doors: gaps.
export const TYPES = [
  { L: 4.6, W: 1.9, H: 1.46, low: .2, r: .335, tw: .70, top: [[2.3, .62], [2.22, .72], [1.85, .84], [1.05, .97], [.2, 1.38], [-.25, 1.45], [-.75, 1.43], [-1.2, 1.32], [-1.8, 1.09], [-2.1, 1.07], [-2.26, 1.02], [-2.3, .9]], belt: [[2.3, .58], [2.1, .72], [1.2, .88], [-1, .96], [-2, .99], [-2.3, .84]], ws: 1.05, wh: .18, bh: -1.0, bb: -1.82, win: [.98, -1.62], pil: [-.42, -1.3], doors: [.86, -.42, -1.32], lamp: [.60, .73], tail: [.76, .92], grille: [.44, .66, .5], seat: [.02, -.86] },
  { L: 4.7, W: 1.9, H: 1.69, low: .25, r: .365, tw: .74, clad: 1, top: [[2.35, .72], [2.27, .88], [1.95, 1.0], [1.15, 1.1], [.42, 1.55], [0, 1.67], [-.8, 1.68], [-1.55, 1.6], [-2.1, 1.22], [-2.28, 1.06], [-2.35, .9]], belt: [[2.35, .66], [2.1, .88], [1.2, 1.0], [-1, 1.07], [-2, 1.1], [-2.35, .86]], ws: 1.15, wh: .36, bh: -1.62, bb: -2.16, win: [1.06, -1.95], pil: [-.32, -1.22], doors: [.9, -.32, -1.3], lamp: [.78, .92], tail: [.9, 1.05], grille: [.5, .84, .56], seat: [.1, -.78] },
  { L: 4.9, W: 2.05, H: 1.88, low: .3, r: .41, tw: .80, clad: 1, top: [[2.45, .85], [2.38, 1.04], [2.05, 1.13], [1.2, 1.2], [.62, 1.7], [.3, 1.85], [-.6, 1.87], [-1.9, 1.83], [-2.2, 1.74], [-2.38, 1.24], [-2.45, 1.0]], belt: [[2.45, .8], [2.2, 1.03], [1.2, 1.13], [-1.5, 1.17], [-2.2, 1.17], [-2.45, .95]], ws: 1.2, wh: .56, bh: -2.16, bb: -2.4, win: [1.12, -2.24], pil: [-.18, -1.08], doors: [1.0, -.18, -1.2], lamp: [.9, 1.05], tail: [.86, 1.2], grille: [.58, .98, .58], seat: [.2, -.68] },
  { L: 6.4, W: 2.1, H: 2.52, low: .32, r: .37, tw: .86, van: 1, top: [[3.2, .84], [3.13, 1.02], [2.95, 1.14], [2.45, 1.3], [1.75, 2.2], [1.45, 2.42], [.8, 2.5], [-2.9, 2.5], [-3.08, 2.42], [-3.18, 1.6], [-3.2, 1.0]], belt: [[3.2, .8], [3, 1.04], [2.3, 1.18], [-2.9, 1.22], [-3.2, .95]], ws: 2.45, wh: 1.66, bh: -3.06, bb: -3.19, win: [2.36, .95], pil: [], doors: [2.12, 1.0, -.55], lamp: [.86, 1.08], tail: [.8, 1.3], grille: [.52, .84, .5], seat: [1.38, 9] },
  // the cab of the box truck, about its own middle
  { L: 1.96, W: 2.16, H: 2.5, low: .42, r: .46, tw: .88, van: 1, cab: 1, wx: [-.22], top: [[.98, 1.14], [.92, 1.34], [.78, 1.42], [.42, 1.54], [.06, 2.2], [-.18, 2.42], [-.5, 2.49], [-.98, 2.48]], belt: [[.98, 1.08], [.7, 1.32], [.2, 1.44], [-.98, 1.46]], ws: .42, wh: -.12, bh: -.94, bb: -.97 },
  { L: 12, W: 2.6, H: 3.05, low: .34, r: .48, box: 1, wx: [3.9, -3.6], top: [[6, 3.05], [-6, 3.05]], belt: [[6, 1.45], [-6, 1.45]], ws: 5.9, wh: 5.8, bh: -5.8, bb: -5.9 }
];
const wheels = T => T.wx || [T.L * .31, -T.L * .3];
const prep = T => T.T ? T : Object.assign(T, { T: curve(T.top), S: curve(T.belt) });
const plan = e => .8 + .2 * (1 - (1 - Math.min(1, e / .62)) ** 2.4);

/** Half of the ring round the car at x, from sill to centre line: [x, y, z]. */
function ring(T, x, k, s = 1) {
  const F = T.L / 2, e = Math.min(F - x, x + F), half = T.W / 2, w = half * plan(e), top = T.T(x), S = Math.min(T.S(x), top - .012), R = T.r + .075;
  let y0 = T.low + .1 * (1 - Math.min(1, e / .4)), fl = 0; for (const c of wheels(T)) { const d = Math.abs(x - c); if (d < R) y0 = Math.max(y0, T.r + Math.sqrt(R * R - d * d)); fl = Math.max(fl, 1 - ss(R * .8, R * 1.7, d)); }
  const g = top - S, f = cl(g / (T.H - .03 - S), 0, 1), tw = lerp(.9, T.tw, f), y = t => lerp(y0, S, t), sg = x > 0 ? 1 : -1, rake = T.cab && sg < 0 ? 0 : Math.max(0, 1 - e / .55);
  let P = [[y(0), .93 + fl * .02], [y(.09), .965 + fl * .015], [y(.3), .985 + fl * .015], [y(.52), .978 + fl * .02], [y(.74), .992 + fl * .008], [y(.9), .985], [S, .945], [S + Math.min(.02, g * .3), .915], [S + g * .45, lerp(.905, tw, .47) + f * .012], [S + g * .82, lerp(.895, tw, .86) + f * .01], [top - g * .035 - .004, tw * .9], [top - .001, tw * .56], [top + .004, 0]];
  if (k) P = k.map(i => P[i]);
  return P.map(([Y, z]) => { const b = (Y - .52) / .5; return [x - sg * rake * rake * (Math.max(0, b) ** 1.6 * .2 + Math.max(0, -b) * .1), Y, w * z * s]; });
}
/** The same for a bus: upright sides, a rounded roof edge and rounded corners. */
function ringBox(T, x, k, s = 1) {
  const F = T.L / 2, e = Math.min(F - x, x + F), R = T.r + .09, q = 1 - Math.min(1, e / .3), in_ = .3 * (1 - Math.sqrt(1 - q * q)), w = T.W / 2 - in_, top = T.H - in_ * .45; let y0 = T.low; for (const c of wheels(T)) { const d = Math.abs(x - c); if (d < R) y0 = Math.max(y0, T.r + Math.sqrt(R * R - d * d)); }
  const y = t => lerp(y0, 1.5, t); return [[y(0), .985], [y(.08), 1], [y(.5), 1], [1.5, 1], [2.1, 1], [2.55, .996], [top - .3, .985], [top - .17, .955], [top - .07, .89], [top - .015, .78], [top + .01, .5], [top + .02, 0]].map(([Y, z]) => [x - (x > 0 ? .13 : .05) * Math.sign(x) * Math.max(0, Y - 1.15) ** 1.4 / 2.4 * Math.max(0, 1 - e / .7), Y, w * z * s]);
}
/** The whole skin. hi 1 up close, 0 for the next street over. fix 20 + type tells the shader which map to use. */
export function shell(t, hi, sx = 1, sy = 1, sz = 1, code = t) {
  const T = prep(TYPES[t]), F = T.L / 2, X = new Set(), add = (...v) => v.forEach(x => X.add(+x.toFixed(3))), R = T.r + .075;
  const ringOf = T.box ? ringBox : ring; if (T.box) add(F - .05, F - .14, F - .3, F - .7, 2, 0, -2, -F + .05, -F + .14, -F + .3, -F + .7);
  for (const c of wheels(T)) for (let i = 0, n = hi ? 8 : 4; i <= n; i++) add(c + Math.cos(i / n * Math.PI) * R * (i === 0 || i === n ? 1.001 : 1));
  if (hi) add(F, F - .03, F - .09, F - .2, F - .36, -F, -F + .03, -F + .09, -F + .2, -F + .36, T.ws + .08, T.ws, lerp(T.ws, T.wh, .33), lerp(T.ws, T.wh, .66), T.wh, T.wh - .18, T.wh - .45, 0, -.4, T.bh + .2, T.bh, lerp(T.bh, T.bb, .33), lerp(T.bh, T.bb, .66), T.bb, T.bb - .06, T.van ? -1 : -.7, T.van ? -2.4 : -.55, T.van ? .5 : -.2); else add(F, F - .12, F - .36, -F, -F + .12, T.ws, T.wh, T.wh - .3, T.bh, T.bb);
  let xs = [...X].filter(x => x <= F && x >= -F).sort((a, b) => b - a); xs = xs.filter((x, i) => !i || xs[i - 1] - x > (hi ? .014 : .05) || x === -F || x === F); if (xs[xs.length - 1] !== -F) xs.push(-F);
  const k = hi ? null : [0, 2, 4, 6, 9, 10, 12], full = r => [...r.map(p => [p[0], p[1], -p[2]]), ...r.slice(0, -1).reverse()], rows = xs.map(x => full(ringOf(T, x, k))); // close the ends with shrinking rings
  for (const s of hi ? [.8, .4, 0] : [0]) { rows.unshift(full(ringOf(T, F, k, s))); rows.push(full(ringOf(T, -F, k, s))); }
  const n = rows[0].length, I = []; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(I); g.computeVertexNormals(); g.scale(sx, sy, sz); const o = g.toNonIndexed(), c = o.attributes.position.count, K = new Float32Array(c * 3); for (let i = 0; i < c; i++) { K[i * 3] = T.L * sx / 10; K[i * 3 + 1] = T.W * sz / 4; K[i * 3 + 2] = T.H * sy / 4; }
  o.setAttribute('color', new THREE.BufferAttribute(K, 3)); o.setAttribute('fix', new THREE.BufferAttribute(new Float32Array(c).fill(20 + code), 1)); return o;
}
export const liner = t => { const T = TYPES[t]; return { T, wheels: wheels(T) }; };

/** Nine layers, two sheets each: [glass, black trim, metal or livery] and [front lamp, rear lamp, gap]. Side view on top; front, rear and plan below. */
export function designs(lite) {
  const N = lite ? 512 : 1024, h = N / 2, px = new Uint8Array(N * N * 4 * 9), list = [[0], [1], [2], [3], [0, 1], [2, 2], [5], [5], [6]];
  list.forEach(([t, cop], layer) => {
    const T = t === 6 ? { L: 7.5, W: 2.4, H: 3.56 } : prep(TYPES[t]), F = T.L / 2, half = T.W / 2, sheet = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = N; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, N, h); x.globalCompositeOperation = 'lighter'; return x; });
    const [A, B] = sheet, col = { glass: [A, '#f00'], trim: [A, '#0f0'], metal: [A, '#00f'], head: [B, '#f00'], tail: [B, '#0f0'], gap: [B, '#00f'] };
    // each view maps metres to its own rectangle
    const view = (rx, ry, rw, rh, x0, x1, y0, y1) => (what, fn, lw = 0, erase = 0) => { const [c, k] = col[what]; c.save(); c.beginPath(); c.rect(rx * N, ry * h, rw * N, rh * h); c.clip(); c.translate(rx * N, ry * h); c.scale(rw * N / (x1 - x0), rh * h / (y1 - y0)); c.translate(-x0, -y0); if (erase) { c.globalCompositeOperation = 'multiply'; c.fillStyle = c.strokeStyle = { '#f00': '#0ff', '#0f0': '#f0f', '#00f': '#ff0' }[k]; } else c.fillStyle = c.strokeStyle = k; c.beginPath(); fn(c); if (lw) { c.lineWidth = lw; c.lineCap = c.lineJoin = 'round'; c.stroke(); } else c.fill(); c.restore(); };
    const side = view(0, 0, 1, .5, -F, F, 0, T.H), front = view(0, .5, .25, .5, 0, half, 0, T.H), rear = view(.25, .5, .25, .5, 0, half, 0, T.H), plan2 = view(.5, .5, .5, .5, -F, F, 0, half), poly = (...p) => c => p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    const save = () => sheet.forEach((x, s) => px.set(x.getImageData(0, 0, N, h).data, layer * N * N * 4 + s * N * h * 4));
    if (layer > 5) { (layer < 8 ? bus : truck)({ side, front, rear, poly, A, N, h, T, F, half, right: layer === 7 }); return save(); }
    // side glass follows the roof line
    const glass = (up, dn, a, b) => c => { const U = [], D = []; for (let i = 0; i <= 60; i++) { const x = lerp(a, b, i / 60), hi = T.T(x) - up, lo = T.S(x) + dn; if (hi - lo > .02) { U.push([x, hi]); D.unshift([x, lo]); } } poly(...U, ...D)(c); };
    const [a, b] = T.win; side('trim', glass(.055, .0, a + .03, b - .04)); side('glass', glass(.085, .03, a, b)); for (const x of T.pil) side('glass', c => c.rect(x - .045, 0, .09, 3), 0, 1); if (T.van) side('glass', c => c.rect(b - 1, 0, 1, 3), 0, 1); else side('glass', c => c.rect(T.pil[1] - .3, 0, .022, 3), 0, 1);
    side('metal', c => { for (let i = 0; i <= 40; i++) { const x = lerp(a - .05, b + .05, i / 40); i ? c.lineTo(x, T.S(x) + .008) : c.moveTo(x, T.S(x) + .008); } }, .016);
    // doors, handles, sills, arches
    T.doors.forEach((x, i) => { const top = T.S(x), last = i === T.doors.length - 1, bx = last && !T.van ? x + .02 : x; side('gap', c => { c.moveTo(x + (i ? 0 : -.06), top); c.quadraticCurveTo(x + (i ? .01 : .05), (top + T.low) / 2, last && !T.van ? x + .3 : bx, T.low + .13); }, .014); if (i) { side('gap', c => c.roundRect(x + .06, top - .16, .2, .045, .02)); side('metal', c => c.roundRect(x + .07, top - .145, .18, .026, .012)); } });
    side('gap', c => { c.moveTo(T.doors[0] - .02, T.low + .13); c.lineTo(T.doors[T.doors.length - 1] + (T.van ? 0 : .3), T.low + .13); }, .012); side('trim', c => c.rect(-F, 0, T.L, T.low + .055)); side('gap', c => c.arc(-F + .72, T.S(-F + .72) - .16, .075, 0, 6.3), .01);
    if (T.van) { side('gap', c => { c.moveTo(.9, T.S(0) - .1); c.lineTo(-2.7, T.S(0) - .1); }, .03); side('trim', c => c.rect(-2.4, T.low + .2, 4.2, .09)); }
    for (const c0 of wheels(T)) side(T.clad ? 'trim' : 'gap', c => c.arc(c0, T.r, T.r + (T.clad ? .1 : .085), 0, 6.3), T.clad ? .085 : .02);
    // lamps, seen from the side and the ends
    const [l0, l1] = T.lamp, [t0, t1] = T.tail, [g0, g1, gw] = T.grille; side('head', poly([F, l0], [F - .3, l0 + .03], [F - .46, l1 + .01], [F, l1])); side('tail', poly([-F, t0], [-F + .3, t0 + .03], [-F + .36, t1], [-F, t1]));
    front('head', poly([half * .56, l0 + .02], [half * .66, l0 - .005], [half, l0], [half, l1], [half * .53, l1 - .02])); front('trim', poly([0, g0], [half * gw * .86, g0 + .02], [half * gw, g1 - .03], [half * gw * .94, g1], [0, g1])); for (let y = g0 + .05; y < g1 - .02; y += .058) front('metal', c => { c.moveTo(0, y); c.lineTo(half * gw * .86, y); }, .012); front('metal', c => c.arc(0, (g0 + g1) / 2 + .03, .055, 0, 6.3)); front('metal', c => { c.moveTo(0, g1 + .004); c.lineTo(half * gw * .95, g1 + .004); }, .018);
    front('trim', c => c.roundRect(-1, T.low - .12, 1 + half * .7, .2, .05)); front('trim', c => c.roundRect(half * .72, T.low + .1, half * .2, .11, .03)); front('head', c => c.arc(half * .82, T.low + .155, .035, 0, 6.3)); front('gap', c => { c.moveTo(0, g1 + .05); c.lineTo(half * .6, g1 + .04); c.lineTo(half * .95, l1 + .03); }, .012);
    rear('tail', poly([half * .56, t0 + .01], [half, t0], [half, t1], [half * .6, t1])); if (t === 1) rear('tail', c => c.rect(0, t1 - .035, half * .7, .025)); rear('gap', c => { c.moveTo(0, t0 - .22); c.lineTo(half * .74, t0 - .2); c.lineTo(half * .8, t0); }, .014); rear('gap', c => { c.moveTo(half * .57, t1); c.lineTo(half * .57, t0); }, .01); rear('trim', c => c.rect(0, 0, half, T.low + .16)); rear('trim', c => c.roundRect(-1, t0 - .1, 1.24, .17, .02)); rear('metal', c => c.roundRect(-1, t0 + .1, 1.3, .02, .01)); if (T.van) rear('gap', c => { c.moveTo(0, .5); c.lineTo(0, 2.4); }, .03);
    // windshield and back glass, in plan and end on
    const wd = x => half * lerp(.9, T.tw, cl((T.T(x) - T.S(x)) / (T.H - .03 - T.S(x)), 0, 1)) - .065, pane = (x0, x1) => { const P = []; for (let i = 0; i <= 12; i++) { const x = lerp(x0, x1, i / 12); P.push([x, wd(x)]); } return P; }, ends = (x0, x1) => pane(x0, x1).map(([x, z]) => [z, T.T(x)]);
    for (const [v, x0, x1] of [[front, T.ws - .04, T.wh + .03], [rear, T.bb + .03, T.bh - .03]]) { const grow = (P, d) => P.map(([x, z]) => [x, z + d]); plan2('trim', poly([x0 + (x0 > x1 ? .03 : -.03), 0], ...grow(pane(x0 + (x0 > x1 ? .03 : -.03), x1 - (x0 > x1 ? .03 : -.03)), .025), [x1 - (x0 > x1 ? .03 : -.03), 0])); plan2('glass', poly([x0, 0], ...pane(x0, x1), [x1, 0])); const E = ends(x0, x1); v('trim', poly([0, E[0][1] - .03], [E[0][0] + .025, E[0][1] - .03], ...E.map(([z, y]) => [z + .025, y]), [0, E[12][1] + .02])); v('glass', poly([0, E[0][1]], ...E, [0, E[12][1]])); }
    plan2('gap', c => { c.moveTo(T.ws + .05, half * .8); c.lineTo(F - .3, half * .72); }, .014); plan2('trim', c => c.rect(T.ws - .02, 0, .1, half * .78)); if (t === 1) plan2('glass', c => c.roundRect(-1.1, -1, 1.1, 1 + half * .45, .05)); if (t === 2) plan2('trim', c => c.rect(T.bh + .2, half * .66, T.wh - T.bh - .4, .05));
    if (cop) { side('metal', c => c.rect(-F, .40, T.L, .1)); const c = A; c.save(); c.globalCompositeOperation = 'lighter'; c.translate(N * .5, h * .25 * (T.S(0) - .33) / T.H * 2); c.scale(1, -1); c.fillStyle = '#00f'; c.font = `900 ${h * .07 | 0}px Overpass,Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.scale(N / T.L * T.H / (h * .5), 1); c.fillText('NYPD', 0, 0); c.restore(); }
    save();
  });
  const tex = new THREE.DataArrayTexture(px, N, N, 9); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = lite ? 2 : 8; tex.needsUpdate = true; return tex;
}
/** Lettering on a side view: x, y and height in metres; `flip` for the far side. */
function letters({ A, N, h, T }, text, x, y, size, k, flip, erase) { const c = A; c.save(); if (erase) { c.globalCompositeOperation = 'multiply'; k = '#ff0'; } c.translate(N * (x / T.L + .5), h * .5 * y / T.H); c.scale(N / T.L * (flip ? -1 : 1), -h * .5 / T.H); c.fillStyle = k; c.scale(.01, .01); c.font = `italic 900 ${size * 100 | 0}px Overpass,Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 0); c.restore(); }
/** City bus: windows down both sides, doors on the kerb side, a route sign. */
function bus(v) {
  const { side, front, rear, poly, A, N, h, T, F, half, right } = v, box = (x, y, w, t, r = .06) => c => c.roundRect(x, y, w, t, r);
  side('metal', c => { c.moveTo(-6, 0); c.lineTo(6, 0); c.lineTo(6, 1.02); c.lineTo(1.4, 1.02); c.bezierCurveTo(-1.6, 1.02, -2.6, 1.5, -3.5, 3.2); c.lineTo(-6, 3.2); }); letters(v, 'CITY BUS', 1.72, .74, .34, '', !right, 1);
  side('trim', box(-5.55, 1.42, right ? 10.2 : 11, 1.26, .12)); side('gap', c => { c.moveTo(-5.5, 2.78); c.lineTo(5.5, 2.78); }, .02);
  for (let x = -5.45; x < 5.2; x += 1.32) { if (right && (x > 3.6 || (x > -1.6 && x < .1))) continue; const w = Math.min(1.24, 5.42 - x); side('glass', box(x, 1.5, w, 1.1, .07)); side('metal', c => { c.moveTo(x + .05, 2.28); c.lineTo(x + w - .05, 2.28); }, .018); }
  if (right) for (const [a, b] of [[4.6, 5.6], [-1.28, .02]]) { side('metal', box(a - .08, .3, b - a + .16, 2.5, .04), 0, 1); side('trim', box(a - .06, .36, b - a + .12, 2.36, .05)); const m = (a + b) / 2; for (const [p, q] of [[a, m - .03], [m + .03, b]]) side('glass', box(p + .04, .5, q - p - .06, 2.1, .06)); }
  if (right) side('glass', box(3.7, 1.5, .8, 1.1, .07));
  for (let x = -5.2; x < 5.6; x += 1.3) side('gap', c => { c.moveTo(x, .42); c.lineTo(x, 1.02); }, .012); side('gap', c => { c.moveTo(-5.9, 1.04); c.lineTo(5.9, 1.04); }, .014); side('trim', c => c.rect(-6, 0, 12, .43));
  for (const c0 of T.wx) side('trim', c => c.arc(c0, T.r, T.r + .13, 0, 6.3), .08); side('head', poly([F, .74], [F - .16, .76], [F - .2, .94], [F, .96])); side('tail', poly([-F, 1.02], [-F + .12, 1.04], [-F + .12, 1.5], [-F, 1.52]));
  front('metal', c => c.rect(0, 0, 1.3, 1.06)); front('trim', box(-1, 1.12, 2.2, 1.56, .14)); front('glass', box(-1, 1.2, 2.14, 1.4, .1)); front('glass', c => c.rect(0, 1, .025, 1.7), 0, 1); front('trim', c => c.rect(0, 1, .025, 1.7)); front('trim', box(-1, 2.7, 2.02, .29, .05)); front('trim', c => c.rect(0, 0, 1.3, .6)); front('gap', c => { c.moveTo(0, .64); c.lineTo(1.3, .64); }, .016); front('head', box(.74, .74, .2, .2, .09)); front('head', box(.97, .74, .2, .2, .09)); front('metal', c => c.arc(0, .86, .09, 0, 6.3), 0, 1); front('gap', c => c.arc(0, .86, .09, 0, 6.3), .02);
  for (const s of [-.5, .55]) front('trim', c => { c.moveTo(.1, 1.18); c.lineTo(.62 + s * .5, 1.72); }, .02);
  rear('metal', c => c.rect(0, 0, 1.3, 3.1)); rear('trim', box(-1, 2.12, 1.8, .56, .08)); rear('glass', box(-1, 2.2, 1.72, .4, .06)); rear('trim', c => c.rect(0, 0, 1.3, .56)); rear('gap', box(-1, .72, 1.84, 1.24, .04), .016); for (let y = .86; y < 1.5; y += .085) rear('gap', c => { c.moveTo(0, y); c.lineTo(.62, y); }, .035);
  for (const y of [1.02, 1.3]) rear('tail', c => c.arc(1.03, y + .08, .11, 0, 6.3)); rear('tail', c => c.arc(.95, 2.86, .06, 0, 6.3)); rear('head', c => c.arc(1.03, .84, .08, 0, 6.3), .02);
  if (right) { A.clearRect(0, h * .5, N * .25, h * .5); A.save(); A.fillStyle = '#000'; A.fillRect(0, h * .5, N * .25, h * .5); A.translate(N * .125, h * .75); A.scale(1, -1); A.fillStyle = '#f00'; A.font = `900 ${h * .2 | 0}px Overpass,Arial,sans-serif`; A.textAlign = 'center'; A.textBaseline = 'middle'; let s = 1; const w = A.measureText('M42 CROSSTOWN').width; s = N * .235 / w; A.scale(s, 1.7); A.fillText('M42 CROSSTOWN', 0, 0); A.restore(); }
}
/** Box truck: a cab with doors and a grille, a lettered box with a roll-up door. */
function truck(v) {
  const { side, front, rear, poly, F } = v, box = (x, y, w, t, r = .05) => c => c.roundRect(x, y, w, t, r);
  side('trim', poly([1.9, 1.5], [3.06, 1.46], [2.72, 2.24], [2.58, 2.36], [1.9, 2.36])); side('glass', poly([1.98, 1.56], [2.98, 1.53], [2.68, 2.18], [2.54, 2.29], [1.98, 2.29])); side('glass', c => c.rect(2.62, 1.4, .05, 1), 0, 1);
  side('gap', poly([1.9, 1.1], [1.9, 2.4], [2.6, 2.4], [2.8, 2.24], [3.1, 1.5], [3.05, 1.1]), .016); side('gap', box(2, 1.32, .22, .05, .02)); side('metal', box(2.01, 1.33, .2, .03, .01)); side('trim', c => c.rect(1.7, 0, 2.1, .56)); side('trim', c => c.arc(2.5, .46, .58, 0, 6.3), .09); side('head', poly([F, .92], [3.42, .94], [3.38, 1.12], [F, 1.14]));
  letters(v, 'HUDSON', -1, 2.62, .92, '#00f'); letters(v, 'MOVING & STORAGE', -1, 1.92, .36, '#00f'); side('metal', c => c.rect(-3.7, 1.34, 5.35, .16)); for (let x = -3.1; x < 1.6; x += .6) side('gap', c => { c.moveTo(x, .95); c.lineTo(x, 3.44); }, .01); for (let x = -3.4; x < 1.6; x += .3) for (const y of [.93, 3.48]) side('gap', c => c.arc(x, y, .014, 0, 6.3));
  front('trim', poly([0, 1.5], [.98, 1.52], [.86, 2.3], [0, 2.38])); front('glass', poly([0, 1.56], [.92, 1.58], [.81, 2.24], [0, 2.32])); front('trim', box(-1, .82, 1.6, .42, .06)); for (let y = .88; y < 1.2; y += .075) front('metal', c => { c.moveTo(0, y); c.lineTo(.54, y); }, .022); front('head', box(.68, .9, .34, .22, .06)); front('trim', c => c.rect(0, 0, 1.2, .74)); front('gap', c => { c.moveTo(0, 1.32); c.lineTo(1, 1.28); }, .014); front('metal', c => c.arc(0, 1.28, .05, 0, 6.3));
  rear('trim', box(-1, .98, 2.04, 2.36, .03), .05); for (let y = 1.3; y < 3.3; y += .36) rear('gap', c => { c.moveTo(0, y); c.lineTo(1.0, y); }, .02); rear('gap', c => c.rect(-.1, 1.04, .22, .06)); rear('tail', c => c.rect(1.07, .92, .1, .34)); rear('tail', c => c.rect(1.05, 3.42, .1, .05)); rear('tail', c => c.rect(0, 3.42, .1, .05));
}
export const uCar = { value: null };
const arr = f => `float[9](${[0, 1, 2, 3, 0, 2, 3, 3].map(i => f(TYPES[i]).toFixed(3)).join()},`;
/** Fragment helpers. A is the first sheet, B the second. */
export const CARF = lite => `precision highp sampler2DArray;uniform sampler2DArray uCar;varying vec3 vD,vNo;flat varying vec4 vDm;
const float SF[9]=${arr(T => T.seat[0] / T.L)}.33);const float SR[9]=${arr(T => T.seat[1] / T.L)}9.);const float BL[9]=${arr(T => prep(T).S(0) / T.H)}.41);const float WS[9]=${arr(T => T.ws / T.L)}.413);
void carMap(vec3 o,vec3 n,vec3 d,int k,out vec3 A,out vec3 B){vec2 s=vec2(clamp(o.x/d.x+.5,.002,.998),clamp(o.y/d.z,.004,.992)*.25);vec2 e=vec2(clamp(abs(o.z)*2./d.y,.004,.99)*.25+(o.x>0.?0.:.25),.25+clamp(o.y/d.z,.004,.992)*.25),t=vec2(.5+clamp(o.x/d.x+.5,.004,.996)*.5,.25+clamp(abs(o.z)*2./d.y,.004,.99)*.25);
 if(k==8&&o.z<0.&&o.x<1.6&&o.y>1.6&&o.y<3.2)s.x=.7333-s.x;if((k==4||k==5)&&o.z<0.&&abs(s.x-.5)<.075&&s.y>.25*(BL[k]-.31)&&s.y<.25*(BL[k]-.12))s.x=1.-s.x; // lettering reads the right way on both sides
 vec3 a=abs(n);bool S=a.z>a.x&&a.z>a.y*.62,E=a.x>a.y*.8;vec2 u=S?s:E?e:t,dx=S?dFdx(s):E?dFdx(e):dFdx(t),dy=S?dFdy(s):E?dFdy(e):dFdy(t);dx=clamp(dx,-.03,.03);dy=clamp(dy,-.03,.03);if(k==6&&S&&o.z>0.)k=7;A=textureGrad(uCar,vec3(u,float(k)),dx,dy).rgb;B=textureGrad(uCar,vec3(u+vec2(0.,.5),float(k)),dx,dy).rgb;}
float ball(vec3 o,vec3 d,vec3 c,vec3 r){vec3 p=(o-c)/r,q=d/r;float a=dot(q,q),b=dot(p,q),h=b*b-a*(dot(p,p)-1.);if(h<0.)return 99.;h=(-b-sqrt(h))/a;return h>0.?h:99.;}
/** Through the glass: seats, a driver, and the street on the far side. */
vec4 cabin(vec3 o,vec3 d,vec3 dm,int k,float who,float id){
 if(k==6){ // lit saloon, people in the seats
  float N=uTod.x,lit=who*(.13+.45*N);vec3 L=vec3(1.,.93,.8)*lit;${lite ? 'return vec4(L*.4*(.6+.4*step(.4,fract(o.x*.76)))+.012,0.);' : `
  float s=d.z>0.?1.:-1.,az=max(abs(d.z),1e-3);vec4 far=vec4(0.);float tw=(1.24*s-o.z)*s/az,tx=((d.x>0.?5.9:-5.6)-o.x)/(abs(d.x)<1e-3?1e-3:d.x),tc=((d.y>0.?2.72:.75)-o.y)/(abs(d.y)<1e-3?1e-3:d.y),t=min(tw,min(tx,tc));vec3 p=o+d*t;
  if(t==tc)far=vec4(d.y>0.?L*(1.4+2.2*step(abs(abs(p.z)-.62),.13)):L*.12,0.);else if(t==tx)far=vec4(L*.35+.01,0.);else far=p.y>1.5&&p.y<2.6&&abs(fract((p.x+5.45)/1.32)-.47)<.46?vec4(L*.16,1.):vec4(L*.42+.008,0.);
  for(int i=3;i>=0;i--){float z=(float(i)-1.5)*.62*s,q=(z-o.z)*s/az;if(q<=0.||q>t)continue;vec3 h=o+d*q;if(abs(h.x)>5.4)continue;float c=(h.x+9.)/.84,j=floor(c),x=(fract(c)-.5)*.84,r=fract(sin(j*12.9+float(i)*47.+id*3.1)*4375.5),y=h.y-.17;
   if(abs(x+.12)<.2&&y<1.62&&y>.8)far=vec4(vec3(.05,.12,.32)*(L*1.5+.05),0.);
   if(who>.5&&r>.42&&h.x<4.2){float st=step(.9,r)*.42;vec2 u=vec2(x-.04,y-1.62-st);vec3 cl=fract(r*17.)>.6?vec3(.45,.1,.08):fract(r*17.)>.3?vec3(.1,.13,.22):vec3(.3,.28,.24);if(length(vec2(u.x*1.15,u.y+.36))<.27)far=vec4(cl*(L*1.3+.05),0.);if(length(u*vec2(1.2,.95))<.125)far=vec4((u.y>.045?vec3(.05,.035,.03):fract(r*29.)>.5?vec3(.5,.31,.2):vec3(.2,.11,.07))*(L*1.4+.06),0.);}}
  return far;`}}
 ${lite ? 'return vec4(.012,.013,.015,0.);' : `if(k==8)dm.z=2.5;
 float L=dm.x,W=k==8?2.1:dm.y,H=dm.z,by=k==8?1.42:BL[k]*H,t=99.;vec3 c=vec3(0.),n=vec3(0.,1.,0.),p;float f=SF[k]*L,r=SR[k]*L,q;vec3 cloth=vec3(.05,.047,.045);
 for(int i=0;i<4;i++){float z=(i<2?-1.:1.)*W*.4;bool fr=(i&1)==0;float x=fr?f:r;if(x>L)continue;vec3 e=vec3(x-.24,by-.12,z);vec3 h=vec3(x-.27,by+.24,z);q=ball(o,d,e,vec3(.13,.36,.27));if(q<t){t=q;c=cloth;n=(o+d*q-e)/vec3(.13,.36,.27);}q=ball(o,d,h,vec3(.06,.1,.14));if(q<t){t=q;c=cloth;n=(o+d*q-h)/vec3(.06,.1,.14);}
  bool on=who>.5&&(i==0||(i==2&&fract(id*3.7)>.6)||(!fr&&fract(id*(5.1+float(i)))>.66));if(!on)continue;vec3 b=vec3(x-.06,by-.12,z),m=vec3(x,by+.24,z);float j=fract(id*(7.3+float(i)*3.1));
  q=ball(o,d,b,vec3(.17,.3,.23));if(q<t){t=q;c=j>.66?vec3(.06,.09,.16):j>.33?vec3(.17,.155,.135):vec3(.13,.03,.028);n=(o+d*q-b)/vec3(.17,.3,.23);}q=ball(o,d,m,vec3(.1,.13,.085));if(q<t){t=q;p=o+d*q-m;c=mix(vec3(.25,.145,.095),vec3(.09,.05,.033),step(.5,fract(j*5.)));if(p.y>.045||p.x<-.035)c=vec3(.03,.022,.018);n=p/vec3(.1,.13,.085);}}
 if(SF[k]>-1.){vec3 w=vec3(f+.42,by-.02,-W*.4);q=ball(o,d,w,vec3(.03,.17,.18));if(q<t){vec3 z=(o+d*q-w)/vec3(1.,.17,.18);if(length(z.yz)>.8){t=q;c=vec3(.02);}}}
 float tx=((d.x>0.?WS[k]*L+.02:k==8?1.8:-L*.46)-o.x)/(abs(d.x)<1e-3?1e-3:d.x),tz=((d.z>0.?W*.86:-W*.86)-o.z)/(abs(d.z)<1e-3?1e-3:d.z),te=min(tx>0.?tx:99.,tz>0.?tz:99.);
 if(t<te&&t<90.){n=normalize(n);return vec4(c*(.45+.55*max(n.y,0.)+.35*max(dot(n,-d),0.)),0.);}
 p=o+d*te;return p.y>by+.02&&p.y<H-.1?vec4(0.,0.,0.,1.):vec4(vec3(.022,.021,.02)*(p.y>H-.1?3.:1.),0.);`}}`;
/** Crumple: x along the car, front and back damage 0-3. */
export const CRUSH = `float cr(vec2 p){return fract(sin(dot(floor(p),vec2(12.98,78.23)))*43758.5);}
vec3 crush(vec3 p,float a,float b,float H){H=max(H,abs(p.x));float s=p.x>0.?a:b,k=s*smoothstep(H-1.,H,abs(p.x));if(k<=0.)return p;float n=sin(p.z*5.+p.y*2.)*.6+sin(p.z*2.3-p.y*5.)*.4;p.x-=sign(p.x)*k*(.10+.055*n);p.y+=k*.045*sin(abs(p.x)*7.+p.z*2.5)*smoothstep(.45,.8,p.y);p.z*=1.-k*.03*(1.+n);return p;}`;

import { M, decode, edgesNear, nice } from './map.js';
import { LANDS, passing } from './landmarks.js';
import { Sim, LANDMARKS, JOBS, dailyCourse } from './sim.js';
import { View } from './render.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id), money = v => '$' + Math.round(v).toLocaleString('en-US'), cl = (v, a, b) => Math.max(a, Math.min(b, v));
const BIKES = [
  { n: 'Beater', d: 'Gets you there', cost: 0, c: 0xff3d6e, j: 0xc8ff2e, b: 0xff7a1a, p: {} },
  { n: 'Bodega', d: 'Fills boost faster', cost: 4000, c: 0xffb12e, j: 0x3de0ff, b: 0xff3d6e, p: { boost: 1.5 } },
  { n: 'Track', d: 'Higher top speed', cost: 15000, c: 0xffffff, j: 0xff3b30, b: 0x20283a, p: { speed: 1.8 } },
  { n: 'Tarck', d: 'Turns sharper', cost: 40000, c: 0x3de0ff, j: 0xff5ab0, b: 0xffe04a, p: { turn: 1.18 } },
  { n: 'Tank', d: 'Shrugs off hits', cost: 90000, c: 0x7dff5a, j: 0xffffff, b: 0x6a5cff, p: { tough: 3.5 } },
  { n: 'Magnet', d: 'Pulls in cash', cost: 180000, c: 0xb58cff, j: 0xffb12e, b: 0x15181e, p: { magnet: 4, cash: 1.1 } },
  { n: 'Gold', d: 'All cash up 40%', cost: 400000, c: 0xffd000, j: 0x15181e, b: 0xffd000, p: { cash: 1.4, combo: 1 } },
];
const GOALS = [['near', 'Near misses in one ride', [15, 35, 70, 120]], ['drops', 'Drops in one ride', [2, 4, 7, 11]], ['takedowns', 'Cops wrecked in one ride', [2, 5, 10, 18]], ['escapes', 'Times you lost them in one ride', [1, 2, 4, 6]], ['topMult', 'Reach a multiplier of', [4, 7, 10, 12]], ['taxis', 'Taxis shaved in one ride', [6, 14, 28, 50]], ['airs', 'Ramps hit in one ride', [1, 3, 6, 10]], ['tricks', 'Tricks landed in one ride', [2, 6, 14, 30]], ['jobs', 'Special drops in one ride', [1, 2, 4, 7]]];
const KEY = 'brakeless1', save = { total: 0, best: 0, race: null, bike: 0, goals: {}, seen: '', rides: 0, mute: false, fp: false, gfx: 0, lv: -1 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
let course, raceMode = false, pickT = 0, sel = 0, cnt = 0; const now = new Date(), DAY = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate(), clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`, MEDAL = ['Gold', 'Silver', 'Bronze'], medalOf = t => MEDAL[course.medals.findIndex(m => t <= m)] || 'No medal';
let seen; const packSeen = () => { let s = ''; for (const b of seen) s += String.fromCharCode(b); save.seen = btoa(s); };

const snd = new Sound(); let sim, view, mode = 'load', freeze = 0, slow = 0, last = 0, shown = 0, copsNear = 0;
const keys = new Set(), touch = { steer: 0, skid: false, boost: false };
document.body.classList.toggle('muted', save.mute); snd.on = !save.mute;

function pop(html, cls = '', y = 0) { const box = $('pops'); while (box.childElementCount > 3) box.firstChild.remove(); const d = document.createElement('div'); if (cls === 'b2') box.querySelectorAll('.b2').forEach(e => e.remove()); d.className = cls; d.style.top = y + 'px'; d.innerHTML = html; box.append(d); d.addEventListener('animationend', () => d.remove()); setTimeout(() => d.remove(), 1200); }
let row = 0, cineT = 0; const cine = s => { cineT = Math.max(cineT, s); document.body.classList.add('cine'); };
function on(k, d) {
  if (!sim || sim.bot || mode !== 'ride') return; const p = sim.p;
  if (k === 'score') { if (d.big === 2) { pop(`${d.label}<small>+${money(d.v)}</small>`, 'b2', -40); } else pop(`${d.label}<small>+${money(d.v)}</small>`, d.big ? 'b1' : '', (row = (row + 1) % 3) * 38 + 46); }
  else if (k === 'near') { d.combo = sim.combo; if (d.tight) { slow = .13; view.shake = Math.max(view.shake, .35); } view.burst((p.x + d.x) / 2, (p.z + d.z) / 2, d.tight ? 9 : 4, [0xffffff, 0xc8ff2e, 0xffd35c], 6, .18); }
  else if (k === 'crash') { freeze = .09; slow = .5; view.shake = 1; view.burst(p.x, p.z, 16, [0xffffff, 0xff7a5c, 0xffd35c], 9); if (d.lost) { view.burst(p.x, p.z, Math.min(40, 8 + d.lost / 60), [0xd9ff66, 0xa8e02a], 8, .34); pop(`Dropped ${money(d.lost)}`, 'b1 bad', 0); } }
  else if (k === 'smash') { if ((d.pd || 99) < 60) { view.burst(d.x, d.z, 14, [0xffffff, 0xffb12e, 0xff5a2a], 9); view.shake = Math.max(view.shake, .6 - d.pd / 90); } }
  else if (k === 'glass') { view.glass(d); slow = Math.max(slow, .16); view.shake = Math.max(view.shake, .6); }
  else if (k === 'boom') { view.boom(d.x, d.z, d.pd < 70); if (d.pd < 70) { view.shake = Math.max(view.shake, 1.15 - d.pd / 90); if (d.pd < 40) { slow = Math.max(slow, .3); cine(.9); } } }
  else if (k === 'bounce') { slow = Math.max(slow, .14); view.shake = Math.max(view.shake, .55); view.burst(d.x, d.z, 12, [0xffffff, 0xffd35c, 0xbfe4ff], 8, .2, 1.4); if (p.bn > 2) cine(.6); }
  else if (k === 'prop') { const c = [[0xb5793f, 0xffa03a, 0x8a5628], [0x2a2748, 0x7ddf4a, 0xf4f0ff], [0xff6a1a, 0xffffff], [0xf4f0ff, 0xff4a6c], [0xff5a3c, 0xffb12e, 0x7ddf4a, 0xffe25c, 0xb06aff], [0xff2f7a, 0x27d3ff, 0xffffff]][d.k]; if (d.pd < 60) view.burst(d.x, d.z, d.me ? d.k === 4 ? 16 : 9 : 5, c, d.me ? 9 : 6, .24); if (d.me) view.shake = Math.max(view.shake, .3); }
  else if (k === 'jump') { if (d === 2) { slow = Math.max(slow, .22); cine(1); } }
  else if (k === 'wreck') { cine(.8); slow = .3; view.shake = .8; view.burst(d.x, d.z, 34, [0xffd35c, 0xff5a2a, 0xff2a3c, 0x3d6bff], 13, .4); }
  else if (k === 'smoke') view.bit(d.x, 1.2, d.z, Math.random() - .5, 2.5, Math.random() - .5, 0x8c84b8, .8, 1, 0);
  else if (k === 'kerb') view.jolt = .16;
  else if (k === 'steel') { view.jolt = Math.max(view.jolt || 0, d > 2 ? .15 : .08); if (d > 2) view.shake = Math.max(view.shake, .25); }
  else if (k === 'slick') { view.shake = Math.max(view.shake, .35); for (let i = 0; i < 8; i++) view.bit(p.x, .15, p.z, (Math.random() - .5) * 7, 1.5 + Math.random() * 2, (Math.random() - .5) * 7, 0xbfd0ff, .12, .4, 9); }
  else if (k === 'thud') { view.shake = Math.max(view.shake, .5 - (d.pd || 0) / 120); view.burst(d.x, d.z, 6, [0x9a92c8, 0x6f6796], 5, .2, .3); }
  else if (k === 'tyre') view.bit(d.x, .4, d.z, Math.random() - .5, 1.2, Math.random() - .5, 0xb8b0dd, .7, .7, 0);
  else if (k === 'scrape') { view.shake = Math.max(view.shake, .4); view.burst(d.x, d.z, 9, [0xffd35c, 0xffffff], 6, .15); }
  else if (k === 'kick') { view.burst(p.x, p.z, 12, d > .8 ? [0xff5ab0, 0xffffff] : [0x6ab8ff, 0xffffff], 7, .24, .3); view.shake = Math.max(view.shake, .25); }
  else if (k === 'coin') view.burst(p.x, p.z, 2, [0xd9ff66], 4, .18);
  else if (k === 'coffee') { pop('Coffee', '', 60); view.burst(p.x, p.z, 10, [0xffb12e], 7); }
  else if (k === 'deliver') { slow = .35; view.shake = .5; view.burst(p.x, p.z, 60, [0xc8ff2e, 0xffffff, 0xd9ff66, 0xff3d6e], 15, .38); pop(`${money(d.v)} banked`, 'b2', -40); if (d.job) pop(d.job.n, d.job.won ? 'b1' : 'b1 bad', 40); else if (d.gr) pop(d.gr > 1 ? 'Express delivery' : 'On time', 'b1', 40); if (sim.race) { const old = save.race?.splits?.[sim.drops - 1], x = sim.splits.at(-1); if (old) pop(`${x <= old ? '−' : '+'}${Math.abs(x - old).toFixed(1)}s`, x <= old ? 'b1' : 'b1 bad', 84); } }
  else if (k === 'cards') pickT = .5;
  else if (k === 'redline') { freeze = .07; slow = .25; view.shake = 1; view.wv = { x: p.x, z: p.z, r: 26, t: 0 }; view.burst(p.x, p.z, 40, [0xff2060, 0xffffff, 0xffb12e], 16, .4); pop('Redline', 'b2 hot', -40); }
  else if (k === 'helmet') { view.shake = .8; freeze = .06; pop('Helmet saved you', 'b1', 0); view.burst(p.x, p.z, 14, [0xffffff], 9); }
  else if (k === 'shock') { view.wv = { x: p.x, z: p.z, r: d, t: 0 }; }
  else if (k === 'finish') { finishRace(d); }
  else if (k === 'mult') { $('mult').animate([{ transform: 'scale(1.9)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); }
  else if (k === 'heat') pop('Heat rising', 'b1 bad', -30);
  else if (k === 'spotted') pop('Spotted', 'b1 bad', -30);
  else if (k === 'block') pop('Roadblock ahead', 'b1 bad', -30);
  else if (k === 'street') sign(d);
  else if (k === 'radio') { const r = $('radio'); r.textContent = d; r.classList.remove('on'); void r.offsetWidth; r.classList.add('on'); }
  else if (k === 'rain') pop('Rain<small>pays 25% more</small>', 'b1', -30);
  else if (k === 'thunder') view.flash = 1;
  else if (k === 'pitwarn') { pop(d.ms > 0 ? 'PIT right' : 'PIT left', 'b1 bad', -30); }
  else if (k === 'box') pop('Boxing you in', 'b1 bad', -30);
  else if (k === 'pit') { slow = .22; view.shake = .8; view.burst(d.x, d.z, 16, [0xffd35c, 0xffffff], 9); pop('Hold it!', 'b1 bad', 0); }
  else if (k === 'zone') pop(d.split('-')[0], 'b1', -80);
  else if (k === 'edge') { if (!(seen[d.id >> 3] & 1 << (d.id & 7))) { seen[d.id >> 3] |= 1 << (d.id & 7); sim.fresh = (sim.fresh || 0) + d.len; } }
  else if (k === 'busted') { finish(); }
  else if (k === 'spikewarn') pop('Hop the spikes', 'b1 bad', -30);
  else if (k === 'spiked') { const q = d || p; view.burst(q.x, q.z, 12, [0xffd35c, 0xffffff, 0xaab0b8], 7, .16, .3); if (!d) { view.shake = Math.max(view.shake, .8); slow = Math.max(slow, .2); pop('Flat tire', 'b1 bad', 0); } }
  else if (k === 'rim') { for (let i = 0; i < 2; i++) view.bit(p.x - Math.cos(p.h) * .8, .1, p.z - Math.sin(p.h) * .8, -Math.cos(p.h) * 4 + (Math.random() - .5) * 4, 1 + Math.random() * 2, -Math.sin(p.h) * 4 + (Math.random() - .5) * 4, 0xffb84a, .1, .35, 9); }
  else if (k === 'sealed') pop('Rolling again', 'b1', 0);
  else if (k === 'harm') { const e = $('djob'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); if (!d) pop('Broken', 'b1 bad', 20); }
  else if (k === 'back') { view.snap(p); view.shake = 0; }
  else if (k === 'sketchy') { view.shake = Math.max(view.shake, .7); view.burst(p.x, p.z, 8, [0xffd35c, 0xffffff], 5, .16); }
  else if (k === 'land') { view.shake = .55; for (let i = 0; i < 9; i++) { const a = i * .7; view.puff(p.x, .2, p.z, { vx: Math.cos(a) * 6, vz: Math.sin(a) * 6, vy: .4, s: .7, g: 2.6, l: .5, a: .3, c: 0xb9b0e0 }); } }
  if (k === 'near' || k !== 'score') snd.play(k, d);
}
function sign(e = sim.p.edge) { const s = $('sign'); if (s.textContent === e.name) return; s.textContent = e.name; s.classList.remove('flip'); void s.offsetWidth; s.classList.add('flip'); }

// ---- screens
const show = (...ids) => { for (const i of ['title', 'over', 'paused', 'hud', 'bpause', 'bview', 'pick']) $(i).hidden = !ids.includes(i); $('touch').hidden = !(ids.includes('hud') && mode === 'ride' && view.coarse); };
function bikes() {
  const box = $('bikes'); box.innerHTML = BIKES.map((b, i) => { const ok = save.total >= b.cost, c = '#' + b.c.toString(16).padStart(6, '0'); return `<button id="bike${i}" data-i="${i}" aria-pressed="${i === save.bike}" ${ok ? '' : 'disabled'}><svg viewBox="0 0 62 36" fill="none" stroke="${ok ? c : '#ffffff77'}" stroke-width="3"><circle cx="13" cy="24" r="10" stroke="#fff" stroke-width="2"/><circle cx="49" cy="24" r="10" stroke="#fff" stroke-width="2"/><path d="M13 24 22 8 42 8 29 24ZL29 24 20 4M16 4h8M49 24 42 5h6"/></svg>${b.n}<span>${ok ? b.d : money(b.cost) + ' earned'}</span></button>`; }).join('');
}
$('bikes').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; save.bike = +b.dataset.i; store(); bikes(); dress(); };
function dress() { const b = BIKES[save.bike]; for (const [m, c] of [['frameM', b.c], ['jacketM', b.j], ['bagM', b.b]]) { view.rider[m].color.setHex(c); } }
function attract() { mode = 'title'; if (save.rides && view?.pc && !save.gfx) { save.lv = view.lv; store(); } view.t0 = [0, 200, 505][save.rides % 3]; snd.playing = false; const l = LANDMARKS[Math.floor(Math.random() * 14)]; sim.reset({ x: l.x, z: l.z, bot: true }); warm(); view.snap(sim.p); bikes(); $('race').innerHTML = `Daily race<span>${save.race?.day === DAY ? 'Your best ' + clock(save.race.best) : course.pts[0].name + ' to ' + course.pts.at(-1).name}</span>`; view.ghost = null; show('title'); }
function warm() { for (let i = 0; i < 60 && view.world.update(sim.p.x, sim.p.z, save.fp ? 400 : 210, 3); i++); }
function setView(fp) { save.fp = !!fp; store(); sim.far = fp ? view.coarse ? 200 : 250 : 170; view.setFP(save.fp); sim.pk = null; document.body.classList.toggle('fp', save.fp); $('vtop').setAttribute('aria-pressed', !save.fp); $('vfp').setAttribute('aria-pressed', save.fp); $('bview').title = $('bview').ariaLabel = (save.fp ? 'Overhead view' : 'First person view') + ' (V)'; sim.refreshParked(true); if (mode !== 'load') warm(); }
const START = ['Times Square', 'Union Square', 'Astor Place', 'Herald Square', 'Canal Street', 'Columbus Circle', 'Flatiron', 'Washington Square', 'Apollo Theater', 'Grand Central'];
let phase = null;
/** Says so when the light has changed. */
function sky() { const h = view.night > .55 ? 'Night falls' : view.dawn > .55 ? 'First light' : view.night + view.dawn < .15 ? 'Golden hour' : phase; if (h !== phase) { if (phase) pop(h, 'b2', -40); phase = h; } }
function ride(race = false) {
  raceMode = race === true; snd.start(); snd.playing = true; $('bview').hidden = false; const l = raceMode ? course.pts[0] : LANDMARKS.find(x => x.name === START[save.rides % START.length]); save.rides++; store(); mode = 'ride'; sim.reset({ x: l.x, z: l.z, perk: BIKES[save.bike].p, race: raceMode ? course : null }); pickT = 0; view.t0 = raceMode ? 0 : [0, 200, 505][(save.rides + 2) % 3]; phase = null; view.ghost = raceMode && save.race?.day === DAY ? save.race.log : null; sim.fresh = 0; warm(); view.snap(sim.p); view.pv = -1; shown = 0; freeze = 0; slow = 0; $('pops').textContent = ''; $('sign').textContent = ''; keys.clear(); touch.steer = 0; touch.skid = touch.boost = false; show('hud', 'bpause', 'bview'); sign(); if (raceMode) { mode = 'count'; cnt = 2.1; } else pop(l.name, 'b2', -40); document.activeElement?.blur();
}
function finishRace(t) {
  mode = 'over'; overAt = performance.now(); packSeen(); const old = save.race?.day === DAY ? save.race : null, pb = !old || t < old.best, m = medalOf(t), pay = { Gold: 6000, Silver: 3000, Bronze: 1500 }[m] || 500, total0 = save.total; save.total += sim.bank + pay;
  if (pb) save.race = { day: DAY, best: t, splits: sim.splits, log: sim.log };
  $('ohead').textContent = pb && old ? 'New best' : 'Finished'; $('over').classList.add('win'); $('owhy').textContent = `${course.pts[0].name} to ${course.pts.at(-1).name}, ${(course.len / 1609).toFixed(1)} miles, cops the whole way.`;
  $('obig').textContent = clock(t); $('obest').textContent = `${m}. ` + (old ? pb ? `${(old.best - t).toFixed(1)}s faster than before.` : `${(t - old.best).toFixed(1)}s off your best.` : 'Your ghost is waiting for you now.');
  $('ostats').innerHTML = [...sim.splits.map((s, i) => [course.pts[i + 1].name, clock(s - (sim.splits[i - 1] || 0))]), ['Top speed', Math.round(sim.peak * 2.237) + ' mph'], ['Near misses', sim.near], ['Cops wrecked', sim.takedowns], ['Earned', money(sim.bank + pay)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('ogoals').innerHTML = MEDAL.map((n, i) => `<p class="${t <= course.medals[i] ? 'done' : ''}"><span>${n}</span><b>${clock(course.medals[i])}</b></p>`).join(''); unlockLine(total0); store();
  $('again').textContent = 'Race again'; snd.play('deliver'); snd.playing = false; slow = 0; setTimeout(() => { if (mode !== 'over') return; show('over'); drawTrace(); $('again').focus({ preventScroll: true }); }, 900);
}
function unlockLine(old) { const nx = BIKES.find(b => b.cost > save.total), got = BIKES.filter(b => b.cost > old && b.cost <= save.total).at(-1);
  $('ounlock').innerHTML = (got ? `<b style="color:var(--lime)">New bike unlocked: ${got.n}</b><br>` : '') + (nx ? `${money(nx.cost - save.total)} more unlocks ${nx.n}<div class="bar"><s style="width:${save.total / nx.cost * 100}%"></s></div>` : 'Every bike unlocked'); }
function cards() { mode = 'pick'; sel = 1; $('cards').innerHTML = sim.offer.map((c, i) => { const lv = Math.round((sim.up[c.k] || 0) / c.v); return `<button data-i="${i}" class="${i === sel ? 'sel' : ''}"><kbd>${i + 1}</kbd><b>${c.n}</b><span>${c.d}</span><i>${lv ? 'Level ' + (lv + 1) : 'New'}</i></button>`; }).join(''); show('hud', 'pick'); pickAt = performance.now(); }
let pickAt = 0; function pick(i) { if (mode !== 'pick' || performance.now() - pickAt < 260) return; const c = sim.take(i); if (!c) return; mode = 'ride'; slow = .35; snd.play('coffee'); show('hud', 'bpause', 'bview'); pop(c.n, 'b1', 0); last = performance.now(); const j = JOBS[sim.job.k]; if (j.n) setTimeout(() => { if (mode === 'ride') pop(`${j.n}<small>${j.say}</small>`, 'b2', -40); }, 700); }
function finish(quit) {
  pickT = 0; $('over').classList.remove('win'); $('again').textContent = raceMode ? 'Race again' : 'Ride again'; const kept = quit ? 0 : Math.round(sim.pot * (sim.up.bail || 0)); sim.bank += kept; sim.pot -= kept;
  mode = 'over'; freeze = 0; slow = 0; const s = sim, lost = Math.round(s.pot), old = save.total, rec = s.bank > save.best; save.total += s.bank; save.best = Math.max(save.best, s.bank); packSeen();
  $('ohead').textContent = quit ? 'Gave up' : 'Busted'; $('owhy').textContent = (quit ? 'You hung up the bag' : s.cause ? `You hit ${s.cause} and they closed in` : 'They boxed you in') + (lost ? `. ${money(lost)} never made it to the bank.` : '.');
  $('obig').textContent = money(s.bank); $('obest').textContent = rec && s.bank ? 'Banked. New best ride.' : `Banked. Best ride ${money(save.best)}.`;
  const mi = m => (m / 1609).toFixed(1) + ' mi', t = Math.floor(s.time), len = M.edges.reduce((a, e) => a + (seen[e.id >> 3] & 1 << (e.id & 7) ? e.len : 0), 0);
  $('ostats').innerHTML = [['Drops', s.drops], ['Time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Distance', mi(s.dist)], ['Top speed', Math.round(s.peak * 2.237) + ' mph'], ['Top combo', '×' + s.topMult], ['Near misses', s.near], ['Cops wrecked', s.takedowns], ['Landmarks found', `${(save.lands || []).length} of ${LANDS.length}`], ['Of Manhattan ridden', (len / M.totalLen * 100).toFixed(1) + '%']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const lv = k => save.goals[k] || 0; let h = '', shownG = 0; const order = GOALS.map((g, i) => GOALS[(i + save.rides) % GOALS.length]);
  for (const [k, n, t] of GOALS) if (lv(k) < t.length && s[k] >= t[lv(k)]) { const c = 500 * 3 ** lv(k); h += `<p class="done"><span>${n}: ${t[lv(k)]}</span><b>+${money(c)}</b></p>`; save.total += c; save.goals[k] = lv(k) + 1; shownG++; }
  for (const [k, n, t] of order) if (shownG < 3 && lv(k) < t.length && s[k] < t[lv(k)]) { h += `<p><span>${n}: ${t[lv(k)]}</span><b>${s[k]} so far</b></p>`; shownG++; }
  $('ogoals').innerHTML = h; unlockLine(old); store();
  snd.play('busted'); snd.playing = false; $('ohead').hidden = false; setTimeout(() => { if (mode !== 'over') return; show('over'); drawTrace(); $('again').focus({ preventScroll: true }); }, quit ? 0 : 750); overAt = performance.now();
}
let overAt = 0;
/** Your ride drawn on the real street map, turned so the avenues run straight up. */
function drawTrace() {
  const c = $('omap'), w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.scale(d, d); const a = -29 * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), rot = (X, Z) => [X * co - Z * si, X * si + Z * co], T = sim.trace, P = [];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < T.length; i += 2) { const q = rot(T[i], T[i + 1]); P.push(q); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const k = Math.min(w / Math.max(900, (x1 - x0) * 1.35), h / Math.max(1500, (y1 - y0) * 1.25)), ox = w / 2 - (x0 + x1) / 2 * k, oy = h / 2 - (y0 + y1) / 2 * k, tr = q => [q[0] * k + ox, q[1] * k + oy];
  x.lineCap = x.lineJoin = 'round'; for (const e of M.edges) { const q = tr(rot(e.mx, e.mz)); if (q[0] < -60 || q[0] > w + 60 || q[1] < -60 || q[1] > h + 60) continue; x.beginPath(); for (let i = 0; i < e.p.length; i += 2) x.lineTo(...tr(rot(e.p[i], e.p[i + 1]))); x.strokeStyle = seen[e.id >> 3] & 1 << (e.id & 7) ? '#a9b1ba' : '#3f464e'; x.lineWidth = Math.max(1, e.w * k * .7); x.stroke(); }
  const t0 = performance.now(), n = P.length; const base = document.createElement('canvas'); base.width = c.width; base.height = c.height; base.getContext('2d').drawImage(c, 0, 0);
  const an = () => { if (mode !== 'over') return; const u = Math.min(1, (performance.now() - t0) / 1300), m = Math.max(2, Math.floor(n * u)); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(base, 0, 0); x.scale(d, d); x.beginPath(); for (let i = 0; i < Math.min(m, n); i++) x.lineTo(...tr(P[i])); x.strokeStyle = '#c8ff2e'; x.lineWidth = 5; x.stroke(); const q = tr(P[Math.min(m, n) - 1]); x.fillStyle = '#ff2a3c'; x.beginPath(); x.arc(q[0], q[1], 9, 0, 7); x.fill(); if (u < 1) requestAnimationFrame(an); }; an();
}
let fms = 16.7; const GFX = ['Auto', 'Fast', 'Best'], grade = () => { view.grade(save.gfx); $('gset').textContent = 'Graphics: ' + GFX[save.gfx]; };
const pause = () => { if (mode !== 'ride') return; mode = 'paused'; if (!save.gfx) { save.lv = view.lv; store(); } snd.playing = false; $('gfps').textContent = Math.round(1000 / fms) + ' frames a second, detail ' + (7 - view.lv) + ' of 7'; show('paused', 'hud'); }, resume = () => { if (mode !== 'paused') return; mode = 'ride'; snd.start(); snd.playing = true; keys.clear(); show('hud', 'bpause', 'bview'); document.activeElement?.blur(); };

// ---- HUD
const mc = $('mini').getContext('2d'); let hudT = 0;
function hud(dt) {
  const s = sim, p = s.p; shown += (s.pot - shown) * Math.min(1, dt * 12); if (Math.abs(s.pot - shown) < 1) shown = s.pot; const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  set('pot', money(shown)); set('mult', '×' + s.mult); $('cfill').style.transform = `scaleX(${s.combo ? cl(s.comboT / 4.2, 0, 1) : 0})`; $('score').style.transform = `scale(${1 + Math.min(.12, Math.abs(s.pot - shown) / 1500)})`;
  [...$('heat').children].forEach((e, i) => e.classList.toggle('on', i < s.heat)); set('state', s.calm > 0 ? 'You lost them' : !s.seen && s.time > 6 ? `Out of sight ${Math.max(1, Math.ceil(6 - s.evade))}` : s.bank ? `${money(s.bank)} banked` : '');
  set('dname', s.drop.name); set('ddist', Math.max(0, Math.round(Math.hypot(s.drop.x - p.x, s.drop.z - p.z) * 3.281 / 10) * 10) + ' ft'); { const left = s.drop.par - (s.time - s.drop.t0); set('dtime', s.race ? clock(s.time) : left > 0 ? Math.ceil(left) + 's' : ''); $('drop').classList.toggle('late', !s.race && left < 6 && left > 0); } { const j = s.job, e = $('djob'), left = s.drop.par - (s.time - s.drop.t0); e.hidden = !j.k; if (j.k) { set('djob', j.k === 1 ? j.hp ? `Fragile ${j.hp}%` : 'Broken' : j.k === 2 ? left > 0 ? 'Hot food' : 'Cold' : j.k === 3 ? `Tricks ${Math.min(3, j.tr)} of 3` : 'Stolen'); e.classList.toggle('bad', j.k === 1 ? j.hp < 40 : j.k === 2 ? left <= 0 : false); } } set('mph', String(Math.round(p.v * 2.237))); document.body.classList.toggle('red', s.red > 0); $('arrow').style.transform = `rotate(${Math.atan2(s.drop.z - p.z, s.drop.x - p.x) - view.camH}rad)`;
  $('rfill').style.transform = `scaleX(${p.skid ? Math.min(1, p.kick / 1.1) : s.red > 0 ? s.red / s.redMax : s.redM})`; $('rfill').style.background = p.skid ? p.kick > .8 ? '#ff5ab0' : '#6ab8ff' : ''; $('bfill').style.transform = `scaleX(${p.boost})`; $('bust').style.opacity = s.bust > .05 ? 1 : 0; $('bustfill').style.transform = `scaleX(${cl(s.bust, 0, 1)})`;
  hudT -= dt; if (hudT > 0) return; hudT = .066;
  { const L = passing(p.x, p.z), F = save.lands ||= []; if (L && !F.includes(L.name)) { F.push(L.name); store(); s.add(300); pop(`${L.name}<small>${F.length} of ${LANDS.length} found</small>`, 'b1', -80); snd.play('escaped'); view.burst(p.x, p.z, 18, [0xffc24a, 0xffffff], 9, .24); } }
  const c = mc, S = 300, k = S / 440, a = -view.camH - Math.PI / 2, co = Math.cos(a) * k, si = Math.sin(a) * k, X = (x, z) => (x - p.x) * co - (z - p.z) * si + 150, Y = (x, z) => (x - p.x) * si + (z - p.z) * co + 172;
  c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(150, 150, 147, 0, 7); c.clip(); c.fillStyle = '#12161bc8'; c.fillRect(0, 0, S, S); c.lineCap = 'round'; c.strokeStyle = '#8e969f';
  for (const e of edgesNear(p.x, p.z, 290)) { c.lineWidth = e.w * k * .75; c.beginPath(); for (let i = 0; i < e.p.length; i += 2) c.lineTo(X(e.p[i], e.p[i + 1]), Y(e.p[i], e.p[i + 1])); c.stroke(); }
  for (const P of s.passes) { c.strokeStyle = ['#ffb050', '#ff5aa0', '#7fd0ff'][P.kind]; c.lineWidth = 6; c.beginPath(); c.moveTo(X(P.x - P.dx * 5, P.z - P.dz * 5), Y(P.x - P.dx * 5, P.z - P.dz * 5)); const f = P.len + 5; c.lineTo(X(P.x + P.dx * f, P.z + P.dz * f), Y(P.x + P.dx * f, P.z + P.dz * f)); c.stroke(); }
  const r = s.routePoints(700); if (r.length) { c.strokeStyle = '#c8ff2e'; c.lineWidth = 8; c.lineJoin = 'round'; c.beginPath(); c.moveTo(150, 172); for (const q of r) c.lineTo(X(...q), Y(...q)); c.stroke(); }
  const dot = (x, z, f, R) => { let u = X(x, z) - 150, v = Y(x, z) - 150; const l = Math.hypot(u, v); if (l > 134) { u *= 134 / l; v *= 134 / l; } c.fillStyle = f; c.beginPath(); c.arc(u + 150, v + 150, R, 0, 7); c.fill(); };
  for (const L of LANDS) if (L.b && !save.lands?.includes(L.name) && Math.hypot(L.b.cx - p.x, L.b.cz - p.z) < 330) dot(L.b.cx, L.b.cz, '#ffc24a', 7);
  dot(s.drop.x, s.drop.z, '#c8ff2e', 13); const bl = performance.now() % 450 < 225; for (const q of s.cops) if (q.state !== 'wreck') dot(q.x, q.z, bl ? '#ff2a3c' : '#3d6bff', 10); c.restore();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(150, 156); c.lineTo(162, 186); c.lineTo(150, 179); c.lineTo(138, 186); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(150, 150, 147, 0, 7); c.stroke();
}

// ---- input
const K = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 's', ArrowDown: 's', KeyS: 's', ArrowUp: 'b', KeyW: 'b', ShiftLeft: 'b', ShiftRight: 'b' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return; const k = K[e.code]; if (e.code === 'KeyM' && !e.repeat) return mute(); if (e.code === 'KeyV' && !e.repeat && ['title', 'ride', 'count'].includes(mode)) return setView(!save.fp); if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) return mode === 'ride' ? pause() : resume();
  if (k && mode !== 'ride') keys.add(e.code);
  if (mode === 'pick') { if (e.repeat) return; const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]; if (n !== undefined) pick(n); else if (k === 'l' || k === 'r') { sel = (sel + (k === 'l' ? 2 : 1)) % 3; [...$('cards').children].forEach((b, i) => b.classList.toggle('sel', i === sel)); } else if (e.code === 'Space' || e.code === 'Enter') pick(sel); e.preventDefault(); return; }
  if (mode === 'ride' || mode === 'count') { if (k) { keys.add(e.code); e.preventDefault(); } return; }
  if (!e.repeat && (e.code === 'Space' || e.code === 'Enter') && !(document.activeElement?.matches('#bikes button, .alt, #race, #views button, #corner button'))) { e.preventDefault(); if (mode === 'title') ride(); else if (mode === 'over' && performance.now() - overAt > 1000) ride(raceMode); else if (mode === 'paused') resume(); }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); pause(); }); document.addEventListener('visibilitychange', () => document.hidden && pause());
const held = c => { for (const k of keys) if (K[k] === c) return true; return false; };
{ const L = $('tL'), kn = $('knob'); let id = null, x0 = 0; L.onpointerdown = e => { id = e.pointerId; x0 = e.clientX; L.setPointerCapture(id); const r = L.getBoundingClientRect(); kn.style.left = x0 - r.left + 'px'; kn.style.top = e.clientY - r.top + 'px'; kn.style.opacity = 1; }; L.onpointermove = e => { if (e.pointerId !== id) return; const d = e.clientX - x0; touch.steer = cl(d / 46, -1, 1); if (Math.abs(d) > 60) x0 = e.clientX - Math.sign(d) * 60; kn.style.marginLeft = cl(d, -60, 60) + 'px'; }; L.onpointerup = L.onpointercancel = e => { if (e.pointerId === id) { id = null; touch.steer = 0; kn.style.opacity = 0; kn.style.marginLeft = 0; } };
  for (const [i, k] of [['tS', 'skid'], ['tB', 'boost']]) { const b = $(i); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); touch[k] = true; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = () => { touch[k] = false; b.classList.remove('on'); }; } }
document.addEventListener('contextmenu', e => e.preventDefault());
const mute = () => { save.mute = !save.mute; snd.mute(save.mute); document.body.classList.toggle('muted', save.mute); store(); };
$('gset').onclick = () => { save.gfx = ((save.gfx | 0) + 1) % 3; store(); grade(); fms = 16.7; $('gfps').textContent = 'Ride a block, then pause to see the difference'; };
$('bmute').onclick = e => { mute(); e.currentTarget.blur(); }; $('bpause').onclick = pause; $('bview').onclick = e => { setView(!save.fp); e.currentTarget.blur(); }; $('vtop').onclick = () => setView(false); $('vfp').onclick = () => setView(true); $('resume').onclick = resume; $('quit').onclick = () => { sim.alive = false; finish(true); }; $('play').onclick = () => ride(); $('race').onclick = () => ride(true); $('again').onclick = () => ride(raceMode); $('cards').onclick = e => { const b = e.target.closest('button'); if (b) pick(+b.dataset.i); }; $('garage').onclick = attract;
addEventListener('resize', () => { view?.size(); if (mode === 'over') drawTrace(); });

// ---- loop
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; const rdt = cl(raw / 1000, 0, .05); if (mode === 'load' || document.hidden) return; if (mode === 'ride' && raw < 2000) fms += (raw - fms) * Math.min(1, raw / 2500); view.pace(raw, mode === 'ride');
  let dt = rdt; if (mode === 'paused' || mode === 'pick' || mode === 'count') dt = 0; if (mode === 'count') { const a = Math.ceil(cnt / .7); cnt -= rdt; const b = Math.ceil(cnt / .7); if (a !== b || cnt + rdt >= 2.1) { snd.beep(b <= 0); pop(b > 0 ? b : 'Go', 'b2', -20); } if (cnt <= 0) mode = 'ride'; } if (pickT > 0 && mode === 'ride') { pickT -= rdt; dt *= .45; if (pickT <= 0) cards(); } if (freeze > 0) { freeze -= rdt; dt *= .04; } else if (slow > 0) { slow -= rdt; dt *= .4; }
  const inp = { steer: cl((held('r') ? 1 : 0) - (held('l') ? 1 : 0) + touch.steer, -1, 1), skid: held('s') || touch.skid, boost: held('b') || touch.boost };
  if (dt > 0) for (let i = 0, n = Math.ceil(dt * 110); i < n && mode !== 'over'; i++) sim.step(dt / n, inp, i ? 0 : dt); // steps match the display, so motion stays smooth at any refresh rate
  if (mode === 'title' && (!sim.alive || sim.time > 90)) attract();
  if (cineT > 0 && (cineT -= rdt) <= 0 || cineT > 0 && mode !== 'ride') { cineT = 0; document.body.classList.remove('cine'); }
  view.draw(sim, dt, rdt, mode === 'title'); if (mode === 'ride' || mode === 'count') { hud(rdt); sky(); } snd.update(sim, view);
}
async function boot() {
  const b = $('play'); try {
    const r = await fetch('map.json'); if (!r.ok) throw Error(r.status); const rd = r.body.getReader(), parts = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; b.style.setProperty('--p', Math.min(30, n / 33363 * 30) + '%'); }
    decode(JSON.parse(await new Blob(parts).text()));
    seen = new Uint8Array(Math.ceil(M.edges.length / 8)); try { const s = atob(save.seen); for (let i = 0; i < Math.min(s.length, seen.length); i++) seen[i] = s.charCodeAt(i); } catch { }
    if (!BIKES[save.bike] || BIKES[save.bike].cost > save.total) save.bike = 0;
    course = dailyCourse(DAY); if (save.race && save.race.day !== DAY) save.race = null; sim = new Sim(on); view = new View($('c')); grade(); dress(); setView(save.fp); attract(); let got = 0; await view.real(() => b.style.setProperty('--p', 30 + ++got / 14 * 70 + '%')); $('race').hidden = false; view.lv = Math.max(0, save.lv); await view.prewarm(sim); if (save.gfx) grade(); else if (save.lv < 0) { view.bench(sim); save.lv = view.lv; store(); } b.disabled = false; b.textContent = 'Ride'; last = performance.now(); window.__g = { snd, get sim() { return sim; }, view, get mode() { return mode; }, course, get pickT() { return pickT; }, ride, save }; requestAnimationFrame(frame);
  } catch (e) { console.error(e); b.textContent = /webgl|context/i.test(e.message) ? 'This browser has 3D graphics turned off' : 'The map didn’t load. Reload to try again.'; }
}
boot();

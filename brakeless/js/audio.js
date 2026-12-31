// Everything is synthesised: a drift-phonk loop that gains layers with heat and combo, plus effects.
export class Sound {
  constructor() { this.on = true; this.step = 0; this.heat = 0; this.flow = 0; this.want = 0; this.night = 0; this.dawn = 0; this.playing = false; }
  start() {
    if (this.ac) { this.ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const ac = this.ac = new A();
    this.out = ac.createGain(); this.out.gain.value = this.on ? .8 : 0; const cmp = ac.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 6; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; this.out.connect(cmp).connect(lim).connect(ac.destination);
    this.mus = ac.createGain(); this.mus.gain.value = .75; this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.dk = ac.createGain(); this.mus.connect(this.lp).connect(this.dk).connect(this.out); this.pad = ac.createGain(); this.pad.connect(this.mus);
    this.fx = ac.createGain(); this.fx.gain.value = .6; this.fx.connect(this.out);
    const n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    const ws = this.shape = ac.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * 3.2); ws.curve = c; { const h = ac.createBiquadFilter(), g = ac.createGain(); h.type = 'highpass'; h.frequency.value = 62; g.gain.value = .3; ws.connect(h).connect(g).connect(this.mus); }
    { // the street as a room: a few hard slaps off the facades, then a tail
      const L = Math.floor(ac.sampleRate * 1.5), ir = ac.createBuffer(2, L, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let y = 0; for (let i = 0; i < L; i++) { const u = i / ac.sampleRate, k = Math.min(.85, .3 + u * .7); y = y * k + (Math.random() * 2 - 1) * (1 - k); q[i] = y * Math.exp(-u * 4.2) * Math.min(1, u * 40); } for (const [u, a] of [[.021, .5], [.047, .38], [.083, .27], [.131, .17]]) q[Math.floor((u + c * .0037) * ac.sampleRate)] += a; }
      const cv = ac.createConvolver(); cv.buffer = ir; this.rev = ac.createGain(); this.rev.gain.value = 0; this.fx.connect(this.rev).connect(cv); this.wetIn = ac.createGain(); this.wetIn.gain.value = .55; this.wetIn.connect(cv); this.musS = ac.createGain(); this.musS.gain.value = .5; this.musS.connect(cv); const o = ac.createGain(); o.gain.value = .9; cv.connect(o).connect(this.out);
    }
    const loop = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = n; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.fx); s.start(); return { g, b }; };
    this.wind = loop('bandpass', 700, .6); this.skid = loop('bandpass', 1500, 2.5); this.rotor = loop('lowpass', 160, 1); this.rainN = loop('highpass', 1900, .3); this.hum = loop('lowpass', 420, .4);
    this.tyre = loop('bandpass', 260, .7); this.chain = loop('bandpass', 3100, 5); this.far = loop('lowpass', 115, .5); this.vent = loop('bandpass', 240, 6); this.crowd = loop('bandpass', 700, 1.6);
    const pan = to => { const p = ac.createStereoPanner?.() || ac.createGain(); p.connect(to); return p; };
    { const d = ac.createDelay(.3), f = ac.createGain(), b = ac.createBiquadFilter(); this.echo = ac.createGain(); this.echo.gain.value = 0; d.delayTime.value = .083; f.gain.value = .48; b.type = 'lowpass'; b.frequency.value = 2600; this.fx.connect(this.echo).connect(d).connect(b).connect(f).connect(d); b.connect(this.out); } // hard walls close by
    this.eng = Array.from({ length: 4 }, () => { // the vehicles nearest to you: engine, exhaust and tires
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), n1 = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(), p = pan(this.fx); o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = ng.gain.value = 0; n1.buffer = n; n1.loop = true; nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = .5;
      o.connect(f); o2.connect(f); f.connect(g).connect(p); n1.connect(nf).connect(ng).connect(p); o.start(); o2.start(); n1.start(0, Math.random()); return { o, o2, f, g, nf, ng, p, c: null }; });
    this.sir = [0, 1].map(i => { const o = ac.createOscillator(); o.type = 'sawtooth'; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = .8; const g = ac.createGain(), p = ac.createStereoPanner?.() || ac.createGain(); g.gain.value = 0; o.connect(f).connect(g).connect(p).connect(this.fx); o.start(); return { o, g, i, p }; });
    this.next = ac.currentTime + .05; this.timer = setInterval(() => this.sched(), 40);
  }
  mute(m) { this.on = !m; if (this.ac) this.out.gain.setTargetAtTime(m ? 0 : .8, this.ac.currentTime, .03); }
  env(g, t, a, d) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .003); g.gain.exponentialRampToValueAtTime(.0006, t + d); }
  osc(type, f0, f1, t, a, d, to) { const o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d * .7); this.env(g, t, a, d); o.connect(g).connect(to || this.fx); o.start(t); o.stop(t + d + .02); }
  hiss(type, f, t, a, d, to, q = 1) { const s = this.ac.createBufferSource(), b = this.ac.createBiquadFilter(), g = this.ac.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; this.env(g, t, a, d); s.connect(b).connect(g).connect(to || this.fx); s.start(t, Math.random() * .5); s.stop(t + d + .02); }
  sched() {
    const ac = this.ac; if (ac.state !== 'running') return; if (this.next < ac.currentTime - .3) this.next = ac.currentTime + .05;
    while (this.next < ac.currentTime + .16) { if (this.playing) this.tick(this.step, this.next); this.step = (this.step + 1) % 128; this.next += 60 / (138 + this.heat * 3) / 4; }
  }
  tick(i, t0) {
    const s = i % 16, bar = Math.floor(i / 16), H = this.heat, M = this.mus, t = t0 + (s % 2 ? .011 : 0); if (i % 64 === 0 && this.mood !== this.want) { if (this.mood !== undefined) { this.hiss('highpass', 4200, t, .22, 1.6, this.musS); this.osc('sine', 70, 34, t, .5, 1.2, M); } this.mood = this.want; } // the hour changes the tune, on the beat
    const D = this.mood, root = [[0, 0, -4, -2, 0, 0, 3, -2], [0, 0, -4, -4, 5, 5, -2, -2], [3, 3, -2, -2, 0, 0, -4, -4]][D][bar], hz = n => 55 * 2 ** (n / 12), ch = root === 0 || root === 5 ? [0, 3, 7, 10] : root === -2 ? [0, 4, 7, 14] : [0, 4, 7, 11], hot = H > 2 || this.red;
    const kick = (D === 1 && !hot ? [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0] : [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, bar % 2])[s]; if (kick) { this.osc('sine', 190, 46, t, .55, .2, M); this.hiss('bandpass', 3200, t, .3, .02, M, .8); this.osc('triangle', hz(root + 12), hz(root + 12) * .97, t, .8, D ? .5 : .34, this.shape); const g = this.pad.gain; g.setValueAtTime(.35, t); g.linearRampToValueAtTime(1, t + .26); }
    if (D === 1 && !hot ? s === 8 : s === 4 || s === 12) { this.hiss('bandpass', D === 1 ? 1300 : 1700, t, 1.3, D === 1 ? .24 : .17, M, .7); this.hiss('highpass', 5000, t, .5, .11, M); if (D) this.hiss('bandpass', 1900, t, .22, .3, this.musS, .7); }
    if (bar === 7 && s > 11 && (H > 0 || this.flow > .15)) this.hiss('bandpass', 1500 + s * 60, t, .25 + (s - 11) * .2, .07, M, .9);
    if (H > 0 || this.flow > .15) { if (s % 2 === 0 || H > 2 && s % 4 === 3) this.hiss('highpass', 8500, t, s % 4 === 2 ? .5 : .24, s % 4 === 2 ? .09 : .035, M); }
    if (D && s === 0) this.chord(ch.map(n => hz(n + root + (D === 1 ? 24 : 36))), t, 60 / (138 + H * 3) * 4, D === 1 ? .075 : .065, D === 1 ? 900 : 2000);
    const mel = [[0, 3], [3, 3], [6, 7], [8, 10], [10, 7], [11, 5], [14, 3]], mel2 = [[0, 12], [2, 10], [4, 7], [6, 10], [8, 3], [10, 5], [12, 7], [14, 10]];
    if (D === 0 || hot) { if (H > 0) for (const [k, n] of bar % 4 === 3 ? mel2 : mel) if (k === s) this.bell(hz((D === 2 ? ch[[0, 3, 5, 7, 10, 12].indexOf(n) % 4] + (n > 9 ? 12 : 0) : n) + root + 36), t, .5 + this.flow * .2); }
    else if (D === 1) { const k = [[0, 2], [3, 1], [6, 0], [11, 3], [14, 1]].find(q => q[0] === s); if (k && bar % 2 === 0) { const f = hz(ch[k[1]] + root + 48); this.osc('triangle', f, f, t, .3, .5, this.musS); this.osc('triangle', f, f, t, .22, .7, M); } }
    else if (s % 2 === 0) { const f = hz(ch[[0, 2, 1, 3, 2, 1, 3, 2][s >> 1]] + root + (s % 8 === 6 ? 48 : 36)); this.osc('triangle', f, f, t, .26, .22, M); this.osc('sine', f * 2, f * 2, t, .1, .4, this.musS); }
    if (this.flow > .4 && s % 2) { const f = hz(ch[(i >> 1) % 4] % 12 + root + 48); this.osc('square', f, f, t, .07, .09, M); }
    if (this.red && s % 2 === 0) { const n = hz([12, 15, 19, 24, 22, 19, 15, 10][s >> 1] + (D === 2 ? 0 : root) + 36); this.osc('sawtooth', n, n, t, .15, .13, M); }
    if (H > 3 && s % 4 === 0) this.osc('sawtooth', hz(root + 24), hz(root + 24), t, .11, .2, M);
  }
  /** A held chord that swells in and breathes with the kick. */
  chord(F, t, d, a, cut) { const ac = this.ac, f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut * .5, t); f.frequency.linearRampToValueAtTime(cut * (1 + this.flow), t + d * .6); f.frequency.linearRampToValueAtTime(cut * .6, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + d * .18); g.gain.setValueAtTime(a, t + d * .8); g.gain.linearRampToValueAtTime(0, t + d * 1.12); for (const x of F) for (const c of [-7, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = x; o.detune.value = c; o.connect(f); o.start(t); o.stop(t + d * 1.15); } f.connect(g).connect(this.pad); }
  /** Pull the music down for a moment so a big hit lands. */
  duck(a, d) { const g = this.dk.gain, t = this.ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(a, t, .015); g.setTargetAtTime(1, t + d, .35); }
  /** The city beyond the street you are on. */
  city(s, live, t, set) {
    const N = this.night, W = this.dawn, p = s.p, wet = s.rain || 0; set(this.far.g.gain, live ? .16 + .05 * N : 0, .5); set(this.vent.g.gain, live ? .012 + .02 * N : 0, .8); set(this.rev.gain, live ? s.hall ? .5 : .13 + .09 * N + .06 * wet : 0, .3);
    let k = 0; if (live) for (const q of s.peds) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 16) k += 1 - d / 16; } set(this.crowd.g.gain, Math.min(.1, k * .03) * (.55 + .45 * Math.sin(t * 9.7) * Math.sin(t * 4.3 + 1)), .05); set(this.crowd.b.frequency, 620 + 260 * Math.sin(t * 6.1) * Math.sin(t * 2.3), .05);
    if (!live || t < (this.ct ??= t + 3)) return; const r = Math.random(), pan = this.ac.createStereoPanner?.() || this.ac.createGain(); if (pan.pan) pan.pan.value = Math.random() * 1.6 - .8; pan.connect(this.wetIn); setTimeout(() => pan.disconnect(), 9000); this.ct = t + (W > .5 ? 1.2 + Math.random() * 3 : 3 + Math.random() * 7);
    if (W > .5 && wet < .3 && r < .75) { let u = t + .02; const f = 2900 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 5); for (let i = 0; i < n; i++) { this.osc('sine', f * (1 + Math.random() * .25), f * (.8 + Math.random() * .5), u, .1, .07 + Math.random() * .06, pan); u += .09 + Math.random() * .08; } } // birds at first light
    else if (N > .5 && r < .4 && !s.cops.some(c => c.state === 'chase' && c.pd < 60)) { const o = this.ac.createOscillator(), g = this.ac.createGain(), d = 6; o.type = 'triangle'; o.frequency.setValueAtTime(560, t); for (let i = 1; i <= 6; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 980 : 560, t + i * d / 6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + d * .4); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g).connect(pan); o.start(t); o.stop(t + d); } // a siren, blocks away
    else if (r < .7) { const f = 300 + Math.random() * 160, a = .1, n = Math.random() < .4 ? 2 : 1; for (let i = 0; i < n; i++) for (const m of [1, 1.26]) this.osc('sawtooth', f * m, f * m, t + i * .28, a, .16 + Math.random() * .3, pan); } // someone leaning on a horn
    else { this.hiss('lowpass', 95, t, .9, 3.2, pan, 2); this.hiss('bandpass', 2600, t + .8, .03, 1.4, pan, 14); } // a train under the grates
  }
  bell(f, t, a) { const b = this.ac.createBiquadFilter(), g = this.ac.createGain(); b.type = 'bandpass'; b.frequency.value = f * 2.6; b.Q.value = 1.2; this.env(g, t, a, .24); for (const m of [1, 1.48]) { const o = this.ac.createOscillator(); o.type = 'square'; o.frequency.value = f * m; o.connect(b); o.start(t); o.stop(t + .26); } b.connect(g).connect(this.mus); }
  update(s, view) {
    if (!this.ac) return; const t = this.ac.currentTime, p = s.p, live = this.playing && s.alive; const set = (g, v, k = .08) => Number.isFinite(v) && g.setTargetAtTime(v, t, k);
    this.night = view?.night || 0; this.dawn = view?.dawn || 0; this.want = this.night > .5 ? 1 : this.dawn > .4 ? 2 : 0; this.heat = s.heat; this.red = s.red > 0; this.flow = Math.min(1, (s.mult - 1) / 8);
    set(this.lp.frequency, !live ? 500 : p.down ? 350 : s.evade > .8 || s.calm > 0 ? 1100 : 7000 + this.flow * 9000, .15);
    set(this.wind.g.gain, live ? Math.min(.3, p.v / 95) + (p.boosting ? .15 : 0) : 0); set(this.wind.b.frequency, 400 + p.v * 38);
    set(this.skid.g.gain, live && p.skid && p.y <= 0 ? .1 + Math.min(.3, Math.abs(p.slip) * .3) : 0, .03); set(this.skid.b.frequency, 1100 + p.kick * 900);
    set(this.rainN.g.gain, live ? (s.rain || 0) * .13 + (s.wet || 0) * Math.min(.1, p.v / 300) : 0, .3); set(this.hum.g.gain, live ? (s.rain || 0) * .22 : 0, .3);
    set(this.rotor.g.gain, live && s.heli ? .5 + .4 * Math.sin(t * 70) : 0, .02);
    const near = s.cops.filter(c => c.state === 'chase').sort((a, b) => a.pd - b.pd); this.sir.forEach(({ o, g, i }) => { const c = near[i]; set(g.gain, live && c && !c.quiet ? .15 / (1 + (c.pd / 22) ** 1.6) : 0); const w = i ? Math.sin(t * 13) * .5 + .5 : (t * .38) % 1, tri = i ? w : Math.abs(w * 2 - 1); if (c) set(o.frequency, (620 + tri * 720) * (1 + ((c.ppd ?? c.pd) - c.pd) * .02), .03); if (c) { c.ppd = c.pd; this.place(this.sir[i].p, c, p, t); } });
    // rolling: the tire sings with speed, the chain ticks over with the pedals
    const roll = live && p.y <= 0 && !p.down; set(this.tyre.g.gain, roll ? Math.min(.34, p.v * .012) * (1 - .4 * (s.wet || 0)) : 0, .04); set(this.tyre.b.frequency, 150 + p.v * 17); set(this.chain.g.gain, live && !p.skid && !p.down ? Math.min(.05, p.v * .0022) * (.55 + .45 * Math.sin(t * Math.min(26, p.v * 1.1))) : 0, .02);
    set(this.echo.gain, live && s.hall ? .55 : 0, .12);
    this.traffic(s, live, t, set); this.city(s, live, t, set);
  }
  /** Where a sound comes from, left to right, as heard from the saddle. */
  place(n, c, p, t) { if (!n.pan) return; const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), side = (dz * Math.cos(p.h) - dx * Math.sin(p.h)) / Math.max(3, d); if (side === side) n.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, side)), t, .05); }
  traffic(s, live, t, set) {
    const p = s.p, L = []; if (live) for (const T of [s.traffic, s.cops]) for (const c of T) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 42 && !c.dead) L.push([d, c]); } L.sort((a, b) => a[0] - b[0]); L.length = Math.min(4, L.length);
    const want = L.map(q => q[1]); for (const e of this.eng) if (e.c && !want.includes(e.c)) { e.c = null; e.d = 0; set(e.g.gain, 0, .06); set(e.ng.gain, 0, .06); }
    for (const [d, c] of L) {
      const e = this.eng.find(q => q.c === c) || this.eng.find(q => !q.c); if (!e) continue; const fresh = e.c !== c; e.c = c;
      const v = Math.abs(c.v || 0), big = c.kind > 3, a = 1 / (1 + (d / 6.5) ** 2), dt = t - (e.t ?? t), cls = !fresh && dt > .001 ? Math.max(-45, Math.min(45, (e.d - d) / dt)) : e.cls || 0; e.cls = fresh ? 0 : (e.cls || 0) + (cls - (e.cls || 0)) * .25; e.d = d; e.t = t;
      const bend = 343 / (343 - e.cls), gear = v % 9 / 9, f = (big ? 34 : 52) * (1 + v * .03 + gear * .45) * bend; set(e.o.frequency, f, fresh ? .001 : .05); set(e.o2.frequency, f * .5, fresh ? .001 : .05); set(e.f.frequency, 170 + v * 26 + 500 * a, .06);
      set(e.g.gain, a * (big ? .42 : .26), .06); set(e.ng.gain, a * Math.min(.5, (v + p.v * .35) * .017) * (1 + (s.wet || 0)), .06); set(e.nf.frequency, (500 + v * 45) * bend, .06); this.place(e.p, c, p, t);
      const rel = Math.hypot((c.vx ?? Math.cos(c.h) * c.v) - Math.cos(p.h) * p.v, (c.vz ?? Math.sin(c.h) * c.v) - Math.sin(p.h) * p.v); if (!fresh && d < 5.5 && rel > 9 && e.cls <= 0 && e.was > 0) this.whoosh(c, p, t, Math.min(.5, rel / 60), big ? 420 : 760); e.was = e.cls;
    }
    // parked cars and posts flick past the ear
    if (live && p.v > 11 && t > (this.wt || 0)) { const co = Math.cos(p.h), si = Math.sin(p.h); for (const c of s.parked) { const dx = c.x - p.x, dz = c.z - p.z, f = dx * co + dz * si; if (f < .6 && f > -.6 && Math.abs(dx * si - dz * co) < 3.6) { this.whoosh(c, p, t, Math.min(.2, p.v / 130), 980); this.wt = t + .11; break; } } }
  }
  whoosh(c, p, t, a, f) { const s = this.ac.createBufferSource(), b = this.ac.createBiquadFilter(), g = this.ac.createGain(), n = this.ac.createStereoPanner?.() || this.ac.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(f * 1.5, t); b.frequency.exponentialRampToValueAtTime(f * .5, t + .22); g.gain.setValueAtTime(.0005, t); g.gain.linearRampToValueAtTime(a, t + .05); g.gain.exponentialRampToValueAtTime(.0005, t + .24); this.place(n, c, p, t); s.connect(b).connect(g).connect(n).connect(this.fx); s.start(t, Math.random() * .5); s.stop(t + .26); }
  beep(go) { if (!this.ac) return; const t = this.ac.currentTime + .02; this.osc('square', go ? 1320 : 660, go ? 1320 : 660, t, .22, go ? .5 : .16); }
  play(k, d) {
    if (!this.ac || !this.playing) return; const t = this.ac.currentTime, P = [0, 3, 5, 7, 10], hit = { crash: [.3, .5], boom: [.35, .5], redline: [.25, .6], busted: [.15, 1.2], glass: [.5, .25], shock: [.5, .3] }[k]; if (hit) this.duck(...hit); const note = n => 440 * 2 ** ((P[n % 5] + 12 * Math.floor(n / 5)) / 12);
    if (k === 'near') { this.hiss('bandpass', d.tight ? 2600 : 1500, t, .5, .22, null, 1.2); const n = Math.min(14, d.combo); this.osc('triangle', note(n), note(n), t, .28, .2); if (d.tight) this.osc('triangle', note(n + 2), note(n + 2), t + .06, .28, .25); }
    else if (k === 'coin') this.osc('square', note(4 + Math.min(d, 11)), note(4 + Math.min(d, 11)) * 1.01, t, .055, .09);
    else if (k === 'coffee') [0, 2, 4].forEach((n, i) => this.osc('triangle', note(n + 3), note(n + 3), t + i * .05, .25, .18));
    else if (k === 'kick') { this.hiss('bandpass', 900, t, .6, .4); this.osc('sawtooth', 110, 420, t, .18, .3); }
    else if (k === 'deliver') [0, 2, 4, 7, 9].forEach((n, i) => { this.osc('triangle', note(n), note(n), t + i * .07, .35, .4); this.osc('square', note(n) * 2, note(n) * 2, t + i * .07, .06, .3); });
    else if (k === 'crash') { this.hiss('lowpass', 900, t, 1, .5); this.osc('sine', 190, 38, t, .9, .5); this.hiss('highpass', 3000, t + .05, .4, .3); }
    else if (k === 'smash') { const a = .7 / (1 + (d.pd || 20) / 18); this.hiss('lowpass', 1400, t, a, .35); this.osc('square', 120, 50, t, a * .4, .16); }
    else if (k === 'scrape') this.hiss('bandpass', 3200, t, .35, .16, null, 3);
    else if (k === 'honk') { const a = .1 / (1 + (d.pd || 10) / 12), f = d.kind > 2 ? 210 : 370; for (const m of [1, 1.26]) { this.osc('sawtooth', f * m, f * m, t, a, .3); } }
    else if (k === 'redline') { this.osc('sawtooth', 90, 900, t, .4, .7); [0, 4, 7, 12].forEach((n, i) => this.osc('square', 440 * 2 ** (n / 12), 440 * 2 ** (n / 12), t + .1 + i * .06, .16, .5)); this.hiss('highpass', 2500, t, .5, .8); }
    else if (k === 'shock') { this.osc('sine', 260, 36, t, .9, .45); this.hiss('lowpass', 1200, t, .6, .3); }
    else if (k === 'helmet') this.osc('triangle', 900, 500, t, .5, .2);
    else if (k === 'thud') this.osc('sine', 120, 45, t, .5 / (1 + (d.pd || 0) / 20), .16);
    else if (k === 'steel') { const a = d > 2 ? .5 : .24; for (const m of [1, 2.76, 5.4]) this.osc('triangle', (d > 2 ? 190 : 410) * m, (d > 2 ? 186 : 402) * m, t, a / (1 + m * .7), d > 2 ? .3 : .13); this.osc('sine', d > 2 ? 85 : 130, 50, t, a, .1); if (d > 2) this.osc('triangle', 230, 220, t + .07, .22, .18); }
    else if (k === 'slick') this.hiss('bandpass', 1300, t, .5, .32, null, 4);
    else if (k === 'kerb') this.osc('sine', 90, 50, t, .35, .09);
    else if (k === 'thunder') { this.hiss('lowpass', 150, t + d, 1, 2.6, null, .6); this.hiss('lowpass', 420, t + d, .5, .7); this.osc('sine', 60, 28, t + d, .6, 1.6); }
    else if (k === 'pitwarn') for (const i of [0, 1, 2]) this.osc('square', 980, 980, t + i * .13, .14, .07);
    else if (k === 'pit') { this.hiss('bandpass', 2200, t, .6, .35, null, 2); this.osc('sine', 150, 50, t, .7, .25); }
    else if (k === 'radio') { this.hiss('bandpass', 2400, t, .16, .06, null, 2); const n = Math.min(9, d.split(' ').length + 1); for (let i = 0; i < n; i++) { const f = 150 + Math.random() * 90; this.osc('sawtooth', f, f * .85, t + .08 + i * .1, .045, .08); this.hiss('bandpass', 900 + Math.random() * 1100, t + .08 + i * .1, .1, .08, null, 5); } this.hiss('bandpass', 2800, t + .12 + n * .1, .14, .05, null, 2); }
    else if (k === 'hop') this.osc('sine', 260, 520, t, .22, .14);
    else if (k === 'bounce') { this.osc('sine', 95, 340, t, .7, .22); this.hiss('bandpass', 700, t, .55, .14, null, 2); this.osc('square', 180, 90, t, .16, .1); }
    else if (k === 'glass') { this.hiss('highpass', 5200, t, .7, .45); for (let i = 0; i < 9; i++) { const f = 2200 + Math.random() * 3800; this.osc('triangle', f, f * .97, t + Math.random() * .4, .09, .16); } this.osc('sine', 120, 45, t, .6, .2); }
    else if (k === 'boom') { const a = 1 / (1 + (d.pd || 10) / 45); this.osc('sine', 130, 24, t, a, 1.1); this.hiss('lowpass', 520, t, a, 1.3); this.hiss('bandpass', 1900, t, a * .5, .3); }
    else if (k === 'prop') { const a = (d.me ? .5 : .22) / (1 + (d.pd || 0) / 20); this.hiss('bandpass', [1100, 500, 900, 1600, 1200, 2400][d.k], t, a, .13, null, 1.4); this.osc('square', 210 - d.k * 18, 80, t, a * .3, .09); }
    else if (k === 'screech') { const a = .4 / (1 + (d.pd || 20) / 22); this.hiss('bandpass', 2300, t, a, .7, null, 9); this.hiss('bandpass', 1750, t + .05, a * .7, .6, null, 9); }
    else if (k === 'jump') this.osc('sine', 220, 660, t, .3, .3);
    else if (k === 'trick') { this.osc('triangle', note(4 + d * 2), note(4 + d * 2), t, .22, .12); this.hiss('bandpass', 1500, t, .18, .12, null, 2); }
    else if (k === 'spikewarn') { this.osc('square', 880, 880, t, .12, .07); this.osc('square', 880, 880, t + .11, .12, .07); }
    else if (k === 'spiked') { const a = 1 / (1 + (d?.pd || 0) / 25); this.osc('sine', 160, 40, t, .7 * a, .16); this.hiss('highpass', 3800, t, .5 * a, .7); }
    else if (k === 'rim') this.osc('square', 95 + Math.random() * 30, 60, t, .07, .05);
    else if (k === 'harm') { for (let i = 0; i < 3; i++) this.osc('triangle', 2600 + Math.random() * 1500, 2300, t + i * .03, d ? .1 : .2, .12); if (!d) this.hiss('highpass', 4200, t, .4, .3); }
    else if (k === 'sketchy') { this.hiss('bandpass', 1900, t, .4, .3, null, 7); this.osc('square', 150, 70, t, .2, .14); }
    else if (k === 'land') this.osc('sine', 130, 50, t, .6, .16);
    else if (k === 'mult') this.osc('square', note(d), note(d) * 2, t, .1, .16);
    else if (k === 'heat') { this.osc('sawtooth', 300, 900, t, .16, .45); this.osc('sawtooth', 300, 900, t + .3, .16, .45); }
    else if (k === 'escaped') [7, 4, 2, 0].forEach((n, i) => this.osc('triangle', note(n), note(n), t + i * .09, .3, .5));
    else if (k === 'busted') { this.osc('sawtooth', 220, 40, t, .5, 1.2, this.fx); this.hiss('lowpass', 500, t, .9, .9); }
  }
}

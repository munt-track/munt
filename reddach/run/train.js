// Running maths, season facts and the plan builder. No page code in here, so it can be tested alone.

// Seed times at the 2026 state meet: fastest, 9th, and last athlete in the field, by class (seconds).
// From the qualifier lists CHSAA published on May 11, 2026.
export const STATE_2026 = {"B":{"100":{"1":[10.96,11.6,11.6],"2":[10.75,11.16,11.59],"3":[10.74,11.05,11.2],"4":[10.57,10.78,10.93],"5":[10.4,10.73,10.85]},"200":{"1":[22.29,23.88,23.88],"2":[21.72,22.6,23.38],"3":[21.57,22.37,22.61],"4":[21.62,21.94,22.28],"5":[20.92,21.62,22.03]},"400":{"1":[51.35,54.21,54.21],"2":[49.34,51.42,52.48],"3":[47.8,49.6,51.11],"4":[47.85,49.65,50.26],"5":[47.66,48.42,49.49]},"800":{"1":[119.1,127.85,129.04],"2":[116.35,121.3,123.92],"3":[113.6,118.97,120.36],"4":[109.89,114.53,116.28999999999999],"5":[112.91,114.47,115.95]},"1600":{"1":[266.98,296.77,298.95],"2":[260.18,274.71,281.75],"3":[263.23,271.2,273.40999999999997],"4":[246.61,251.29,254.65],"5":[248.42,254.22,257.72]},"3200":{"1":[604.77,682.34,692.15],"2":[563.17,618.79,630.83],"3":[568.31,592.04,601.82],"4":[536.1,561.52,573.38],"5":[537.68,554.5,572.47]}},"G":{"100":{"1":[12.28,13.29,13.29],"2":[12.48,12.95,13.21],"3":[12.11,12.78,13.01],"4":[11.76,12.26,12.43],"5":[11.63,12.08,12.5]},"200":{"1":[25.29,27.27,27.27],"2":[25.94,26.59,27.3],"3":[25.02,26.1,26.93],"4":[23.81,25.24,25.91],"5":[23.82,24.7,25.6]},"400":{"1":[57.48,63.32,63.32],"2":[57.83,61.07,63.1],"3":[56.18,59.89,61.76],"4":[54.81,58.55,59.68],"5":[54.29,57.04,58.08]},"800":{"1":[140.88,149.63,150.43],"2":[133.63,144.37,147.92000000000002],"3":[135.28,140.75,143.99],"4":[128.99,135.88,137.81],"5":[130.6,134.11,137.91]},"1600":{"1":[315.6,352.64,356.68],"2":[300.66,320.38,331.13],"3":[293.95,316.89,323.79],"4":[286.57,301.92,306.29],"5":[293.09000000000003,300.48,302.99]},"3200":{"1":[714.87,817.04,836.22],"2":[669.73,710.6,746.99],"3":[620.18,698.24,722.06],"4":[619.64,665.74,680.54],"5":[633.41,648.02,659.31]}}};
// From the CHSAA 2026-27 and 2027-28 sport calendars.
export const SEASONS = [
  { id: "t27", sport: "track", name: "Track state 2027", practice: "2027-03-01", contest: "2027-03-11", date: "2027-05-20", dates: "May 20-22, 2027" },
  { id: "x27", sport: "xc", name: "XC state 2027", practice: "2027-08-09", contest: "2027-08-19", regionals: "2027-10-23", date: "2027-10-30", dates: "October 30, 2027" },
  { id: "t28", sport: "track", name: "Track state 2028", practice: "2028-02-28", contest: "2028-03-09", date: "2028-05-18", dates: "May 18-20, 2028" },
];

/* ---------- dates (plain yyyy-mm-dd text, so time zones can't shift a day) ---------- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const weekday = s => (day(s).getDay() + 6) % 7; // Monday = 0
export const monday = s => addDays(s, -weekday(s));
export const nice = (s, long) => day(s).toLocaleDateString("en-US", long ? { weekday: "long", month: "long", day: "numeric" } : { month: "short", day: "numeric" });

/* ---------- times ---------- */
export function clock(sec, tenths = false) {
  const t = tenths ? Math.round(sec * 10) / 10 : Math.round(sec), m = Math.floor(t / 60), s = t - m * 60;
  return m ? `${m}:${(s < 10 ? "0" : "") + (tenths ? s.toFixed(1) : s)}` : tenths ? s.toFixed(1) : String(s);
}
export const exact = s => { const m = Math.floor(s / 60), r = (s - m * 60).toFixed(2); return m ? `${m}:${r.padStart(5, "0")}` : r; };
const MILE = 1609.34;

/* ---------- fitness: the Daniels and Gilbert formula ---------- */
const cost = v => -4.6 + 0.182258 * v + 0.000104 * v * v;
const share = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
const speedAt = vo2 => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + vo2))) / (2 * 0.000104);
export function fitness(meters, sec) {
  if (meters === 800) { meters = 1600; sec *= 2.2; } // the formula is off for races under about 3.5 minutes
  const t = sec / 60;
  return cost(meters / t) / share(t);
}
export function predict(vdot, meters) {
  if (meters === 800) return predict(vdot, 1600) / 2.2;
  let lo = 60, hi = 7200;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; fitness(meters, mid) > vdot ? lo = mid : hi = mid; }
  return lo;
}
// Seconds per mile, except where a lap time is asked for.
export function paces(vdot) {
  const at = p => MILE / speedAt(vdot * p) * 60, mile = predict(vdot, 1600) / 1600 * MILE;
  return { easy: [at(0.71), at(0.6)], tempo: at(0.88), interval: at(0.975), rep: mile };
}
export const lap = (pace, meters) => pace * meters / MILE;

/* ---------- sprints: everything comes from a 200 and a 400 estimate ---------- */
export function sprint(meters, sec) {
  const t200 = meters === 100 ? sec * 2.04 : meters === 200 ? sec : sec / 2.2;
  const known = { 100: t200 / 2.04, 200: t200, 400: t200 * 2.2 };
  known[meters] = sec;
  return known;
}
const at = (meters, race, sec, effort) => meters / (race / sec * effort);

/* ---------- plan ---------- */
export const GROUPS = { distance: "Distance (1600, 3200, 5K)", middle: "800", sprint: "Sprints (100, 200, 400)" };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const half = x => Math.round(x * 2) / 2;

// Which part of training a week belongs to, counting back from the goal week (0).
export function phase(weeksOut) { return weeksOut < 2 ? "taper" : weeksOut < 6 ? "sharpen" : weeksOut < 12 ? "build" : "base"; }
export const PHASES = {
  base: "Base: build easy miles and stay healthy.", build: "Build: harder workouts, steady miles.",
  sharpen: "Sharpen: race speed, a bit less volume.", taper: "Taper: rest up and stay quick.",
};

export function weeklyMiles(p, i, total) {
  const cap = Math.max(p.miles, Math.min(p.miles * 1.6, p.group === "middle" ? 38 : [28, 38, 48, 55][clamp(p.years, 0, 3)]));
  let top = p.miles, miles = p.miles;
  for (let w = 1; w <= i; w++) {
    const easyWeek = w % 4 === 3;
    if (!easyWeek && phase(total - 1 - w) !== "taper") top = Math.min(cap, top * 1.07);
    miles = easyWeek ? top * 0.8 : top;
  }
  const ph = phase(total - 1 - i);
  if (ph === "sharpen") miles *= 0.9;
  if (ph === "taper") miles = top * (total - 1 - i ? 0.7 : 0.5);
  return Math.max(6, half(miles));
}

function distanceWork(kind, W, P, i, ph, p) {
  const n = (meters, share, min, max) => clamp(Math.round(W * share * MILE / meters), min, max);
  if (kind === "tempo") {
    const reps = clamp(Math.round(W * 0.1 * P.tempo / 60 / 5), 2, ph === "taper" ? 2 : 6);
    return i % 2 ? { title: `Tempo: ${reps} × 5 min`, how: `${clock(P.tempo)} per mile, 1 min jog between. Hard but controlled: you could say a short sentence.` }
      : { title: `Tempo: ${clamp(reps * 5, 10, 25)} min steady`, how: `${clock(P.tempo)} per mile without stopping. Don't race it.` };
  }
  if (kind === "hills") return i % 2 ? { title: `Hills: ${clamp(4 + Math.floor(i / 2), 4, 8)} × 45 sec`, how: "Strong uphill, walk or jog down. Tall posture, quick feet. If it's icy, do 6 × 1 min on, 1 min off on clear ground." }
    : { title: "Fartlek: 8 × 1 min on, 1 min easy", how: `The fast minutes are about ${clock(P.interval)} per mile. Go by effort on hills or snow.` };
  if (kind === "interval") {
    const d = p.group === "middle" ? [600, 400, 800][i % 3] : [800, 1000, 1200][i % 3], r = n(d, 0.08, 3, d > 800 ? 5 : 8);
    return { title: `Intervals: ${r} × ${d} m`, how: `${clock(lap(P.interval, d))} each (${clock(lap(P.interval, 400))} per lap), ${d > 800 ? "3" : "2"} min jog between. The last one should match the first.` };
  }
  const d = p.group === "middle" ? [200, 300, 400][i % 3] : [400, 200, 300][i % 3], r = ph === "taper" ? 4 : n(d, 0.05, 4, 10);
  return { title: `Speed: ${r} × ${d} m`, how: `${clock(lap(P.rep, d))} each, jog the same distance between. Fast and relaxed, never a sprint.` };
}
const SPRINT = {
  accel: (s, i) => ({ title: `Starts: ${clamp(5 + i % 3, 5, 7)} × 30 m`, how: "Full speed, walk back, then 2 to 3 min rest. Quality only: stop when you slow down." }),
  fly: () => ({ title: "Top speed: 4 × 20 m flying", how: "Build up for 30 m, then fly for 20 m. 4 min rest. Relax the face and hands." }),
  tempo: s => ({ title: "Tempo: 8 × 200 m", how: `${clock(at(200, 200, s[200], 0.72))} each, 2 min walk between. Smooth, not fast.` }),
  endurance: (s, i) => i % 2 ? { title: "Speed endurance: 3 × 150 m", how: `${clock(at(150, 200, s[200], 0.94), true)} each, 6 to 8 min rest.` }
    : { title: "Long speed: 2 × 300 m", how: `${clock(at(300, 400, s[400], 0.93), true)} each, 8 to 10 min rest.` },
};
const STRENGTH = "Then 15 min strength: squats, lunges, calf raises, planks.";

const REST = { kind: "rest", title: "Rest", how: "Sleep and eat well. CHSAA doesn't allow team practice on Sundays." };
// p: { group, miles, days, years, start, goal: {date, name}, meets: [dates], vdot | sprint }
export const planWeeks = p => Math.max(1, daysBetween(monday(p.start), monday(p.goal.date)) / 7 + 1);
export function planWeek(p, i) {
  const total = planWeeks(p), out = total - 1 - i, ph = phase(out), first = addDays(monday(p.start), i * 7);
  const spr = p.group === "sprint", W = spr ? 0 : weeklyMiles(p, i, total);
  // Which weekdays are used. Tuesday and Thursday are the hard days, Saturday is the long one.
  const use = [0, 1, 3, 5, 2, 4].slice(0, clamp(p.days, 3, 6)), days = [];
  const P = spr ? null : paces(p.vdot);
  const tue = { base: "tempo", build: "interval", sharpen: i % 2 ? "interval" : "rep", taper: "rep" }[ph];
  const thu = { base: "hills", build: "tempo", sharpen: "tempo", taper: "tempo" }[ph];
  for (let d = 0; d < 7; d++) {
    const date = addDays(first, d);
    let x;
    if (!use.includes(d)) x = d === 6 ? { ...REST } : { ...REST, how: "A walk or easy bike is fine." };
    else if (spr) {
      const [a, b, c] = { base: ["accel", "tempo", "tempo"], build: ["accel", "endurance", "tempo"], sharpen: ["fly", "endurance", "accel"], taper: ["accel", "fly", "accel"] }[ph];
      x = d === 1 ? { kind: "hard", ...SPRINT[a](p.sprint, i) } : d === 3 ? { kind: "hard", ...SPRINT[b](p.sprint, i) } : d === 5 ? { kind: "hard", ...SPRINT[c](p.sprint, i) }
        : { kind: "easy", title: d === 0 ? "Drills and strength" : "Easy day", how: d === 0 ? `10 min jog, skips, high knees, 4 relaxed 60s. ${STRENGTH}` : "15 min easy jog and light stretching." };
    } else if (d === 1 || d === 3) x = { kind: "hard", ...distanceWork(d === 1 ? tue : thu, W, P, i, ph, p) };
    else if (d === 5) x = { kind: "long", title: "Long run", how: `${clock(P.easy[0])} to ${clock(P.easy[1])} per mile. You should be able to talk the whole way.` };
    else x = { kind: "easy", title: "Easy run", how: `${clock(P.easy[0])} to ${clock(P.easy[1])} per mile. ${d === 0 ? STRENGTH : "Finish with 4 × 20 sec strides."}` };
    days.push({ date, ...x });
  }
  // Fit the week around races.
  const races = new Set([...(p.meets || []), p.goal.date]);
  for (const x of days) {
    const raceIn = n => races.has(addDays(x.date, n));
    if (races.has(x.date)) Object.assign(x, { kind: "race", title: x.date === p.goal.date ? p.goal.name : "Meet day", how: spr ? "Warm up well, race, cool down." : "15 min jog, drills and strides, then race. Jog 10 min after." });
    else if (raceIn(1) && x.kind !== "rest") Object.assign(x, { kind: "easy", title: "Pre-meet", how: spr ? "Short warm-up, 3 starts, done." : "Short and easy with 4 strides. Pack your bag tonight.", short: true });
    else if (x.date > p.goal.date && x.kind !== "rest") Object.assign(x, { kind: "easy", title: "Easy or more racing", how: "Season's nearly done. Jog if you're not racing.", short: true });
    else if ((raceIn(2) || raceIn(-1)) && (x.kind === "hard" || x.kind === "long")) Object.assign(x, { kind: "easy", title: spr ? "Easy day" : "Easy run", how: spr ? "Jog, drills and stretching." : `${clock(P.easy[0])} to ${clock(P.easy[1])} per mile. The race is the hard day this week.` });
  }
  if (!spr) { // share out the miles
    const w = x => x.kind === "rest" ? 0 : x.kind === "long" ? 1.5 : x.kind === "hard" ? 1.15 : x.short ? 0.5 : 1;
    const sum = days.reduce((a, x) => a + w(x), 0);
    for (const x of days) if (w(x)) x.miles = clamp(half(W * w(x) / sum), 1, x.kind === "long" ? 13 : 9);
  }
  return { index: i, total, first, phase: ph, miles: spr ? 0 : Math.round(days.reduce((a, x) => a + (x.miles || 0), 0)), days };
}
// A bad day changes the next ones: pain means no running, tiredness means no hard work.
export function adapt(x, log, today) {
  const recent = Object.keys(log).filter(k => k <= today && k <= x.date && log[k].feel).sort().pop();
  if (!recent || recent === x.date || x.date < today || log[x.date] || x.kind === "rest") return x;
  const gap = daysBetween(recent, x.date), feel = log[recent].feel;
  if (feel === "hurt" && gap <= 3) return { ...x, kind: "rest", miles: 0, changed: true, title: "No running", how: `You logged pain on ${nice(recent)}. Rest, or bike or swim if it's pain-free. Tell your coach or athletic trainer.` };
  if (feel === "tired" && gap <= 2 && (x.kind === "hard" || x.kind === "long")) return { ...x, kind: "easy", changed: true, miles: x.miles && Math.max(1, half(x.miles * 0.7)), title: "Easy instead", how: "You logged being tired, so the hard session is off. Go easy and get to bed early." };
  return x;
}

/* ---------- race splits ---------- */
export function splits(meters, sec) {
  if (meters === 5000) { const m = sec / 5000 * MILE; return [["Mile 1", m], ["Mile 2", 2 * m], ["Mile 3", 3 * m], ["Finish", sec]]; }
  if (meters === 800) { const a = sec / 2 - Math.max(0.8, sec * 0.008); return [["400", a], ["800", sec]]; } // the first lap of a good 800 is a little quicker
  return Array.from({ length: meters / 400 }, (_, i) => [String((i + 1) * 400), sec / meters * 400 * (i + 1)]);
}

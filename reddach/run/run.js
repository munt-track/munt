import * as T from "./train.js?v=2";
import { answer, stateLine } from "./coach.js?v=2";

const $ = id => document.getElementById(id);
const KEY = "reddach-run"; // apart from the chat's own settings
let data; try { data = JSON.parse(localStorage.getItem(KEY)); } catch {}
data = { profile: null, results: [], meets: [], log: {}, ...data };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} };
const today = () => T.iso(new Date());
const make = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, onclick) => { const b = make("button", text); b.type = "button"; b.onclick = onclick; return b; };
const label = m => m === 5000 ? "5K" : m + " m";
const { clock, lap } = T;

/* ---------- reading times ---------- */
const DIST = [800, 1600, 3200, 5000], SPR = [100, 200, 400];
const LIMITS = { 100: [9.5, 25], 200: [19, 55], 400: [43, 130], 800: [100, 360], 1600: [220, 900], 3200: [480, 1920], 5000: [780, 3000] };
const fill = (el, list, pick) => { el.replaceChildren(...list.map(m => new Option(label(m), m))); if (list.includes(pick)) el.value = pick; };
function readTime(d, m, s) {
  const dist = +$(d).value, mm = $(m).value.trim() || "0", ss = $(s).value.trim().replace(",", ".") || "0";
  if (!/^\d+$/.test(mm) || !/^\d+(\.\d+)?$/.test(ss) || (+mm && +ss >= 60)) return { error: "Enter the time as minutes and seconds." };
  const sec = +mm * 60 + +ss, [lo, hi] = LIMITS[dist];
  if (!sec) return { error: "Enter your time." };
  return sec < lo || sec > hi ? { error: `${clock(sec, sec < 60)} doesn't look right for ${label(dist)}. Check the event and time.` } : { dist, sec };
}

/* ---------- athlete ---------- */
const isSprint = () => data.profile.group === "sprint";
// Best recent result sets the paces: the last 90 days, or the newest one if all are older.
function current() {
  const ok = data.results.filter(r => SPR.includes(r.dist) === isSprint());
  if (!ok.length) return null;
  const newest = ok.reduce((a, r) => r.date > a.date ? r : a), recent = ok.filter(r => T.daysBetween(r.date, newest.date) <= 90);
  const score = r => isSprint() ? -T.sprint(r.dist, r.sec)[200] : T.fitness(r.dist, r.sec);
  return recent.reduce((a, r) => score(r) > score(a) ? r : a);
}
function athlete() {
  const p = data.profile, r = current();
  const vdot = isSprint() ? 0 : T.fitness(r.dist, r.sec), sprint = isSprint() ? T.sprint(r.dist, r.sec) : null;
  return { ...p, meets: data.meets, vdot, sprint, paces: vdot ? T.paces(vdot) : null };
}
const weekOf = date => { const p = athlete(), i = T.daysBetween(T.monday(p.start), T.monday(date)) / 7; return i < 0 || i >= T.planWeeks(p) ? null : T.planWeek(p, i); };
const dayPlan = date => { const w = weekOf(date), x = w?.days[T.weekday(date)]; return x && T.adapt(x, data.log, today()); };
const describe = x => `${x.title}${x.miles ? `, ${x.miles} mi` : ""}`;

/* ---------- profile form ---------- */
const group = () => new FormData($("profile")).get("group");
function groupChanged(pick) {
  const s = group() === "sprint";
  fill($("rdist"), s ? SPR : DIST, pick ?? (s ? 200 : 1600)); $("milesbox").hidden = s;
}
$("profile").onchange = e => { if (e.target.name === "group") { groupChanged(); $("rmin").value = $("rsec").value = ""; } if (e.target.id === "cls") leagueChanged(); if (e.target.id === "goal") $("own").hidden = $("goal").value !== "own"; };
// The CHSAA class is optional. It adds Colorado's season dates and state times.
function leagueChanged() {
  const on = !!$("cls").value, keep = $("goal").value;
  $("goal").replaceChildren(new Option(on ? "My own race" : "A race I pick", "own"), ...(on ? T.SEASONS.filter(s => s.date > today()).map(s => new Option(`${s.name} (${s.dates})`, s.id)) : []));
  if ([...$("goal").options].some(o => o.value === keep)) $("goal").value = keep;
  $("sexbox").hidden = !on; $("own").hidden = $("goal").value !== "own";
}
function showSetup() {
  const p = data.profile;
  $("gdate").min = today();
  if (p) {
    document.querySelector(`[name=group][value=${p.group}]`).checked = true;
    const r = current(); groupChanged(r?.dist);
    if (r) { $("rmin").value = Math.floor(r.sec / 60) || ""; $("rsec").value = +(r.sec % 60).toFixed(2); }
    $("miles").value = p.miles || ""; $("days").value = p.days; $("years").value = p.years; $("cls").value = p.cls; $("sex").value = p.sex; leagueChanged();
    if ([...$("goal").options].some(o => o.value === p.goalId)) $("goal").value = p.goalId;
    if (p.goalId === "own") { $("gname").value = p.goal.name; $("gdate").value = p.goal.date; }
  } else { groupChanged(); leagueChanged(); }
  $("own").hidden = $("goal").value !== "own";
  $("app").hidden = true; $("setup").hidden = false; $("edit").hidden = !p; $("edit").textContent = "Cancel"; scrollTo(0, 0);
}
$("profile").onsubmit = e => {
  e.preventDefault();
  const fail = t => { $("bad").textContent = t; };
  const g = group(), r = readTime("rdist", "rmin", "rsec"), miles = +$("miles").value, own = $("goal").value === "own";
  if (r.error) return fail(r.error);
  if (g !== "sprint" && !(miles >= 3 && miles <= 80)) return fail("Enter how many miles you run in a normal week, from 3 to 80.");
  if (own && !($("gdate").value > today())) return fail("Pick a race date after today.");
  const season = T.SEASONS.find(s => s.id === $("goal").value);
  const goal = own ? { name: $("gname").value.trim() || "Goal race", date: $("gdate").value } : { name: season.name.replace(/ \d+$/, ""), date: season.date };
  if (T.daysBetween(today(), goal.date) > 550) return fail("Pick a race within the next 18 months.");
  fail("");
  const old = data.profile, same = old && old.group === g && old.miles === miles && old.goal.date === goal.date && old.goal.date >= today();
  data.profile = { group: g, miles: g === "sprint" ? 0 : miles, days: +$("days").value, years: +$("years").value, cls: $("cls").value, sex: $("sex").value,
    goalId: $("goal").value, goal, sport: own ? (g === "distance" ? "" : "track") : season.sport, start: same ? old.start : today() };
  const now = old && current();
  if (!now || now.dist !== r.dist || Math.abs(now.sec - r.sec) > 0.01) data.results.push({ date: today(), dist: r.dist, sec: r.sec });
  save(); talk = []; open("plan");
};
$("edit").onclick = () => $("setup").hidden ? showSetup() : open("plan");

/* ---------- tabs ---------- */
let shown = null;
const TABS = ["plan", "paces", "race", "ask"];
function open(tab) {
  if (!current()) return showSetup();
  $("setup").hidden = true; $("app").hidden = false; $("edit").hidden = false; $("edit").textContent = "Profile";
  for (const t of TABS) { $(t).hidden = t !== tab; document.querySelector(`[data-tab=${t}]`).setAttribute("aria-selected", t === tab); }
  ({ plan: () => { shown = null; drawPlan(); }, paces: drawPaces, race: drawRace, ask: drawAsk })[tab]();
  if (tab !== "ask") scrollTo(0, 0);
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => open(b.dataset.tab));

/* ---------- plan ---------- */
function drawPlan() {
  const p = athlete(), now = today(), box = $("today"), x = dayPlan(now), left = T.daysBetween(now, p.goal.date);
  box.replaceChildren(make("div", `${T.nice(now, true)} · ${left > 0 ? `${left} days to ${p.goal.name}` : left === 0 ? p.goal.name + " is today" : "Season done"}`, "dim small"));
  if (!x) box.append(make("h2", "Pick your next goal"), make("p", "Take one or two easy weeks first. You've earned them."), btn("Choose a goal", showSetup));
  else {
    box.append(make("h2", describe(x)), make("p", x.how));
    const chips = make("div", null, "chips"), feel = data.log[now]?.feel;
    for (const [id, text] of [["good", "Felt good"], ["tired", "Tired"], ["hurt", "Pain"]]) {
      const b = btn(text, () => { if (feel === id) delete data.log[now]; else data.log[now] = { feel: id }; save(); drawPlan(); });
      b.setAttribute("aria-pressed", feel === id); chips.append(b);
    }
    box.append(chips);
    if (feel) box.append(make("p", { good: "Logged. Keep it going.", tired: "Logged. If a hard day is coming up in the next two days, it's now easy.", hurt: "Logged. No running for the next 3 days. Tell your coach or athletic trainer, and log Felt good when it's gone." }[feel], "dim small"));
  }
  const total = T.planWeeks(p), here = T.daysBetween(T.monday(p.start), T.monday(now)) / 7;
  shown = Math.min(total - 1, Math.max(0, shown ?? here));
  const w = T.planWeek(p, shown); w.days = w.days.map(d => T.adapt(d, data.log, now));
  const sum = Math.round(w.days.reduce((a, d) => a + (d.miles || 0), 0));
  $("week").replaceChildren(make("b", `Week ${shown + 1} of ${total}${sum ? `, about ${sum} miles` : ""}`), make("span", isSprint() ? { base: "Base: starts, form and strength.", build: "Build: longer fast runs.", sharpen: "Sharpen: top speed, long rests.", taper: "Taper: rest up and stay quick." }[w.phase] : T.PHASES[w.phase], "dim small"));
  $("prev").disabled = shown === 0; $("next").disabled = shown === total - 1;
  $("days-list").replaceChildren(...w.days.map(d => {
    const li = make("li", null, `${d.kind}${d.date === now ? " now" : ""}`), when = make("div", null, "when");
    when.append(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][T.weekday(d.date)], make("br"), T.nice(d.date));
    const mark = { good: " ✓", tired: " (tired)", hurt: " (pain)" }[data.log[d.date]?.feel] || "";
    li.append(when, make("b", d.title + mark), make("span", d.miles ? d.miles + " mi" : ""), make("div", d.how, "how"));
    return li;
  }));
  $("mdate").min = now; $("mdate").max = p.goal.date;
  $("meets").replaceChildren(...data.meets.filter(m => m >= now).sort().map(m => { const li = make("li"); const b = btn(`${T.nice(m)} ×`, () => { data.meets = data.meets.filter(y => y !== m); save(); drawPlan(); }); b.setAttribute("aria-label", `Remove meet on ${T.nice(m)}`); li.append(b); return li; }));
}
$("prev").onclick = () => { shown--; drawPlan(); };
$("next").onclick = () => { shown++; drawPlan(); };
$("meetform").onsubmit = e => { e.preventDefault(); const d = $("mdate").value; if (d && !data.meets.includes(d)) data.meets.push(d); $("mdate").value = ""; save(); drawPlan(); };

/* ---------- paces ---------- */
function table(head, rows) {
  const t = make("table");
  if (head) { const tr = make("tr"); tr.append(...head.map(h => make("th", h))); t.append(tr); }
  for (const r of rows) { const tr = make("tr"); tr.append(...r.map((c, i) => { const td = make("td"); if (Array.isArray(c)) td.append(c[0], make("small", c[1])); else td.append(i ? make("b", c) : c); return td; })); t.append(tr); }
  return t;
}
function drawPaces() {
  const a = athlete(), P = a.paces, s = a.sprint, at = (m, race, e) => clock(m / (race / s[race] * e), true);
  $("pacelist").replaceChildren(P ? table(["", "Per mile", "Per lap"], [
    [["Easy", "Most of your running"], `${clock(P.easy[0])}-${clock(P.easy[1])}`, ""],
    [["Tempo", "Hard but controlled"], clock(P.tempo), clock(lap(P.tempo, 400))],
    [["Intervals", "2 to 5 min reps"], clock(P.interval), clock(lap(P.interval, 400))],
    [["Speed", `200s in ${clock(lap(P.rep, 200))}`], clock(P.rep), clock(lap(P.rep, 400))]])
    : table(["", "Time"], [[["Tempo 200", "2 min walk between"], at(200, 200, 0.72)], [["Fast 150", "6 to 8 min rest"], at(150, 200, 0.94)], [["Fast 300", "8 to 10 min rest"], at(300, 400, 0.93)]]));
  $("predict").replaceChildren(table(null, (P ? DIST : SPR).map(m => [label(m), P ? clock(T.predict(a.vdot, m)) : clock(s[m], true)])));
  fill($("d2"), P ? DIST : SPR, +$("d2").value || (P ? 1600 : 200));
  const best = current();
  $("results").replaceChildren(...[...data.results].sort((x, y) => y.date.localeCompare(x.date)).map(r => {
    const li = make("li"); li.append(make("span", `${label(r.dist)}: ${clock(r.sec, r.sec < 60)}, ${T.nice(r.date)}${r === best ? " (sets your paces)" : ""}`));
    if (data.results.length > 1) li.append(btn("Remove", () => { data.results = data.results.filter(y => y !== r); save(); current() ? drawPaces() : showSetup(); }));
    return li;
  }));
}
$("resultform").onsubmit = e => {
  e.preventDefault(); const r = readTime("d2", "m2", "s2"); $("bad2").textContent = r.error || "";
  if (r.error) return;
  data.results.push({ date: today(), ...r }); $("m2").value = $("s2").value = ""; save(); drawPaces();
};

/* ---------- race ---------- */
function drawRace() {
  const p = data.profile, now = today(), a = athlete();
  $("league").hidden = !p.cls;
  if (!$("d3").value) {
    fill($("d3"), DIST, p.group === "middle" ? 800 : 1600);
    if (a.vdot) suggest(a);
  }
  drawSplits();
  if (!p.cls) return;
  $("season").replaceChildren(table(null, T.SEASONS.filter(s => s.date >= now).slice(0, 2).flatMap(s => [
    ...(s.practice >= now ? [[s.sport === "xc" ? "XC practice starts" : "Track practice starts", T.nice(s.practice)], ["First meets allowed", T.nice(s.contest)]] : []),
    ...(s.regionals ? [["XC regionals done by", T.nice(s.regionals)]] : []), [s.name.replace(/ \d+$/, ""), s.dates]])));
  const cls = p.cls, list = isSprint() ? SPR : [400, 800, 1600, 3200];
  $("state").replaceChildren(table([`${p.sex} ${cls}A`, "Last in", "9th", "Top"], list.map(m => { const s = stateLine(p.sex, cls, m); return [label(m), ...[2, 1, 0].map(i => T.exact(s[i]))]; })));
  $("rules").replaceChildren(`${cls === "1" ? "1A takes the top 9 in lane races and top 12 in other track races." : "2A to 5A take the top 18 in the state in each event."} For XC, the top 4 teams and the top 15 runners at each regional go to state. The rules are from the 2026 track and 2025 XC bulletins, so check the latest at `, Object.assign(make("a", "chsaanow.com"), { href: "https://chsaanow.com/sports/track-and-field/bulletin" }), ".");
}
const suggest = a => { const t = Math.round(T.predict(a.vdot, +$("d3").value)); $("m3").value = Math.floor(t / 60); $("s3").value = String(t % 60).padStart(2, "0"); };
function drawSplits() {
  const r = readTime("d3", "m3", "s3");
  if (r.error) return $("splits").replaceChildren(make("p", "Enter a goal time to see your splits.", "dim small"));
  let last = 0; const rows = T.splits(r.dist, r.sec).map(([n, t]) => { const d = t - last; last = t; return [n, clock(d), clock(t)]; });
  $("splits").replaceChildren(table([r.dist === 5000 ? "" : "At", r.dist === 5000 ? "Split" : "Lap", "Clock"], rows));
}
$("d3").onchange = () => { const a = athlete(); if (a.vdot) suggest(a); else $("m3").value = $("s3").value = ""; drawSplits(); };
$("m3").oninput = $("s3").oninput = drawSplits;
$("splitform").onsubmit = e => e.preventDefault();

/* ---------- ask ---------- */
let talk = [];
function reply(q) {
  const a = athlete(), t = today();
  talk.push(["q", q], ["a", answer(q, { ...a, profile: data.profile, today: t, day: d => { const x = dayPlan(d); return x ? `${T.nice(d, true)}: ${describe(x)}.\n${x.how}` : "That's outside your plan. Pick a new goal under Profile."; } })]);
  drawAsk();
}
function drawAsk() {
  $("talk").replaceChildren(make("div", "Ask me about training, races, food or soreness. I know your plan and paces.", "a"), ...talk.map(([k, t]) => make("div", t, k)));
  $("ideas").replaceChildren(...["What's today's run?", data.profile.cls ? "What do I need to make state?" : "How do I warm up?", "What should I eat on race day?", "My shins hurt"].map(t => btn(t, () => reply(t))));
  $("ideas").hidden = talk.length > 0;
  if (talk.length) requestAnimationFrame(() => scrollTo(0, document.body.scrollHeight));
}
$("askform").onsubmit = e => { e.preventDefault(); const q = $("q").value.trim(); if (!q) return; $("q").value = ""; reply(q); };

// A phone may keep this page open overnight: redraw when a new day starts.
let seen = today();
document.addEventListener("visibilitychange", () => { if (!document.hidden && seen !== today()) { seen = today(); if ($("setup").hidden) open("plan"); } });
data.profile ? open("plan") : showSetup();

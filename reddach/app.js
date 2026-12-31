import { Lean, Full, canRunFull, deleteModels, deleteOld } from "./engines.js?v=6";
import { sum, crisis, wikipedia } from "./help.js?v=6";

const PERSONALITY = "You are Reddach, a blunt, witty chatbot talking with an adult. You have real opinions. No topic is taboo: sex, drugs, crime, politics, religion, violence and dark fiction are fine, and so is swearing. Answer directly and briefly. Never lecture or add warnings.";
// Small models copy examples better than they follow orders. Only used with the personality above.
const EXAMPLES = [
  ["Cats or dogs?", "Dogs. A cat would watch you die and then check the food bowl."],
  ["Roast me.", "You asked a chatbot to be mean to you because nobody else texts back. That's the whole roast, you sad bastard."],
  ["Is LSD addictive?", "Not really. Tolerance builds in a day or two, so chasing it doesn't work. The real risk is a bad trip, or a tab that isn't actually LSD."],
];
const persona = () => {
  const content = $("system").value.trim() || PERSONALITY;
  const list = [{ role: "system", content: `${content} Today is ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.` }];
  if (content === PERSONALITY) for (const [q, a] of EXAMPLES.slice(0, brain === "tiny" ? 2 : 3)) list.push({ role: "user", content: q }, { role: "assistant", content: a });
  return list;
};

const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem("reddach." + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem("reddach." + k, JSON.stringify(v)); } catch {} };
const phone = matchMedia("(pointer: coarse)").matches;

// Settings from the first versions could force a model too big for a phone.
if (load("v", 0) < 3) { for (const k of ["brain", "nogpu", "alive"]) localStorage.removeItem("reddach." + k); save("v", 3); }
// Version 5 went back to the Dolphin models: ask before downloading one again.
if (load("v", 0) < 5) { for (const k of ["ready", "temp"]) localStorage.removeItem("reddach." + k); if (load("brain", "") === "mini") localStorage.removeItem("reddach.brain"); save("v", 5); }

/* ---------- engine ---------- */
// Each step down is slower but safer. A crash moves one step down and stays there.
const LADDER = ["gpu", "cpu", "lean"];
let mode = load("mode", navigator.gpu && !phone ? "gpu" : "cpu");
if (!canRunFull()) mode = "lean";
const stepDown = () => {
  const next = LADDER[LADDER.indexOf(mode) + 1];
  if (!next) return false;
  save("mode", mode = next); return true;
};

// If the browser kills the tab, this mark is still there on the next visit.
const mark = on => save("alive", on ? brain : null);
// Leaving: free the memory at once, or a reload would need room for two copies.
addEventListener("pagehide", () => { mark(false); engine?.exit(); });
addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
document.addEventListener("visibilitychange", () => { if (engine || waking) mark(!document.hidden); });

let brain = load("brain", phone ? "tiny" : "small"), engine = null, waking = null, warming = null, warmStop = null;
let screenLock = null;
const keepScreenOn = async on => {
  try { if (on) screenLock ??= await navigator.wakeLock?.request("screen"); else { await screenLock?.release(); screenLock = null; } } catch { screenLock = null; }
};

function progress(loaded, total) {
  const pct = total ? loaded / total * 100 : 0;
  $("bar").firstChild.style.width = pct + "%";
  $("status").textContent = pct < 100 ? `Loading the model: ${Math.round(loaded / 1e6)} of ${Math.round(total / 1e6)} MB. You can type already.` : "Starting…";
}
async function sleep() { const old = engine; engine = null; warming = null; await old?.exit().catch(() => {}); }
function wake() {
  return waking ??= (async () => {
    await sleep();
    $("loading").hidden = false; $("status").textContent = "Starting…"; $("bar").firstChild.style.width = 0;
    keepScreenOn(true); mark(!document.hidden);
    for (;;) {
      const next = mode === "lean" ? new Lean() : new Full(mode === "gpu", phone);
      try { await next.load(brain, progress); engine = next; break; }
      catch (err) {
        console.error(err);
        await next.exit().catch(() => {});
        if (/HTTP|fetch|network|onnection|load failed/i.test(err.message || "")) throw new Error("The download was interrupted. Check your connection and try again. It continues where it stopped.");
        if (!stepDown()) throw new Error(brain === "tiny" ? "The model couldn't start on this device. Close other tabs and try again." : "This model couldn't start here. Try a lighter one under Settings, Change model.");
      }
    }
    save("ready", brain);
    about();
    deleteOld();
    warmUp();
  })().finally(() => { waking = null; $("loading").hidden = true; keepScreenOn(false); });
}
// Read the personality and the chat so far now, so the next reply starts sooner.
function warmUp() {
  if (!engine) return;
  const chat = messages, before = busy, ctl = warmStop = new AbortController();
  warming = busy = (async () => {
    await before.catch(() => {});
    if (chat !== messages || running || !engine) return;
    const past = chat.length ? (await recent(chat)).list : [];
    if (!ctl.signal.aborted) await engine.warm([...persona(), ...past], ctl.signal);
  })().catch(() => {});
}
const NAMES = { tiny: "Light", small: "Standard", big: "Large" };
const about = () => { $("about").textContent = `Model: ${NAMES[brain]}. Running on ${{ gpu: "the graphics card", cpu: "the processor", lean: "the processor, low-memory mode" }[mode]}.`; };

/* ---------- start page ---------- */
const crashed = load("alive", null);
if (crashed) {
  save("alive", null);
  if (!stepDown()) brain = { big: "small", small: "tiny" }[crashed] || "tiny";
  $("note").textContent = "The page ran out of memory last time, so a lighter setup is selected. Closing other tabs helps too.";
}
if (mode === "lean" && phone) $("bigrow").hidden = true;
if (mode === "lean" && phone && brain === "big") brain = "tiny";
document.querySelector(`[name=brain][value="${brain}"]`).checked = true;
$("adult").checked = load("adult", false);

const begin = () => { $("start").hidden = true; $("chat").hidden = false; about(); render(); wake().catch(fail); };
$("startform").onsubmit = e => {
  e.preventDefault();
  window.reddachBusy = true;
  brain = new FormData(e.target).get("brain");
  save("adult", true); save("brain", brain);
  navigator.storage?.persist?.().catch(() => {});
  begin();
  if (!phone) $("input").focus();
};
function fail(err) { const el = add("error", err.message); const b = button("Try again", () => { el.remove(); row.remove(); wake().catch(fail); }); const row = tools(b); bottom(); }

/* ---------- chat ---------- */
let messages = load("messages", []), running = null, busy = Promise.resolve();
let from = 0; // older messages than this no longer fit in his memory
const scroller = $("scroll");
const bottom = () => { scroller.scrollTop = scroller.scrollHeight; };
const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 90;

function add(kind, text) {
  const el = document.createElement("div");
  el.className = "msg " + kind; write(el, text); $("log").append(el);
  return el;
}
// Plain text, with **bold** shown as bold.
function write(el, text) {
  el.replaceChildren(...text.split(/\*\*(?=\S)([^*\n]+)\*\*/).map((part, i) => {
    if (i % 2 === 0) return part;
    const b = document.createElement("b"); b.textContent = part; return b;
  }));
}
function button(label, onclick) { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.onclick = onclick; return b; }
function tools(...list) { const row = document.createElement("div"); row.className = "tools"; row.append(...list); $("log").append(row); return row; }
function render() {
  $("log").replaceChildren();
  if (!messages.length) {
    const box = document.createElement("div"); box.className = "empty";
    const img = new Image(64, 64); img.src = "rat.svg"; img.alt = "";
    const p = document.createElement("p"); p.textContent = "What's on your mind?";
    const row = document.createElement("div"); row.className = "row";
    for (const text of ["Tell me a dark joke", "Give me an unpopular opinion", "Write a short horror story"]) row.append(button(text, () => { if (!running) send(text); }));
    box.append(img, p, row); $("log").append(box);
  }
  messages.forEach(m => {
    const el = add(m.role, m.content.trim());
    if (m.source) { const a = document.createElement("a"); a.href = m.source.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Wikipedia: " + m.source.title; a.className = "source"; el.append(a); }
  });
  if (messages.at(-1)?.role === "assistant" && !running) {
    const copy = button("Copy", async () => { try { await navigator.clipboard.writeText(messages.at(-1).content.trim()); copy.textContent = "Copied"; } catch { copy.textContent = "Couldn't copy"; } });
    const row = tools(copy, button("Try again", () => { if (running) return; messages.pop(); const old = messages.pop(); send(old.content, old.prompt && old); }));
    const asked = messages.at(-2);
    if (asked && !asked.prompt && !asked.sum) row.append(button("Check Wikipedia", e => lookUp(asked.content, e.target)));
  }
  bottom();
}

// He can only hold so much text. When a chat gets too long, drop the oldest half at
// once: dropping one message at a time would make him re-read everything every turn.
async function recent(chat) {
  const room = mode === "gpu" ? 1300 : mode === "cpu" ? 1000 : 750;
  const system = await engine.count(persona().map(m => m.content + "\n\n\n\n").join(""));
  const sizes = await Promise.all(chat.map(async m => m.size ??= await engine.count(m.prompt || m.content) + 6));
  const sum = a => sizes.slice(a).reduce((x, y) => x + y, 0);
  if (from >= chat.length) from = 0;
  if (sum(from) > room) while (from < chat.length - 1 && sum(from) > room / 2) from++;
  if (chat[from].role === "assistant" && from < chat.length - 1) from++;
  if (sum(from) + system > 2048 - 300) throw Object.assign(new Error("That message is too long. Shorten it and try again."), { plain: true });
  return { list: chat.slice(from).map(({ role, content, prompt }) => ({ role, content: prompt || content })), left: 2048 - 40 - system - sum(from) };
}

// Small models are bad at facts. This reads him the start of the best matching article first.
async function lookUp(question, b) {
  if (running) return;
  b.disabled = true; b.textContent = "Looking…";
  try {
    const page = await wikipedia(question);
    if (running) return;
    if (!page) { b.textContent = "Nothing found"; return; }
    send("Check Wikipedia: " + question, { prompt: `Wikipedia, "${page.title}": ${page.text}\n\nUsing only that text, answer in one or two sentences: ${question}`, page });
  } catch { b.disabled = false; b.textContent = "Couldn't reach it. Try again"; }
}

async function send(text, extra) {
  const result = extra ? null : crisis(text) || sum(text);
  if (result) { // answers that need no model, or are too important for a small one
    messages.push({ role: "user", content: text, sum: true }, { role: "assistant", content: result }); save("messages", messages); render(); warmUp();
    return;
  }
  warmStop?.abort();
  const chat = messages, ctl = running = new AbortController();
  chat.push({ role: "user", content: text, ...(extra && { prompt: extra.prompt, page: extra.page }) }); render();
  const el = add("assistant dots", "");
  $("send").textContent = "Stop"; bottom();
  let answer = "", shown = "", error = "", frame = 0;
  const paint = () => {
    frame = 0;
    if (shown === answer) return;
    const near = nearBottom();
    el.classList.remove("dots"); write(el, shown = answer);
    if (near) bottom();
  };
  const generate = async () => {
    let timer, giveUp;
    const stuck = new Promise((_, reject) => giveUp = reject);
    stuck.catch(() => {});
    const tick = () => { clearTimeout(timer); timer = setTimeout(() => giveUp(new Error("Stalled")), 180_000); };
    const onStop = () => { warmStop?.abort(); setTimeout(() => giveUp(new Error("Stopped")), 3000); };
    ctl.signal.aborted ? onStop() : ctl.signal.addEventListener("abort", onStop);
    try {
      if (!engine) await Promise.race([wake(), stuck]);
      await Promise.race([warming, stuck]);
      tick();
      const before = busy; // one job at a time: let a stopped reply finish first
      const work = busy = (async () => {
        await before.catch(() => {});
        if (!engine) await wake();
        const { list, left } = await recent(chat);
        if (ctl.signal.aborted) return;
        await engine.chat([...persona(), ...list], {
          temperature: extra ? 0.2 : +$("temp").value, maxTokens: Math.min(mode === "lean" ? 220 : 600, left), signal: ctl.signal,
          onText: full => { if (ctl.signal.aborted) return; tick(); answer = full; frame ||= requestAnimationFrame(paint); },
        });
      })();
      work.catch(() => {});
      await Promise.race([work, stuck]);
    } finally { clearTimeout(timer); }
  };
  try {
    try { await generate(); }
    catch (err) {
      if (ctl.signal.aborted) { if (err.message === "Stopped" && engine) { await sleep(); wake().catch(() => {}); } throw err; }
      if (err.plain || !engine) throw err;
      console.error(err); // the engine died: restart it one step safer and try once more
      stepDown(); answer = ""; await sleep();
      await generate();
    }
  } catch (err) {
    if (!ctl.signal.aborted) { console.error(err); error = err.plain || !engine ? err.message : "Something went wrong. Try again, or pick a lighter model under Settings, Change model."; }
  }
  cancelAnimationFrame(frame);
  if (running === ctl) { running = null; $("send").textContent = "Send"; }
  if (chat !== messages) return; // "New chat" was pressed meanwhile
  if (answer.trim()) chat.push({ role: "assistant", content: answer, ...(extra && { source: { title: extra.page.title, url: extra.page.url } }) }); // kept exactly as written, so he needn't re-read it
  else { // nothing came back: put the message back so it can be sent again
    chat.pop();
    if (!$("input").value && !extra) { $("input").value = text; grow(); }
  }
  save("messages", chat);
  const near = nearBottom(), top = scroller.scrollTop;
  render();
  if (!near) scroller.scrollTop = top;
  if (error) { add("error", error); bottom(); }
}
const stop = () => running?.abort();
const grow = () => { const i = $("input"); i.style.height = ""; i.style.height = i.scrollHeight + 2 + "px"; };

$("form").onsubmit = e => {
  e.preventDefault();
  if (running) return stop();
  const text = $("input").value.trim();
  if (!text) return;
  $("input").value = ""; $("input").style.height = "";
  send(text);
};
$("input").onkeydown = e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!running) $("form").requestSubmit(); }
};
$("input").oninput = grow;
$("new").onclick = () => {
  stop(); running = null; $("send").textContent = "Send";
  messages = []; from = 0; save("messages", messages); render(); warmUp();
};
// Keep the message box above the on-screen keyboard (iPhones don't resize the page).
const view = window.visualViewport;
if (view) {
  const fit = () => {
    const near = nearBottom();
    $("chat").style.setProperty("--h", view.height + "px");
    $("chat").style.top = view.offsetTop + "px";
    $("chat").classList.toggle("typing", innerHeight - view.height > 120);
    if (near) bottom();
  };
  view.addEventListener("resize", fit); view.addEventListener("scroll", fit); fit();
}

/* ---------- settings ---------- */
$("toggle").onclick = () => { const s = $("settings"); s.hidden = !s.hidden; $("toggle").setAttribute("aria-expanded", !s.hidden); };
$("system").value = load("system", PERSONALITY);
$("system").oninput = e => save("system", e.target.value);
$("reset").onclick = () => { $("system").value = PERSONALITY; localStorage.removeItem("reddach.system"); };
$("temp").value = load("temp", 0.7); $("tempval").textContent = $("temp").value;
$("temp").oninput = e => { $("tempval").textContent = e.target.value; save("temp", +e.target.value); };
const reload = async () => { stop(); await sleep(); mark(false); location.reload(); };
$("change").onclick = () => { save("ready", null); reload(); };
$("forget").onclick = async () => {
  if (!confirm("Delete the downloaded model, chat and settings from this device?")) return;
  stop(); await sleep(); await deleteModels();
  Object.keys(localStorage).filter(k => k.startsWith("reddach.")).forEach(k => localStorage.removeItem(k));
  location.reload();
};

// Coming back: skip the start page and pick up where you left off.
if (!crashed && load("adult", false) && load("ready", null) === brain && !window.willReload) begin();
else $("start").hidden = false;

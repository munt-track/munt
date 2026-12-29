import { Wllama, WllamaAbortError } from "./vendor/wllama.js";

const HF = "https://huggingface.co/bartowski/";
const BRAINS = {
  tiny: HF + "Dolphin3.0-Qwen2.5-0.5B-GGUF/resolve/main/Dolphin3.0-Qwen2.5-0.5B-Q4_K_M.gguf",
  small: HF + "Dolphin3.0-Llama3.2-1B-GGUF/resolve/main/Dolphin3.0-Llama3.2-1B-Q4_K_M.gguf",
  big: HF + "Dolphin3.0-Llama3.2-3B-GGUF/resolve/main/Dolphin3.0-Llama3.2-3B-Q4_K_M.gguf",
};
const PERSONALITY = "You are Reddach, a blunt, cynical chatbot with a dark sense of humor, talking with an adult. Give straight answers and real opinions, and keep them short unless asked for more. Swearing and controversial topics are fine. Don't lecture, moralize or add disclaimers. If you don't know something, say so.";
const CONTEXT = 2048, MAX_REPLY = 512;
const HISTORY = 900; // tokens of older chat to re-read; more is slow without a graphics card
const STALL = 180_000; // no output for this long means the engine is stuck

const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem("reddach." + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem("reddach." + k, JSON.stringify(v)); } catch {} };

const phone = matchMedia("(pointer: coarse)").matches;
const cores = navigator.hardwareConcurrency || 2;
let rat = null, brain = null, awake = false, waking = null;
let messages = load("messages", []), running = null;

/* ---------- engine ---------- */
const quiet = { debug() {}, log() {}, warn() {}, error: console.error };
const engine = () => new Wllama({ default: new URL("vendor/wllama.wasm", import.meta.url).href }, { logger: quiet, allowOffline: true });

// If the browser kills the tab, this mark is still there on the next visit.
const mark = on => save("alive", on ? brain : null);
addEventListener("pagehide", () => mark(false));
document.addEventListener("visibilitychange", () => { if (awake) mark(!document.hidden); });

async function sleep() { const old = rat; rat = null; awake = false; await old?.exit().catch(() => {}); }
function wake(progressCallback) {
  return waking ??= (async () => {
    await sleep();
    mark(true);
    const next = engine();
    const start = gpu => next.loadModelFromUrl(BRAINS[brain], {
      // Small context, one slot and no saved copies of old chats keep memory low.
      n_ctx: CONTEXT, n_batch: 128, n_ubatch: 128, n_parallel: 1, n_ctx_checkpoints: 0, cache_idle_slots: false,
      n_threads: cores <= 4 ? cores : Math.min(phone ? 4 : 8, cores - 2),
      ...(gpu ? {} : { n_gpu_layers: 0 }), progressCallback,
    });
    try {
      await start(!load("nogpu", false));
    } catch (err) {
      if (load("nogpu", false)) { await next.exit().catch(() => {}); throw err; }
      console.warn("Retrying without the graphics card", err);
      save("nogpu", true);
      await next.exit().catch(() => {});
      await start(false);
    }
    rat = next; awake = true;
  })().finally(() => { waking = null; });
}

/* ---------- start screen ---------- */
const crashed = load("alive", null);
let pick = load("brain", phone ? "tiny" : "small");
if (crashed) {
  // Last visit ended in a crash: go one size down and leave the graphics card alone.
  pick = { big: "small", small: "tiny" }[crashed] || "tiny";
  save("nogpu", true); save("alive", null);
  $("status").textContent = "The page crashed last time, so a lighter model is selected and the graphics card is off.";
}
(document.querySelector(`[name=brain][value="${pick}"]`) || document.querySelector("[name=brain][value=small]")).checked = true;
$("adult").checked = load("adult", false);

$("startform").onsubmit = async e => {
  e.preventDefault();
  window.reddachBusy = true;
  const chosen = new FormData(e.target).get("brain");
  if (!crashed && chosen !== load("brain", chosen)) save("nogpu", false);
  brain = chosen;
  save("adult", true); save("brain", brain);
  $("go").disabled = $("brains").disabled = true;
  $("bar").hidden = false; $("status").textContent = "Starting…";
  try {
    navigator.storage?.persist?.().catch(() => {});
    await wake(({ loaded, total }) => {
      const pct = total ? loaded / total * 100 : 0;
      $("bar").firstChild.style.width = pct + "%";
      $("status").textContent = pct < 100
        ? `Loading ${(loaded / 1e9).toFixed(2)} of ${(total / 1e9).toFixed(2)} GB` : "Starting…";
    });
    $("start").hidden = true; $("chat").hidden = false;
    render(); $("input").focus();
  } catch (err) {
    console.error(err);
    mark(false);
    $("bar").hidden = true;
    $("status").textContent = `It didn't start (${err.message || err}). ` +
      (brain === "tiny" ? "Try a recent version of Chrome or Edge." : "Try a lighter model.");
    $("go").disabled = $("brains").disabled = false; $("go").textContent = "Try again";
  }
};

/* ---------- chat ---------- */
const main = document.querySelector("main");
const bottom = () => main.scrollTo(0, main.scrollHeight);
function add(kind, text) {
  const el = document.createElement("div");
  el.className = "msg " + kind; el.textContent = text; $("log").append(el);
  return el;
}
function render() {
  $("log").replaceChildren();
  if (!messages.length) add("assistant note", "What do you want?");
  messages.forEach(m => add(m.role, m.content));
  bottom();
}
// Small models have short memories: send only the newest messages that fit.
async function recent(chat) {
  let room = CONTEXT - MAX_REPLY - 64 - (await rat.tokenize($("system").value)).length;
  const out = [];
  for (const m of [...chat].reverse()) {
    room -= (await rat.tokenize(m.content)).length + 8;
    if (room < 0) break;
    out.unshift(m);
    if (out.length === 1) room = Math.min(room, HISTORY);
  }
  if (!out.length) throw Object.assign(new Error("That message is too long. Shorten it and try again."), { tooLong: true });
  return out;
}
async function send(text) {
  const chat = messages;
  chat.push({ role: "user", content: text }); render();
  const el = add("assistant", "…"), ctl = running = new AbortController();
  $("send").textContent = "Stop"; bottom();
  let answer = "", error = "";
  const generate = async () => {
    let timer, giveUp;
    const stuck = new Promise((_, reject) => giveUp = reject);
    stuck.catch(() => {});
    const tick = () => { clearTimeout(timer); timer = setTimeout(() => giveUp(new Error("Stalled")), STALL); };
    ctl.signal.addEventListener("abort", () => setTimeout(() => giveUp(new Error("Stopped")), 1500));
    tick();
    try {
      if (!awake) await wake();
      const work = recent(chat).then(list => rat.createChatCompletion({
        messages: [{ role: "system", content: $("system").value }, ...list],
        temperature: +$("temp").value, top_p: 0.95, max_tokens: MAX_REPLY,
        stream: true, abortSignal: ctl.signal,
        onData: part => {
          if (ctl.signal.aborted) return;
          tick();
          answer += part.choices?.[0]?.delta?.content || "";
          const near = main.scrollHeight - main.scrollTop - main.clientHeight < 80;
          el.textContent = answer || "…";
          if (near) bottom();
        },
      }));
      work.catch(() => {});
      await Promise.race([work, stuck]);
    } finally { clearTimeout(timer); }
  };
  try {
    try { await generate(); }
    catch (err) {
      if (err.message === "Stopped") await sleep(); // still busy: drop the engine, it restarts from storage
      if (ctl.signal.aborted || err instanceof WllamaAbortError || err.tooLong) throw err;
      // The engine died. Restart it without the graphics card and try once more.
      console.warn("Restarting after", err);
      save("nogpu", true); answer = ""; el.textContent = "Restarting…";
      await sleep();
      await generate();
    }
  } catch (err) {
    if (!ctl.signal.aborted && !(err instanceof WllamaAbortError)) {
      console.error(err);
      error = err.tooLong ? err.message : "It crashed twice. Pick a lighter model under Settings, Change model.";
      if (!err.tooLong) await sleep();
    }
  }
  running = null; $("send").textContent = "Send"; $("send").disabled = false;
  if (chat !== messages) return; // "New chat" was pressed meanwhile
  if (answer) chat.push({ role: "assistant", content: answer });
  else { // nothing came back: put the message back so it can be retried
    chat.pop(); render();
    if (!$("input").value) $("input").value = text;
  }
  save("messages", chat);
  if (error) { add("error", error); bottom(); }
}
function stop() { if (running) { running.abort(); $("send").disabled = true; } }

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
$("input").oninput = e => { e.target.style.height = ""; e.target.style.height = e.target.scrollHeight + 2 + "px"; };
$("new").onclick = () => { stop(); messages = []; save("messages", messages); render(); $("input").focus(); };

/* ---------- settings ---------- */
$("toggle").onclick = () => { const s = $("settings"); s.hidden = !s.hidden; $("toggle").setAttribute("aria-expanded", !s.hidden); };
$("system").value = load("system", PERSONALITY);
$("system").oninput = e => save("system", e.target.value);
$("reset").onclick = () => { $("system").value = PERSONALITY; save("system", PERSONALITY); };
$("temp").value = load("temp", 0.8); $("tempval").textContent = $("temp").value;
$("temp").oninput = e => { $("tempval").textContent = e.target.value; save("temp", +e.target.value); };
$("change").onclick = () => { mark(false); location.reload(); };
$("forget").onclick = async () => {
  if (!confirm("Delete the downloaded model, chat and settings from this device?")) return;
  stop();
  await sleep();
  await engine().cacheManager.clear();
  Object.keys(localStorage).filter(k => k.startsWith("reddach.")).forEach(k => localStorage.removeItem(k));
  location.reload();
};

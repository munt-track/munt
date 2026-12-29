import { Wllama, WllamaAbortError } from "./vendor/wllama.js";

const HF = "https://huggingface.co/bartowski/";
const BRAINS = {
  small: HF + "Dolphin3.0-Llama3.2-1B-GGUF/resolve/main/Dolphin3.0-Llama3.2-1B-Q4_K_M.gguf",
  big: HF + "Dolphin3.0-Llama3.2-3B-GGUF/resolve/main/Dolphin3.0-Llama3.2-3B-Q4_K_M.gguf",
};
const PERSONALITY = "You are Reddach, a blunt, funny, streetwise rat chatting with an adult. Give straight answers and real opinions, and keep them short unless asked for more. Swearing, dark humor and controversial topics are fine. Don't lecture, moralize or add disclaimers. If you don't know something, say so.";
const CONTEXT = 4096, MAX_REPLY = 1024;

const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem("reddach." + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem("reddach." + k, JSON.stringify(v)); } catch {} };

const quiet = { debug() {}, log() {}, warn: console.warn, error: console.error };
const rat = new Wllama({ default: new URL("vendor/wllama.wasm", import.meta.url).href }, { logger: quiet, allowOffline: true });
let messages = load("messages", []), running = null;

/* ---------- start screen ---------- */
const phone = matchMedia("(pointer: coarse)").matches;
const brain = load("brain", navigator.gpu && !phone ? "big" : "small");
document.querySelector(`[name=brain][value=${brain === "big" ? "big" : "small"}]`).checked = true;
$("adult").checked = load("adult", false);

const tail = pct => $("tail").style.strokeDasharray = pct ? `${pct} 200` : "0 200";
$("startform").onsubmit = async e => {
  e.preventDefault();
  window.reddachBusy = true;
  const pick = new FormData(e.target).get("brain");
  save("adult", true); save("brain", pick);
  $("go").disabled = $("brains").disabled = true;
  $("status").textContent = "Waking him up…";
  try {
    navigator.storage?.persist?.().catch(() => {});
    await rat.loadModelFromUrl(BRAINS[pick], {
      n_ctx: CONTEXT,
      progressCallback: ({ loaded, total }) => {
        const pct = total ? loaded / total * 100 : 0;
        tail(pct);
        $("status").textContent = pct < 100
          ? `Loading his brain: ${(loaded / 1e9).toFixed(2)} of ${(total / 1e9).toFixed(2)} GB. Watch the tail.`
          : "Almost there. He's stretching…";
      },
    });
    $("start").hidden = true; $("chat").hidden = false;
    render(); $("input").focus();
  } catch (err) {
    console.error(err);
    tail(0);
    $("status").textContent = `He wouldn't wake up (${err.message || err}). Reload the page and try again` +
      (pick === "big" ? ", or pick Quick." : ". A recent Chrome or Edge works best.");
    $("go").textContent = "Reload"; $("go").type = "button"; $("go").onclick = () => location.reload();
    $("go").disabled = false;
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
  if (!messages.length) add("assistant note", "What do you want? Ask me something. This stays on your device.");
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
  }
  if (!out.length) throw new Error("That message is too long for my little brain. Shorten it.");
  return out;
}
async function send(text) {
  const chat = messages;
  chat.push({ role: "user", content: text }); render();
  const el = add("assistant", "…"), ctl = running = new AbortController();
  $("send").textContent = "Stop"; bottom();
  let answer = "", error = "";
  try {
    await rat.createChatCompletion({
      messages: [{ role: "system", content: $("system").value }, ...await recent(chat)],
      temperature: +$("temp").value, top_p: 0.95, max_tokens: MAX_REPLY,
      stream: true, abortSignal: ctl.signal,
      onData: part => {
        answer += part.choices?.[0]?.delta?.content || "";
        const near = main.scrollHeight - main.scrollTop - main.clientHeight < 80;
        el.textContent = answer || "…";
        if (near) bottom();
      },
    });
  } catch (err) {
    if (!ctl.signal.aborted && !(err instanceof WllamaAbortError)) { console.error(err); error = err.message || String(err); }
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
$("forget").onclick = async () => {
  if (!confirm("Delete the downloaded brain and your chat from this device?")) return;
  stop();
  await rat.exit().catch(() => {});
  await rat.cacheManager.clear();
  Object.keys(localStorage).filter(k => k.startsWith("reddach.")).forEach(k => localStorage.removeItem(k));
  location.reload();
};

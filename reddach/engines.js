// Two ways to run a model, behind the same three calls: load, chat, exit.
//   Lean: small, one core, little memory. Used on iPhone, iPad and Safari.
//   Full: larger and faster, uses all cores and the graphics card. Used elsewhere.
const HF = "https://huggingface.co/";
const file = (path, q) => `${HF}${path.replace("|", "-GGUF/resolve/main/")}-${q}.gguf`;
export const BRAINS = {
  // extra: working memory on top of the file itself
  mini: { path: "LiquidAI/LFM2.5-350M|LFM2.5-350M", extra: 110e6 },
  tiny: { path: "LiquidAI/LFM2-700M|LFM2-700M", extra: 130e6 },
  small: { path: "bartowski/LiquidAI_LFM2.5-1.2B-Instruct|LiquidAI_LFM2.5-1.2B-Instruct", extra: 180e6 },
  big: { path: "LiquidAI/LFM2-2.6B|LFM2-2.6B", extra: 300e6 },
};
const here = path => new URL(path, import.meta.url).href;
const logger = { debug() {}, log() {}, warn() {}, error: (...a) => console.error(...a) };
const CONTEXT = 2048;

export class Lean {
  static id = "lean";
  // The download goes to disk first, then into the engine's memory in 1 MB pieces.
  async download(url, name, onProgress) {
    for (;;) { const size = await this.slice(url, name, onProgress); if (size) return size; }
  }
  slice(url, name, onProgress) {
    return new Promise((resolve, reject) => {
      const worker = this.worker = new Worker(here("store.js?v=5"));
      worker.onerror = e => { worker.terminate(); reject(Object.assign(new Error(e.message || "Storage failed"), { storage: true })); };
      worker.onmessage = ({ data }) => {
        if (data.loaded) return onProgress(data.loaded, data.total);
        worker.terminate(); this.worker = null;
        data.error ? reject(Object.assign(new Error(data.error), { storage: data.storage })) : resolve(data.more ? 0 : data.size);
      };
      worker.postMessage({ url, name });
    });
  }
  async load(brain, onProgress) {
    const { path, extra } = BRAINS[brain], url = file(path, "Q4_0"), name = url.split("/").pop();
    const { Wllama } = await import("./vendor/lean.js?v=5");
    let source;
    try {
      if (!navigator.storage?.getDirectory) throw Object.assign(new Error("No storage"), { storage: true });
      source = { size: await this.download(url, name, onProgress), path: ["reddach", name] };
    } catch (err) {
      if (!err.storage) throw err;
      // Private browsing or a full disk: read from the network, nothing is kept.
      const head = await fetch(url, { headers: { Range: "bytes=0-0" } });
      const size = +(head.headers.get("content-range") || "").split("/")[1];
      if (!size) throw err;
      source = { size, url };
    }
    this.ai = new Wllama({ "single-thread/wllama.wasm": here("vendor/lean.wasm") }, { logger });
    await this.ai.loadModel([source], {
      n_ctx: CONTEXT, n_batch: 64, n_threads: 1, memory: source.size + extra,
      onProgress: source.url ? onProgress : undefined,
    });
  }
  count(text) { return this.ai.tokenize(text).then(t => t.length); }
  chat(messages, { temperature, maxTokens, signal, onText }) {
    return this.ai.formatChat(messages, true).then(prompt => this.ai.createCompletion(prompt, {
      nPredict: maxTokens, useCache: true, abortSignal: signal,
      sampling: { temp: temperature, top_k: 50, top_p: 0.95, min_p: 0.12, penalty_repeat: 1.06, penalty_last_n: 128 },
      onNewToken: (_t, _p, text) => onText(text),
    }));
  }
  // Read text ahead of time. These models can't rewind, so it must be an exact start of the next prompt.
  warm(messages, signal) {
    return this.ai.formatChat(messages, false).then(prompt => this.ai.createCompletion(prompt, { nPredict: 0, useCache: true, abortSignal: signal, sampling: { temp: 0 } }));
  }
  async exit() { this.worker?.terminate(); await this.ai?.exit(); }
}

export class Full {
  static id = "full";
  constructor(gpu, phone) { this.gpu = gpu; this.phone = phone; }
  async load(brain, onProgress) {
    const { Wllama } = await import("./vendor/wllama.js?v=3");
    const cores = navigator.hardwareConcurrency || 2;
    this.ai = new Wllama({ default: here("vendor/wllama.wasm") }, { logger, allowOffline: true });
    await this.ai.loadModelFromUrl(file(BRAINS[brain].path, "Q4_K_M"), {
      n_ctx: CONTEXT, n_batch: 128, n_ubatch: 128, n_parallel: 1, n_ctx_checkpoints: 4, cache_idle_slots: false,
      n_threads: cores <= 4 ? cores : Math.min(this.phone ? 4 : 8, cores - 2),
      ...(this.gpu ? {} : { n_gpu_layers: 0 }),
      progressCallback: ({ loaded, total }) => onProgress(loaded, total),
    });
  }
  count(text) { return this.ai.tokenize(text).then(t => t.length); }
  chat(messages, { temperature, maxTokens, signal, onText }) {
    let text = "";
    return this.ai.createChatCompletion({
      messages, temperature, max_tokens: maxTokens, top_k: 50, top_p: 0.95, min_p: 0.12, repeat_penalty: 1.06, repeat_last_n: 128,
      stream: true, abortSignal: signal,
      onData: part => { const more = part.choices?.[0]?.delta?.content; if (more) onText(text += more); },
    });
  }
  warm(messages, signal) { return this.chat([...messages, { role: "user", content: "Hi" }], { temperature: 0, maxTokens: 1, signal, onText() {} }); }
  async exit() { await this.ai?.exit(); }
}

// The fast engine needs "relaxed SIMD", which Safari and older browsers lack.
export const canRunFull = () => !window.isApple && WebAssembly.validate(new Uint8Array(
  [0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]));

// Models from earlier versions only take up space now.
export async function deleteOld() {
  try {
    const root = await navigator.storage.getDirectory();
    for (const dir of ["reddach", "cache"]) {
      const folder = await root.getDirectoryHandle(dir).catch(() => null);
      if (folder) for await (const name of folder.keys()) if (/dolphin/i.test(name)) await folder.removeEntry(name).catch(() => {});
    }
  } catch {}
}
export async function deleteModels() {
  try {
    const root = await navigator.storage.getDirectory();
    for (const name of ["reddach", "cache"]) await root.removeEntry(name, { recursive: true }).catch(() => {});
  } catch {}
}

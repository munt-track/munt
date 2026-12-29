// Two ways to run a model, behind the same three calls: load, chat, exit.
//   Lean: small, one core, little memory. Used on iPhone, iPad and Safari.
//   Full: larger and faster, uses all cores and the graphics card. Used elsewhere.
const HF = "https://huggingface.co/bartowski/";
const file = (repo, q) => `${HF}${repo}-GGUF/resolve/main/${repo}-${q}.gguf`;
export const BRAINS = {
  tiny: { repo: "Dolphin3.0-Qwen2.5-0.5B", lean: 353e6, extra: 130e6 },
  small: { repo: "Dolphin3.0-Llama3.2-1B", lean: 773e6, extra: 200e6 },
  big: { repo: "Dolphin3.0-Llama3.2-3B", lean: 1922e6, extra: 420e6 },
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
      const worker = this.worker = new Worker(here("store.js?v=3"));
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
    const { repo, extra } = BRAINS[brain], url = file(repo, "Q4_0"), name = repo + "-Q4_0.gguf";
    const { Wllama } = await import("./vendor/lean.js?v=3");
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
      sampling: { temp: temperature, top_k: 40, top_p: 0.95, min_p: 0.05, penalty_repeat: 1.1, penalty_last_n: 128 },
      onNewToken: (_t, _p, text) => onText(text),
    }));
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
    await this.ai.loadModelFromUrl(file(BRAINS[brain].repo, "Q4_K_M"), {
      n_ctx: CONTEXT, n_batch: 128, n_ubatch: 128, n_parallel: 1, n_ctx_checkpoints: 0, cache_idle_slots: false,
      n_threads: cores <= 4 ? cores : Math.min(this.phone ? 4 : 8, cores - 2),
      ...(this.gpu ? {} : { n_gpu_layers: 0 }),
      progressCallback: ({ loaded, total }) => onProgress(loaded, total),
    });
  }
  count(text) { return this.ai.tokenize(text).then(t => t.length); }
  chat(messages, { temperature, maxTokens, signal, onText }) {
    let text = "";
    return this.ai.createChatCompletion({
      messages, temperature, max_tokens: maxTokens, top_k: 40, top_p: 0.95, min_p: 0.05, repeat_penalty: 1.1, repeat_last_n: 128,
      stream: true, abortSignal: signal,
      onData: part => { const more = part.choices?.[0]?.delta?.content; if (more) onText(text += more); },
    });
  }
  async exit() { await this.ai?.exit(); }
}

// The fast engine needs "relaxed SIMD", which Safari and older browsers lack.
export const canRunFull = () => !window.isApple && WebAssembly.validate(new Uint8Array(
  [0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]));

export async function deleteModels() {
  try {
    const root = await navigator.storage.getDirectory();
    for (const name of ["reddach", "cache"]) await root.removeEntry(name, { recursive: true }).catch(() => {});
  } catch {}
}

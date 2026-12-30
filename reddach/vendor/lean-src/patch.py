# How vendor/lean.js was made: @wllama/wllama 2.3.7 from npm, unpacked to "lean/", patched by this
# script, then: esbuild lean/src/index.ts --bundle --format=esm --minify --target=safari15.4
# lean.wasm is that package's unmodified esm/single-thread/wllama.wasm.
import re,json
def sub(p,prs):
    t=open(p).read()
    for a,b in prs:
        assert t.count(a)==1,(p,a,t.count(a)); t=t.replace(a,b)
    open(p,'w').write(t)
# ---- worker: reserve memory once, fill the model file straight into the heap
sub('lean/src/workers-code/llama-cpp.js',[
("  let minBytes = 128 * 1024 * 1024;\n  let maxBytes = 4096 * 1024 * 1024;","  // Reddach: reserve what this model needs, not 4 GB (iPhones refuse or kill the tab)\n  let minBytes = Math.ceil(RUN_OPTIONS.memory / 65536) * 65536;\n  let maxBytes = Math.min(minBytes + 512 * 1024 * 1024, 4096 * 1024 * 1024);"),
("  while (maxBytes > minBytes) {","  while (maxBytes >= minBytes) {"),
("  if (verb === 'fs.write') {","""  if (verb === 'fs.fill') {
    try {
      await heapfsFill(args[0], args[1]);
      msg({ callbackId, result: {} });
    } catch (err) {
      msg({ callbackId, err });
    }
    return;
  }

  if (verb === 'fs.write') {"""),
("""      // alloc data on heap
""","""      // one growth up front: later ones may copy the whole memory
      const have = Module.HEAPU8.buffer.byteLength;
      if (have < RUN_OPTIONS.memory) Module.growMemory(RUN_OPTIONS.memory);
      // alloc data on heap
"""),
("// Add new file to wllama heapfs","""// Reddach: fill a file from storage (opfs) or the network, 1 MB at a time, with no other copies
const heapfsFill = async (id, { path, url }) => {
  const { ptr, size } = fsIdToFile[id];
  const report = (n) => msg({ verb: 'progress', args: [n, size] });
  let last = 0;
  const tell = (n) => {
    if (n - last > 4e6 || n === size) report((last = n));
  };
  if (path) {
    let dir = await navigator.storage.getDirectory();
    for (const d of path.slice(0, -1)) dir = await dir.getDirectoryHandle(d);
    const file = await dir.getFileHandle(path[path.length - 1]);
    const access = await file.createSyncAccessHandle();
    try {
      const chunk = new Uint8Array(1 << 20);
      for (let at = 0; at < size; ) {
        const n = access.read(chunk, { at });
        if (!n) throw new Error('The stored model is incomplete');
        const k = Math.min(n, size - at);
        Module.HEAPU8.set(k === chunk.length ? chunk : chunk.subarray(0, k), ptr + at);
        at += k;
        tell(at);
      }
    } finally {
      access.close();
    }
    return;
  }
  let at = 0, spare;
  for (let tries = 0; at < size; ) {
    try {
      const res = await fetch(url, {
        // small pieces: the browser buffers whatever we have not read yet
        headers: { Range: `bytes=${at}-${Math.min(at + (16 << 20), size) - 1}` },
        cache: 'no-store',
      });
      if (res.status !== 206) throw new Error('HTTP ' + res.status);
      // read into one reused buffer where the browser can, so no garbage piles up
      let reader, byob;
      try { reader = res.body.getReader({ mode: 'byob' }); byob = spare || new ArrayBuffer(1 << 20); }
      catch { reader = res.body.getReader(); }
      for (;;) {
        const { done, value } = byob ? await reader.read(new Uint8Array(byob)) : await reader.read();
        if (done) break;
        if (at + value.length > size) throw new Error('Unexpected model size');
        Module.HEAPU8.set(value, ptr + at);
        at += value.length;
        if (byob) spare = byob = value.buffer;
        tries = 0;
        tell(at);
      }
    } catch (err) {
      spare = null;
      if (++tries > 6) throw err;
      await new Promise((r) => setTimeout(r, 500 * 2 ** tries));
    }
  }
};

// Add new file to wllama heapfs"""),
])
g=open('lean/src/workers-code/generated.ts').read()
code=json.dumps(open('lean/src/workers-code/llama-cpp.js').read())
g,n=re.subn(r'(export const LLAMA_CPP_WORKER_CODE = )"(?:[^"\\]|\\.)*"',lambda m:m[1]+code,g);assert n==1
open('lean/src/workers-code/generated.ts','w').write(g)
# ---- proxy
sub('lean/src/worker.ts',[
("    | 'fs.write'","    | 'fs.write'\n    | 'fs.fill'"),
("  nbThread: number;\n\n  constructor(","  nbThread: number;\n  memory = 134217728;\n  onProgress?: (loaded: number, total: number) => void;\n\n  constructor("),
("async moduleInit(ggufFiles: { name: string; blob: Blob }[])","async moduleInit(ggufFiles: { name: string; size: number; path?: string[]; url?: string }[])"),
("      nbThread: this.nbThread,\n    };","      nbThread: this.nbThread,\n      memory: this.memory,\n    };"),
("    this.worker.onerror = this.logger.error;","    this.worker.onerror = (e: any) => {\n      this.logger.error(e.message || e);\n      this.abort(e.message || 'worker failed');\n    };"),
("file.blob.size","file.size"),("return this.fileWrite(file.id, file.blob);","return this.pushTask({\n          verb: 'fs.fill',\n          args: [file.id, { path: file.path, url: file.url }],\n          callbackId: this.taskId++,\n        });"),
("    } else if (verb === 'signal.abort') {","    } else if (verb === 'progress') {\n      this.onProgress?.(args[0], args[1]);\n      return;\n    } else if (verb === 'signal.abort') {"),
("  private abort(text: string) {","  // Stop at once, whatever the worker is doing\n  kill() {\n    this.worker?.terminate();\n    this.abort('stopped');\n  }\n\n  private abort(text: string) {"),
])
t=open('lean/src/worker.ts').read()
a=t.index("  /**\n   * Write a Blob to heapfs"); b=t.index("  /**\n   * Parse JSON result"); open('lean/src/worker.ts','w').write(t[:a]+t[b:])
# ---- wllama
sub('lean/src/wllama.ts',[
("    ggufBlobsOrModel: Blob[] | Model,\n    config: LoadModelConfig = {}\n  ): Promise<void> {\n    const blobs","    ggufBlobsOrModel: any,\n    config: LoadModelConfig & { memory?: number; onProgress?: any } = {}\n  ): Promise<void> {\n    const blobs"),
("      name: `model-${i}.gguf`,\n      blob,","      ...blob,\n      name: `model-${i}.gguf`,"),
("    await this.proxy.moduleInit(modelFiles);","    this.proxy.memory = config.memory ?? 134217728;\n    this.proxy.onProgress = config.onProgress;\n    await this.proxy.moduleInit(modelFiles as any);"),
("    for (; nKeep < Math.min(cachedTokens.length, seq.length); nKeep++) {","    // always read at least one token, or there is nothing to continue from\n    for (; nKeep < Math.min(cachedTokens.length, seq.length - 1); nKeep++) {"),
("      await this.decode(tokens, {});\n    }\n    let outBuf","      await this.decode(tokens, { abortSignal: options.abortSignal, onRead: (options as any).onRead } as any);\n    }\n    let outBuf"),
("      const isNotLast = batches.length > 1","      (options as any)?.onRead?.(i, batches.length);\n      const isNotLast = batches.length > 1"),
("    await this.proxy?.wllamaExit();\n","    this.proxy?.kill();\n"),
])
t=open('lean/src/wllama.ts').read()
a=t.index("    const blobs: Blob[] ="); b=t.index("    if (this.proxy) {\n      throw new WllamaError('Module is already",a); t=t[:a]+"    const blobs: any[] = ggufBlobsOrModel;\n"+t[b:]
open('lean/src/wllama.ts','w').write(t)
p='lean/src/wllama.ts'; t=open(p).read()
a="      tokens,\n      this.loadedContextInfo.n_batch\n    );"; assert t.count(a)==2
t=t.replace(a,"      tokens,\n      16 // small steps, so Stop works at once\n    );"); open(p,'w').write(t)
# Models like LFM2 can't rewind. Skip the rewind when the new text simply continues the old.
p='lean/src/wllama.ts'; t=open(p).read()
a="    try {\n      await this.kvRemove(nKeep, -1);"; assert t.count(a)==1
t=t.replace(a,"    if (nKeep === cachedTokens.length) return seq.slice(nKeep);\n"+a); open(p,'w').write(t)

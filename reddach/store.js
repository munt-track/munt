// Worker: downloads a model into the browser's private file storage, straight to
// disk, and carries on where it stopped if the connection drops or the tab closes.
// Each worker fetches one slice and is then thrown away, which is the only sure way
// to make the browser release the memory the download went through.
const SLICE = 48 * 1024 * 1024;
const wait = ms => new Promise(r => setTimeout(r, ms));
onmessage = async ({ data: { url, name } }) => {
  let access, file;
  const open = async () => { access = await file.createSyncAccessHandle(); };
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("reddach", { create: true });
    // An empty "<name>.done" file marks a finished download.
    const done = await dir.getFileHandle(name + ".done").catch(() => null);
    file = await dir.getFileHandle(name, { create: true });
    if (done) {
      const { size } = await file.getFile();
      if (size) return postMessage({ size });
    }
    await open();
    let at = await access.getSize(), total = 0, shown = at;
    const end = at + SLICE;
    for (let tries = 0; ;) {
      try {
        const res = await fetch(url, { headers: { Range: `bytes=${at}-${end - 1}` } });
        if (res.status === 416) { total = at; break; }
        if (!res.ok) throw new Error("HTTP " + res.status);
        if (res.status !== 206) { at = 0; await access.truncate(0); } // server ignored the range: take it all
        total = +(res.headers.get("content-range") || "").split("/")[1] || +res.headers.get("content-length");
        const goal = res.status === 206 ? Math.min(end, total) : total;
        const reader = res.body.getReader();
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          let n;
          try {
            try { n = access.write(part.value, { at }); }
            catch (err) { // iPhones sometimes close the file mid-download: open it again
              if (err.name !== "InvalidStateError") throw err;
              await open(); n = access.write(part.value, { at });
            }
          } catch (err) { throw Object.assign(new Error(err.message), { storage: true }); }
          if (n !== part.value.length) throw Object.assign(new Error("Storage is full"), { storage: true });
          at += n; tries = 0;
          if (at - shown > 2e6) { postMessage({ loaded: shown = at, total }); }
        }
        if (goal && at < goal) throw new Error("Connection lost");
        total ||= at;
        break;
      } catch (err) {
        if (err.storage || ++tries > 8) throw err;
        await access.flush();
        await wait(Math.min(500 * 2 ** tries, 8000));
      }
    }
    await access.flush(); await access.close(); access = null;
    postMessage({ loaded: at, total });
    if (at < total) return postMessage({ more: true });
    await dir.getFileHandle(name + ".done", { create: true });
    postMessage({ size: total });
  } catch (err) {
    try { access?.close(); } catch {}
    postMessage({ error: String(err.message || err), storage: !!err.storage || !/HTTP|onnection|fetch|network|load/i.test(String(err.message)) });
  }
};

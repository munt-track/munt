// Browsers only allow multi-threaded WebAssembly on pages sent with two special
// headers. GitHub Pages can't send them, so this file doubles as a service worker
// that adds them. Without it Reddach still works, just slower.
if (typeof window === "undefined") {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
  self.addEventListener("fetch", e => {
    if (new URL(e.request.url).origin !== location.origin) return;
    e.respondWith(fetch(e.request).then(res => {
      if (!res.status) return res;
      const headers = new Headers(res.headers);
      headers.set("Cross-Origin-Opener-Policy", "same-origin");
      headers.set("Cross-Origin-Embedder-Policy", "require-corp");
      const empty = [204, 205, 304].includes(res.status);
      return new Response(empty ? null : res.body, { status: res.status, statusText: res.statusText, headers });
    }));
  });
} else if (!window.crossOriginIsolated && window.isSecureContext && navigator.serviceWorker) {
  const src = document.currentScript.src;
  navigator.serviceWorker.register(src).then(() => navigator.serviceWorker.ready).then(() => {
    try {
      if (sessionStorage.getItem("isolated")) return; // tried already, don't loop
      sessionStorage.setItem("isolated", "1");
    } catch { return; }
    // Don't reload under someone who has already pressed start.
    if (!window.reddachBusy) location.reload();
  }).catch(() => {});
}

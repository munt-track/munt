// The fast engine uses several processor cores, which browsers only allow on pages
// sent with two special headers. GitHub Pages can't send them, so this file doubles
// as a service worker that adds them. Safari doesn't use that engine and skips this.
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
} else {
  // Every browser on iPhone and iPad is Safari underneath.
  window.isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    || /^((?!chrome|chromium|android|firefox).)*safari/i.test(navigator.userAgent);
  const src = document.currentScript.src, sw = window.isSecureContext && navigator.serviceWorker;
  if (sw && window.isApple) {
    sw.getRegistration(src).then(r => r?.unregister()).catch(() => {});
  } else if (sw && !window.crossOriginIsolated) {
    sw.register(src).then(() => sw.ready).then(() => {
      try {
        if (sessionStorage.getItem("isolated")) return; // tried already, don't loop
        sessionStorage.setItem("isolated", "1");
      } catch { return; }
      if (!window.reddachBusy) location.reload();
    }).catch(() => {});
    // The first visit is about to reload: don't start the engine before that.
    try { window.willReload = !sessionStorage.getItem("isolated"); } catch {}
  }
}

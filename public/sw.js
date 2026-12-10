/* LifeOS Service Worker
 * - فقط فایل‌های برنامه (HTML/JS/CSS/فونت/آیکن) را کش می‌کند؛ داده‌های کاربر در IndexedDB است و هرگز توسط SW لمس نمی‌شود.
 * - به‌روزرسانی کنترل‌شده: نسخهٔ جدید «waiting» می‌ماند تا کاربر دکمهٔ به‌روزرسانی را بزند (SKIP_WAITING).
 * - هنگام انتشار نسخهٔ جدید، مقدار VERSION را تغییر دهید.
 * - هیچ درخواستی به Firebase/شبکهٔ بیرونی کش یا رهگیری نمی‌شود.
 */
const VERSION = "lifeos-1.0.0";
const STATIC = VERSION + "-static";
const PAGES = VERSION + "-pages";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(["/"])).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type === "SKIP_WAITING") self.skipWaiting();
  if (d.type === "CACHE_URLS") e.waitUntil(precache(d.urls || []));
});

async function precache(urls) {
  const pages = await caches.open(PAGES);
  const statics = await caches.open(STATIC);
  for (const u of urls) {
    try {
      const res = await fetch(u, { credentials: "same-origin" });
      if (!res.ok) continue;
      const copy = res.clone();
      await pages.put(u, copy);
      const html = await res.text();
      const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || []);
      for (const a of assets) {
        if (await statics.match(a)) continue;
        try {
          const r = await fetch(a);
          if (r.ok) await statics.put(a, r);
        } catch (_) {}
      }
    } catch (_) {}
  }
}

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|ttf|png|jpg|svg|ico|webp)$/.test(url.pathname);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (isStaticAsset(url)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  const isNav = req.mode === "navigate";
  const isRsc = req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isNav || isRsc) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(isNav ? url.pathname : req, copy));
          }
          return res;
        })
        .catch(async () => {
          const hit = (await caches.match(isNav ? url.pathname : req, { ignoreSearch: !isRsc })) || (isNav && (await caches.match("/")));
          return hit || new Response("آفلاین هستید و این صفحه هنوز ذخیره نشده است.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
        }),
    );
  }
});

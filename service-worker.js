/* ============================================================
   service-worker.js — minimal PWA service worker
   Network-first for navigation & app files; no API caching.
   ============================================================ */

const CACHE_NAME = "gym-tracker-shell-v1";
const SHELL = [
  "/",
  "/index.html",
  "/css/common.css",
  "/css/components.css",
  "/css/dashboard.css",
  "/css/workouts.css",
  "/css/routines.css",
  "/css/progress.css",
  "/js/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Never intercept Supabase / cross-origin API calls.
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for same-origin GETs; fall back to cache offline.
  if (req.method !== "GET") return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match("/index.html")))
  );
});
const CACHE = "tacos-orientales-shell-v1";
const STATIC = ["./", "./index.html", "./login.html", "./manifest.webmanifest", "./imagenes/icon-192.png", "./imagenes/icon-512.png"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(STATIC)).then(() => self.skipWaiting())); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === "navigate") { event.respondWith(fetch(req).catch(() => caches.match(req).then(r => r || caches.match("./index.html")))); return; }
  if (/\.(png|ico|webp|svg)$/.test(new URL(req.url).pathname)) event.respondWith(caches.match(req).then(cached => cached || fetch(req).then(response => { if (response.ok) { const clone=response.clone(); caches.open(CACHE).then(cache => cache.put(req, clone)); } return response; })));
});

importScripts('https://www.gstatic.com/firebasejs/12.2.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.2.1/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:'AIzaSyBfVMPxDUSK6zmzDEOR733rNliC32ehXus',authDomain:'tacosorientales2026-ef7ab.firebaseapp.com',projectId:'tacosorientales2026-ef7ab',messagingSenderId:'341276997712',appId:'1:341276997712:web:993c7af867386c01ddf955'});
firebase.messaging();

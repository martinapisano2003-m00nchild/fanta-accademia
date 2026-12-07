// ============================================================
// SERVICE WORKER — FANTA-ACCADEMIA 2026 (PWA & NOTIFICHE PUSH)
// Aggiornamento 7 Dicembre: il file non era mai stato caricato su GitHub,
// per questo sui telefoni le notifiche non partivano.
// ============================================================

const CACHE_NAME = 'fanta-accademia-v4';
const DEFAULT_ICON = './icons/icon-192.png';
const DEFAULT_BADGE = './icons/badge-96.png';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Sezione da aprire (#social, #home, ...) letta dall'indirizzo della notifica
function tabFromUrl(url) {
  const hash = String(url || '').split('#')[1] || '';
  return hash.trim();
}

// Gestione clic sulle notifiche: porta in primo piano l'app già aperta sulla sezione giusta,
// altrimenti la apre (theme.js manda poi ognuno sul proprio tema, mantenendo #sezione).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || './quizshow.html';
  const targetUrl = new URL(rawUrl, self.registration.scope).href;
  const tab = tabFromUrl(rawUrl);

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          if (tab) client.postMessage({ type: 'open-tab', tab });
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Notifiche push inviate da un server (pronto per il passo successivo: arrivano anche ad app chiusa).
// Formato atteso: { "title": "...", "body": "...", "url": "./quizshow.html#social", "tag": "..." }
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || '🔔 Fanta-Accademia 2026';
  const options = {
    body: payload.body || '',
    tag: payload.tag || 'fanta-push',
    renotify: true,
    icon: payload.icon || DEFAULT_ICON,
    badge: DEFAULT_BADGE,
    data: { url: payload.url || './quizshow.html' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// Listener per messaggi provenienti dall'app
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    self.registration.showNotification(title, options);
  }
});

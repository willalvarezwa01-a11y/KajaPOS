// KajaPOS Service Worker Notifications Extension (imported by Workbox sw.js)

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification && event.notification.data ? event.notification.data : {};
  var rawUrl = typeof data.url === 'string' && data.url ? data.url : '/';
  var targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      var targetOriginPath = new URL(targetUrl).pathname;
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        try {
          var clientUrl = new URL(client.url);
          if (clientUrl.pathname === targetOriginPath && 'focus' in client) {
            if ('navigate' in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then(function (c) {
                return c ? c.focus() : client.focus();
              });
            }
            return client.focus();
          }
        } catch (e) {
          // Ignore malformed client URL
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('push', function (event) {
  if (!event.data) return;
  var payload = {};
  try {
    payload = event.data.json();
  } catch (e) {
    payload = { title: 'KajaPOS', body: event.data.text() };
  }
  var title = payload.title || 'KajaPOS';
  var options = {
    body: payload.body || '',
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    tag: payload.tag || 'kajapos-push',
    vibrate: [180, 90, 180],
    data: { url: payload.url || '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// KajaPOS Service Worker Notifications Extension (imported by Workbox sw.js)

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var scopeUrl = (self.registration && self.registration.scope) || self.location.origin + '/';
  var data = event.notification && event.notification.data ? event.notification.data : {};
  var rawUrl = typeof data.url === 'string' && data.url ? data.url : './';
  var targetUrl = new URL(rawUrl, rawUrl.startsWith('/') ? self.location.origin : scopeUrl).href;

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
  var scopeUrl = (self.registration && self.registration.scope) || self.location.origin + '/';
  var payload = {};
  try {
    payload = event.data.json();
  } catch (e) {
    payload = { title: 'KajaPOS', body: event.data.text() };
  }
  var defaultIcon = new URL('pwa-192x192.png', scopeUrl).href;
  var title = payload.title || 'KajaPOS';
  var options = {
    body: payload.body || '',
    icon: payload.icon || defaultIcon,
    badge: payload.badge || defaultIcon,
    tag: payload.tag || 'kajapos-push',
    vibrate: [180, 90, 180],
    data: { url: payload.url || scopeUrl },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

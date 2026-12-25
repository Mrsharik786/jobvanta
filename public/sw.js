/* JOBVANTA service worker for browser push notifications. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'JOBVANTA', body: event.data ? event.data.text() : 'You have a new notification.' };
  }
  const title = data.title || 'JOBVANTA';
  const options = {
    body: data.body || 'You have a new notification.',
    icon: '/icon.svg',
    badge: '/icon.svg',
    data: { url: data.url || '/home' },
    tag: data.tag || 'jobvanta',
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/home';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return clients.openWindow ? clients.openWindow(target) : null;
    }),
  );
});

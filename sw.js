// Vetëm për njoftime: në telefon (Android) njoftimi shfaqet përmes këtij skedari. Nuk ruan asgjë në cache.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then(w => w.length ? w[0].focus() : clients.openWindow("./?panel")));
});

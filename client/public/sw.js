self.addEventListener("push", (event) => {
  let sermon = {};
  try {
    sermon = event.data?.json() || {};
  } catch {
    sermon = { title: "A new sermon is available" };
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const visibleClients = clients.filter(
          (client) => client.visibilityState === "visible",
        );
        if (visibleClients.length) {
          visibleClients.forEach((client) =>
            client.postMessage({ type: "SERMON_PUBLISHED", sermon }),
          );
          return;
        }

        return self.registration.showNotification(
          sermon.title || "A new sermon is available",
          {
            body: sermon.body || "Listen to the latest message.",
            tag: `sermon-${sermon.sermonId || Date.now()}`,
            data: { url: sermon.url || "/#sermons" },
          },
        );
      }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(
    event.notification.data?.url || "/#sermons",
    self.location.origin,
  );
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const sameOriginClient = clients.find(
          (client) => new URL(client.url).origin === targetUrl.origin,
        );
        if (sameOriginClient) {
          sameOriginClient.navigate(targetUrl.href);
          return sameOriginClient.focus();
        }
        return self.clients.openWindow(targetUrl.href);
      }),
  );
});

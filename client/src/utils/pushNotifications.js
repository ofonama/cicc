import { apiRequest } from "../api";

function decodeBase64Url(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(base64), (character) =>
    character.charCodeAt(0),
  );
}

export async function enableDeviceNotifications(email) {
  if (
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    throw new Error("This browser cannot receive device notifications.");
  }

  const [{ publicKey }, registration] = await Promise.all([
    apiRequest("/push/public-key"),
    navigator.serviceWorker.register("/sw.js"),
  ]);
  const subscription =
    (await registration.pushManager.getSubscription()) ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeBase64Url(publicKey),
    }));

  return apiRequest("/push/subscriptions", {
    method: "POST",
    body: JSON.stringify({ email, subscription: subscription.toJSON() }),
  });
}

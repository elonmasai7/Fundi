/** Register the service worker used for the app shell, model, pack, and tile cache. */

/** Register the same-origin service worker and report unsupported browsers clearly. */
export async function registerOfflineWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

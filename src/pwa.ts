/**
 * Service worker registration with an explicit update flow: a new worker waits until the
 * player accepts the update, so a match is never interrupted and old caches never mix with
 * new code.
 */
let waiting: ServiceWorker | null = null;
// Only reload when the player accepted an update. On the very first visit the new worker
// claims the page too (controllerchange), and reloading then would kill a running match.
let updateAccepted = false;
const listeners = new Set<() => void>();

export function onUpdateAvailable(fn: () => void): () => void {
  listeners.add(fn);
  if (waiting) fn();
  return () => listeners.delete(fn);
}

function notify(w: ServiceWorker) {
  waiting = w;
  for (const l of listeners) l();
}

export function applyUpdate(): void {
  if (!waiting) return;
  updateAccepted = true;
  // Another tab may already have accepted this update: the worker is then active (or replaced)
  // and SKIP_WAITING would do nothing. This tab still runs old code, so just reload it.
  if (waiting.state !== 'installed') {
    location.reload();
    return;
  }
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
      });
      if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) notify(nw);
        });
      });
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading || !updateAccepted) return;
        reloading = true;
        location.reload();
      });
      // check for updates when the app comes back to the foreground
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) void reg.update();
      });
    } catch (e) {
      console.warn('[ZombieRush180] service worker registration failed', e);
    }
  });
}

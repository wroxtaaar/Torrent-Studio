// PWA glue: service worker registration, "new version" prompt and the install prompt.
export type PwaState = { updateReady: boolean; canInstall: boolean; iosHint: boolean };

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let state: PwaState = { updateReady: false, canInstall: false, iosHint: false };
let installEvent: InstallEvent | null = null;
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();

const set = (patch: Partial<PwaState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } };

export const pwaStore = {
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => state,
};

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export async function installApp() {
  if (!installEvent) return;
  const ev = installEvent;
  installEvent = null;
  set({ canInstall: false });
  await ev.prompt();
  await ev.userChoice.catch(() => undefined);
}

export function dismissInstall() {
  write('ts-install-dismissed', String(Date.now()));
  set({ canInstall: false, iosHint: false });
}

export function applyUpdate() {
  if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
  else window.location.reload();
}

export function initPwa() {
  if (isStandalone()) return;
  const dismissedAt = Number(read('ts-install-dismissed') || 0);
  const recentlyDismissed = Date.now() - dismissedAt < 14 * 24 * 3600 * 1000;

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvent = e as InstallEvent;
    if (!recentlyDismissed) set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => set({ canInstall: false, iosHint: false }));

  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS/.test(ua);
  if (ios && !recentlyDismissed) set({ iosHint: true });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(reg => {
      const track = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          // Only a worker replacing a running one is an "update" (not the first install).
          if (worker.state === 'installed' && navigator.serviceWorker.controller) { waiting = worker; set({ updateReady: true }); }
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; set({ updateReady: true }); }
      reg.addEventListener('updatefound', () => track(reg.installing));
      // Check for a new version when the app comes back to the foreground.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => undefined); });
    }).catch(() => undefined);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  });
}

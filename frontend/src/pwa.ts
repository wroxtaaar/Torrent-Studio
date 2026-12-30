// PWA glue. Updates are silent; the only UI is an "Install app" button that exists
// only while the app is not installed on this device.
export type PwaState = { canInstall: boolean; ios: boolean };

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let state: PwaState = { canInstall: false, ios: false };
let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();

const set = (patch: Partial<PwaState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };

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

export function initPwa() {
  if (isStandalone()) return;

  // Browsers fire this only when the app is NOT installed, so an installed phone never sees the button.
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvent = e as InstallEvent;
    const related = (navigator as unknown as { getInstalledRelatedApps?: () => Promise<unknown[]> }).getInstalledRelatedApps;
    if (!related) { set({ canInstall: true }); return; }
    related.call(navigator).then(apps => { if (!apps.length) set({ canInstall: true }); }, () => set({ canInstall: true }));
  });
  window.addEventListener('appinstalled', () => { installEvent = null; set({ canInstall: false, ios: false }); });

  // iPhone Safari never fires the event. An installed iPhone app opens standalone, so a Safari tab means not installed.
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS/.test(ua)) set({ ios: true });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    // A new worker activates by itself; pages keep running and pick up new code on the next open.
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

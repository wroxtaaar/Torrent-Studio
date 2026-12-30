import React, { useSyncExternalStore } from 'react';
import { applyUpdate, dismissInstall, installApp, pwaStore } from '../pwa.ts';

/** Small bottom banners: "new version" and "install app" (with an Add to Home Screen hint on iPhone). */
export const PwaPrompts: React.FC = () => {
  const s = useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.get);
  if (!s.updateReady && !s.canInstall && !s.iosHint) return null;
  const box = 'pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-3 text-sm text-slate-100 shadow-xl backdrop-blur';
  const primary = 'rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 active:scale-95';
  const ghost = 'rounded-lg px-2 py-1.5 text-xs text-slate-400';
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[9999] flex flex-col items-center gap-2 p-4" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      {s.updateReady && (
        <div className={box}>
          <span>New version available</span>
          <button className={primary} onClick={applyUpdate}>Refresh</button>
        </div>
      )}
      {s.canInstall && !s.updateReady && (
        <div className={box}>
          <span>Install Torrent Studio as an app</span>
          <button className={primary} onClick={() => { void installApp(); }}>Install</button>
          <button className={ghost} onClick={dismissInstall}>Not now</button>
        </div>
      )}
      {s.iosHint && !s.updateReady && (
        <div className={box}>
          <span>To install: tap Share, then Add to Home Screen</span>
          <button className={ghost} onClick={dismissInstall}>Got it</button>
        </div>
      )}
    </div>
  );
};

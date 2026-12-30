import React, { useState, useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import { installApp, pwaStore } from '../pwa.ts';

/** Header "Install" button. Renders nothing when the app is already installed on this device. */
export const InstallButton: React.FC = () => {
  const s = useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.get);
  const [hint, setHint] = useState(false);
  if (!s.canInstall && !s.ios) return null;
  return (
    <div className="relative">
      <button
        onClick={() => { if (s.canInstall) void installApp(); else setHint(v => !v); }}
        className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 transition tap-target flex items-center gap-1.5 border border-cyan-500/30 text-xs font-bold"
        title="Install Torrent Studio as an app"
      >
        <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        <span className="hidden sm:inline">Install</span>
      </button>
      {hint && s.ios && (
        <div className="absolute right-0 top-full mt-2 z-50 w-56 rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs text-slate-200 shadow-xl">
          Tap the Share button, then Add to Home Screen.
        </div>
      )}
    </div>
  );
};

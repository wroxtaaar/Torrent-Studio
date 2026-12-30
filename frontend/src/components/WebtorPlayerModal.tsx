import { createPortal } from 'react-dom';
import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { copyTextNow, openWebtorDownload } from './torrent-search/webtor.ts';

/**
 * Large torrents are played through webtor.io, which no longer lets other sites embed its player. So this panel walks the
 * user through it: copy the magnet, open Webtor, then play. (Name kept so the callers did not change.)
 */
export const WebtorPlayerModal: React.FC<{ title: string; magnetUrl: string; label?: string; path?: string; onClose: () => void }> = ({ title, magnetUrl, label, path, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = () => { setCopied(copyTextNow(magnetUrl)); };
  const open = () => { openWebtorDownload(magnetUrl); setCopied(true); setOpened(true); };   // this also copies the magnet again

  const step = (number: number, done: boolean) => (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-emerald-500 text-slate-950' : 'bg-cyan-500/20 text-cyan-300'}`}>
      {done ? <Check className="h-3.5 w-3.5" /> : number}
    </span>
  );

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3" role="dialog" aria-modal="true" aria-label={`Play ${title} online`}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-100">{title}</h2>
            {label && <p className="truncate text-[11px] text-slate-400">{label}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"><X className="h-4 w-4" /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-100">Play it online with Webtor</h3>
            <p className="mt-1 text-xs text-slate-400">This file is large, so it plays on webtor.io, a free site. Follow these steps:</p>
          </div>

          <ol className="space-y-3">
            <li className="flex gap-3">
              {step(1, copied)}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">Copy the link</p>
                <button type="button" onClick={copy}
                  className={`mt-1.5 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${copied ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'}`}>
                  {copied ? <><Check className="h-3.5 w-3.5" />Copied</> : <><Copy className="h-3.5 w-3.5" />Copy magnet link</>}
                </button>
              </div>
            </li>
            <li className="flex gap-3">
              {step(2, opened)}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">Open Webtor</p>
                <button type="button" onClick={open}
                  className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25">
                  <ExternalLink className="h-3.5 w-3.5" />Open webtor.io
                </button>
                <p className="mt-1 text-[11px] text-slate-500">It opens in a new tab. Come back here with the back button.</p>
              </div>
            </li>
            <li className="flex gap-3">
              {step(3, false)}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">Play the video</p>
                <p className="mt-1 text-xs text-slate-300">
                  On Webtor, open the video file in the list and tap its play button. If Webtor says it cannot find the torrent, paste the link you copied into its box and tap Go.
                </p>
                {path && <p className="mt-1 break-words text-[11px] text-slate-400">File to pick: <span className="text-slate-200">{path}</span></p>}
              </div>
            </li>
          </ol>

          <p className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-[11px] text-slate-400">
            Big files can take a minute to start. For a quicker start, close this and try the other Play options on the card.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};

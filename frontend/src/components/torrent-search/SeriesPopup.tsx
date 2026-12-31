import { createPortal } from 'react-dom';
import React, { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Play, Users, X } from 'lucide-react';
import type { TorrentSearchResult } from '../../api/types.ts';
import { formatBytes } from '../../utils/formatters.ts';
import { GLOW } from '../MovieActionButtons.tsx';
import { BUCKET_LABELS, formatLabelOf, type ResolutionBucket } from './actionOrdering.ts';
import { torrentQualityDetails, torrentResultKey } from './grouping.ts';
import { groupByQuality, groupBySeason } from './TvSeasonActions.tsx';
import { openWebtorDownload, webtorTorrentPageUrl } from './webtor.ts';

/**
 * One pop-up with everything for a series: season chips, quality buttons and the packs of that season.
 * Play opens the VidRift / NexStream picker; Webtor plays the torrent online or downloads it.
 */
export const SeriesPopup: React.FC<{
  title: string;
  year?: string | number;
  tmdbId?: number | string;
  posterSrc?: string;
  releases: TorrentSearchResult[];
  onClose: () => void;
  onPlay: () => void;
}> = ({ title, year, tmdbId, posterSrc, releases, onClose, onPlay }) => {
  // Release year of each season (best effort; the chips just stay as S1, S2 ... when it is unknown).
  const [seasonYears, setSeasonYears] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!tmdbId) return;
    let live = true;
    fetch('/api/nexstream/season-years?tmdb_id=' + encodeURIComponent(String(tmdbId)))
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (live && data && data.years) setSeasonYears(data.years); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [tmdbId]);
  const seasons = useMemo(() => groupBySeason(releases.filter(row => row.magnetUrl)), [releases]);
  const [seasonId, setSeasonId] = useState(() => seasons[0]?.id || '');
  const season = seasons.find(chip => chip.id === seasonId) || seasons[0];
  const qualities = useMemo(() => groupByQuality(season?.rows || []), [season]);
  const [bucket, setBucket] = useState<ResolutionBucket | ''>('');
  const activeGroup = qualities.find(group => group.bucket === bucket) || qualities[qualities.length - 1];
  const [packKey, setPackKey] = useState('');
  const pack = activeGroup?.rows.find(row => torrentResultKey(row) === packKey) || activeGroup?.rows[0];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, [onClose]);

  const magnet = String(pack?.magnetUrl || '');
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Seasons and quality of ${title}`}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/80 bg-slate-950 shadow-2xl sm:rounded-3xl">
        <header className="relative shrink-0 overflow-hidden border-b border-slate-800">
          {posterSrc && <img src={posterSrc} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-xl" />}
          <div className="relative flex items-center gap-3 bg-gradient-to-b from-slate-950/40 to-slate-950/90 px-4 py-3">
            {posterSrc && <img src={posterSrc} alt={title} className="h-16 w-11 shrink-0 rounded-lg border border-slate-700 object-cover shadow-lg" />}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-extrabold text-white">{title}</h2>
              <p className="text-[11px] text-slate-400">{year ? year + ' · ' : ''}{seasons.length > 1 ? seasons.filter(chip => chip.id !== 'complete').length + ' seasons' : 'Seasons and quality'}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 rounded-full bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
          {seasons.length > 1 && <section aria-label="Season">
            <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Season</h3>
            <div role="tablist" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
              {seasons.map(chip => {
                const on = chip.id === season?.id;
                return (
                  <button key={chip.id} role="tab" aria-selected={on} type="button" onClick={() => { setSeasonId(chip.id); setBucket(''); setPackKey(''); }}
                    className={'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ' + (on ? 'border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_14px_rgba(34,211,238,0.5)]' : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800')}>
                    {chip.label}
                    {seasonYears[chip.id.replace(/^s/, '')] && /^s\d+$/.test(chip.id) ? <span className="ml-1.5 text-[10px] font-medium opacity-70">{seasonYears[chip.id.replace(/^s/, '')]}</span> : null}
                  </button>
                );
              })}
            </div>
          </section>}

          <section aria-label="Quality">
            <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Quality</h3>
            <div className="flex gap-2">
              {qualities.map(group => {
                const on = group === activeGroup;
                return (
                  <button key={group.bucket} type="button" aria-pressed={on} onClick={() => { setBucket(group.bucket); setPackKey(''); }}
                    className={'inline-flex min-w-0 flex-1 items-center justify-center rounded-xl border px-3 py-2 text-sm font-extrabold transition ' + (on ? GLOW[group.bucket].active : 'bg-slate-900/70 hover:bg-slate-800 ' + GLOW[group.bucket].idle)}>
                    {BUCKET_LABELS[group.bucket]}
                  </button>
                );
              })}
            </div>
          </section>

          {activeGroup && activeGroup.rows.length > 0 && (
            <section aria-label="Release">
              <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Release</h3>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                {activeGroup.rows.map(row => {
                  const on = row === pack;
                  return (
                    <button key={torrentResultKey(row)} type="button" aria-pressed={on} onClick={() => setPackKey(torrentResultKey(row))}
                      className={'shrink-0 rounded-xl border px-3 py-2 text-left transition ' + (on ? 'border-cyan-300 bg-cyan-500/15' : 'border-slate-800 bg-slate-900/70 hover:bg-slate-800')}>
                      <div className="text-xs font-extrabold text-white">{formatBytes(Number(row.size) || 0)}</div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-400"><span>{formatLabelOf(torrentQualityDetails(row).label)}</span><Users className="ml-1 h-3 w-3" />{Number(row.seeders) || 0}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-800 bg-slate-950 px-4 py-3">
          <div className="flex gap-2">
            <button type="button" onClick={onPlay}
              className="inline-flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 py-2 text-violet-200 hover:bg-violet-500/25">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold"><Play className="h-3.5 w-3.5 fill-current" />Play</span>
              <span className="text-[10px] font-medium opacity-70">Stream instantly</span>
            </button>
            <button type="button" disabled={!pack} onClick={() => pack && openWebtorDownload(magnet)}
              className="inline-flex flex-[1.4] flex-col items-center justify-center gap-0.5 rounded-xl bg-cyan-500 px-3 py-2 text-slate-950 hover:bg-cyan-400 disabled:opacity-40">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold"><Play className="h-3.5 w-3.5 fill-current" /><Download className="h-3.5 w-3.5" />Play or download on Webtor</span>
              <span className="text-[10px] font-medium opacity-70">{pack ? formatBytes(Number(pack.size) || 0) + ' · ' : ''}Watch in your browser or save the files</span>
            </button>
            {pack && webtorTorrentPageUrl(magnet) && (
              <a href={webtorTorrentPageUrl(magnet)} target="_blank" rel="noreferrer" title="Open on webtor.io" aria-label="Open on webtor.io"
                className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-300 hover:text-white"><ExternalLink className="h-3.5 w-3.5" /></a>
            )}
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
};

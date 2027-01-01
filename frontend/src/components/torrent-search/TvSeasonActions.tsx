import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, Download, Play, Users, X } from 'lucide-react';
import type { TorrentSearchResult } from '../../api/types.ts';
import { formatBytes } from '../../utils/formatters.ts';
import { GLOW, tileClass } from '../MovieActionButtons.tsx';
import { BUCKET_LABELS, BUCKET_ORDER, formatLabelOf, resolutionBucket, visibleBuckets, type ResolutionBucket } from './actionOrdering.ts';
import { torrentQualityDetails, torrentResultKey } from './grouping.ts';

export interface SeasonChip { id: string; label: string; rows: TorrentSearchResult[] }

/** Season chips in order S1, S2 ... and "Complete series" last. Packs without a season number count as complete. */
export function groupBySeason(rows: TorrentSearchResult[]): SeasonChip[] {
  const seasons = new Map<number, TorrentSearchResult[]>();
  const complete: TorrentSearchResult[] = [];
  for (const row of rows) {
    const season = Number(row.season) || 0;
    if (row.scope === 'complete' || !season) complete.push(row);
    else seasons.set(season, [...(seasons.get(season) || []), row]);
  }
  const chips: SeasonChip[] = [...seasons.entries()].sort((a, b) => a[0] - b[0]).map(([season, list]) => ({ id: 's' + season, label: 'S' + season, rows: list }));
  // One season only: a complete-series pack is the same episodes, so its qualities and sizes join that season.
  if (chips.length === 1 && complete.length) { chips[0] = { ...chips[0], rows: [...chips[0].rows, ...complete] }; return chips; }
  if (complete.length) chips.push({ id: 'complete', label: 'Complete series', rows: complete });
  return chips;
}

/** Per quality bucket (720p / 1080p / 4K) the packs of one season, bigger and better-seeded first. */
export function groupByQuality(rows: TorrentSearchResult[]): { bucket: ResolutionBucket; rows: TorrentSearchResult[] }[] {
  return visibleBuckets(BUCKET_ORDER.map(bucket => ({
    bucket,
    rows: rows.filter(row => resolutionBucket(row) === bucket)
      .sort((a, b) => (Number(b.seeders) || 0) - (Number(a.seeders) || 0) || (Number(b.size) || 0) - (Number(a.size) || 0)),
  })));
}

/** Release year of each season (best effort; the list just omits years when unknown). */
function useSeasonYears(tmdbId?: number | string): Record<string, string> {
  const [years, setYears] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!tmdbId) return;
    let live = true;
    fetch('/api/nexstream/season-years?tmdb_id=' + encodeURIComponent(String(tmdbId)))
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (live && data && data.years) setYears(data.years); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [tmdbId]);
  return years;
}

/** Pop-up behind the Webtor button: pick a season, then a quality and size; the pick opens that pack on Webtor. */
const WebtorSeasonsModal: React.FC<{
  title: string;
  chips: SeasonChip[];
  seasonYears: Record<string, string>;
  onPick: (row: TorrentSearchResult) => void;
  onClose: () => void;
}> = ({ title, chips, seasonYears, onPick, onClose }) => {
  // A single season skips the season list.
  const [seasonId, setSeasonId] = useState(chips.length === 1 ? chips[0].id : '');
  const season = chips.find(chip => chip.id === seasonId);
  const qualities = useMemo(() => groupByQuality(season?.rows || []), [season]);
  const yearOf = (chip: SeasonChip) => (/^s\d+$/.test(chip.id) ? seasonYears[chip.id.slice(1)] || '' : '');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Play or download ${title} on Webtor`}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-700/80 bg-slate-950 shadow-2xl sm:rounded-3xl">
        <header className="flex shrink-0 items-center gap-2 border-b border-slate-800 px-4 py-3">
          {season && chips.length > 1 && (
            <button type="button" onClick={() => setSeasonId('')} aria-label="Back to seasons" className="shrink-0 rounded-full bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"><ArrowLeft className="h-4 w-4" /></button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-extrabold text-white">{title}</h2>
            <p className="text-[11px] text-slate-400">{season ? `${season.label}${yearOf(season) ? ' · ' + yearOf(season) : ''} · choose quality` : 'Choose a season'} · Webtor plays and downloads</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 rounded-full bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"><X className="h-4 w-4" /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4">
          {!season && chips.map(chip => (
            <button key={chip.id} type="button" onClick={() => setSeasonId(chip.id)}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-left transition hover:border-cyan-400/50 hover:bg-slate-800">
              <span className="text-sm font-extrabold text-white">{chip.label === 'Complete series' ? chip.label : 'Season ' + chip.label.slice(1)}</span>
              {yearOf(chip) && <span className="text-xs text-slate-400">{yearOf(chip)}</span>}
              <ChevronRight className="ml-auto h-4 w-4 text-slate-500" />
            </button>
          ))}
          {season && qualities.map(group => (
            <section key={group.bucket} aria-label={BUCKET_LABELS[group.bucket]} className="space-y-1.5">
              <h3 className={'inline-block rounded-lg border px-2 py-0.5 text-xs font-extrabold ' + GLOW[group.bucket].idle}>{BUCKET_LABELS[group.bucket]}</h3>
              {group.rows.map(row => (
                <button key={torrentResultKey(row)} type="button" title={String(row.title || '')} onClick={() => { onPick(row); onClose(); }}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-left transition hover:border-cyan-400/50 hover:bg-slate-800">
                  <span className="text-sm font-extrabold text-white">{formatBytes(Number(row.size) || 0)}</span>
                  <span className="text-[11px] text-slate-400">{formatLabelOf(torrentQualityDetails(row).label)}</span>
                  <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-400"><Users className="h-3 w-3" />{Number(row.seeders) || 0}</span>
                </button>
              ))}
            </section>
          ))}
          {season && qualities.length === 0 && <p className="py-6 text-center text-sm text-slate-400">No packs for this season.</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
};

/**
 * Series actions: two full-width buttons. "Direct play" opens the VidRift / NexStream picker; "Play / Download on Webtor"
 * opens a pop-up where the person picks a season, then a quality and size, which opens that pack on Webtor.
 */
export const TvSeasonActions: React.FC<{
  title?: string;
  releases: TorrentSearchResult[];
  onPlay: () => void;
  onWebtorDownload: (row: TorrentSearchResult) => void;
  tmdbId?: number | string;
}> = ({ title = 'Series', releases, onPlay, onWebtorDownload, tmdbId }) => {
  const seasonYears = useSeasonYears(tmdbId);
  const chips = useMemo(() => groupBySeason(releases.filter(row => row.magnetUrl)), [releases]);
  const [open, setOpen] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <button type="button" onClick={onPlay} className={tileClass + ' border border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'}>
        <Play className="h-3 w-3 shrink-0 fill-current" /><span>Direct play</span>
      </button>
      {chips.length > 0 && (
        <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={tileClass + ' bg-cyan-500 text-slate-950 hover:bg-cyan-400'}>
          <Download className="h-3 w-3 shrink-0" /><span>Play / Download on Webtor</span>
        </button>
      )}
      {open && <WebtorSeasonsModal title={title} chips={chips} seasonYears={seasonYears} onPick={onWebtorDownload} onClose={() => setOpen(false)} />}
    </div>
  );
};

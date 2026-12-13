import React, { useEffect, useState } from 'react';
import { Flame, Star } from 'lucide-react';
import { API_BASE, api } from '../../../api/client.ts';
import { lowQualityPosterUrl } from '../posterUrls.ts';

type Pick = { id: string; title: string; year?: number | string; posterUrl: string; backdropUrl: string; rating: number | null; overview: string };
type Row = { section: 'hollywood' | 'bollywood'; heading: string; picks: Pick[] };

const absolute = (value: unknown) => {
  const url = String(value || '').trim();
  return url.startsWith('/') ? API_BASE + url : url;
};

function picksFrom(document: any, key: string): Pick[] {
  const node = document?.subsections?.[key];
  const rows: any[] = Array.isArray(node?.results) ? node.results : [];
  return rows.slice(0, 14).map(row => {
    const imdb = Number(row.imdbRating);
    const tmdb = Number(row.rating);
    return {
      id: String(row.tmdbId || row.id || row.title),
      title: String(row.title || ''),
      year: row.year,
      posterUrl: absolute(row.posterUrl),
      backdropUrl: absolute(row.backdropUrl),
      rating: imdb > 0 ? imdb : tmdb > 0 ? tmdb : null,
      overview: String(row.overview || ''),
    };
  }).filter(pick => pick.title && pick.posterUrl);
}

/** The section chips are real buttons; a tap on the banner or a poster presses the matching one. */
const openSection = (section: Row['section']) => {
  (document.querySelector(`[data-section="${section}"]`) as HTMLButtonElement | null)?.click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

/** Landing view: a banner for this week's top trending title and sideways rows of trending films. Reads the cached sections only. */
export const HomeShowcase: React.FC = () => {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [hollywood, bollywood] = await Promise.all([api.getSectionCache('hollywood'), api.getSectionCache('bollywood')]);
        if (cancelled) return;
        const loaded: Row[] = [
          { section: 'hollywood', heading: 'Trending in Hollywood', picks: picksFrom(hollywood, 'trending') },
          { section: 'bollywood', heading: 'Trending in Bollywood', picks: picksFrom(bollywood, 'trending') },
        ];
        setRows(loaded.filter(row => row.picks.length > 0));
      } catch {
        if (!cancelled) setRows([]);   // the page works without it
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (rows && rows.length === 0) return null;
  if (!rows) {
    return (
      <div className="mt-4 space-y-4" aria-hidden="true">
        <div className="skeleton h-44 sm:h-64 w-full" />
        <div className="flex gap-3 overflow-hidden">{[0, 1, 2, 3, 4].map(i => <div key={i} className="skeleton h-40 w-28 shrink-0" />)}</div>
      </div>
    );
  }

  const hero = rows.flatMap(row => row.picks.map(pick => ({ row, pick }))).find(entry => entry.pick.backdropUrl);
  return (
    <section className="fade-up mt-4 space-y-5" aria-label="Trending now">
      {hero && (
        <button type="button" onClick={() => openSection(hero.row.section)} aria-label={`Open ${hero.row.heading}`}
          className="group relative block h-52 w-full overflow-hidden rounded-3xl border border-slate-800/80 text-left sm:h-72">
          <img src={hero.pick.backdropUrl} alt="" loading="eager" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/70 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-cyan-200 backdrop-blur-md">
              <Flame className="h-3 w-3" />Trending this week
            </span>
            <h2 className="mt-2 line-clamp-2 text-2xl font-extrabold leading-tight text-white sm:text-4xl">{hero.pick.title}</h2>
            <div className="mt-1 flex items-center gap-3 text-xs text-slate-300">
              {hero.pick.year ? <span>{hero.pick.year}</span> : null}
              {hero.pick.rating ? <span className="inline-flex items-center gap-1 font-bold text-amber-300"><Star className="h-3 w-3 fill-current" />{hero.pick.rating.toFixed(1)}</span> : null}
            </div>
            {hero.pick.overview && <p className="mt-2 hidden max-w-2xl line-clamp-2 text-sm text-slate-300 sm:block">{hero.pick.overview}</p>}
          </div>
        </button>
      )}
      {rows.map(row => (
        <div key={row.section}>
          <div className="mb-2 flex items-center justify-between px-0.5">
            <h3 className="text-sm font-extrabold text-slate-100 sm:text-base">{row.heading}</h3>
            <button type="button" onClick={() => openSection(row.section)} className="text-xs font-semibold text-cyan-400 hover:text-cyan-300">See all</button>
          </div>
          <div className="chip-scroll gap-3 pb-1">
            {row.picks.map(pick => (
              <button key={pick.id} type="button" onClick={() => openSection(row.section)} title={pick.title}
                className="poster-card group relative block w-28 overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900 text-left sm:w-36">
                <img src={lowQualityPosterUrl(pick.posterUrl, 'w185')} alt={pick.title} loading="lazy" decoding="async" className="aspect-[2/3] w-full object-cover" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 to-transparent p-2 pt-8">
                  <div className="line-clamp-2 text-[11px] font-bold leading-tight text-white">{pick.title}</div>
                </div>
                {pick.rating ? <span className="absolute left-1.5 top-1.5 rounded-full border border-amber-300/40 bg-slate-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-md">⭐ {pick.rating.toFixed(1)}</span> : null}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
};

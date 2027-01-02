import type { TorrentSearchResult } from './types.ts';

/**
 * Static copies of the saved data (built by scripts/export_static_data.py into /data), used when the frontend is hosted
 * separately from the backend (VITE_STATIC_DATA=1). Browsing sections and opening a title then never wakes the backend.
 * Every function returns null when the static copy cannot answer, and the caller asks the backend as before.
 */
const ENABLED = String(import.meta.env.VITE_STATIC_DATA || '') === '1';
const SHARDS = 16;

/** The section document, as GET /api/sections/<key> would return it. */
export async function fetchStaticSection(key: string): Promise<Response | null> {
  if (!ENABLED) return null;
  try {
    const res = await fetch('/data/sections/' + encodeURIComponent(key) + '.json');
    // A host that falls back to index.html for unknown paths answers 200 with HTML; that is not the file.
    return res.ok && String(res.headers.get('content-type') || '').includes('json') ? res : null;
  } catch {
    return null;
  }
}

interface ShardEntry { r?: TorrentSearchResult[]; l?: TorrentSearchResult[] }
interface Shard { trackerSets: string[][]; titles: Record<string, ShardEntry> }
const shards = new Map<string, Promise<Shard | null>>();

function loadShard(media: 'movie' | 'tv', number: number): Promise<Shard | null> {
  const path = '/data/torrents/' + media + '/' + number + '.json';
  let request = shards.get(path);
  if (!request) {
    request = fetch(path)
      .then(res => (res.ok && String(res.headers.get('content-type') || '').includes('json') ? (res.json() as Promise<Shard>) : null))
      .catch(() => null);
    shards.set(path, request);
    // A failed load is not kept, so a later click can try again.
    void request.then(shard => { if (!shard) shards.delete(path); });
  }
  return request;
}

function buildMagnet(infoHash: string, title: string, trackers: string[]): string {
  const parts = ['magnet:?xt=urn:btih:' + infoHash];
  if (title) parts.push('dn=' + encodeURIComponent(title));
  for (const tracker of trackers) parts.push('tr=' + encodeURIComponent(tracker));
  return parts.join('&');
}

/**
 * Releases of one title over all sections (same rows as /api/sections/all/torrent-options). Null when this title is not
 * in the static files, e.g. it would only match by name and year.
 */
export async function staticTorrentOptions(tmdbId: string, media: 'movie' | 'tv', large: boolean): Promise<TorrentSearchResult[] | null> {
  if (!ENABLED || !/^\d{1,12}$/.test(tmdbId)) return null;
  const shard = await loadShard(media, Number(tmdbId) % SHARDS);
  const entry = shard?.titles?.[tmdbId];
  if (!shard || !entry) return null;
  const rows = (large ? entry.l : entry.r) || [];
  return rows.map(row => {
    const record = row as TorrentSearchResult & { tk?: number };
    const { tk, ...rest } = record;
    if (rest.magnetUrl) return rest as TorrentSearchResult;
    const trackers = shard.trackerSets[tk || 0] || shard.trackerSets[0] || [];
    return { ...rest, magnetUrl: buildMagnet(String(rest.infoHash || ''), String(rest.title || ''), trackers) } as TorrentSearchResult;
  });
}

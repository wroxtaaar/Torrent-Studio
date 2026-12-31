import React, { useState, useSyncExternalStore } from 'react';
import { api } from '../../api/client.ts';
import type { TvCatalogueItem } from '../../api/client.ts';
import { MoviePrepareCard, imdbTitleLink, type MovieCardImdb } from '../MovieCards.tsx';
import { toCardProviders } from './ottProviders.ts';
import { lowQualityPosterUrl } from './posterUrls.ts';
import { TvShowCard, tvCardModel, tvPosterErrorHandler } from './TvShowCard.tsx';
import { createTvTorrentStore, tvShowKey } from './tvTorrentStore.ts';
import { openWebtorDownload } from './webtor.ts';
import { TvSeasonActions } from './TvSeasonActions.tsx';
import { SeriesPopup } from './SeriesPopup.tsx';

// One store for the whole app: one open series card at a time, lookups cached for the session.
// The lookup runs only from a card tap (see tvTorrentStore.open), never on page load or paging.
const tvTorrents = createTvTorrentStore(show =>
  api.getTorrentOptions({ tmdbId: show.id, title: show.title, year: show.year }, undefined, 'all', 'tv'));

type TileShow = Pick<TvCatalogueItem, 'id' | 'title' | 'year' | 'releaseDate' | 'posterUrl' | 'overview' | 'rating' | 'streamingProviders' | 'imdbRating' | 'imdbVotes' | 'imdbId' | 'imdbUrl' | 'trendingWeek' | 'trendingRank'>;

/**
 * Series card for every TV / web-series grid. Tapping it looks up the cached season packs:
 * with packs it opens the second card (Play = the existing player flow, Webtor = copy the
 * selected magnet and open Webtor); without packs it plays straight away, as before.
 */
export const TvShowTile: React.FC<{
  show: TileShow;
  imdb?: MovieCardImdb;
  /** The existing playback action for this series (NexStream / VidRift, or Yenime for anime). */
  onPlay: () => void;
  /** false: no torrent lookup, the card just plays (Hollywood web series have no torrent options). */
  torrents?: boolean;
}> = ({ show, imdb, onPlay, torrents = true }) => {
  const openKey = useSyncExternalStore(tvTorrents.subscribe, tvTorrents.getOpenKey, tvTorrents.getOpenKey);
  const [browseOpen, setBrowseOpen] = useState(false);
  const open = () => (torrents ? tvTorrents.open(show, onPlay) : onPlay());
  if (openKey !== tvShowKey(show)) return <TvShowCard show={show} imdb={imdb} onOpen={open} />;

  const releases = tvTorrents.releasesFor(show);
  const { rating, displayYear, providers } = tvCardModel(show, imdb);
  return (
    <>
    <MoviePrepareCard
      posterSrc={show.posterUrl ? lowQualityPosterUrl(show.posterUrl) : ''}
      posterAlt={show.title}
      onPosterClick={tvTorrents.close}
      onPosterLoad={() => {}}
      onPosterError={tvPosterErrorHandler(show.title, displayYear)}
      imdb={rating}
      title={show.title}
      titleHref={imdbTitleLink(rating, show.title, displayYear)}
      year={displayYear}
      onClose={tvTorrents.close}
      variants={[]}
      selectedVariantKey=""
      onSelectVariant={() => {}}
      variantsAriaLabel={`Seasons and quality for ${show.title}`}
      prepared={null}
      actions={releases.length > 0 ? (
        <TvSeasonActions releases={releases} onPlay={onPlay} onBrowse={() => setBrowseOpen(true)}
          onWebtorDownload={row => { openWebtorDownload(String(row.magnetUrl)); }} />
      ) : undefined}
      directStream={{ label: 'Play', disabled: false, onClick: onPlay }}
    />
    {browseOpen && (
      <SeriesPopup title={show.title} year={displayYear} tmdbId={show.id} posterSrc={show.posterUrl ? lowQualityPosterUrl(show.posterUrl) : ''} releases={releases}
        onClose={() => setBrowseOpen(false)}
        onPlayEpisode={pack => { if (pack.magnetUrl) openWebtorDownload(String(pack.magnetUrl)); }} />
    )}
    </>
  );
};

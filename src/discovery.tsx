import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CategoryBar, followVideo, Icon, InfiniteScroll, Thumbnail, VideoGrid } from './browse-ui';
import type { PlayVideo } from './browse-ui';
import { guestPage, mergeVideos, regions } from './discovery-data';
import type { DiscoveryQuery, GuestFeedService, Region, VideoPage } from './discovery-data';
import type { Video } from './feed-data';
import { browseHref, watchHref } from './routes';
import type { Route } from './routes';
import { YouTubeDataError } from './youtube-data';
import type { YouTubeDataService } from './youtube-data';

type Results = VideoPage & { busy: boolean; error?: string; categoryNotice?: string };

function useDiscovery({
  guest, live, category, region, query, order, shuffle, onLiveFailure,
}: DiscoveryQuery & {
  guest: GuestFeedService;
  live?: YouTubeDataService;
  shuffle: boolean;
  onLiveFailure: (message: string) => void;
}) {
  const [result, setResult] = useState<Results>({ videos: [], busy: true });
  const requestNext = useRef<() => void>(() => undefined);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const filter = { category, region, query, order };
    const seenTokens = new Set<string>();
    let useLive = Boolean(live);
    let lastResult: VideoPage = { videos: [] };
    let busy = false;
    let curated: Video[] | undefined;
    let categoryNotice: string | undefined;

    async function load(cursor?: string) {
      if (busy || signal.aborted) return;
      busy = true;
      setResult({ ...lastResult, busy: true, categoryNotice });
      try {
        let page: VideoPage | undefined;
        if (live && useLive) {
          try {
            page = await live.page(filter, cursor, signal);
          } catch (error) {
            if (signal.aborted) return;
            if (error instanceof YouTubeDataError && error.reason === 'categoryUnavailable') {
              categoryNotice = error.message;
              useLive = false;
              lastResult = { videos: [] };
              seenTokens.clear();
              cursor = undefined;
            } else {
              onLiveFailure(error instanceof YouTubeDataError ? error.message : 'YouTube discovery is temporarily unavailable.');
              return;
            }
          }
        }
        if (!page) {
          curated ??= shuffle ? await guest.shuffle(signal) : await guest.load(signal);
          page = guestPage(curated, filter, cursor);
        }
        if (signal.aborted) return;
        if (cursor) seenTokens.add(cursor);
        lastResult = {
          videos: mergeVideos(lastResult.videos, page.videos),
          next: page.next && !seenTokens.has(page.next) ? page.next : undefined,
        };
        setResult({ ...lastResult, busy: false, categoryNotice });
      } catch {
        if (!signal.aborted) setResult({ ...lastResult, busy: false, error: 'The curated catalog could not load. Try again.', categoryNotice });
      } finally {
        busy = false;
      }
    }

    requestNext.current = () => void load(lastResult.next);
    const timer = window.setTimeout(() => void load(), live && query ? 300 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [guest, live, category, region, query, order, shuffle, onLiveFailure]);

  const loadMore = useCallback(() => requestNext.current(), []);
  return { ...result, loadMore };
}

type DiscoveryProps = {
  route: Route;
  region: Region;
  guest: GuestFeedService;
  live?: YouTubeDataService;
  fallback: string;
  onLiveFailure: (message: string) => void;
  onRefresh: () => void;
  onRetryLive: () => void;
  onRegion: (region: Region) => void;
  shuffle: boolean;
  onWatch: PlayVideo;
  actions: (video: Video) => ReactNode;
};

export function Discovery(props: DiscoveryProps) {
  if (props.route.page === 'search' && !props.route.query) {
    return <section className="empty-state"><h1>Search videos</h1><p>Enter a title, channel, or keyword above.</p></section>;
  }
  return <DiscoveryResults {...props} />;
}

function DiscoveryResults({
  route, region, guest, live, fallback, onLiveFailure, onRefresh, onRetryLive, onRegion, shuffle, onWatch, actions,
}: DiscoveryProps) {
  const { category, query, order } = route;
  const { videos, next, busy, error, categoryNotice, loadMore } = useDiscovery({
    guest, live, category, region, query, order, shuffle, onLiveFailure,
  });
  const home = route.page === 'home' && category === 'All';
  const featured = home ? videos[0] : undefined;
  const liveResults = live && !categoryNotice;
  const heading = query ? `Results for “${query}”` : category === 'All'
    ? (home ? 'Discover' : 'Explore') : category;

  return (
    <section className="discovery">
      <CategoryBar route={route} />
      {(fallback || categoryNotice) && (
        <div className="notice" role="status">
          <span>{fallback || categoryNotice} Showing the curated catalog.</span>
          {fallback && <button type="button" onClick={onRetryLive}>Retry live discovery</button>}
        </div>
      )}
      {featured && (
        <section className="featured" aria-label="Featured video">
          <div className="hero-image"><Thumbnail key={featured.id} video={featured} eager /></div>
          <div className="featured-content">
            <p className="feature-source">{liveResults ? 'Popular on YouTube' : 'From the curated catalog'}</p>
            <h1>{featured.title}</h1>
            <p className="feature-meta">{[featured.channel, featured.category, featured.duration].filter(Boolean).join(' · ')}</p>
            <a className="primary" href={watchHref(featured.id)}
              onClick={(event) => followVideo(event, () => onWatch(featured, videos))}>
              <Icon name="play" /> Watch video
            </a>
            <div className="feature-actions">{actions(featured)}</div>
          </div>
        </section>
      )}
      <div className="section-heading discovery-heading">
        <div>
          {featured ? <h2>Discover more</h2> : <h1>{heading}</h1>}
          <p>{liveResults ? 'Live YouTube discovery' : 'Guest mode · Curated videos'}</p>
        </div>
        <div className="discovery-tools">
          {liveResults && <label className="inline-field">Region
            <select value={region} onChange={(event) => onRegion(event.target.value as Region)}>
              {Object.entries(regions).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>}
          {query ? (
          <label className="inline-field">Sort
            <select value={order} onChange={(event) => {
              window.location.hash = browseHref('search', category, query, event.target.value as DiscoveryQuery['order']);
            }}>
              <option value="relevance">Relevance</option>
              <option value="date">Upload date</option>
              <option value="viewCount">View count</option>
            </select>
          </label>
        ) : (
          <button type="button" onClick={onRefresh} disabled={busy && !videos.length}>
            <Icon name={liveResults ? 'refresh' : 'shuffle'} />{liveResults ? 'Refresh feed' : 'Shuffle feed'}
          </button>
          )}
        </div>
      </div>
      {busy && !videos.length && <span className="sr-only" role="status">Loading videos</span>}
      {error && (
        <div role="alert" className="notice"><span>{error}</span><button onClick={onRefresh}>Retry</button></div>
      )}
      {!busy && !videos.length && !next && !error && (
        <div className="empty-state">
          <Icon name="search" />
          <h2>{query ? 'No videos found' : 'No videos in this category'}</h2>
          <p>{query ? 'Try another search or select All categories.' : 'Choose another category to keep exploring.'}</p>
          {category !== 'All' && <a className="secondary" href={browseHref(route.page, 'All', query, order)}>All categories</a>}
        </div>
      )}
      <VideoGrid videos={featured ? videos.slice(1) : videos}
        onWatch={(video) => onWatch(video, videos)} actions={actions} loading={busy && !videos.length} />
      {next && <InfiniteScroll busy={busy} auto={!error} load={loadMore} />}
    </section>
  );
}

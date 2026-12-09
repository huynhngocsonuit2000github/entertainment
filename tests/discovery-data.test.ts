import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogIndexUrl, collections } from '../src/catalog';
import { GuestFeedService, guestPage, mergeVideos, neighbor, recommendations } from '../src/discovery-data';
import type { DiscoveryQuery } from '../src/discovery-data';
import type { Video } from '../src/feed-data';
import { saveImportedFeed } from '../src/feed-data';
import { formatDuration, YouTubeDataService } from '../src/youtube-data';
import { readRoute } from '../src/routes';

const filter: DiscoveryQuery = { category: 'All', region: 'VN', query: '', order: 'relevance' };
const track = { id: 'dQw4w9WgXcQ', title: 'A classic track', category: 'Music', views: 2500 };
const game = { id: '9bZkp7q19f0', title: 'Adventure', category: 'Gaming', publishedAt: '2024-01-01' };
const travel = { id: 'jNQXAC9IVRw', title: 'Day trip', category: 'Travel', channel: 'Việt Nam', views: 4000 };
const signal = () => new AbortController().signal;

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('curated discovery', () => {
  it('loads and caches the catalog, preferring existing imports', async () => {
    const published = [track, game].map((video) => ({
      ...video, channel: 'Test channel', language: 'vi', tags: ['test'],
      thumbnail: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
      sourceUrl: `https://www.youtube.com/watch?v=${video.id}`,
    }));
    const fetchCatalog = vi.fn(async (input: string) => {
      if (input === catalogIndexUrl) return Response.json({ collections: Object.keys(collections) });
      return Response.json({ videos: input.endsWith('/vietnamese-music.json') ? published : [] });
    });
    vi.stubGlobal('fetch', fetchCatalog);
    const guest = new GuestFeedService();
    expect((await guest.load(signal())).map(({ id }) => id)).toEqual([track.id, game.id]);
    expect((await guest.load(signal())).map(({ id }) => id)).toEqual([track.id, game.id]);
    expect(fetchCatalog).toHaveBeenCalledTimes(1 + Object.keys(collections).length);
    saveImportedFeed('feed', [travel]);
    expect(await guest.load(signal())).toEqual([travel]);
    saveImportedFeed('feed', null);
    expect((await guest.load(signal())).map(({ id }) => id)).toEqual([track.id, game.id]);
  });

  it('matches query tokens and region-independent categories and sorts known metadata', () => {
    const pool = [track, game, travel];
    expect(guestPage(pool, { ...filter, query: 'viet trip' }).videos).toEqual([travel]);
    expect(guestPage(pool, { ...filter, category: 'Music', query: 'trip' }).videos).toEqual([]);
    expect(guestPage(pool, { ...filter, order: 'viewCount' }).videos).toEqual([travel, track, game]);
    expect(guestPage(pool, { ...filter, order: 'date' }).videos).toEqual([game, track, travel]);
  });

  it('paginates without repeating results and removes overlaps between result pages', () => {
    const all = Array.from({ length: 30 }, (_, i): Video => ({
      id: `catalog${String(i).padStart(4, '0')}`, title: `Video ${i}`, category: 'Technology',
    }));
    const first = guestPage(all, filter);
    const second = guestPage(all, filter, first.next);
    const third = guestPage(all, filter, second.next);
    expect(first.videos).toHaveLength(12);
    expect(third.next).toBeUndefined();
    expect(mergeVideos(first.videos, second.videos, third.videos, [all[0]])).toEqual(all);
  });
});

it('prioritizes related categories and walks the queue in both directions', () => {
  const similar = { id: 'abc12345678', title: 'Another track', category: 'Music' };
  const queue = [track, ...recommendations(track, [track, travel, similar, game])];
  expect(queue).toEqual([track, similar, travel, game]);
  expect(neighbor(queue, similar.id, -1)).toEqual(track);
  expect(neighbor(queue, similar.id, 1)).toEqual(travel);
  expect(neighbor(queue, game.id, 1)).toBeUndefined();
  expect(neighbor(queue, 'missing', 1)).toBeUndefined();
});

it('parses Pages-compatible deep links and rejects invalid routing parameters', () => {
  expect(readRoute('')).toMatchObject({ page: 'home' });
  expect(readRoute('#feed')).toMatchObject({ page: 'feed' });
  expect(readRoute('#watch/jNQXAC9IVRw')).toMatchObject({ page: 'watch', id: travel.id });
  expect(readRoute('#search?q=Music+videos&category=Music&order=viewCount'))
    .toMatchObject({ page: 'search', query: 'Music videos', category: 'Music', order: 'viewCount' });
  expect(readRoute('#search?category=constructor&order=oldest'))
    .toMatchObject({ page: 'search', category: 'All', order: 'relevance' });
});

function apiVideo(video: Video, embeddable = true) {
  return {
    id: video.id,
    status: { embeddable, privacyStatus: 'public' },
    snippet: { title: video.title, channelTitle: 'Channel', categoryId: '10', publishedAt: '2022-05-01T00:00:00Z' },
    contentDetails: { duration: 'PT1H2M3S' },
    statistics: { viewCount: '4500' },
  };
}

describe('YouTube Data API', () => {
  it('uses the popular chart, filters blocked and non-embeddable videos, and caches pages', async () => {
    const liveFetch = vi.fn(async (input: string) => {
      const url = new URL(input);
      expect(url.origin + url.pathname).toBe('https://www.googleapis.com/youtube/v3/videos');
      expect(url.searchParams.get('chart')).toBe('mostPopular');
      expect(url.searchParams.get('regionCode')).toBe('JP');
      return Response.json({ items: [
        apiVideo(track),
        apiVideo(game, false),
        { ...apiVideo(travel), contentDetails: { regionRestriction: { allowed: ['US'] } } },
      ], nextPageToken: 'ABC' });
    });
    vi.stubGlobal('fetch', liveFetch);
    const api = new YouTubeDataService('test-key');
    const first = await api.page({ ...filter, region: 'JP' }, undefined, signal());
    expect(first.videos).toHaveLength(1);
    expect(first.videos[0]).toMatchObject({ ...track, views: 4500, duration: '1:02:03', channel: 'Channel' });
    expect(first.next).toBe('chart:ABC');
    await api.page({ ...filter, region: 'JP' }, undefined, signal());
    expect(liveFetch).toHaveBeenCalledOnce();
    await api.page({ ...filter, region: 'JP' }, first.next, signal());
    expect(new URL(liveFetch.mock.calls[1][0]).searchParams.get('pageToken')).toBe('ABC');
  });

  it('validates the region category, sends a paginated search and enriches in the original order', async () => {
    const liveFetch = vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.pathname.endsWith('/videoCategories')) {
        return Response.json({ items: [{ id: '10', snippet: { assignable: true } }] });
      }
      if (url.pathname.endsWith('/search')) {
        expect(Object.fromEntries(url.searchParams)).toMatchObject({
          type: 'video', videoEmbeddable: 'true', order: 'date', videoCategoryId: '10', pageToken: 'OLD', q: 'music',
        });
        return Response.json({ items: [travel, track, travel].map(({ id }) => ({ id: { videoId: id } })), nextPageToken: 'NEW' });
      }
      expect(url.searchParams.get('id')).toBe(`${travel.id},${track.id}`);
      return Response.json({ items: [apiVideo(track), apiVideo(travel)] });
    });
    vi.stubGlobal('fetch', liveFetch);
    const result = await new YouTubeDataService('test-key')
      .page({ ...filter, category: 'Music', query: 'music', order: 'date' }, 'search:OLD', signal());
    expect(result.videos.map(({ id }) => id)).toEqual([travel.id, track.id]);
    expect(result.next).toBe('search:NEW');
    expect(liveFetch).toHaveBeenCalledTimes(3);
  });

  it('falls back from unavailable charts and skips a search for unsupported region categories', async () => {
    const liveFetch = vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.searchParams.has('chart')) {
        return Response.json({ error: { errors: [{ reason: 'videoChartNotFound' }] } }, { status: 404 });
      }
      return Response.json({ items: [] });
    });
    vi.stubGlobal('fetch', liveFetch);
    await expect(new YouTubeDataService('test-key').page({ ...filter, category: 'Movies' }, undefined, signal()))
      .rejects.toMatchObject({ reason: 'categoryUnavailable' });
    expect(liveFetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    [400, 'keyInvalid', 'invalid or restricted'],
    [403, 'quotaExceeded', 'quota'],
    [429, 'rateLimitExceeded', 'limiting requests'],
    [503, 'backendError', 'temporarily unavailable'],
  ])('reports HTTP %i (%s) without exposing the key', async (status, reason, message) => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { errors: [{ reason }] } }, { status })));
    await expect(new YouTubeDataService('test-key').page(filter, undefined, signal())).rejects.toThrow(message);
  });

  it('rejects malformed responses and honors an aborted request', async () => {
    const liveFetch = vi.fn(async () => Response.json({ unexpected: true }));
    vi.stubGlobal('fetch', liveFetch);
    const api = new YouTubeDataService('test-key');
    await expect(api.page(filter, undefined, signal())).rejects.toMatchObject({ reason: 'response' });
    await expect(api.page(filter, undefined, AbortSignal.abort())).rejects.toHaveProperty('name', 'AbortError');
    expect(liveFetch).toHaveBeenCalledOnce();
  });

  it('formats ISO durations and omits unavailable durations', () => {
    expect(formatDuration('PT3M4S')).toBe('3:04');
    expect(formatDuration('P1DT1H3S')).toBe('25:00:03');
    expect(formatDuration('PT0S')).toBeUndefined();
    expect(formatDuration('three minutes')).toBeUndefined();
  });
});

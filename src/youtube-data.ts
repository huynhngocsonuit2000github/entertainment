import { categories, mergeVideos } from './discovery-data';
import type { DiscoveryQuery, Region, VideoPage } from './discovery-data';
import type { Video } from './feed-data';

type Resource = 'videos' | 'search' | 'videoCategories';
type Thumbnail = { url?: string };
type Item = {
  id?: string | { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    categoryId?: string;
    publishedAt?: string;
    description?: string;
    assignable?: boolean;
    thumbnails?: Record<string, Thumbnail>;
  };
  contentDetails?: { duration?: string; regionRestriction?: { allowed?: string[]; blocked?: string[] } };
  statistics?: { viewCount?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
};
type ResponsePage = { items: Item[]; nextPageToken?: string };

export class YouTubeDataError extends Error {
  constructor(public readonly reason: string, status: number) {
    const messages: Record<string, string> = {
      keyInvalid: 'The YouTube API key is invalid or restricted.',
      accessNotConfigured: 'YouTube Data API v3 is disabled for this key.',
      quotaExceeded: 'The YouTube API quota has been reached.',
      rateLimitExceeded: 'YouTube is limiting requests right now.',
      categoryUnavailable: 'This category is unavailable in the selected YouTube region.',
    };
    super(messages[reason] ?? (status === 403 ? messages.keyInvalid : 'YouTube discovery is temporarily unavailable.'));
  }
}

export function formatDuration(value?: string) {
  const match = value?.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match?.slice(1).some(Boolean)) return undefined;
  const hours = Number(match[1] ?? 0) * 24 + Number(match[2] ?? 0) + Math.floor(Number(match[3] ?? 0) / 60);
  const minutes = Number(match[3] ?? 0) % 60;
  const seconds = String(Number(match[4] ?? 0)).padStart(2, '0');
  if (!hours && !minutes && seconds === '00') return undefined;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

const parts = 'snippet,contentDetails,statistics,status';
const categoryNames = new Map<string, string>(Object.entries(categories).map(([name, id]) => [id, name]));

function normalize(item: Item, region: Region): Video[] {
  const { id, snippet, status, contentDetails } = item;
  if (typeof id !== 'string' || !/^[\w-]{11}$/.test(id) || !snippet?.title ||
    status?.embeddable !== true || status.privacyStatus === 'private') return [];
  const restriction = contentDetails?.regionRestriction;
  if (restriction?.blocked?.includes(region) || (restriction?.allowed && !restriction.allowed.includes(region))) return [];
  const images = snippet.thumbnails;
  const count = Number(item.statistics?.viewCount);
  return [{
    id,
    title: snippet.title,
    category: categoryNames.get(snippet.categoryId ?? '') ?? 'YouTube',
    channel: snippet.channelTitle,
    publishedAt: snippet.publishedAt,
    description: snippet.description,
    duration: formatDuration(contentDetails?.duration),
    views: Number.isSafeInteger(count) && count >= 0 ? count : undefined,
    thumbnail: images?.high?.url ?? images?.medium?.url ?? images?.default?.url,
    metadataExpiresAt: Date.now() + 29 * 24 * 60 * 60 * 1000,
  }];
}

export class YouTubeDataService {
  private cache = new Map<string, { expires: number; data: ResponsePage }>();

  constructor(private readonly key: string) {}

  clearCache() {
    this.cache.clear();
  }

  private async request(resource: Resource, params: Record<string, string>, signal: AbortSignal): Promise<ResponsePage> {
    signal.throwIfAborted();
    const query = new URLSearchParams(params);
    const cacheKey = `${resource}?${query}`;
    const saved = this.cache.get(cacheKey);
    if (saved && saved.expires > Date.now()) return saved.data;

    query.set('key', this.key);
    const response = await fetch(`https://www.googleapis.com/youtube/v3/${resource}?${query}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
    const data = await response.json().catch(() => null);
    signal.throwIfAborted();
    if (!response.ok) {
      const reason = data?.error?.errors?.[0]?.reason ?? data?.error?.details?.[0]?.reason;
      const normalized = ['API_KEY_INVALID', 'API_KEY_HTTP_REFERRER_BLOCKED'].includes(reason)
        ? 'keyInvalid'
        : ['dailyLimitExceeded', 'dailyLimitExceededUnreg'].includes(reason) ? 'quotaExceeded'
        : ['userRateLimitExceeded', 'rateLimitExceeded'].includes(reason) || response.status === 429 ? 'rateLimitExceeded'
        : reason;
      throw new YouTubeDataError(normalized ?? 'http', response.status);
    }
    if (!Array.isArray(data?.items)) throw new YouTubeDataError('response', response.status);
    if (this.cache.size >= 64) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, { expires: Date.now() + 5 * 60 * 1000, data });
    return data;
  }

  async details(ids: string[], region: Region, signal: AbortSignal): Promise<Video[]> {
    if (!ids.length) return [];
    const data = await this.request('videos', { part: parts, id: ids.join(',') }, signal);
    return data.items.flatMap((item) => normalize(item, region));
  }

  async page(filter: DiscoveryQuery, cursor: string | undefined, signal: AbortSignal): Promise<VideoPage> {
    const categoryId = categories[filter.category];
    const params: Record<string, string> = { regionCode: filter.region, maxResults: '24' };
    if (cursor) params.pageToken = cursor.slice(cursor.indexOf(':') + 1);
    const searchPage = async (order: string) => {
      if (categoryId) {
        const available = await this.request('videoCategories', { part: 'snippet', regionCode: filter.region }, signal);
        if (!available.items.some((item) => item.id === categoryId && item.snippet?.assignable)) {
          throw new YouTubeDataError('categoryUnavailable', 404);
        }
      }
      const results = await this.request('search', {
        ...params, part: 'snippet', type: 'video', videoEmbeddable: 'true', order,
        ...(categoryId && { videoCategoryId: categoryId }),
        ...(filter.query && { q: filter.query }),
      }, signal);
      const ids = [...new Set(results.items.flatMap(({ id }) =>
        id && typeof id === 'object' && id.videoId && /^[\w-]{11}$/.test(id.videoId) ? [id.videoId] : [],
      ))];
      const details = new Map((await this.details(ids, filter.region, signal)).map((video) => [video.id, video]));
      return {
        videos: ids.flatMap((id) => details.get(id) ?? []),
        next: results.nextPageToken ? `search:${results.nextPageToken}` : undefined,
      };
    };

    if (filter.query) return searchPage(filter.order);
    if (cursor?.startsWith('search:')) return searchPage('viewCount');
    try {
      const results = await this.request('videos', {
        ...params, part: parts, chart: 'mostPopular',
        ...(categoryId && { videoCategoryId: categoryId }),
      }, signal);
      if (results.items.length || !categoryId || cursor) {
        return {
          videos: mergeVideos(results.items.flatMap((item) => normalize(item, filter.region))),
          next: results.nextPageToken ? `chart:${results.nextPageToken}` : undefined,
        };
      }
    } catch (err) {
      if (cursor || !categoryId || !(err instanceof YouTubeDataError) ||
        !['videoChartNotFound', 'invalidCategoryId'].includes(err.reason)) throw err;
    }
    return searchPage('viewCount');
  }
}

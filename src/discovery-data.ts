import { feedUrl, parseFeed, readImportedFeed } from './feed-data';
import { loadBuiltInCatalog } from './catalog';
import type { Collection, LanguageFilter } from './catalog';
import type { Video } from './feed-data';

export const categories = {
  All: '',
  Music: '10',
  Gaming: '20',
  Technology: '28',
  Entertainment: '24',
  Movies: '1',
  Education: '27',
  News: '25',
  Travel: '19',
  Sports: '17',
  Comedy: '23',
} as const;

export type Category = keyof typeof categories;
export const regions = { VN: 'Vietnam', US: 'United States', JP: 'Japan', KR: 'South Korea' } as const;
export type Region = keyof typeof regions;
export type SortOrder = 'relevance' | 'date' | 'viewCount';
export type DiscoveryQuery = { category: Category; region: Region; query: string; order: SortOrder; language?: LanguageFilter; collection?: Collection };
export type VideoPage = { videos: Video[]; next?: string };

export function mergeVideos(...lists: Video[][]): Video[] {
  const unique = new Map<string, Video>();
  for (const video of lists.flat()) {
    if (!unique.has(video.id)) unique.set(video.id, video);
  }
  return [...unique.values()];
}

export function recommendations(video: Video, videos: Video[]) {
  const other = videos.filter((candidate) => candidate.id !== video.id);
  return [
    ...other.filter((candidate) => candidate.category === video.category),
    ...other.filter((candidate) => candidate.category !== video.category),
  ].slice(0, 24);
}

export function neighbor(videos: Video[], id: string, direction: -1 | 1): Video | undefined {
  const index = videos.findIndex((video) => video.id === id);
  return index < 0 ? undefined : videos[index + direction];
}

function searchText(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/đ/g, 'd');
}

export function guestPage(pool: Video[], filter: DiscoveryQuery, cursor?: string): VideoPage {
  const terms = searchText(filter.query).trim().split(/\s+/).filter(Boolean);
  const videos = pool.filter((video) => {
    if (filter.category !== 'All' && video.category.toLowerCase() !== filter.category.toLowerCase()) return false;
    if (filter.collection && video.collection !== filter.collection) return false;
    if (filter.language && filter.language !== 'all' && (video.language ?? 'und') !== filter.language) return false;
    const content = searchText([video.title, video.channel, video.category, ...(video.tags ?? [])].join(' '));
    return terms.every((term) => content.includes(term));
  });
  if (filter.order === 'date') videos.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  if (filter.order === 'viewCount') videos.sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
  const offset = Number(cursor ?? 0);
  const end = offset + 12;
  return { videos: videos.slice(offset, end), next: end < videos.length ? String(end) : undefined };
}

export class GuestFeedService {
  private catalog?: Video[];

  async load(signal?: AbortSignal): Promise<Video[]> {
    const imported = readImportedFeed('feed');
    if (imported) return imported;
    return this.loadBundled(signal);
  }

  async loadBundled(signal?: AbortSignal): Promise<Video[]> {
    if (this.catalog) return this.catalog;
    const videos = await loadBuiltInCatalog(signal);
    signal?.throwIfAborted();
    if (!videos.length) throw new Error('The bundled catalog has no videos.');
    this.catalog = videos;
    return videos;
  }

  async loadLegacy(signal?: AbortSignal) {
    const response = await fetch(feedUrl('feed'), { signal });
    if (!response.ok) throw new Error('The curated catalog could not load.');
    const videos = parseFeed(await response.json());
    signal?.throwIfAborted();
    return videos;
  }
}

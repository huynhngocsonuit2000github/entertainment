import { getVideoId } from './youtube';

export type Video = {
  id: string;
  title: string;
  category: string;
  channel?: string;
  duration?: string;
  views?: number;
  publishedAt?: string;
  thumbnail?: string;
  description?: string;
  collection?: string;
  tags?: string[];
  language?: string;
  sourceUrl?: string;
  metadataExpiresAt?: number;
};
export type FeedName = 'feed' | 'shorts';

export function parseFeed(data: unknown): Video[] {
  const raw = Array.isArray(data)
    ? data
    : (data as { videos?: unknown } | null)?.videos;
  if (!Array.isArray(raw)) throw new Error('Choose a JSON file with a videos array.');

  const result = new Map<string, Video>();
  for (const entry of raw as unknown[]) {
    const item = typeof entry === 'string' ? { id: entry } : entry;
    if (!item || typeof item !== 'object') continue;

    const { id: rawId, url, title, category, channel, duration, views, publishedAt, thumbnail, description, collection, tags, language, sourceUrl, metadataExpiresAt } = item as Record<string, unknown>;
    const input =
      typeof rawId === 'string' ? rawId : typeof url === 'string' ? url : '';
    const id = /^[\w-]{11}$/.test(input) ? input : getVideoId(input);

    if (id) {
      if (typeof metadataExpiresAt === 'number' && metadataExpiresAt <= Date.now()) {
        result.set(id, { id, title: 'YouTube video', category: 'YouTube' });
        continue;
      }
      result.set(id, {
        id,
        title: typeof title === 'string' ? title : id,
        category: typeof category === 'string' ? category : 'Imported',
        ...(typeof channel === 'string' && channel.trim() && { channel }),
        ...(typeof duration === 'string' && /^\d+(?::[0-5]\d){1,2}$/.test(duration) && { duration }),
        ...(typeof views === 'number' && Number.isSafeInteger(views) && views >= 0 && { views }),
        ...(typeof publishedAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(publishedAt) &&
          Number.isFinite(Date.parse(publishedAt)) && { publishedAt }),
        ...(typeof thumbnail === 'string' &&
          /^https:\/\/i\.ytimg\.com\//.test(thumbnail) && { thumbnail }),
        ...(typeof collection === 'string' && collection.trim() && { collection }),
        ...(Array.isArray(tags) && { tags: [...new Set(tags.filter((tag): tag is string =>
          typeof tag === 'string' && Boolean(tag.trim())).map((tag) => tag.trim()))] }),
        ...(typeof language === 'string' && /^[a-z]{2,3}$/.test(language) && { language }),
        ...(typeof sourceUrl === 'string' && getVideoId(sourceUrl) === id && { sourceUrl }),
        ...(typeof description === 'string' && description && { description }),
        ...(typeof metadataExpiresAt === 'number' && metadataExpiresAt > Date.now() && { metadataExpiresAt }),
      });
    }
  }

  if (!result.size) throw new Error('The catalog has no valid YouTube video IDs.');
  return [...result.values()];
}

export function shuffleVideos(pool: Video[]): Video[] {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function chooseVideos(pool: Video[]): Video[] {
  return shuffleVideos(pool).slice(0, 10);
}

export function moveIndex(index: number, direction: -1 | 1, length: number) {
  return length ? (index + length + direction) % length : 0;
}

export function feedUrl(name: FeedName) {
  return `${import.meta.env.BASE_URL}${name}.json`;
}

export function serializeFeed(videos: Video[]) {
  return JSON.stringify({ videos }, null, 2);
}

function storageKey(name: FeedName) {
  return `entertainment:imported:${name}`;
}

export function readImportedFeed(name: FeedName): Video[] | null {
  try {
    const saved = window.localStorage.getItem(storageKey(name));
    return saved === null ? null : parseFeed(JSON.parse(saved));
  } catch {
    return null;
  }
}

export function saveImportedFeed(
  name: FeedName,
  videos: Video[] | null,
): boolean {
  try {
    if (videos === null) window.localStorage.removeItem(storageKey(name));
    else window.localStorage.setItem(storageKey(name), serializeFeed(videos));
    return true;
  } catch {
    return false;
  }
}

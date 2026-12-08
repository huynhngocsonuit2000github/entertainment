import { getVideoId } from './youtube';

export type Video = { id: string; title: string; category: string };
export type FeedName = 'feed' | 'shorts';

export function parseFeed(data: unknown): Video[] {
  const raw = Array.isArray(data)
    ? data
    : (data as { videos?: unknown } | null)?.videos;
  if (!Array.isArray(raw)) throw new Error('JSON phải chứa mảng videos.');

  const result = new Map<string, Video>();
  for (const entry of raw as unknown[]) {
    const item = typeof entry === 'string' ? { id: entry } : entry;
    if (!item || typeof item !== 'object') continue;

    const { id: rawId, url, title, category } = item as Record<string, unknown>;
    const input =
      typeof rawId === 'string' ? rawId : typeof url === 'string' ? url : '';
    const id = /^[\w-]{11}$/.test(input) ? input : getVideoId(input);

    if (id) {
      result.set(id, {
        id,
        title: typeof title === 'string' ? title : id,
        category: typeof category === 'string' ? category : 'Imported',
      });
    }
  }

  if (!result.size) throw new Error('Không có video ID hợp lệ.');
  return [...result.values()];
}

export function chooseVideos(pool: Video[]): Video[] {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 10);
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

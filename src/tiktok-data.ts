import { recordDisplayed, recordWatch, resetRecommendations } from './recommendation-data';
import type { RecommendationPreferences } from './recommendation-data';
import type { Video } from './feed-data';

export const tiktokOrigin = 'https://www.tiktok.com';
export const tiktokCatalogUrl = `${import.meta.env.BASE_URL}catalogs/tiktok.json`;
export const tiktokStorageKey = 'entertainment:tiktok:v1';
export const tiktokEnabled = () => import.meta.env.VITE_EXPERIMENTAL_TIKTOK === 'true';
export const tiktokTopics = [
  'Comedy', 'Entertainment', 'Food', 'Travel', 'Technology', 'Gaming', 'Facts', 'Animals', 'Lifestyle', 'Music',
];

const idPattern = /^[1-9]\d{14,21}$/;
const listLimit = 200;

export type TikTokVideo = Video & { url?: string; creator?: string };
export type TikTokState = {
  catalog: TikTokVideo[] | null;
  favorites: TikTokVideo[];
  history: TikTokVideo[];
  profile: RecommendationPreferences<string>;
  autoplayNext: boolean;
};

function text(value: unknown, limit: number) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

export function parseTikTokUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || !['www.tiktok.com', 'tiktok.com'].includes(url.host) ||
        url.username || url.password) return undefined;
    const match = url.pathname.match(/^\/@([\w.]+)\/video\/([1-9]\d{14,21})\/?$/);
    if (match) return { id: match[2], url: `${tiktokOrigin}/@${match[1]}/video/${match[2]}` };
  } catch {
    // The user may be editing or pasting an invalid link.
  }
}

function parseEntry(input: unknown): TikTokVideo | undefined {
  const item = typeof input === 'string'
    ? idPattern.test(input) ? { id: input } : { url: input }
    : input as Record<string, unknown> | null;
  if (!item || typeof item !== 'object') return;
  const link = typeof item.url === 'string' ? parseTikTokUrl(item.url) : undefined;
  const id = typeof item.id === 'string' ? item.id : link?.id;
  if (!id || !idPattern.test(id) || (item.url !== undefined && link?.id !== id)) return;
  const language = text(item.language, 8).toLowerCase();
  const thumbnail = text(item.thumbnail, 2048);
  const creator = text(item.creator, 100);
  const tags = Array.isArray(item.tags) ? [...new Set(item.tags
    .slice(0, 30).map((tag) => text(tag, 60)).filter(Boolean))] : [];
  return {
    id,
    title: text(item.title ?? item.caption, 300) || 'TikTok video',
    category: text(item.category, 80) || 'Other',
    ...(link && { url: link.url }),
    ...(creator && { creator }),
    ...(/^[a-z]{2,3}$/.test(language) && { language }),
    ...(/^https:\/\/[^\s]+$/i.test(thumbnail) && { thumbnail }),
    ...(tags.length && { tags }),
  };
}

export function parseTikTokCatalog(value: unknown) {
  const entries: unknown = Array.isArray(value) ? value : (value as { videos?: unknown } | null)?.videos;
  if (!Array.isArray(entries)) throw new Error('Choose a JSON file with a videos array.');
  const videos = new Map<string, TikTokVideo>();
  for (const [index, entry] of entries.entries()) {
    const video = parseEntry(entry);
    if (!video) throw new Error(`Video ${index + 1} needs a TikTok video ID or a full TikTok video URL. IDs and URLs must match.`);
    if (!videos.has(video.id)) videos.set(video.id, video);
  }
  return [...videos.values()];
}

function readList(value: unknown) {
  try {
    return parseTikTokCatalog(value);
  } catch {
    return [];
  }
}

function idList(value: unknown, limit = listLimit) {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string =>
    typeof id === 'string' && idPattern.test(id)))].slice(0, limit) : [];
}

export function readTikTokState(): TikTokState {
  let saved: Partial<TikTokState> = {};
  try {
    saved = JSON.parse(localStorage.getItem(tiktokStorageKey) ?? '{}') ?? {};
  } catch {
    // Use the bundled catalog and empty preferences.
  }
  const profile = saved.profile;
  const watchFrequency = Object.fromEntries(Object.entries(profile?.watchFrequency ?? {})
    .filter(([category, count]) => category.length <= 80 && Number.isSafeInteger(count) && count > 0 && count <= 10000));
  return {
    catalog: Array.isArray(saved.catalog) ? readList(saved.catalog) : null,
    favorites: readList(saved.favorites).slice(0, listLimit),
    history: readList(saved.history).slice(0, listLimit),
    autoplayNext: saved.autoplayNext !== false,
    profile: {
      ...resetRecommendations([], []),
      interests: Array.isArray(profile?.interests) ? [...new Set(profile.interests.filter((topic) =>
        typeof topic === 'string' && topic.length <= 80))] : [],
      hidden: idList(profile?.hidden, Number.POSITIVE_INFINITY),
      displayed: idList(profile?.displayed, 180),
      historyBaseline: idList(profile?.historyBaseline),
      favoritesBaseline: idList(profile?.favoritesBaseline),
      watchFrequency,
    },
  };
}

export function saveTikTokState(state: TikTokState) {
  try {
    localStorage.setItem(tiktokStorageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function rememberTikTok(state: TikTokState, video: TikTokVideo): TikTokState {
  return {
    ...state,
    history: [video, ...state.history.filter(({ id }) => id !== video.id)].slice(0, listLimit),
    profile: recordDisplayed(recordWatch(state.profile, video), [video]),
  };
}

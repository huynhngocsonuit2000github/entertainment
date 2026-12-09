export type FacebookKind = 'video' | 'reel' | 'post';
export type FacebookItem = {
  id: string;
  kind: FacebookKind;
  url: string;
  title: string;
  category: string;
  publisher?: string;
  source?: string;
};

const facebookOrigin = 'https://www.facebook.com';
const facebookHosts = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com']);
const facebookLibraryKey = 'entertainment:facebook:library:v1';
const digits = /^\d{1,30}$/;
const handle = /^[\w.-]+$/;
const postId = /^(?:\d{1,30}|pfbid[a-zA-Z0-9]{1,180})$/;
const titles: Record<FacebookKind, string> = {
  video: 'Facebook video',
  reel: 'Facebook Reel',
  post: 'Facebook post',
};

export const facebookUrlError = 'Enter a direct HTTPS Facebook video, Reel, or public post link. For a share link, copy the permalink from the original post.';

function parseUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function parseFacebookUrl(value: string): Pick<FacebookItem, 'id' | 'kind' | 'url'> | null {
  const url = parseUrl(value.trim());
  if (!url || url.protocol !== 'https:' || !facebookHosts.has(url.hostname) || url.port || url.username || url.password) return null;

  const path = url.pathname.replace(/\/$/, '');
  const segments = path.slice(1).split('/');
  const [owner, type, id] = segments;

  if (owner === 'reel' && segments.length === 2 && digits.test(type)) {
    return { id: `reel:${type}`, kind: 'reel', url: `${facebookOrigin}/reel/${type}/` };
  }
  if ((path === '/watch' || path === '/watch/live' || path === '/video.php') && url.searchParams.getAll('v').length === 1) {
    const videoId = url.searchParams.get('v') ?? '';
    if (digits.test(videoId)) {
      return { id: `video:${videoId}`, kind: 'video', url: `${facebookOrigin}/watch/?v=${videoId}` };
    }
  }
  if (type === 'videos' && handle.test(owner) && (segments.length === 3 || segments.length === 4)) {
    const videoId = segments[segments.length - 1];
    if (digits.test(videoId)) {
      return { id: `video:${videoId}`, kind: 'video', url: `${facebookOrigin}/${owner}/videos/${videoId}/` };
    }
  }
  if (type === 'posts' && segments.length === 3 && handle.test(owner) && postId.test(id)) {
    return { id: `post:${id}`, kind: 'post', url: `${facebookOrigin}/${owner}/posts/${id}/` };
  }
  return null;
}

export function makeFacebookItem(url: string): FacebookItem {
  const link = parseFacebookUrl(url);
  if (!link) throw new Error(facebookUrlError);
  return { ...link, title: titles[link.kind], category: 'Other' };
}

function label(value: unknown, limit: number) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function parseEntry(value: unknown): FacebookItem {
  if (typeof value === 'string') return makeFacebookItem(value);
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') {
    throw new Error(facebookUrlError);
  }
  const item = value as Record<string, unknown>;
  const entry = makeFacebookItem(value.url);
  const publisher = label(item.publisher, 100);
  const reference = typeof item.source === 'string' ? parseUrl(item.source) : null;
  return {
    ...entry,
    title: label(item.title, 200) || entry.title,
    category: label(item.category, 60) || entry.category,
    ...(publisher && { publisher }),
    ...(reference?.protocol === 'https:' && !reference.username && !reference.password && { source: reference.href }),
  };
}

export function mergeFacebookItems(existing: FacebookItem[], incoming: FacebookItem[]) {
  const items = new Map(existing.map((entry) => [entry.id, entry]));
  for (const entry of incoming) {
    if (!items.has(entry.id)) items.set(entry.id, entry);
  }
  return [...items.values()];
}

export function parseFacebookCatalog(value: unknown): FacebookItem[] {
  const entries = Array.isArray(value)
    ? value
    : value && typeof value === 'object' && 'items' in value ? value.items : undefined;
  if (!Array.isArray(entries)) throw new Error('Choose a JSON array or an object with an items array.');
  const validated = entries.map((entry, index) => {
    try {
      return parseEntry(entry);
    } catch {
      throw new Error(`Item ${index + 1}. ${facebookUrlError}`);
    }
  });
  return mergeFacebookItems([], validated);
}

export async function loadFacebookCatalog(signal: AbortSignal) {
  const groups = await Promise.all((['video', 'reel'] as const).map(async (kind) => {
    const response = await fetch(`${import.meta.env.BASE_URL}facebook/${kind}s.json`, { signal });
    if (!response.ok) throw new Error('The curated Facebook catalog could not load.');
    const entries = parseFacebookCatalog(await response.json());
    if (entries.some((entry) => entry.kind !== kind)) throw new Error('The curated Facebook catalog contains an invalid link type.');
    return entries;
  }));
  return mergeFacebookItems(groups[0], groups[1]);
}

export type FacebookLibrary = { imported: FacebookItem[]; favorites: FacebookItem[]; history: FacebookItem[] };

export function readFacebookLibrary(): FacebookLibrary {
  const empty: FacebookLibrary = { imported: [], favorites: [], history: [] };
  try {
    const raw = localStorage.getItem(facebookLibraryKey);
    if (!raw) return empty;
    const stored = JSON.parse(raw) as Partial<FacebookLibrary> | null;
    for (const name of ['imported', 'favorites', 'history'] as const) {
      try {
        empty[name] = parseFacebookCatalog(stored?.[name]);
      } catch {
        // An invalid section does not discard the other saved sections.
      }
    }
  } catch {
    // Guest discovery remains usable with unavailable or corrupt storage.
  }
  return empty;
}

export function saveFacebookLibrary(library: FacebookLibrary) {
  try {
    localStorage.setItem(facebookLibraryKey, JSON.stringify(library));
    return true;
  } catch {
    return false;
  }
}

export function rememberFacebookOpen(history: FacebookItem[], item: FacebookItem) {
  return [item, ...history.filter(({ id }) => id !== item.id)].slice(0, 100);
}

export function facebookEmbedUrl(item: FacebookItem) {
  const type = item.kind === 'post' ? 'post' : 'video';
  const request = new URL(`/plugins/${type}.php`, facebookOrigin);
  request.searchParams.set('href', item.url);
  request.searchParams.set('width', String(item.kind === 'reel' ? 360 : item.kind === 'post' ? 500 : 640));
  if (type === 'video') request.searchParams.set('show_text', '0');
  return request.href;
}

export function recommendFacebook(items: FacebookItem[], library: FacebookLibrary, seed = 0, shuffle = false) {
  const interest = new Map<string, number>();
  const opened = new Set(library.history.map(({ id }) => id));
  for (const item of library.history.slice(0, 20)) {
    interest.set(item.category, (interest.get(item.category) ?? 0) + 1);
  }
  for (const item of library.favorites) {
    interest.set(item.category, (interest.get(item.category) ?? 0) + 3);
  }
  return items.map((item) => {
    let score = 2166136261 ^ Math.imul(seed, 0x9e3779b9);
    for (const character of item.id) {
      score = Math.imul(score ^ character.charCodeAt(0), 16777619);
    }
    score = Math.imul(score ^ (score >>> 16), 0x85ebca6b);
    score = ((score ^ (score >>> 13)) >>> 0) / 2 ** 32;
    if (!shuffle) {
      score += Math.min(5, interest.get(item.category) ?? 0);
      if (opened.has(item.id)) score -= 6;
    }
    return { item, score };
  }).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id, 'en')).map(({ item }) => item);
}

import { parseFeed } from './feed-data';
import type { Video } from './feed-data';
import { getVideoId } from './youtube';

export const collections = {
  'vietnamese-music': 'Vietnamese music',
  entertainment: 'Drama and comedy',
  'relaxing-music': 'Relaxing music',
  travel: 'Travel, food and culture',
  technology: 'AI and technology',
  documentaries: 'History and documentaries',
  'gaming-anime': 'Gaming and anime',
} as const;
export type Collection = keyof typeof collections;

export const languages = {
  all: 'All languages',
  vi: 'Vietnamese',
  en: 'English',
  zh: 'Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  zxx: 'Instrumental / no speech',
  und: 'Other or unspecified',
} as const;
export type LanguageFilter = keyof typeof languages;
type CatalogFile = { collection: Collection; videos: unknown[] };

export const catalogIndexUrl = `${import.meta.env.BASE_URL}catalogs/index.json`;

function readCatalog(value: unknown) {
  if (Array.isArray(value)) return value as unknown[];
  if (value && typeof value === 'object' && 'videos' in value && Array.isArray(value.videos)) {
    return value.videos as unknown[];
  }
  throw new Error('Choose a JSON file with a videos array.');
}

function sourceIsValid(value: unknown, id: string) {
  return typeof value === 'string' && value.startsWith('https://') && getVideoId(value) === id;
}

function parseEntries(entries: unknown[], collection?: Collection): Video[] {
  const seen = new Set<string>();
  return entries.map((entry, index) => {
    const position = index + 1;
    const details = entry && typeof entry === 'object' ? entry as Record<string, unknown> : {};
    let video: Video;
    try {
      [video] = parseFeed([entry]);
    } catch {
      throw new Error(`Video ${position} has an invalid YouTube ID or URL.`);
    }
    if (seen.has(video.id)) throw new Error(`Video ${position} repeats YouTube ID ${video.id}.`);
    seen.add(video.id);

    const source = details.sourceUrl ?? details.url;
    if ((source !== undefined && !sourceIsValid(source, video.id)) ||
      (details.language !== undefined && (typeof details.language !== 'string' ||
        details.language === 'all' || !Object.hasOwn(languages, details.language))) ||
      (details.title !== undefined && (typeof details.title !== 'string' || !details.title.trim())) ||
      (details.category !== undefined && (typeof details.category !== 'string' || !details.category.trim())) ||
      (details.channel !== undefined && (typeof details.channel !== 'string' || !details.channel.trim())) ||
      (details.tags !== undefined && (!Array.isArray(details.tags) ||
        details.tags.some((tag) => typeof tag !== 'string' || !tag.trim()))) ||
      (details.collection !== undefined && !Object.hasOwn(collections, String(details.collection))) ||
      (details.duration !== undefined && !video.duration) ||
      (details.publishedAt !== undefined && !video.publishedAt)) {
      throw new Error(`Video ${position} has invalid catalog metadata.`);
    }

    const thumbnail = typeof details.thumbnail === 'string' ? details.thumbnail : undefined;
    if (details.thumbnail !== undefined && (!thumbnail ||
      !/^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/(?:default|mqdefault|hqdefault|sddefault|maxresdefault)\.jpg$/.test(thumbnail) ||
      thumbnail.split('/')[4] !== video.id)) {
      throw new Error(`Video ${position} has an invalid YouTube thumbnail.`);
    }

    if (collection && (details.collection !== undefined && details.collection !== collection ||
      typeof details.title !== 'string' || !details.title.trim() || !video.channel ||
      typeof details.category !== 'string' || !details.category.trim() || !video.language ||
      !video.tags?.length || !thumbnail || !source)) {
      throw new Error(`Video ${position} is missing required metadata in ${collection}.`);
    }
    return {
      ...video,
      ...(collection && { collection }),
      sourceUrl: video.sourceUrl ?? (sourceIsValid(source, video.id) ? String(source) : `https://www.youtube.com/watch?v=${video.id}`),
    };
  });
}

export function parseCustomCatalog(value: unknown) {
  const videos = parseEntries(readCatalog(value));
  if (!videos.length) throw new Error('The catalog needs at least one video.');
  return videos;
}

export function parseCatalogCollection(value: unknown, collection: Collection) {
  return parseEntries(readCatalog(value), collection);
}

export function combineCatalogs(files: CatalogFile[]) {
  const unique = new Map<string, Video>();
  for (const { collection, videos } of files) {
    for (const video of parseCatalogCollection(videos, collection)) {
      if (unique.has(video.id)) throw new Error(`Duplicate catalog video ID ${video.id}.`);
      unique.set(video.id, video);
    }
  }
  return [...unique.values()];
}

export function parseCatalogIndex(data: unknown): Collection[] {
  const names = data && typeof data === 'object' && 'collections' in data ? data.collections : null;
  if (!Array.isArray(names) || names.length !== Object.keys(collections).length ||
    new Set(names).size !== names.length || names.some((name) => typeof name !== 'string' || !Object.hasOwn(collections, name))) {
    throw new Error('The catalog index is invalid.');
  }
  return names as Collection[];
}

async function loadJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('The curated catalog could not load.');
  return response.json();
}

export async function loadBuiltInCatalog(signal?: AbortSignal) {
  const names = parseCatalogIndex(await loadJson(catalogIndexUrl, signal));
  const files = await Promise.all(names.map(async (collection) => ({
    collection,
    videos: readCatalog(await loadJson(`${import.meta.env.BASE_URL}catalogs/${collection}.json`, signal)),
  })));
  return combineCatalogs(files);
}

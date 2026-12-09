import { collections, languages } from './catalog';
import type { Collection, LanguageFilter } from './catalog';
import type { Video } from './feed-data';

const storageKey = 'entertainment:recommendations:v1';
const recentLimit = 180;
const videoIdPattern = /^[\w-]{11}$/;

export type RecommendationPreferences<Topic extends string = Collection> = {
  interests: Topic[];
  language: LanguageFilter;
  hidden: string[];
  displayed: string[];
  watchFrequency: Record<string, number>;
  historyBaseline: string[];
  favoritesBaseline: string[];
};

function idList(value: unknown) {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string =>
    typeof id === 'string' && videoIdPattern.test(id)))] : [];
}

export function readRecommendations(): RecommendationPreferences {
  let data: Partial<RecommendationPreferences> = {};
  try {
    data = JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {};
  } catch {
    // Use the default preferences when storage is unavailable or invalid.
  }
  const watchFrequency = Object.fromEntries(Object.entries(data.watchFrequency ?? {})
    .filter(([category, count]) => category.length <= 80 && Number.isSafeInteger(count) && count > 0 && count <= 10000));
  return {
    interests: Array.isArray(data.interests) ? [...new Set(data.interests.filter((interest) =>
      typeof interest === 'string' && Object.hasOwn(collections, interest)))] : [],
    language: typeof data.language === 'string' && Object.hasOwn(languages, data.language) ? data.language : 'all',
    hidden: idList(data.hidden),
    displayed: idList(data.displayed).slice(0, recentLimit),
    watchFrequency,
    historyBaseline: idList(data.historyBaseline),
    favoritesBaseline: idList(data.favoritesBaseline),
  };
}

export function saveRecommendations(value: RecommendationPreferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function resetRecommendations(history: Video[], favorites: Video[]): RecommendationPreferences {
  return {
    interests: [],
    language: 'all',
    hidden: [],
    displayed: [],
    watchFrequency: {},
    historyBaseline: history.map(({ id }) => id),
    favoritesBaseline: favorites.map(({ id }) => id),
  };
}

export function recordWatch<Topic extends string>(preferences: RecommendationPreferences<Topic>, video: Video): RecommendationPreferences<Topic> {
  const category = video.category.slice(0, 80);
  const previous = Object.hasOwn(preferences.watchFrequency, category) ? preferences.watchFrequency[category] : 0;
  return {
    ...preferences,
    historyBaseline: preferences.historyBaseline.filter((id) => id !== video.id),
    watchFrequency: { ...preferences.watchFrequency, [category]: Math.min(10000, previous + 1) },
  };
}

export function recordDisplayed<Topic extends string>(preferences: RecommendationPreferences<Topic>, videos: Video[]): RecommendationPreferences<Topic> {
  const displayed = [...new Set([...videos.map(({ id }) => id).reverse(), ...preferences.displayed])].slice(0, recentLimit);
  if (displayed.length === preferences.displayed.length && displayed.every((id, index) => id === preferences.displayed[index])) {
    return preferences;
  }
  return { ...preferences, displayed };
}

function videoTopic(video: Video) {
  return video.collection ?? video.category;
}

function increment(map: Map<string, number>, key: string, points: number, limit: number) {
  map.set(key, Math.min(limit, (map.get(key) ?? 0) + points));
}

function seededScore(id: string, seed: number) {
  let hash = (2166136261 ^ seed) >>> 0;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function rankRecommendations<Item extends Video>(
  videos: Item[],
  history: Video[],
  favorites: Video[],
  preferences: RecommendationPreferences<string>,
  seed = 0,
  shuffle = false,
) {
  const interests = new Set<string>(preferences.interests);
  const hidden = new Set(preferences.hidden);
  const displayed = new Map(preferences.displayed.map((id, index) => [id, index]));
  const watched = new Set<string>();
  const topics = new Map<string, number>();
  const tags = new Map<string, number>();
  const historyBaseline = new Set(preferences.historyBaseline);
  const favoritesBaseline = new Set(preferences.favoritesBaseline);
  for (const video of history.filter(({ id }) => !historyBaseline.has(id)).slice(0, 20)) {
    watched.add(video.id);
    increment(topics, videoTopic(video), 1.5, 8);
    for (const tag of video.tags ?? []) increment(tags, tag.toLowerCase(), 0.5, 3);
  }
  for (const video of favorites.filter(({ id }) => !favoritesBaseline.has(id)).slice(0, 100)) {
    increment(topics, videoTopic(video), 2.5, 12);
    for (const tag of video.tags ?? []) increment(tags, tag.toLowerCase(), 1, 4);
  }

  const ordered = videos.filter(({ id }) => !hidden.has(id)).map((video) => {
    const seen = displayed.get(video.id);
    const topic = videoTopic(video);
    const frequency = Object.hasOwn(preferences.watchFrequency, video.category)
      ? preferences.watchFrequency[video.category] : 0;
    const relevance = (video.language === 'vi' ? 6 : 0) + (topic === 'vietnamese-music' ? 2 : 0) +
      (interests.has(topic) ? 13 : 0) + (topics.get(topic) ?? 0) +
      Math.min(6, Math.log2(frequency + 1) * 2) +
      Math.min(6, (video.tags ?? []).reduce((sum, tag) => sum + (tags.get(tag.toLowerCase()) ?? 0), 0)) -
      (watched.has(video.id) ? 7 : 0);
    return {
      video, topic, seen: seen !== undefined,
      score: (shuffle ? 0 : relevance) + seededScore(video.id, seed) - (seen === undefined ? 0 : 36 - seen / 12),
    };
  }).sort((a, b) => Number(a.seen) - Number(b.seen) || b.score - a.score || a.video.id.localeCompare(b.video.id, 'en'));

  // Explore a less represented topic every fourth slot without skipping fresh results.
  const result: Item[] = [];
  const appearances = new Map<string, number>();
  let previousTopic = '';
  while (ordered.length) {
    let index = 0;
    if (result.length % 4 === 3) {
      let minimum = Infinity;
      for (const [candidate, entry] of ordered.entries()) {
        if (entry.seen !== ordered[0].seen) break;
        if (entry.topic === previousTopic) continue;
        const count = appearances.get(entry.topic) ?? 0;
        if (count < minimum) {
          index = candidate;
          minimum = count;
          if (count === 0) break;
        }
      }
    }
    const [selected] = ordered.splice(index, 1);
    result.push(selected.video);
    appearances.set(selected.topic, (appearances.get(selected.topic) ?? 0) + 1);
    previousTopic = selected.topic;
  }
  return result;
}

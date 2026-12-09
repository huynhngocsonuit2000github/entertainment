import { useEffect, useState } from 'react';
import { parseFeed } from './feed-data';
import type { Video } from './feed-data';
import { regions } from './discovery-data';
import type { Region } from './discovery-data';

const libraryKey = 'entertainment:library:v1';
const apiKeyStorage = 'entertainment:youtube-api-key';
const envKey = import.meta.env.VITE_YOUTUBE_API_KEY?.trim() ?? '';

export type Preferences = {
  theme: 'dark' | 'light';
  region: Region;
  autoplay: boolean;
  volume: number;
  live: boolean;
};
export type Playlist = { id: string; name: string; videos: Video[] };
export type Library = {
  version: 1;
  preferences: Preferences;
  history: Video[];
  favorites: Video[];
  playlists: Playlist[];
  searches: string[];
};

const defaults: Preferences = { theme: 'dark', region: 'VN', autoplay: true, volume: 100, live: false };
const emptyLibrary: Library = { version: 1, preferences: defaults, favorites: [], history: [], playlists: [], searches: [] };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function validatedVideos(value: unknown) {
  try {
    return parseFeed(value);
  } catch {
    return [];
  }
}

export function parseLibrary(value: unknown): Library {
  const root = record(value);
  if (root.version !== 1 || !Array.isArray(root.history) || !Array.isArray(root.favorites) ||
    !Array.isArray(root.playlists) || !Array.isArray(root.searches)) {
    throw new Error('Choose a personal library JSON exported by Entertainment.');
  }

  const preferences = record(root.preferences);
  const playlists = new Map<string, Playlist>();
  for (const item of root.playlists) {
    const { id, name, videos } = record(item);
    if (typeof id !== 'string' || !id || typeof name !== 'string' || !name.trim() || !Array.isArray(videos)) continue;
    playlists.set(id, { id, name: name.trim().slice(0, 80), videos: validatedVideos(videos) });
  }
  const searches = root.searches.filter((query): query is string => typeof query === 'string')
    .map((query) => query.trim().slice(0, 120)).filter(Boolean);
  return {
    version: 1,
    preferences: {
      theme: preferences.theme === 'light' ? 'light' : 'dark',
      region: typeof preferences.region === 'string' && Object.hasOwn(regions, preferences.region)
        ? preferences.region as Region : defaults.region,
      autoplay: typeof preferences.autoplay === 'boolean' ? preferences.autoplay : defaults.autoplay,
      volume: typeof preferences.volume === 'number' && Number.isFinite(preferences.volume)
        ? Math.max(0, Math.min(100, preferences.volume)) : defaults.volume,
      live: typeof preferences.live === 'boolean' ? preferences.live : defaults.live,
    },
    playlists: [...playlists.values()],
    history: validatedVideos(root.history).slice(0, 100),
    favorites: validatedVideos(root.favorites),
    searches: [...new Set(searches)].slice(0, 20),
  };
}

export function readLibrary(): Library {
  try {
    const value = localStorage.getItem(libraryKey);
    return value ? parseLibrary(JSON.parse(value)) : emptyLibrary;
  } catch {
    return emptyLibrary;
  }
}

export function saveLibrary(value: Library) {
  try {
    localStorage.setItem(libraryKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readPersonalKey() {
  try {
    return localStorage.getItem(apiKeyStorage) ?? '';
  } catch {
    return '';
  }
}

export function savePersonalKey(value: string) {
  try {
    if (value) localStorage.setItem(apiKeyStorage, value);
    else localStorage.removeItem(apiKeyStorage);
    return true;
  } catch {
    return false;
  }
}

export function configuredKey(personalKey: string) {
  return personalKey || envKey;
}

export function rememberVideo(library: Library, video: Video): Library {
  return { ...library, history: [video, ...library.history.filter(({ id }) => id !== video.id)].slice(0, 100) };
}

export function toggleFavorite(library: Library, video: Video): Library {
  const exists = library.favorites.some(({ id }) => id === video.id);
  return {
    ...library,
    favorites: exists ? library.favorites.filter(({ id }) => id !== video.id) : [video, ...library.favorites],
  };
}

export function addToPlaylist(library: Library, playlistId: string, video: Video): Library {
  return {
    ...library,
    playlists: library.playlists.map((playlist) => playlist.id === playlistId &&
      !playlist.videos.some(({ id }) => id === video.id)
      ? { ...playlist, videos: [...playlist.videos, video] } : playlist),
  };
}

export function useLibrary() {
  const [library, setLibrary] = useState(readLibrary);
  const [storageAvailable, setStorageAvailable] = useState(true);
  useEffect(() => {
    setStorageAvailable(saveLibrary(library));
  }, [library]);
  return { library, setLibrary, storageAvailable };
}

export function downloadJson(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

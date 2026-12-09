import { afterEach, expect, it, vi } from 'vitest';
import { addToPlaylist, parseLibrary, readLibrary, readPersonalKey, rememberVideo, saveLibrary, savePersonalKey, toggleFavorite } from '../src/library-data';

const first = { id: 'jNQXAC9IVRw', title: 'Me at the zoo', category: 'Entertainment' };
const second = { id: 'dQw4w9WgXcQ', title: 'A classic track', category: 'Music' };

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

it('persists preferences, recently watched videos, favorites, playlists and search history', () => {
  let library = readLibrary();
  library = {
    ...library,
    preferences: { theme: 'light', volume: 26, autoplay: false, region: 'KR', live: false },
    playlists: [{ id: 'test-playlist', name: 'Summer', videos: [] }],
    searches: ['music', 'java'],
  };
  library = rememberVideo(rememberVideo(rememberVideo(library, first), second), first);
  library = toggleFavorite(toggleFavorite(toggleFavorite(library, first), second), first);
  library = addToPlaylist(addToPlaylist(library, 'test-playlist', first), 'test-playlist', first);
  expect(saveLibrary(library)).toBe(true);
  expect(readLibrary()).toEqual(library);
  expect(library.history).toEqual([first, second]);
  expect(library.favorites).toEqual([second]);
  expect(library.playlists[0].videos).toEqual([first]);
});

it('keeps credentials out of library JSON and ignores invalid or expired imported values', () => {
  savePersonalKey('placeholder-key');
  expect(readPersonalKey()).toBe('placeholder-key');
  const data = parseLibrary({
    ...readLibrary(),
    favorites: [{ ...first, metadataExpiresAt: 1 }, { id: 'invalid' }],
    preferences: { volume: -200, region: 'constructor' },
    key: 'placeholder-key',
  });
  expect(data.preferences).toMatchObject({ volume: 0, region: 'VN' });
  expect(data.favorites).toEqual([{ id: first.id, title: 'YouTube video', category: 'YouTube' }]);
  expect(JSON.stringify(data)).not.toContain('placeholder-key');
  expect(() => parseLibrary({ version: 0 })).toThrow();
});

it('continues in memory if local storage is blocked', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(saveLibrary(readLibrary())).toBe(false);
  expect(savePersonalKey('placeholder-key')).toBe(false);
});

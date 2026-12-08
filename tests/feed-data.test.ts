import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chooseVideos,
  moveIndex,
  parseFeed,
  readImportedFeed,
  saveImportedFeed,
  serializeFeed,
} from '../src/feed-data';
import { getVideoId } from '../src/youtube';

const id = 'dQw4w9WgXcQ';
const second = '9bZkp7q19f0';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('YouTube URL parsing', () => {
  it.each([
    `https://www.youtube.com/watch?v=${id}&t=20`,
    `https://youtu.be/${id}?si=test`,
    `https://music.youtube.com/watch?v=${id}`,
    `https://youtube.com/embed/${id}`,
    `https://youtube.com/live/${id}`,
  ])('recognizes %s', (url) => expect(getVideoId(url)).toBe(id));

  it.each([
    `https://www.youtube.com/shorts/${id}`,
    `https://m.youtube.com/shorts/${id}?feature=share`,
  ])('recognizes Shorts at %s', (url) => expect(getVideoId(url)).toBe(id));

  it.each([
    '',
    id,
    'https://www.youtube.com/watch',
    'https://www.youtube.com/shorts/too-short',
    `ftp://youtube.com/watch?v=${id}`,
    `https://youtube.com.example.org/watch?v=${id}`,
    `https://youtube.com@other.example/watch?v=${id}`,
  ])('rejects invalid input %s', (value) =>
    expect(getVideoId(value)).toBeNull(),
  );
});

describe('feed data', () => {
  it('normalizes feed entries, skips invalid rows, and deduplicates IDs', () => {
    const videos = parseFeed({
      videos: [
        id,
        { url: `https://youtube.com/shorts/${second}` },
        false,
        null,
        { id, title: 'Updated', category: 'Music' },
        { id: 'bad' },
      ],
    });
    expect(videos).toEqual([
      { id, title: 'Updated', category: 'Music' },
      { id: second, title: second, category: 'Imported' },
    ]);
    expect(parseFeed(JSON.parse(serializeFeed(videos)))).toEqual(videos);
  });

  it.each([
    undefined,
    null,
    { videos: 'invalid' },
    {},
    [],
    [123, { id: 'bad' }],
  ])('rejects invalid feed %j', (data) => {
    expect(() => parseFeed(data)).toThrow();
  });

  it('randomly selects at most ten distinct entries without mutating the library', () => {
    const pool = parseFeed(
      Array.from(
        { length: 12 },
        (_, index) => `aaaaaaaaa${String(index).padStart(2, '0')}`,
      ),
    );
    const original = [...pool];
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const sample = chooseVideos(pool);
    expect(sample).toHaveLength(10);
    expect(new Set(sample.map((video) => video.id)).size).toBe(10);
    expect(sample.every((video) => original.includes(video))).toBe(true);
    expect(sample).not.toEqual(original.slice(0, 10));
    expect(pool).toEqual(original);
    expect(chooseVideos(pool.slice(0, 2))).toHaveLength(2);
    expect(chooseVideos([])).toEqual([]);
  });

  it('wraps in both directions and handles empty and single-entry queues', () => {
    expect(moveIndex(0, -1, 3)).toBe(2);
    expect(moveIndex(2, 1, 3)).toBe(0);
    expect(moveIndex(1, 1, 3)).toBe(2);
    expect(moveIndex(0, 1, 0)).toBe(0);
    expect(moveIndex(0, -1, 1)).toBe(0);
  });

  it('persists each library independently and can restore the default', () => {
    const videos = parseFeed([id]);
    const shorts = parseFeed([second]);
    expect(saveImportedFeed('feed', videos)).toBe(true);
    expect(saveImportedFeed('shorts', shorts)).toBe(true);
    expect(readImportedFeed('feed')).toEqual(videos);
    expect(readImportedFeed('shorts')).toEqual(shorts);
    expect(saveImportedFeed('feed', null)).toBe(true);
    expect(readImportedFeed('feed')).toBeNull();
    expect(readImportedFeed('shorts')).toEqual(shorts);
  });

  it('handles corrupt JSON and unavailable storage', () => {
    localStorage.setItem('entertainment:imported:feed', '{broken');
    expect(readImportedFeed('feed')).toBeNull();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(saveImportedFeed('feed', parseFeed([id]))).toBe(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readImportedFeed('feed')).toBeNull();
  });
});

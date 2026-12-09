import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { combineCatalogs, parseCatalogIndex, parseCustomCatalog } from '../src/catalog';
import { guestPage } from '../src/discovery-data';
import { parseFeed, serializeFeed } from '../src/feed-data';

const fixture = {
  id: 'Llw9Q6akRo4', title: 'Lạc Trôi', category: 'Music', channel: 'Sơn Tùng M-TP Official',
  tags: ['Nhạc Việt', 'Chill'], language: 'vi', duration: '4:29', publishedAt: '2017-01-01',
  thumbnail: 'https://i.ytimg.com/vi/Llw9Q6akRo4/hqdefault.jpg',
  sourceUrl: 'https://www.youtube.com/watch?v=Llw9Q6akRo4',
};

it('loads every bundled catalog and rejects cross-file duplicates', async () => {
  const index = parseCatalogIndex(JSON.parse(await readFile('public/catalogs/index.json', 'utf8')));
  const catalogs = await Promise.all(index.map(async (collection) => ({
    collection, videos: JSON.parse(await readFile(`public/catalogs/${collection}.json`, 'utf8')).videos,
  })));
  const videos = combineCatalogs(catalogs);
  expect(videos.length).toBeGreaterThan(12);
  expect(new Set(videos.map(({ id }) => id)).size).toBe(videos.length);
  expect(videos.filter(({ language }) => language === 'vi').length).toBeGreaterThan(videos.length / 2);
  expect(catalogs.every(({ videos }) => videos.length)).toBe(true);
  expect(catalogs.flatMap(({ videos }) => videos).every(({ referenceUrl }) =>
    typeof referenceUrl === 'string' && referenceUrl.startsWith('https://'))).toBe(true);
  expect(() => combineCatalogs([{ collection: 'vietnamese-music', videos: [fixture] },
    { collection: 'relaxing-music', videos: [fixture] }])).toThrow(/Duplicate catalog video ID/);
});

it('validates custom catalog metadata, matching links and uniqueness', () => {
  expect(parseCustomCatalog({ videos: [fixture] })).toEqual([fixture]);
  expect(parseCustomCatalog([fixture.id])[0].sourceUrl).toBe(fixture.sourceUrl);
  expect(() => parseCustomCatalog([fixture, fixture.id])).toThrow(/repeats YouTube ID/);
  expect(() => parseCustomCatalog([{ ...fixture, sourceUrl: 'https://youtu.be/jNQXAC9IVRw' }])).toThrow(/invalid catalog metadata/);
  expect(() => parseCustomCatalog([{ ...fixture, thumbnail: 'https://example.org/image.jpg' }])).toThrow(/invalid YouTube thumbnail/);
  expect(() => parseCustomCatalog([{ ...fixture, language: 'English' }])).toThrow(/invalid catalog metadata/);
  expect(() => parseCustomCatalog([])).toThrow(/at least one video/);
  expect(() => parseCustomCatalog(['invalid'])).toThrow(/invalid YouTube ID or URL/);
  expect(() => parseCatalogIndex({ collections: ['../feed'] })).toThrow(/invalid/);
});

it('preserves catalog metadata through legacy storage and supports searches by Vietnamese tags and language', () => {
  expect(parseFeed(JSON.parse(serializeFeed([fixture])))).toEqual([fixture]);
  const pool = [fixture, { ...fixture, id: 'jNQXAC9IVRw', language: 'en' }];
  const filters = { category: 'Music', query: 'nhac viet son tung chill', order: 'relevance', region: 'VN' } as const;
  expect(guestPage(pool, { ...filters, language: 'vi' }).videos).toEqual([fixture]);
  expect(guestPage(pool, { ...filters, language: 'zh' }).videos).toEqual([]);
});

import { readFile } from 'node:fs/promises';
import { afterEach, expect, it } from 'vitest';
import {
  facebookEmbedUrl, makeFacebookItem, mergeFacebookItems, parseFacebookCatalog, parseFacebookUrl,
  readFacebookLibrary, recommendFacebook, rememberFacebookOpen, saveFacebookLibrary,
} from '../src/facebook/data';
import { readRoute, watchHref } from '../src/routes';

afterEach(() => localStorage.clear());

it.each([
  ['https://m.facebook.com/Example/videos/A-title/123456789/?mibextid=tracking#top', 'video:123456789', 'https://www.facebook.com/Example/videos/123456789/'],
  ['https://www.facebook.com/watch/live/?ref=watch_permalink&v=123456789', 'video:123456789', 'https://www.facebook.com/watch/?v=123456789'],
  ['https://facebook.com/video.php?v=123456789', 'video:123456789', 'https://www.facebook.com/watch/?v=123456789'],
  [' https://facebook.com/reel/1436014935346938?mibextid=tracking ', 'reel:1436014935346938', 'https://www.facebook.com/reel/1436014935346938/'],
  ['https://web.facebook.com/public-page/posts/pfbid012abc/', 'post:pfbid012abc', 'https://www.facebook.com/public-page/posts/pfbid012abc/'],
])('normalizes %s', (input, id, url) => {
  expect(parseFacebookUrl(input)).toMatchObject({ id, url });
});

it.each([
  'http://www.facebook.com/reel/123',
  'https://facebook.com.example.org/reel/123',
  'https://facebook.com@evil.example/reel/1',
  'https://someone@www.facebook.com/reel/123',
  'https://www.facebook.com:99/reel/123',
  'https://www.facebook.com/watch/?v=1&v=2',
  'https://www.facebook.com/groups/example/posts/123',
  'https://www.facebook.com/share/v/sample',
  'https://fb.watch/example',
  'https://www.facebook.com/plugins/video.php?href=https://facebook.com/watch?v=1',
  'https://www.facebook.com/reel/not-a-number/',
])('rejects unsupported permalink %s', (input) => {
  expect(parseFacebookUrl(input)).toBeNull();
});

it('constructs only the official Meta video and post frames with a literal permalink', () => {
  const reel = makeFacebookItem('https://www.facebook.com/reel/1436014935346938/');
  const videoFrame = new URL(facebookEmbedUrl(reel));
  expect([videoFrame.origin, videoFrame.pathname]).toEqual(['https://www.facebook.com', '/plugins/video.php']);
  expect(videoFrame.searchParams.get('href')).toBe(reel.url);
  expect(videoFrame.searchParams.get('access_token')).toBeNull();
  expect(new URL(facebookEmbedUrl(makeFacebookItem('https://facebook.com/owner/posts/123'))).pathname).toBe('/plugins/post.php');
});

it('deduplicates aliases while validating every row before accepting an import', () => {
  const items = parseFacebookCatalog({ items: [
    { url: 'https://facebook.com/owner/videos/123/', title: 'Publisher title', category: 'Travel' },
    'https://facebook.com/watch/?v=123',
    'https://facebook.com/reel/123',
  ] });
  expect(items.map((item) => item.id)).toEqual(['video:123', 'reel:123']);
  expect(items[0]).toMatchObject({ title: 'Publisher title', category: 'Travel' });
  expect(() => parseFacebookCatalog([...items, 'https://example.org/'])).toThrow('Item 3');
  expect(mergeFacebookItems(items, items)).toEqual(items);
});

it('validates both bundled catalogs and requires a source reference for every included URL', async () => {
  const records = [];
  for (const [file, kind] of [['videos', 'video'], ['reels', 'reel']] as const) {
    const raw: unknown = JSON.parse(await readFile(`public/facebook/${file}.json`, 'utf8'));
    const items = parseFacebookCatalog(raw);
    expect(items.every((item) => item.kind === kind && item.source && item.publisher)).toBe(true);
    records.push(...items);
  }
  expect(new Set(records.map(({ id }) => id)).size).toBe(records.length);
});

it('keeps Facebook routes distinct from YouTube and other providers', () => {
  expect(readRoute('#facebook/reels')).toMatchObject({ page: 'facebook', facebookView: 'reels' });
  expect(readRoute('#facebook')).toMatchObject({ page: 'facebook', facebookView: 'discovery' });
  expect(readRoute('#facebook-unknown').page).toBe('home');
  expect(readRoute(watchHref('jNQXAC9IVRw'))).toMatchObject({ page: 'watch', id: 'jNQXAC9IVRw' });
  expect(readRoute('#shorts').page).toBe('shorts');
});

it('resumes the Facebook library without touching YouTube storage and preserves valid sections', () => {
  const item = makeFacebookItem('https://facebook.com/reel/123');
  const second = makeFacebookItem('https://facebook.com/watch/?v=234');
  localStorage.setItem('entertainment:library:v1', 'legacy');
  const history = rememberFacebookOpen([item, second], second);
  expect(history).toEqual([second, item]);
  expect(saveFacebookLibrary({ imported: [item], favorites: [second], history })).toBe(true);
  expect(readFacebookLibrary()).toEqual({ imported: [item], favorites: [second], history });
  expect(localStorage.getItem('entertainment:library:v1')).toBe('legacy');
  localStorage.setItem('entertainment:facebook:library:v1', JSON.stringify({ favorites: [item], history: ['bad link'] }));
  expect(readFacebookLibrary()).toEqual({ imported: [], favorites: [item], history: [] });
});

it('recommends unseen links from categories opened or favorited and can shuffle deterministically', () => {
  const travel = { ...makeFacebookItem('https://facebook.com/reel/123'), category: 'Travel' };
  const nextTravel = { ...makeFacebookItem('https://facebook.com/reel/234'), category: 'Travel' };
  const food = { ...makeFacebookItem('https://facebook.com/reel/345'), category: 'Food' };
  const items = [travel, food, nextTravel];
  const signal = { imported: [], favorites: [travel], history: [travel] };
  expect(recommendFacebook(items, signal)).toEqual([nextTravel, food, travel]);
  expect(recommendFacebook(items, signal, 12, true)).toEqual(recommendFacebook(items, signal, 12, true));
  expect(new Set(recommendFacebook(items, signal, 12, true))).toEqual(new Set(items));
});

import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { waitFor } from '@testing-library/react';
import { JSDOM } from 'jsdom';
import { preview } from 'vite';

test('the Vite production preview serves the Pages entry point, assets, and each catalog', async () => {
  const { httpServer } = await preview({
    preview: { host: '127.0.0.1', port: 0 },
  });
  let dom;
  try {
    if (!httpServer.listening) await once(httpServer, 'listening');
    const { port } = httpServer.address();
    const base = `http://127.0.0.1:${port}/entertainment/`;
    const page = await fetch(new URL('#shorts', base));
    assert.equal(page.status, 200);
    const html = await page.text();

    assert.match(html, /<meta name="entertainment-version" content="12"/);
    const catalogIndex = await fetch(new URL('catalogs/index.json', base));
    assert.equal(catalogIndex.status, 200);
    const { collections } = await catalogIndex.json();
    const data = await Promise.all(collections.map(async (name) => {
      const response = await fetch(new URL(`catalogs/${name}.json`, base));
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /application\/json/);
      const { videos } = await response.json();
      assert.ok(videos.length > 0);
      return videos;
    }));
    const tiktokCatalog = await fetch(new URL('catalogs/tiktok.json', base));
    assert.equal(tiktokCatalog.status, 200);
    assert.ok(Array.isArray((await tiktokCatalog.json()).videos));

    const bundledVideos = data.flat();
    assert.equal(new Set(bundledVideos.map(({ id }) => id)).size, bundledVideos.length);

    const references = [
      ...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g),
    ].map((match) => match[1]);
    assert.equal(references.length, 2);
    let script;
    for (const path of references) {
      assert.match(path, /^\/entertainment\/assets\//);
      const response = await fetch(new URL(path, base));
      assert.equal(response.status, 200);
      assert.match(
        response.headers.get('content-type'),
        path.endsWith('.js') ? /javascript/ : /text\/css/,
      );
      const asset = await response.text();
      if (path.endsWith('.js')) script = asset;
    }

    dom = new JSDOM(html, { url: base, runScripts: 'outside-only' });
    const { window } = dom;
    const requested = [];
    window.scrollTo = () => undefined;
    window.AbortController = AbortController;
    window.AbortSignal = AbortSignal;
    window.YT = { Player: class { destroy() {} } };
    window.fetch = (input, options) => {
      const url = new URL(input, window.location.href);
      requested.push(url.pathname);
      return fetch(url, options);
    };
    assert.ok(script, 'The built entry point must include a JavaScript bundle.');
    window.eval(script);

    const container = window.document.documentElement;
    await waitFor(() => assert.ok(bundledVideos.some(({ title }) =>
      title === window.document.querySelector('.featured h1')?.textContent),
      window.document.querySelector('main')?.textContent), { container });
    assert.deepEqual(requested, [
      '/entertainment/catalogs/index.json',
      ...collections.map((name) => `/entertainment/catalogs/${name}.json`),
    ]);
    window.location.hash = 'shorts';
    await waitFor(() => assert.equal(requested.at(-1), '/entertainment/shorts.json'), { container });

    await waitFor(() => assert.equal(window.document.querySelector('.shorts-page h1')?.textContent, 'YouTube Shorts'),
      { container });
    window.location.hash = 'watch/jNQXAC9IVRw';
    await waitFor(() => assert.equal(window.document.querySelector('.watch-main h1')?.textContent, 'Me at the zoo'),
      { container });
    const embed = new URL(window.document.querySelector('.watch-main iframe').src);
    assert.equal(embed.origin, 'https://www.youtube-nocookie.com');
    assert.equal(embed.pathname, '/embed/jNQXAC9IVRw');
    assert.equal(embed.searchParams.get('origin'), new URL(base).origin);

    assert.equal(requested.at(-1), '/entertainment/feed.json');

    const current = bundledVideos[0];
    window.location.hash = `watch/${current.id}`;
    await waitFor(() => assert.equal(window.document.querySelector('.watch-main h1')?.textContent, current.title), { container });

    assert.ok(requested.every((path) => !path.startsWith('/entertainment/facebook/')));

    for (const name of ['videos', 'reels']) {
      const response = await fetch(new URL(`facebook/${name}.json`, base));
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /application\/json/);
      const { items } = await response.json();
      assert.ok(Array.isArray(items));
      assert.ok(items.every(({ url }) => new URL(url).hostname === 'www.facebook.com'));
    }

    window.location.hash = 'facebook';
    await waitFor(() => assert.match(window.document.querySelector('main h1')?.textContent ?? '', /Facebook experiments are off/), { container });
    assert.ok(requested.every((path) => !path.startsWith('/entertainment/facebook/')));
    assert.equal(window.document.querySelector('iframe'), null);

    for (const name of ['feed', 'shorts']) {
      const response = await fetch(new URL(`${name}.json`, base));
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /application\/json/);
      const { videos } = await response.json();
      assert.ok(videos.length > 0);
      assert.ok(videos.every(({ id }) => /^[\w-]{11}$/.test(id)));
    }
  } finally {
    dom?.window.close();
    await new Promise((resolve, reject) =>
      httpServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

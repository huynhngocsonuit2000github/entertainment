import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

const { chromium } = await import(process.env.FACEBOOK_POC_PLAYWRIGHT ?? 'playwright-core');
const artifacts = process.env.FACEBOOK_POC_ARTIFACTS
  ? resolve(process.env.FACEBOOK_POC_ARTIFACTS)
  : await mkdtemp(join(tmpdir(), 'entertainment-facebook-'));
const production = 'https://huynhngocsonuit2000github.github.io/entertainment/';
const proof = await readFile(new URL('facebook-guest.html', import.meta.url));
const origins = new Set(['developers.facebook.com', 'graph.facebook.com', 'facebook.com', 'www.facebook.com', 'huynhngocsonuit2000github.github.io']);
const results = [];
await mkdir(artifacts, { recursive: true });

function publicResource(value) {
  const url = URL.parse(value);
  if (!url) return;
  const host = url.hostname;
  if (origins.has(host) || host.endsWith('.fbcdn.net') || host.endsWith('.facebook.net')) {
    return host.endsWith('.fbcdn.net') ? url.origin : url.origin + url.pathname;
  }
}

function requestWasBlocked(requests, url) {
  return requests.some((event) => event.url === url && event.error?.includes('ERR_TUNNEL_CONNECTION_FAILED'));
}

function diagnostics(page) {
  const events = [];
  page.on('requestfailed', (request) => {
    const url = publicResource(request.url());
    if (url) events.push({ url, type: request.resourceType(), error: request.failure()?.errorText });
  });
  page.on('response', (response) => {
    const url = publicResource(response.url());
    if (url) events.push({ url, type: response.request().resourceType(), status: response.status() });
  });
  page.on('console', (message) => {
    const resource = publicResource(message.location().url);
    if (['error', 'warning'].includes(message.type()) && (resource || message.text().includes('ERR_TUNNEL_CONNECTION_FAILED'))) {
      // Retain severity and location while keeping page data and session tokens out of the logs.
      events.push({ url: resource, consoleLevel: message.type() });
    }
  });
  return events;
}

async function observePlayback(frame) {
  const video = frame.locator('video').first();
  const play = frame.getByRole('button', { name: /^(play|play video|play reel)$/i }).first();
  const deadline = Date.now() + 7000;
  let start;
  let attemptedPlay = false;
  while (Date.now() < deadline) {
    if (!attemptedPlay && await play.isVisible()) {
      attemptedPlay = await play.click({ timeout: 900 }).then(() => true, () => false);
    }
    if (await video.count()) {
      const { time, paused } = await video.evaluate((element) => ({
        time: element.currentTime, paused: element.paused,
      }), undefined, { timeout: 900 }).catch(() => ({ time: 0, paused: true }));
      if (!paused) {
        start ??= time;
        if (time >= start + 0.8) {
          return { actualPlayback: 'PASS', startTime: start, observedTime: time, clickedPlay: attemptedPlay };
        }
      }
    }
    await delay(200);
  }
  return { actualPlayback: 'NOT VERIFIED', clickedPlay: attemptedPlay };
}

const server = createServer((request, response) => {
  if (request.url !== '/') {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(proof);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const proofUrl = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ executablePath: process.env.FACEBOOK_POC_CHROMIUM });
async function run(name, action, { viewport = { width: 1050, height: 800 }, capture = true } = {}) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const requests = diagnostics(page);
  const result = { name, cookiesBefore: (await context.cookies()).length, requests };
  try {
    Object.assign(result, await action(page, requests));
  } catch (error) {
    result.error = error.message.split('\n')[0];
    result.status = requests.some((event) => event.error?.includes('ERR_TUNNEL_CONNECTION_FAILED')) ? 'BLOCKED' : 'NOT VERIFIED';
  } finally {
    if (capture) await page.screenshot({ path: resolve(artifacts, `${name}.png`), fullPage: true });
    await context.close();
  }
  results.push(result);
}

try {
  const video = process.env.FACEBOOK_POC_VIDEO_URL ?? 'https://www.facebook.com/FacebookforDevelopers/videos/10154614710193553/';
  const reel = process.env.FACEBOOK_POC_REEL_URL ?? 'https://www.facebook.com/reel/1436014935346938/';
  const post = process.env.FACEBOOK_POC_POST_URL ?? 'https://www.facebook.com/kevinloveofficial/posts/pfbid0nWhZeiMVjzLHVjzR6QngXeVug8Nw4YxncbbZrquMu72r3HM8a73k55keRWiaWNLTl/';
  const candidates = [
    { kind: 'video', url: video },
    { kind: 'reel', url: reel },
    { kind: 'post', url: post },
    { kind: 'live', url: process.env.FACEBOOK_POC_LIVE_URL },
  ];
  for (const { kind, url } of candidates) {
    if (!url) {
      results.push({ name: kind, status: 'BLOCKED', reason: 'A public permalink is required for this probe.' });
      continue;
    }
    await run(`facebook-${kind}`, async (page, requests) => {
      await page.goto(proofUrl);
      await page.getByLabel('Content type').selectOption(kind);
      await page.getByLabel('Facebook permalink').fill(url);
      await page.getByRole('button', { name: 'Request embed' }).click();
      const frame = page.frameLocator('iframe');
      const embedded = await page.locator('iframe').getAttribute('src', { timeout: 2000 });
      if (kind === 'post') {
        await frame.locator('body').waitFor({ timeout: 4000 }).catch(() => undefined);
      }
      const playback = kind === 'post' ? { postDisplay: 'NOT VERIFIED' } : await observePlayback(frame);
      const embedRequest = publicResource(embedded);
      const status = requestWasBlocked(requests, embedRequest) ? 'BLOCKED' : playback.actualPlayback ?? 'NOT VERIFIED';
      return { status, embedRequest, source: publicResource(url), ...playback };
    }, kind === 'reel' ? { viewport: { width: 390, height: 844 } } : undefined);
  }

  for (const [kind, endpoint, permalink] of [
    ['reel', 'oembed_video', reel],
    ['post', 'oembed_post', post],
  ]) {
    await run(`tokenless-oembed-${kind}`, async (page) => {
      await page.goto(proofUrl);
      const url = new URL(`https://graph.facebook.com/v25.0/${endpoint}`);
      url.searchParams.set('url', permalink);
      // The browser tries an ordinary cross-origin request with cookies omitted.
      const { httpStatus, hasEmbedHtml } = await page.evaluate(async (address) => {
        const response = await fetch(address, { credentials: 'omit', signal: AbortSignal.timeout(7000) });
        const data = await response.json();
        return { httpStatus: response.status, hasEmbedHtml: typeof data?.html === 'string' };
      }, url.href);
      return { httpStatus, hasEmbedHtml, actualPlayback: 'NOT VERIFIED' };
    }, { capture: false });
  }

  await run('invalid-url', async (page) => {
    await page.goto(proofUrl);
    await page.getByLabel('Facebook permalink').fill('https://example.org/watch');
    await page.getByRole('button', { name: 'Request embed' }).click();
    const expected = await page.getByRole('status').textContent() === 'Enter an HTTPS Facebook permalink.';
    return { status: expected && await page.locator('iframe').count() === 0 ? 'PASS' : 'FAIL' };
  }, { capture: false });

  const documents = {
    video: 'https://developers.facebook.com/docs/plugins/embedded-video-player/',
    playerEvents: 'https://developers.facebook.com/docs/plugins/embedded-video-player/api/',
    posts: 'https://developers.facebook.com/docs/plugins/embedded-posts/',
    reels: 'https://developers.facebook.com/docs/video-api/guides/reels-publishing/',
    oEmbed: 'https://developers.facebook.com/docs/features-reference/oembed-read/',
  };
  for (const [name, url] of Object.entries(documents)) {
    await run(`documentation-${name}`, async (page) => {
      const response = await page.goto(url, { timeout: 10000, waitUntil: 'domcontentloaded' });
      return { httpStatus: response?.status(), title: await page.title() };
    }, { capture: false });
  }

  await run('production', async (page) => {
    const response = await page.goto(production, { timeout: 12000, waitUntil: 'domcontentloaded' });
    return { httpStatus: response?.status(), title: await page.title() };
  });
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  await writeFile(resolve(artifacts, 'browser-results.json'), JSON.stringify(results, null, 2) + '\n');
}
console.log(`Browser artifacts: ${artifacts}`);
console.log(JSON.stringify(results, null, 2));

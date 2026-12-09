import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app';
import { readFacebookLibrary } from '../src/facebook/data';

const video = { url: 'https://www.facebook.com/FacebookforDevelopers/videos/10154614710193553/', title: 'Fixture video', category: 'Technology' };
const reels = [
  { url: 'https://www.facebook.com/reel/2549425188850979/', title: 'Fixture Reel A', category: 'Technology' },
  { url: 'https://www.facebook.com/reel/27974855735519825/', title: 'Fixture Reel B', category: 'Food' },
];
const fbFetch = vi.fn(async (path: string) => {
  if (path === '/facebook/videos.json') return Response.json({ items: [video] });
  if (path === '/facebook/reels.json') return Response.json({ items: reels });
  return Response.json({ videos: [] });
});

function openRoute(hash: string) {
  window.history.replaceState(null, '', `/entertainment/${hash}`);
}

function enable() {
  localStorage.setItem('entertainment:experimental:facebook', 'true');
}

function link(name: string) {
  return within(screen.getByRole('navigation', { name: 'Facebook navigation' })).getByRole('link', { name });
}

function jsonFile(data: unknown) {
  const text = JSON.stringify(data);
  return Object.assign(new File([text], 'facebook.json', { type: 'application/json' }), { text: async () => text });
}

beforeEach(() => {
  openRoute('#facebook');
  fbFetch.mockClear();
  vi.stubGlobal('fetch', fbFetch);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('gates direct links, avoids provider requests when off, and persists the Settings toggle', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  screen.getByRole('heading', { name: 'Facebook experiments are off' });
  expect(fbFetch).not.toHaveBeenCalled();
  expect(screen.queryByRole('navigation', { name: 'Facebook navigation' })).toBeNull();
  expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryByRole('link', { name: 'Facebook discovery' })).toBeNull();
  await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Open Settings' }));
  await screen.findByRole('heading', { name: 'Experimental features' });
  await user.click(screen.getByRole('checkbox', { name: 'Enable experimental Facebook integration' }));
  expect(localStorage.getItem('entertainment:experimental:facebook')).toBe('true');
  expect(fbFetch).not.toHaveBeenCalled();

  view.unmount();
  openRoute('#facebook');
  render(<App />);
  await screen.findByRole('heading', { name: 'Fixture video' });
  expect(fbFetch).toHaveBeenCalledTimes(2);
  expect(screen.queryByTitle(/^Facebook embed/)).toBeNull();

  await user.click(screen.getByRole('link', { name: 'Open settings' }));
  await screen.findByRole('heading', { name: 'Experimental features' });
  await user.click(screen.getByRole('checkbox', { name: 'Enable experimental Facebook integration' }));
  expect(localStorage.getItem('entertainment:experimental:facebook')).toBe('false');
});

it('opens a vertical Reel and supports Next, Previous, keyboard, wheel and provider-scoped favorites and history', async () => {
  enable();
  openRoute('#facebook/reels');
  const user = userEvent.setup();
  const view = render(<App />);
  await user.click(await screen.findByRole('button', { name: 'Open embed for Fixture Reel A' }));
  const selected = screen.getByRole('region', { name: 'Selected Facebook item' });
  const currentFrame = () => within(selected).getByTitle(/^Facebook embed/);
  expect(currentFrame().parentElement?.classList.contains('facebook-frame-reel')).toBe(true);
  expect(currentFrame().getAttribute('src')).toContain('/plugins/video.php');
  await user.click(within(selected).getByRole('button', { name: 'Add Fixture Reel A to Facebook favorites' }));
  await user.click(within(selected).getByRole('button', { name: 'Next' }));
  expect(currentFrame().getAttribute('title')).toContain('Fixture Reel B');
  await user.click(within(selected).getByRole('button', { name: 'Previous' }));
  expect(currentFrame().getAttribute('title')).toContain('Fixture Reel A');
  fireEvent.keyDown(selected, { key: 'ArrowDown' });
  expect(currentFrame().getAttribute('title')).toContain('Fixture Reel B');
  fireEvent.wheel(within(selected).getByRole('button', { name: 'Previous' }), { deltaY: -80 });
  expect(currentFrame().getAttribute('title')).toContain('Fixture Reel A');
  expect(readFacebookLibrary().history.map(({ title }) => title)).toEqual(['Fixture Reel A', 'Fixture Reel B']);

  await user.click(link('Facebook favorites'));
  await screen.findByRole('heading', { name: 'Fixture Reel A' });
  expect(screen.queryByTitle(/^Facebook embed/)).toBeNull();
  view.unmount();
  openRoute('#facebook/history');
  render(<App />);
  screen.getByText('Links opened in Entertainment. Facebook playback is unverified.');
  screen.getByRole('heading', { name: 'Fixture Reel B' });
  expect(readFacebookLibrary().favorites.map(({ title }) => title)).toEqual(['Fixture Reel A']);
});

it('validates pasted links and opens a public post through Meta’s post plugin', async () => {
  enable();
  openRoute('#facebook/paste');
  const user = userEvent.setup();
  render(<App />);
  const field = screen.getByLabelText('Facebook permalink');
  await user.type(field, 'https://example.org/123');
  await user.click(screen.getByRole('button', { name: 'Open and add to catalog' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/direct HTTPS Facebook/);
  expect(screen.queryByTitle(/^Facebook embed/)).toBeNull();
  await user.clear(field);
  await user.type(field, 'https://www.facebook.com/publisher/posts/pfbid0123/');
  await user.click(screen.getByRole('button', { name: 'Open and add to catalog' }));
  const frame = await screen.findByTitle('Facebook embed for Facebook post');
  expect(new URL(frame.getAttribute('src')!).pathname).toBe('/plugins/post.php');
  expect(readFacebookLibrary().imported.map(({ id }) => id)).toEqual(['post:pfbid0123']);
  await user.click(link('Facebook posts'));
  await screen.findByRole('button', { name: 'Open embed for Facebook post' });
});

it('imports and exports validated catalogs, filters categories, and refreshes without loading embeds', async () => {
  enable();
  const user = userEvent.setup();
  const objects = new Map<string, Blob>();
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL(blob: Blob) {
      objects.set('blob:test-export', blob);
      return 'blob:test-export';
    }
    static revokeObjectURL() { /* No object URL was allocated by the browser. */ }
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  render(<App />);
  await screen.findByRole('heading', { name: 'Fixture video' });

  await user.click(screen.getByText('Facebook catalog', { selector: 'summary' }));
  await user.upload(screen.getByLabelText('Import Facebook catalog'), jsonFile(['not a permalink']));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Item 1/);
  expect(readFacebookLibrary().imported).toEqual([]);

  const imported = { url: 'https://www.facebook.com/reel/1436014935346938/', title: 'Imported Reel', category: 'Travel' };
  await user.upload(screen.getByLabelText('Import Facebook catalog'), jsonFile([
    video, imported, 'https://facebook.com/reel/1436014935346938/?ref=tracking',
  ]));
  await screen.findByRole('heading', { name: 'Imported Reel' });
  expect(readFacebookLibrary().imported.map(({ title }) => title)).toEqual(['Imported Reel']);
  await user.selectOptions(screen.getByLabelText('Category'), 'Travel');
  expect(screen.queryByRole('heading', { name: 'Fixture video' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Refresh' }));
  await screen.findByRole('heading', { name: 'Fixture video' });
  expect(fbFetch).toHaveBeenCalledTimes(4);
  await user.click(screen.getByRole('button', { name: 'Shuffle' }));
  await user.click(screen.getByRole('button', { name: 'Export Facebook catalog' }));
  expect(objects.get('blob:test-export')?.size).toBeGreaterThan(100);
  expect(screen.queryByTitle(/^Facebook embed/)).toBeNull();
});

it('keeps imports available after a catalog network failure', async () => {
  enable();
  const user = userEvent.setup();
  fbFetch.mockRejectedValueOnce(new TypeError('Network failed'));
  render(<App />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/imported links are still available/);
  await user.click(link('Paste Facebook URL'));
  await user.type(screen.getByLabelText('Facebook permalink'), 'https://www.facebook.com/watch/?v=123');
  await user.click(screen.getByRole('button', { name: 'Open and add to catalog' }));
  await screen.findByTitle('Facebook embed for Facebook video');
  expect(readFacebookLibrary().imported[0].id).toBe('video:123');
});

it('paginates a larger catalog without opening a player', async () => {
  enable();
  const user = userEvent.setup();
  openRoute('#facebook/videos');
  const initial = Array.from({ length: 13 }, (_, index) => ({
    url: `https://www.facebook.com/watch/?v=${index + 1}`, title: `Fixture ${index + 1}`,
  }));
  fbFetch.mockResolvedValueOnce(Response.json({ items: initial }));
  render(<App />);
  const load = await screen.findByRole('button', { name: 'Load more Facebook items' });
  expect(screen.getAllByRole('article')).toHaveLength(12);
  await user.click(load);
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(13));
  expect(screen.queryByTitle(/^Facebook embed/)).toBeNull();
});

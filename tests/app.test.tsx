import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app';
import { catalogIndexUrl, collections } from '../src/catalog';
import { readImportedFeed } from '../src/feed-data';
import { readLibrary, saveLibrary, savePersonalKey } from '../src/library-data';

Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
  close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
});

vi.mock('../src/player', () => ({
  VideoPlayer: ({
    videoId,
    onEnded,
    autoplay,
    onPlaying,
  }: {
    videoId: string;
    onEnded?: () => void;
    onPlaying?: () => void;
    autoplay?: boolean;
  }) => (
    <>
      <button onClick={onEnded} data-autoplay={autoplay}>Mock player {videoId}</button>
      <button onClick={onPlaying}>Start test playback</button>
    </>
  ),
}));

const feed = [
  { id: 'dQw4w9WgXcQ', title: 'First track', category: 'Music' },
  { id: '9bZkp7q19f0', title: 'Second track', category: 'Music' },
  { id: 'jNQXAC9IVRw', title: 'A short', category: 'All' },
];
function jsonFile(name: string, content: string) {
  const file = new File([content], name, { type: 'application/json' });
  return Object.assign(file, { text: async () => content });
}

const fetchFeed = vi.fn(async (input?: string) => {
  if (input === catalogIndexUrl) return Response.json({ collections: Object.keys(collections) });
  if (input === '/shorts.json' || input === '/feed.json') return Response.json({ videos: feed });
  if (input === '/catalogs/vietnamese-music.json') {
    return Response.json({ videos: feed.map((video, index) => ({
      ...video, channel: 'Test channel', language: index === 0 ? 'vi' : 'en',
      tags: ['test'], sourceUrl: `https://www.youtube.com/watch?v=${video.id}`,
      thumbnail: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
    })) });
  }
  return Response.json({ videos: [] });
});

beforeEach(() => {
  window.history.replaceState(null, '', '/entertainment/');
  vi.stubGlobal('fetch', fetchFeed);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0.9999);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('navigates the queue, handles auto-advance, and filters by category', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/entertainment/#feed');
  render(<App />);
  await screen.findByRole('heading', { name: 'First track' });
  expect(fetchFeed).toHaveBeenCalledWith(catalogIndexUrl, expect.anything());

  await user.click(screen.getByRole('button', { name: /Previous/ }));
  screen.getByRole('heading', { name: 'A short' });
  await user.click(screen.getByRole('button', { name: /Next/ }));
  screen.getByRole('heading', { name: 'First track' });

  await user.click(screen.getByRole('button', { name: /Mock player/ }));
  screen.getByRole('heading', { name: 'Second track' });
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: /Mock player/ }));
  screen.getByRole('heading', { name: 'Second track' });

  await user.selectOptions(screen.getByRole('combobox'), '"All"');
  screen.getByRole('heading', { name: 'A short' });
  await user.click(screen.getByRole('button', { name: /Refresh/ }));
  screen.getByText('1 / 1');
});

it('restores Shorts from the hash and supports keyboard navigation and the manual player', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/entertainment/#shorts');
  render(<App />);
  await screen.findByRole('heading', { name: 'First track' });
  expect(fetchFeed).toHaveBeenCalledWith('/shorts.json', expect.anything());
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  screen.getByRole('heading', { name: 'A short' });

  await user.click(screen.getByRole('link', { name: 'Paste Video URL' }));
  await screen.findByRole('heading', { name: 'Paste Video URL' });
  expect(window.location.hash).toBe('#manual');
  const input = screen.getByRole('textbox', { name: 'YouTube URL' });
  await user.type(input, 'https://example.org/');
  await user.click(screen.getByRole('button', { name: 'Play' }));
  expect(screen.getByRole('alert').textContent).toMatch(/valid YouTube video URL/);
  await user.clear(input);
  await user.type(
    input,
    'https://www.youtube.com/watch?v=cHzyHbwmtXU&list=RDcHzyHbwmtXU&start_radio=1',
  );
  await user.click(screen.getByRole('button', { name: 'Play' }));
  const player = screen.getByRole('button', { name: 'Mock player cHzyHbwmtXU' });
  expect(player.dataset.autoplay).toBe('true');
  await user.click(screen.getByRole('button', { name: 'Play' }));
  expect(screen.getByRole('button', { name: 'Mock player cHzyHbwmtXU' })).not.toBe(player);

  act(() => {
    window.history.replaceState(null, '', '/entertainment/#feed');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await screen.findByRole('heading', { name: 'Random Feed' });
});

it('rejects invalid JSON, restores an imported library after remount, and resets it', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/entertainment/#feed');
  const view = render(<App />);
  await screen.findByRole('heading', { name: 'First track' });

  await user.upload(
    screen.getByLabelText('Import feed JSON'),
    jsonFile('broken.json', '{'),
  );
  await screen.findByRole('alert');
  screen.getByRole('heading', { name: 'First track' });
  expect(readImportedFeed('feed')).toBeNull();

  const imported = [
    { id: 'a1Y73sPHKxw', title: 'Imported clip', category: 'Personal' },
  ];
  await user.upload(
    screen.getByLabelText('Import feed JSON'),
    jsonFile('custom.json', JSON.stringify(imported)),
  );
  await screen.findByRole('heading', { name: 'Imported clip' });
  expect(readImportedFeed('feed')).toEqual(imported);
  expect(screen.queryByRole('alert')).toBeNull();

  view.unmount();
  render(<App />);
  await screen.findByRole('heading', { name: 'Imported clip' });
  expect(fetchFeed).not.toHaveBeenCalled();
  await user.click(
    screen.getByRole('button', { name: 'Restore bundled catalog' }),
  );
  await waitFor(() => expect(readImportedFeed('feed')).toBeNull());
  await screen.findByRole('heading', { name: 'First track' });
});

it('opens Guest mode at Home, searches locally, and opens a dedicated Watch page', async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { name: 'More for you' });
  screen.getByText('Guest mode · Recommendations from this browser');
  await user.type(screen.getByRole('searchbox'), 'track');
  await user.click(screen.getByRole('button', { name: 'Search' }));
  await screen.findByRole('heading', { name: 'Results for “track”' });
  expect(await screen.findAllByRole('heading', { name: /track$/, level: 3 })).toHaveLength(2);
  expect(screen.queryByRole('heading', { name: 'A short' })).toBeNull();
  await user.click(screen.getByRole('link', { name: 'First track' }));
  await screen.findByRole('heading', { name: 'First track', level: 1 });
  expect(window.location.hash).toBe('#watch/dQw4w9WgXcQ');

  await user.click(screen.getByRole('button', { name: 'Start test playback' }));
  await user.click(screen.getByRole('button', { name: 'Add First track to favorites' }));
  await user.click(screen.getByRole('button', { name: 'Add First track to playlist' }));
  await user.type(screen.getByLabelText('New playlist'), 'Watch later');
  await user.click(screen.getByRole('button', { name: 'Create and add' }));

  await user.click(screen.getByRole('button', { name: 'Mock player dQw4w9WgXcQ' }));
  await screen.findByRole('heading', { name: 'Second track', level: 1 });
  await user.click(screen.getByRole('button', { name: /Previous/ }));
  await screen.findByRole('heading', { name: 'First track', level: 1 });
  await user.click(screen.getByRole('link', { name: 'History' }));
  await screen.findByRole('heading', { name: 'First track', level: 3 });
  await user.click(screen.getByRole('link', { name: 'Favorites' }));
  await screen.findByRole('heading', { name: 'First track', level: 3 });
  await user.click(screen.getByRole('link', { name: 'Playlists' }));
  await screen.findByRole('heading', { name: 'First track', level: 3 });
  expect(screen.getByRole('option', { name: 'Watch later' })).toBeTruthy();
});

it('refines discovery by category and shows local search suggestions that can be cleared', async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { name: 'More for you' });
  const input = screen.getByRole('searchbox');
  await user.type(input, 'track{enter}');
  await screen.findByRole('heading', { name: 'Results for “track”' });
  await user.click(within(screen.getByRole('navigation', { name: 'Video categories' })).getByRole('link', { name: 'Gaming' }));
  await screen.findByRole('heading', { name: 'No videos found' });
  await user.click(screen.getByRole('searchbox'));
  await user.clear(screen.getByRole('searchbox'));
  await user.click(screen.getByRole('button', { name: 'Clear search history' }));
  expect(screen.queryByRole('button', { name: 'track' })).toBeNull();
});

it('navigates the vertical Shorts queue with a scroll gesture', async () => {
  window.history.replaceState(null, '', '/entertainment/#shorts');
  const view = await act(async () => render(<App />));
  await screen.findByRole('heading', { name: 'First track' });
  fireEvent.wheel(view.container.querySelector('.shorts-stage')!, { deltaY: 90 });
  await screen.findByRole('heading', { name: 'Second track' });
});

it.each([
  [400, 'keyInvalid', /invalid or restricted/],
  [403, 'quotaExceeded', /API quota/],
])('falls back to matching Guest search results after a live HTTP %i', async (status, reason, message) => {
  const saved = readLibrary();
  saveLibrary({ ...saved, preferences: { ...saved.preferences, live: true } });
  savePersonalKey('test-key');
  window.history.replaceState(null, '', '/entertainment/#search?q=track');
  const api = vi.fn(async () => Response.json({ error: { errors: [{ reason }] } }, { status }));
  vi.stubGlobal('fetch', async (input: string) => input.startsWith('https://') ? api() : fetchFeed(input));
  render(<App />);
  expect(api).not.toHaveBeenCalled();
  await screen.findByText(message);
  expect(await screen.findAllByRole('heading', { name: /track$/, level: 3 })).toHaveLength(2);
  expect(api).toHaveBeenCalledOnce();
});

it('cancels a running API search when another submitted search replaces it', async () => {
  const saved = readLibrary();
  saveLibrary({ ...saved, preferences: { ...saved.preferences, live: true } });
  savePersonalKey('test-key');
  window.history.replaceState(null, '', '/entertainment/#search?q=first');
  const first = vi.fn();
  vi.stubGlobal('fetch', async (input: string, options: RequestInit) => {
    if (new URL(input).searchParams.get('q') === 'first') {
      first(options.signal);
      return new Promise<Response>((_, reject) =>
        options.signal?.addEventListener('abort', () => reject(options.signal?.reason)));
    }
    return Response.json({ items: [] });
  });
  const user = userEvent.setup();
  render(<App />);
  await waitFor(() => expect(first).toHaveBeenCalledOnce());
  const input = screen.getByRole('searchbox');
  await user.clear(input);
  await user.type(input, 'second{enter}');
  await screen.findByRole('heading', { name: 'No videos found' });
  expect(first.mock.calls[0][0].aborted).toBe(true);
});

it('persists interests, language and Not Interested feedback and can reset recommendations', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  await screen.findByRole('heading', { name: 'More for you' });
  await user.selectOptions(screen.getByLabelText('Language'), 'vi');
  await screen.findByRole('heading', { name: 'First track' });
  expect(screen.queryByRole('heading', { name: 'Second track' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Not interested in First track' }));
  await screen.findByRole('heading', { name: 'No videos in this category' });

  view.unmount();
  render(<App />);
  await screen.findByRole('heading', { name: 'No videos in this category' });
  expect((screen.getByLabelText('Language') as HTMLSelectElement).value).toBe('vi');
  await user.click(screen.getByRole('link', { name: 'Open settings' }));
  await screen.findByRole('heading', { name: 'Recommendations' });
  await user.click(screen.getByRole('checkbox', { name: 'Vietnamese music' }));
  expect((screen.getByRole('checkbox', { name: 'Vietnamese music' }) as HTMLInputElement).checked).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Reset recommendations' }));
  expect((screen.getByRole('checkbox', { name: 'Vietnamese music' }) as HTMLInputElement).checked).toBe(false);
  await user.click(screen.getByRole('link', { name: 'Home' }));
  await screen.findByRole('heading', { name: 'First track' });
  expect((screen.getByLabelText('Language') as HTMLSelectElement).value).toBe('all');
});

it('imports a custom catalog in Settings and uses it in Guest discovery', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/entertainment/#settings');
  render(<App />);
  await user.upload(screen.getByLabelText('Import video catalog'),
    jsonFile('custom.json', JSON.stringify([{ id: 'p90V7QNJuX8', title: 'Conan custom catalog', category: 'Entertainment' }])));
  await screen.findByText('Imported 1 video into Guest discovery and Random Feed.');
  expect(readImportedFeed('feed')?.[0].id).toBe('p90V7QNJuX8');
  await user.click(screen.getByRole('link', { name: 'Home' }));
  await screen.findByRole('heading', { name: 'Conan custom catalog' });
  await user.click(screen.getByRole('link', { name: 'Open settings' }));
  await user.click(screen.getByRole('button', { name: 'Restore bundled catalog' }));
  expect(readImportedFeed('feed')).toBeNull();
});

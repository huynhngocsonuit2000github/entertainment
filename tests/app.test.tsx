import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app';
import { readImportedFeed } from '../src/feed-data';

vi.mock('../src/player', () => ({
  VideoPlayer: ({
    videoId,
    onEnded,
    autoplay,
  }: {
    videoId: string;
    onEnded?: () => void;
    autoplay?: boolean;
  }) => (
    <button onClick={onEnded} data-autoplay={autoplay}>
      Mock player {videoId}
    </button>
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

const fetchFeed = vi.fn(
  async () => new Response(JSON.stringify({ videos: feed })),
);

beforeEach(() => {
  window.history.replaceState(null, '', '/entertainment/');
  vi.stubGlobal('fetch', fetchFeed);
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
  render(<App />);
  await screen.findByRole('heading', { name: 'First track' });
  expect(fetchFeed).toHaveBeenCalledWith('/feed.json', expect.anything());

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

  await user.click(screen.getByRole('button', { name: 'YouTube Player' }));
  await screen.findByRole('heading', { name: 'Nghe nhạc của bạn.' });
  expect(window.location.hash).toBe('#manual');
  const input = screen.getByRole('textbox', { name: 'YouTube URL' });
  await user.type(input, 'https://example.org/');
  await user.click(screen.getByRole('button', { name: /Phát/ }));
  expect(screen.getByRole('alert').textContent).toMatch(/không hợp lệ/);
  await user.clear(input);
  await user.type(
    input,
    'https://www.youtube.com/watch?v=cHzyHbwmtXU&list=RDcHzyHbwmtXU&start_radio=1',
  );
  await user.click(screen.getByRole('button', { name: /Phát/ }));
  expect(
    screen.getByRole('button', { name: 'Mock player cHzyHbwmtXU' }).dataset.autoplay,
  ).toBe('true');

  act(() => {
    window.history.replaceState(null, '', '/entertainment/#feed');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await screen.findByRole('heading', { name: 'YouTube Guest Feed' });
});

it('rejects invalid JSON, restores an imported library after remount, and resets it', async () => {
  const user = userEvent.setup();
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
  expect(fetchFeed).toHaveBeenCalledTimes(1);
  await user.click(
    screen.getByRole('button', { name: 'Khôi phục feed mặc định' }),
  );
  await waitFor(() => expect(readImportedFeed('feed')).toBeNull());
  await screen.findByRole('heading', { name: 'First track' });
});

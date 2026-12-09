// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from '../src/browse-ui';
import { readRoute } from '../src/routes';
import { TikTok } from '../src/tiktok';
import {
  parseTikTokCatalog, parseTikTokUrl, tiktokCatalogUrl, tiktokOrigin, tiktokStorageKey,
} from '../src/tiktok-data';
import { TikTokPlayer, tiktokPlayerTimeout } from '../src/tiktok-player';

// Synthetic identities and metadata are test fixtures only. They never enter the built catalog.
const fixture = (number: number, title: string, category = 'Food') => ({
  id: String(100000000000000n + BigInt(number)), title, category,
});
const catalog = [fixture(1, 'First clip'), fixture(2, 'Second clip', 'Travel'), fixture(3, 'Third clip')];
const mockFetch = vi.fn();

function frame() {
  return screen.getByTitle(/^TikTok player:/) as HTMLIFrameElement;
}

function playerMessage(type: string, value?: unknown, overrides: MessageEventInit = {}) {
  fireEvent(window, new MessageEvent('message', {
    origin: tiktokOrigin,
    source: frame().contentWindow,
    data: { 'x-tiktok-player': true, type, value },
    ...overrides,
  }));
}

beforeEach(() => {
  localStorage.clear();
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({ videos: catalog }) });
  vi.stubGlobal('fetch', mockFetch);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('TikTok experiment and catalog', () => {
  it('hides navigation and guards direct routes unless the feature flag is explicitly enabled', () => {
    vi.stubEnv('VITE_EXPERIMENTAL_TIKTOK', 'false');
    expect(readRoute('#tiktok-feed').page).toBe('home');
    const { rerender } = render(<Sidebar route={readRoute('#tiktok-feed')} onNavigate={() => {}} />);
    expect(screen.queryByRole('link', { name: 'TikTok Feed' })).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
    vi.stubEnv('VITE_EXPERIMENTAL_TIKTOK', 'true');
    rerender(<Sidebar route={readRoute('#tiktok-feed')} onNavigate={() => {}} />);
    expect(screen.getByRole('link', { name: 'TikTok Feed' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Shorts' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Paste Video URL' })).toBeTruthy();
  });

  it('normalizes TikTok links and rejects mismatches, short links, profiles and impersonator hosts', () => {
    const id = catalog[0].id;
    const url = `${tiktokOrigin}/@fixture/video/${id}`;
    expect(parseTikTokUrl(url + '?share=1')).toEqual({ id, url });
    expect(parseTikTokUrl('https://vm.tiktok.com/example/')).toBeUndefined();
    expect(parseTikTokUrl('https://www.tiktok.com/@fixture')).toBeUndefined();
    expect(parseTikTokUrl(url.replace('tiktok.com', 'tiktok.com.example.org'))).toBeUndefined();
    expect(parseTikTokCatalog([url, catalog[0]])).toHaveLength(1);
    expect(() => parseTikTokCatalog([{ ...catalog[1], url }])).toThrow(/must match/);
    expect(parseTikTokCatalog({ videos: [] })).toEqual([]);
  });

  it('loads automatically and shows an actionable state when the catalog has zero entries', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ videos: [] }) });
    render(<TikTok page="tiktok-feed" />);
    expect(await screen.findByText('No videos are available in the current TikTok catalog.')).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledWith(tiktokCatalogUrl, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(screen.queryByTitle(/^TikTok player:/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Paste TikTok URL' })).toBeTruthy();
  });
});

describe('TikTok catalog loading', () => {
  it('recovers from a failed default request on refresh', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    render(<TikTok page="tiktok-feed" />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be loaded/);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh feed' }));
    expect(await screen.findByTitle(/^TikTok player:/)).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('automatically loads more discovery results without duplicates', async () => {
    const videos = Array.from({ length: 26 }, (_, index) => fixture(index, `Page clip ${index}`));
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ videos }) });
    let notify: (() => void) | undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        notify = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    });
    render(<TikTok page="tiktok-discovery" />);
    await screen.findByRole('button', { name: 'Load more videos' });
    expect(screen.getAllByRole('button', { name: /^Page clip/ })).toHaveLength(24);
    act(() => notify?.());
    expect(screen.getAllByRole('button', { name: /^Page clip/ })).toHaveLength(26);
    expect(screen.queryByRole('button', { name: 'Load more videos' })).toBeNull();
  });
});

describe('TikTok player with mocked messages', () => {
  it('validates origin, source and payload and sends commands to the official origin', () => {
    const onPlaying = vi.fn();
    const onEnded = vi.fn();
    render(<TikTokPlayer video={catalog[0]} onPlaying={onPlaying} onEnded={onEnded} />);
    expect(frame().src).toContain(`${tiktokOrigin}/player/v1/${catalog[0].id}?`);
    playerMessage('onStateChange', 1, { origin: 'https://example.org' });
    playerMessage('onStateChange', 1, { source: window });
    playerMessage('onStateChange', '1');
    playerMessage('onStateChange', 1, { data: { type: 'onStateChange', value: 1 } });
    expect(onPlaying).not.toHaveBeenCalled();

    const send = vi.spyOn(frame().contentWindow!, 'postMessage');
    playerMessage('onPlayerReady');
    fireEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(send).toHaveBeenLastCalledWith({ type: 'play', 'x-tiktok-player': true }, tiktokOrigin);
    fireEvent.click(screen.getByRole('button', { name: 'Unmute video' }));
    expect(send).toHaveBeenLastCalledWith({ type: 'unMute', 'x-tiktok-player': true }, tiktokOrigin);
    playerMessage('onMute', false);
    fireEvent.click(screen.getByRole('button', { name: 'Mute video' }));
    expect(send).toHaveBeenLastCalledWith({ type: 'mute', 'x-tiktok-player': true }, tiktokOrigin);
    playerMessage('onStateChange', 1);
    playerMessage('onStateChange', 1);
    expect(onPlaying).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pause video' }));
    expect(send).toHaveBeenLastCalledWith({ type: 'pause', 'x-tiktok-player': true }, tiktokOrigin);
    playerMessage('onStateChange', 0);
    playerMessage('onStateChange', 0);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it('times out, retries with a fresh iframe and handles unavailable content', () => {
    vi.useFakeTimers();
    render(<TikTokPlayer video={catalog[0]} onPlaying={() => {}} />);
    const initialFrame = frame();
    act(() => vi.advanceTimersByTime(tiktokPlayerTimeout));
    expect(screen.getByRole('alert').textContent).toMatch(/timed out/);
    fireEvent.click(screen.getByRole('button', { name: 'Retry player' }));
    expect(frame()).not.toBe(initialFrame);
    expect(screen.getByRole('status').textContent).toMatch(/Loading/);
    playerMessage('onPlayerError', { errorCode: 1001 });
    expect(screen.getByRole('alert').textContent).toMatch(/unavailable/);
  });
});

describe('TikTok local feed', () => {
  it('wraps the catalog with buttons, arrows, wheel and swipes', async () => {
    const { container } = render(<TikTok page="tiktok-feed" />);
    await screen.findByTitle(/^TikTok player:/);
    const initial = frame().src;
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const next = frame().src;
    expect(next).not.toBe(initial);
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(frame().src).toBe(initial);
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    const previous = frame().src;
    expect(previous).not.toBe(initial);
    expect(previous).not.toBe(next);
    const stage = container.querySelector('.tiktok-stage')!;
    fireEvent.wheel(stage, { deltaY: 80 });
    expect(frame().src).toBe(initial);
    fireEvent.wheel(stage, { deltaY: 80 });
    expect(frame().src).toBe(initial);
    fireEvent.touchStart(stage, { touches: [{ clientX: 100, clientY: 180 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 100, clientY: 80 }] });
    expect(frame().src).toBe(next);
  });

  it('records playback and favorites and advances on completion only when enabled', async () => {
    const { unmount } = render(<TikTok page="tiktok-feed" />);
    await screen.findByTitle(/^TikTok player:/);
    const startingTitle = frame().title.replace('TikTok player: ', '');
    const original = frame().src;
    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));
    playerMessage('onStateChange', 1);
    playerMessage('onStateChange', 0);
    expect(frame().src).not.toBe(original);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Autoplay next' }));
    const next = frame().src;
    playerMessage('onStateChange', 1);
    playerMessage('onStateChange', 0);
    expect(frame().src).toBe(next);
    unmount();
    render(<TikTok page="tiktok-favorites" />);
    expect(screen.getAllByRole('button', { name: startingTitle })).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(tiktokStorageKey)!).history).toHaveLength(2);
  });

  it('hides videos, persists interests, reranks and restores recommendations', async () => {
    render(<TikTok page="tiktok-discovery" />);
    const clip = await screen.findByRole('button', { name: catalog[0].title });
    fireEvent.click(clip.closest('li')!.querySelectorAll('button')[2]);
    expect(screen.queryByRole('button', { name: catalog[0].title })).toBeNull();
    fireEvent.click(screen.getByText('Recommendations', { selector: 'summary' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Travel' }));
    expect(JSON.parse(localStorage.getItem(tiktokStorageKey)!).profile.interests).toEqual(['Travel']);
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
    expect(screen.queryByRole('button', { name: catalog[0].title })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh feed' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'Reset recommendations' }));
    expect(screen.getByRole('button', { name: catalog[0].title })).toBeTruthy();
  });

  it('rejects invalid manual links, adds an individual URL, imports, exports, removes and restores', async () => {
    const { rerender } = render(<TikTok page="tiktok-manual" />);
    const input = screen.getByRole('textbox', { name: 'TikTok video URL' });
    fireEvent.change(input, { target: { value: 'https://example.org/video/42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open video' }));
    expect(screen.getByRole('alert').textContent).toMatch(/full TikTok video URL/);
    const manual = fixture(8, 'Manual');
    fireEvent.change(input, { target: { value: `${tiktokOrigin}/@fixture/video/${manual.id}` } });
    fireEvent.click(screen.getByRole('button', { name: 'Open video' }));
    expect(frame().src).toContain(manual.id);
    fireEvent.click(screen.getByRole('button', { name: 'Add to TikTok catalog' }));
    rerender(<TikTok page="tiktok-discovery" />);
    expect(screen.getByRole('button', { name: 'TikTok video' })).toBeTruthy();
    fireEvent.click(screen.getByText('Manage TikTok catalog', { selector: 'summary' }));
    const imported = fixture(9, 'Imported');
    fireEvent.change(screen.getByLabelText('Import TikTok catalog JSON'), {
      target: { files: [{ text: async () => JSON.stringify({ videos: [imported] }) }] },
    });
    expect(await screen.findByRole('button', { name: imported.title })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Import TikTok catalog JSON'), {
      target: { files: [{ text: async () => JSON.stringify({ videos: ['not a video'] }) }] },
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/needs a TikTok video ID/);
    expect(screen.getByRole('button', { name: imported.title })).toBeTruthy();
    const createUrl = vi.fn(() => 'blob:fixture');
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Export catalog' }));
    act(() => vi.advanceTimersByTime(1000));
    vi.useRealTimers();
    expect(createUrl).toHaveBeenCalledWith(expect.any(Blob));
    expect((download.mock.instances[0] as HTMLAnchorElement).download).toBe('tiktok.json');
    fireEvent.click(screen.getByRole('button', { name: /^Remove Imported / }));
    expect(screen.queryByRole('button', { name: imported.title })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Restore default catalog' }));
    expect(await screen.findByRole('button', { name: catalog[0].title })).toBeTruthy();
  });
});

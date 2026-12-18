import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VideoPlayer } from '../src/player';

const videoId = 'dQw4w9WgXcQ';
const youtubeWindow = window as Window & { YT?: unknown };

afterEach(() => {
  cleanup();
  delete youtubeWindow.YT;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function mockPlayer() {
  const instance = {
    destroy: vi.fn(),
    getCurrentTime: vi.fn(() => 0),
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    setVolume: vi.fn(),
  };
  const constructor = vi.fn(function () {
    return instance;
  });
  youtubeWindow.YT = { Player: constructor };
  type MockEvent = { data?: number; target: typeof instance };
  function events(attempt: number) {
    const [, options] = constructor.mock.calls[attempt] as unknown as [
      HTMLIFrameElement,
      { events: Record<string, (event: MockEvent) => void> },
    ];
    return options.events;
  }
  return { constructor, instance, events };
}

it('initializes the embed, handles ready and ended, and destroys on unmount', async () => {
  const { constructor, instance } = mockPlayer();
  const onEnded = vi.fn();
  const { unmount, rerender } = render(
    <VideoPlayer videoId={videoId} autoplay onEnded={onEnded} />,
  );

  expect(
    (screen.getByRole('button', { name: /Play/ }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  await waitFor(() => expect(constructor).toHaveBeenCalledOnce());
  const [element, options] = constructor.mock.calls[0] as unknown as [
    HTMLElement,
    {
      events: Record<
        string,
        (event: { data?: number; target: typeof instance }) => void
      >;
    },
  ];
  expect(element.parentElement?.className).toBe('api-host');
  const iframe = element as HTMLIFrameElement;
  const embed = new URL(iframe.src);
  expect(embed.origin).toBe('https://www.youtube-nocookie.com');
  expect(embed.pathname).toBe(`/embed/${videoId}`);
  expect(Object.fromEntries(embed.searchParams)).toMatchObject({
    autoplay: '1',
    enablejsapi: '1',
    playsinline: '1',
    origin: window.location.origin,
  });
  expect(iframe.referrerPolicy).toBe('strict-origin-when-cross-origin');

  act(() => options.events.onReady({ target: instance }));
  expect(screen.getByRole('status').textContent).toMatch(/Ready/);
  fireEvent.click(screen.getByRole('button', { name: /Play/ }));
  fireEvent.click(screen.getByRole('button', { name: /Pause/ }));
  fireEvent.change(screen.getByRole('slider', { name: /Volume/ }), {
    target: { value: '25' },
  });
  expect(instance.playVideo).toHaveBeenCalledOnce();
  expect(instance.pauseVideo).toHaveBeenCalledOnce();
  expect(instance.setVolume).toHaveBeenNthCalledWith(1, 100);
  expect(instance.setVolume).toHaveBeenNthCalledWith(2, 25);

  const revisedOnEnded = vi.fn();
  rerender(<VideoPlayer videoId={videoId} autoplay onEnded={revisedOnEnded} />);
  act(() => options.events.onStateChange({ target: instance, data: 0 }));
  expect(onEnded).not.toHaveBeenCalled();
  expect(revisedOnEnded).toHaveBeenCalledOnce();
  expect(constructor).toHaveBeenCalledOnce();

  act(() => {
    options.events.onStateChange({ target: instance, data: 1 });
    options.events.onError({ target: instance, data: 101 });
  });
  expect(screen.getByRole('alert').textContent).toMatch(
    /disabled embedded playback/,
  );
  expect(screen.getByTitle('YouTube video player')).toBe(iframe);

  unmount();
  expect(instance.destroy).toHaveBeenCalledOnce();
  act(() => options.events.onStateChange({ target: instance, data: 0 }));
  expect(revisedOnEnded).toHaveBeenCalledOnce();
});

it('loads the native iframe independently and retries when the API is blocked', async () => {
  const selector = 'script[src="https://www.youtube.com/iframe_api"]';
  render(<VideoPlayer videoId={videoId} />);
  const embed = screen.getByTitle('YouTube video player');
  expect(screen.getByRole('link', { name: 'Watch on YouTube' }).getAttribute('href'))
    .toBe(`https://www.youtube.com/watch?v=${videoId}`);
  const failedScript = document.head.querySelector(selector)!;
  expect(failedScript).toBeTruthy();
  fireEvent.error(failedScript);
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /Could not load the YouTube controls/,
  );
  expect(document.head.querySelector(selector)).toBeNull();
  expect(screen.getByTitle('YouTube video player')).toBe(embed);

  fireEvent.click(screen.getByRole('button', { name: 'Retry player' }));
  const retry = document.head.querySelector(selector)!;
  expect(retry).toBeTruthy();
  expect(retry).not.toBe(failedScript);
  expect(screen.getByTitle('YouTube video player')).not.toBe(embed);
  expect(new URL((screen.getByTitle('YouTube video player') as HTMLIFrameElement).src).origin)
    .toBe('https://www.youtube.com');
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.error(retry);
  await screen.findByRole('alert');
});

it('tries the standard embed once when the first iframe fails to initialize', async () => {
  vi.useFakeTimers();
  const { constructor, instance } = mockPlayer();
  const onPlaying = vi.fn();
  const { rerender } = render(<VideoPlayer videoId={videoId} autoplay onPlaying={onPlaying} />);
  const first = screen.getByTitle('YouTube video player');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10_000);
  });
  expect(constructor).toHaveBeenCalledTimes(2);
  expect(instance.destroy).toHaveBeenCalledOnce();
  expect(first.isConnected).toBe(false);
  const [iframe, { events }] = constructor.mock.calls[1] as unknown as [
    HTMLIFrameElement,
    { events: Record<string, (event: { data?: number; target: typeof instance }) => void> },
  ];
  const embed = new URL(iframe.src);
  expect(embed.origin).toBe('https://www.youtube.com');
  expect(embed.pathname).toBe(`/embed/${videoId}`);
  expect(embed.searchParams.get('autoplay')).toBe('1');
  act(() => {
    events.onReady({ target: instance });
    events.onStateChange({ target: instance, data: 1 });
  });
  expect(screen.getByRole('status').textContent).toBe('Playing');
  expect(onPlaying).toHaveBeenCalledOnce();

  rerender(<VideoPlayer videoId="VQS_HCe14TU" autoplay />);
  await act(async () => {});
  expect((screen.getByTitle('YouTube video player') as HTMLIFrameElement).src)
    .toContain('https://www.youtube-nocookie.com/embed/VQS_HCe14TU');
});

it('offers the direct video when neither embed initializes', async () => {
  vi.useFakeTimers();
  const { constructor } = mockPlayer();
  render(<VideoPlayer videoId={videoId} />);
  for (let attempt = 0; attempt < 2; attempt++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
  }
  expect(constructor).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('status').textContent).toBe('Playback unavailable');
  expect(screen.queryByRole('region', { name: 'Video player' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Watch on YouTube' }).getAttribute('href'))
    .toBe(`https://www.youtube.com/watch?v=${videoId}`);
  screen.getByRole('button', { name: 'Retry player' });
});

it('resumes interrupted playback near the last position and limits automatic retries', async () => {
  vi.useFakeTimers();
  const { constructor, instance, events } = mockPlayer();
  const onPlaying = vi.fn();
  const onEnded = vi.fn();
  render(<VideoPlayer videoId={videoId} preferredVolume={35} onPlaying={onPlaying} onEnded={onEnded} />);
  await act(async () => {});
  act(() => {
    events(0).onReady({ target: instance });
    events(0).onStateChange({ target: instance, data: 1 });
  });
  instance.getCurrentTime.mockReturnValue(47.8);
  await act(() => vi.advanceTimersByTimeAsync(2_000));

  // The failed player can reset its reported time and emit state events after an error.
  instance.getCurrentTime.mockReturnValue(0);
  await act(async () => {
    events(0).onError({ target: instance, data: 5 });
    events(0).onStateChange({ target: instance, data: 0 });
  });
  expect(onEnded).not.toHaveBeenCalled();
  expect(constructor).toHaveBeenCalledTimes(2);
  const currentEmbed = () => new URL((screen.getByTitle('YouTube video player') as HTMLIFrameElement).src);
  expect(currentEmbed().origin).toBe('https://www.youtube-nocookie.com');
  expect(currentEmbed().searchParams.get('start')).toBe('47');
  expect(currentEmbed().searchParams.get('autoplay')).toBe('1');
  expect(screen.getByRole('status').textContent).toMatch(/Reconnecting/);

  instance.getCurrentTime.mockReturnValue(52.6);
  await act(async () => {
    events(1).onReady({ target: instance });
    events(1).onStateChange({ target: instance, data: 1 });
    events(1).onError({ target: instance, data: 5 });
  });
  expect(constructor).toHaveBeenCalledTimes(3);
  expect(instance.setVolume).toHaveBeenLastCalledWith(35);
  expect(onPlaying).toHaveBeenCalledOnce();
  expect(currentEmbed().origin).toBe('https://www.youtube.com');
  expect(currentEmbed().searchParams.get('start')).toBe('52');

  instance.getCurrentTime.mockReturnValue(0);
  await act(async () => {
    events(2).onError({ target: instance, data: 5 });
    events(2).onStateChange({ target: instance, data: -1 });
    events(2).onStateChange({ target: instance, data: 0 });
    await vi.advanceTimersByTimeAsync(20_000);
  });
  expect(constructor).toHaveBeenCalledTimes(3);
  expect(onEnded).not.toHaveBeenCalled();
  expect(screen.getByRole('status').textContent).toBe('Playback unavailable');
  expect(screen.getByRole('link', { name: 'Watch on YouTube' }).getAttribute('href'))
    .toBe(`https://www.youtube.com/watch?v=${videoId}&t=52s`);

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Retry player' })));
  expect(constructor).toHaveBeenCalledTimes(4);
  expect(currentEmbed().searchParams.get('start')).toBe('52');
});

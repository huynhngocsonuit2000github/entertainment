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
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    setVolume: vi.fn(),
  };
  const constructor = vi.fn(function () {
    return instance;
  });
  youtubeWindow.YT = { Player: constructor };
  return { constructor, instance };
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
  expect(embed.origin).toBe('https://www.youtube.com');
  expect(embed.pathname).toBe(`/embed/${videoId}`);
  expect(Object.fromEntries(embed.searchParams)).toMatchObject({
    autoplay: '1',
    enablejsapi: '1',
    playsinline: '1',
    origin: window.location.origin,
  });
  expect(iframe.referrerPolicy).toBe('strict-origin-when-cross-origin');

  act(() => options.events.onReady({ target: instance }));
  expect(screen.getByRole('status').textContent).toMatch(/Sẵn sàng/);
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

  act(() => options.events.onError({ target: instance, data: 101 }));
  expect(screen.getByRole('alert').textContent).toMatch(
    /YouTube error 101.*không cho phép nhúng/,
  );

  unmount();
  expect(instance.destroy).toHaveBeenCalledOnce();
  act(() => options.events.onStateChange({ target: instance, data: 0 }));
  expect(revisedOnEnded).toHaveBeenCalledOnce();
});

it('loads the native iframe independently and retries when the API is blocked', async () => {
  const selector = 'script[src="https://www.youtube.com/iframe_api"]';
  render(<VideoPlayer videoId={videoId} />);
  const embed = screen.getByTitle('Trình phát YouTube');
  expect(screen.getByRole('link', { name: 'Xem trên YouTube' }).getAttribute('href'))
    .toBe(`https://www.youtube.com/watch?v=${videoId}`);
  const failedScript = document.head.querySelector(selector)!;
  expect(failedScript).toBeTruthy();
  fireEvent.error(failedScript);
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /Không tải được YouTube IFrame API/,
  );
  expect(document.head.querySelector(selector)).toBeNull();
  expect(screen.getByTitle('Trình phát YouTube')).toBe(embed);

  fireEvent.click(screen.getByRole('button', { name: 'Tải lại trình phát' }));
  const retry = document.head.querySelector(selector)!;
  expect(retry).toBeTruthy();
  expect(retry).not.toBe(failedScript);
  expect(screen.getByTitle('Trình phát YouTube')).not.toBe(embed);
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.error(retry);
  await screen.findByRole('alert');
});

it('exits the loading status when the iframe fails to respond', async () => {
  vi.useFakeTimers();
  const { constructor } = mockPlayer();
  render(<VideoPlayer videoId={videoId} />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(25_000);
  });
  expect(constructor).toHaveBeenCalledOnce();
  expect(screen.getByRole('status').textContent).toBe('Trình phát không phản hồi');
  screen.getByRole('button', { name: 'Tải lại trình phát' });
});

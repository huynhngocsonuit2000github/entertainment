import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { makeFacebookItem } from '../src/facebook/data';
import { FacebookPlayer, facebookPlayerTimeout } from '../src/facebook/player';

const item = { ...makeFacebookItem('https://facebook.com/reel/123'), title: 'Fixture Reel' };
const embed = () => screen.getByTitle('Facebook embed for Fixture Reel');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('keeps the Meta controls in an iframe and describes a frame load without asserting playback', () => {
  render(<FacebookPlayer item={item} />);
  expect(screen.getByRole('status').textContent).toBe('Loading Facebook embed…');
  expect(embed().hasAttribute('allowfullscreen')).toBe(true);
  expect(embed().getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
  fireEvent.load(embed());
  expect(screen.getByText(/native Play button/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open on Facebook' }).getAttribute('href')).toBe(item.url);
});

it('handles an iframe initialization timeout and retries with a new frame', () => {
  vi.useFakeTimers();
  render(<FacebookPlayer item={item} />);
  const first = embed();
  act(() => vi.advanceTimersByTime(facebookPlayerTimeout));
  expect(screen.getByRole('alert').textContent).toMatch(/took too long/);
  expect(screen.queryByTitle('Facebook embed for Fixture Reel')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry embed' }));
  expect(embed()).not.toBe(first);
  expect(screen.getByRole('status').textContent).toBe('Loading Facebook embed…');
});

it('handles a mock frame error with the original permalink still available', () => {
  render(<FacebookPlayer item={item} />);
  fireEvent.error(embed());
  expect(screen.getByRole('alert').textContent).toMatch(/could not load/);
  expect(screen.getByRole('link', { name: 'Open on Facebook' })).toBeTruthy();
});

it('shows the offline state without mounting a Facebook iframe', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  render(<FacebookPlayer item={item} />);
  expect(screen.getByRole('alert').textContent).toMatch(/offline/);
  expect(screen.queryByTitle('Facebook embed for Fixture Reel')).toBeNull();
});

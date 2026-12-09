import { afterEach, expect, it } from 'vitest';
import type { Video } from '../src/feed-data';
import {
  rankRecommendations, readRecommendations, recordDisplayed, recordWatch, resetRecommendations, saveRecommendations,
} from '../src/recommendation-data';

const track: Video = { id: 'aaaaaaaaaaa', title: 'Acoustic', category: 'Music', collection: 'vietnamese-music', language: 'vi', tags: ['Acoustic'] };
const newTrack: Video = { ...track, id: 'bbbbbbbbbbb', title: 'New acoustic' };
const game: Video = { id: 'ccccccccccc', title: 'A game', category: 'Gaming', collection: 'gaming-anime', language: 'vi' };
const tech: Video = { id: 'ddddddddddd', title: 'Software', category: 'Technology', collection: 'technology', language: 'vi' };
const travel: Video = { id: 'eeeeeeeeeee', title: 'Travel', category: 'Travel', collection: 'travel', language: 'vi' };

afterEach(() => localStorage.clear());

it('is deterministic and learns from watch history, favorite topics and explicit interests', () => {
  let state = readRecommendations();
  state = recordWatch(recordWatch(state, track), track);
  const pool = [game, track, tech, travel, newTrack];
  const ranked = rankRecommendations(pool, [track], [track], state);
  expect(ranked[0].id).toBe(newTrack.id);
  expect(ranked).toEqual(rankRecommendations(pool, [track], [track], state));
  expect(rankRecommendations(pool, [], [], { ...state, interests: ['technology'] })[0].id).toBe(tech.id);
});

it('explores another topic even with a strong interest in music', () => {
  const music = Array.from({ length: 7 }, (_, i) => ({ ...track, id: `musicaaaaa${i}` }));
  const state = { ...readRecommendations(), interests: ['vietnamese-music'] as const };
  const ranked = rankRecommendations([...music, game], [], [], { ...state, interests: [...state.interests] });
  expect(ranked.slice(0, 4)).toContain(game);
  expect(ranked.map(({ id }) => id).sort()).toEqual([...music, game].map(({ id }) => id).sort());
});

it('puts fresh results first, never recommends hidden videos and uses a repeatable shuffle seed', () => {
  const state = { ...recordDisplayed(readRecommendations(), [track, game]), hidden: [tech.id] };
  const pool = [track, game, tech, travel, newTrack];
  const ranked = rankRecommendations(pool, [track], [track], state, 9, true);
  expect(ranked.slice(0, 2).map(({ id }) => id).sort()).toEqual([newTrack.id, travel.id]);
  expect(ranked.some(({ id }) => id === tech.id)).toBe(false);
  expect(ranked).toEqual(rankRecommendations(pool, [track], [track], state, 9, true));
});

it('restores recommendations from LocalStorage and resets influence from pre-reset library entries', () => {
  const reset = resetRecommendations([track], [game]);
  const state = recordWatch(reset, travel);
  const saved = { ...state, language: 'vi' as const, displayed: [game.id], hidden: [tech.id] };
  expect(saveRecommendations(saved)).toBe(true);
  expect(readRecommendations()).toEqual(saved);
  const pool = [track, game, tech, travel, newTrack];
  expect(rankRecommendations(pool, [track], [game], reset))
    .toEqual(rankRecommendations(pool, [], [], reset));
  expect(recordWatch(reset, track).historyBaseline).toEqual([]);
  expect(recordWatch(reset, track).watchFrequency).toEqual({ Music: 1 });
});

it('handles invalid browser storage and malformed preferences', () => {
  localStorage.setItem('entertainment:recommendations:v1', JSON.stringify({
    language: 'constructor', interests: ['technology', 'technology', 'unknown'],
    hidden: ['not valid'], watchFrequency: { Music: -1, Travel: 2 },
  }));
  expect(readRecommendations()).toMatchObject({ language: 'all', interests: ['technology'], hidden: [], watchFrequency: { Travel: 2 } });
});

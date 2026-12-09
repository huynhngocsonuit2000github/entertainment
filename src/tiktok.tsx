import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { moveIndex } from './feed-data';
import { downloadJson } from './library-data';
import { rankRecommendations, recordDisplayed, resetRecommendations } from './recommendation-data';
import type { TikTokPage } from './routes';
import {
  parseTikTokCatalog, parseTikTokUrl, readTikTokState, rememberTikTok, saveTikTokState, tiktokCatalogUrl, tiktokTopics,
} from './tiktok-data';
import type { TikTokState, TikTokVideo } from './tiktok-data';
import { TikTokPlayer } from './tiktok-player';
import './tiktok.css';

const headings: Record<TikTokPage, string> = {
  'tiktok-discovery': 'TikTok Discovery',
  'tiktok-feed': 'TikTok Feed',
  'tiktok-favorites': 'TikTok Favorites',
  'tiktok-manual': 'Paste TikTok URL',
};
const pageSize = 24;
const emptyCatalog: TikTokVideo[] = [];

export function TikTok({ page }: { page: TikTokPage }) {
  const [state, setState] = useState(readTikTokState);
  const stateRef = useRef(state);
  const [storageError, setStorageError] = useState(false);
  const [bundled, setBundled] = useState<TikTokVideo[]>();
  const [catalogError, setCatalogError] = useState('');
  const [load, setLoad] = useState(0);
  const [ranking, setRanking] = useState({ state, seed: 0, shuffle: false });
  const [selectedId, setSelectedId] = useState<string>();
  const [requestedVideo, setRequestedVideo] = useState<TikTokVideo>();
  const [manual, setManual] = useState<TikTokVideo>();
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(pageSize);
  const [category, setCategory] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const lastWheelNavigation = useRef(0);
  const touch = useRef<{ x: number; y: number } | undefined>(undefined);
  const importRequest = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(tiktokCatalogUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Catalog request failed.');
        return response.json();
      })
      .then((data: unknown) => {
        if (!controller.signal.aborted) {
          setBundled(parseTikTokCatalog(data));
          setCatalogError('');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogError('The bundled TikTok catalog could not be loaded.');
      });
    return () => {
      controller.abort();
      importRequest.current += 1;
    };
  }, [load]);

  const update = useCallback((change: (value: TikTokState) => TikTokState) => {
    const next = change(stateRef.current);
    stateRef.current = next;
    setStorageError(!saveTikTokState(next));
    setState(next);
    return next;
  }, []);

  const catalog = state.catalog ?? bundled ?? emptyCatalog;
  const ranked = useMemo(() => rankRecommendations(catalog, ranking.state.history, ranking.state.favorites,
    { ...ranking.state.profile, hidden: [] }, ranking.seed, ranking.shuffle), [catalog, ranking]);
  const queue = useMemo(() => {
    const hidden = new Set(state.profile.hidden);
    const available = ranked.filter(({ id }) => !hidden.has(id));
    if (requestedVideo && !available.some(({ id }) => id === requestedVideo.id)) {
      return [requestedVideo, ...available];
    }
    return available;
  }, [ranked, requestedVideo, state.profile.hidden]);
  const discovery = queue.filter((video) => !category || video.category === category);
  const active = queue.find(({ id }) => id === selectedId) ?? queue[0];
  const isFeed = page === 'tiktok-feed';
  const canNavigate = isFeed && queue.length > 1;
  const categories = [...new Set([...tiktokTopics, ...catalog.map((video) => video.category)])].sort();

  const navigate = useCallback((direction: -1 | 1) => {
    if (queue.length < 2 || !active) return;
    const index = queue.findIndex(({ id }) => id === active.id);
    update((value) => ({ ...value, profile: recordDisplayed(value.profile, [active]) }));
    setSelectedId(queue[moveIndex(index, direction, queue.length)].id);
  }, [active, queue, update]);

  useEffect(() => {
    const element = stage.current;
    if (!canNavigate || !element) return;
    let distance = 0;

    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable]'))) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        if (!event.repeat) navigate(event.key === 'ArrowDown' ? 1 : -1);
      }
    }

    function wheel(event: WheelEvent) {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const now = Date.now();
      if (now - lastWheelNavigation.current < 450) return;
      distance += event.deltaY * (event.deltaMode ? 24 : 1);
      if (Math.abs(distance) >= 38) {
        navigate(distance > 0 ? 1 : -1);
        distance = 0;
        lastWheelNavigation.current = now;
      }
    }

    window.addEventListener('keydown', keydown);
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', keydown);
      element.removeEventListener('wheel', wheel);
    };
  }, [canNavigate, navigate]);

  const hasMore = page === 'tiktok-discovery' && visible < discovery.length;
  useEffect(() => {
    if (!hasMore || !sentinel.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setVisible((count) => count + pageSize);
      }
    }, { rootMargin: '160px' });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, visible]);

  function rerank(value: TikTokState, shuffle: boolean) {
    setRanking((old) => ({ state: value, seed: old.seed + 1, shuffle }));
    setSelectedId(undefined);
    setRequestedVideo(undefined);
    setVisible(pageSize);
  }

  function refresh(shuffle: boolean) {
    const current = active && isFeed ? update((value) =>
      ({ ...value, profile: recordDisplayed(value.profile, [active]) })) : state;
    rerank(current, shuffle);
    if (!shuffle && state.catalog === null) {
      setCatalogError('');
      setLoad((value) => value + 1);
    }
  }

  function playInFeed(video: TikTokVideo) {
    setRequestedVideo(video);
    setSelectedId(video.id);
    window.location.hash = 'tiktok-feed';
  }

  function favorite(video: TikTokVideo) {
    update((value) => {
      const remaining = value.favorites.filter(({ id }) => id !== video.id);
      return remaining.length < value.favorites.length ? { ...value, favorites: remaining } : {
        ...value,
        favorites: [video, ...remaining].slice(0, 200),
        profile: { ...value.profile, favoritesBaseline: value.profile.favoritesBaseline.filter((id) => id !== video.id) },
      };
    });
  }

  function hide(video: TikTokVideo) {
    if (requestedVideo?.id === video.id) setRequestedVideo(undefined);
    update((value) => ({ ...value, profile: {
      ...value.profile, hidden: [...new Set([...value.profile.hidden, video.id])],
    } }));
    setMessage('Video hidden from TikTok recommendations.');
  }

  function reset() {
    const next = update((value) => ({ ...value, profile: resetRecommendations(value.history, value.favorites) }));
    rerank(next, false);
    setMessage('TikTok recommendations reset.');
  }

  function replaceCatalog(videos: TikTokVideo[] | null) {
    importRequest.current += 1;
    rerank(update((value) => ({ ...value, catalog: videos })), false);
    setCategory('');
    setError('');
  }

  async function importCatalog(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const attempt = ++importRequest.current;
    try {
      const videos = parseTikTokCatalog(JSON.parse(await file.text()));
      if (attempt !== importRequest.current) return;
      replaceCatalog(videos);
      setMessage(`Imported ${videos.length} TikTok videos.`);
    } catch (cause) {
      if (attempt !== importRequest.current) return;
      setMessage('');
      setError(cause instanceof Error ? cause.message : 'The TikTok catalog could not be imported.');
    }
  }

  function exportCatalog() {
    downloadJson('tiktok.json', JSON.stringify({ videos: catalog }, null, 2));
  }

  function submitLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseTikTokUrl(link);
    if (!parsed) {
      setError('Enter a full TikTok video URL, for example a link ending in /video/ followed by its ID.');
      setMessage('');
      return;
    }
    setError('');
    setMessage('');
    setManual(catalog.find(({ id }) => id === parsed.id) ?? parseTikTokCatalog([parsed])[0]);
  }

  function saveManual(video: TikTokVideo) {
    if (catalog.some(({ id }) => id === video.id)) {
      setMessage('This video is already in the catalog.');
      return;
    }
    replaceCatalog([...catalog, video]);
    setMessage('Video added to your TikTok catalog.');
  }

  function favoriteButton(video: TikTokVideo) {
    const saved = state.favorites.some(({ id }) => id === video.id);
    return <button aria-pressed={saved} onClick={() => favorite(video)}>Favorite</button>;
  }

  function cards(videos: TikTokVideo[], allowFeedback = false) {
    return (
      <ul className="tiktok-grid">
        {videos.map((video) => (
          <li className="panel tiktok-card" key={video.id}>
            {video.thumbnail && <img src={video.thumbnail} loading="lazy" referrerPolicy="no-referrer" alt="" />}
            <button className="tiktok-card-title" onClick={() => playInFeed(video)}>{video.title}</button>
            <p>{[video.creator, video.category].filter(Boolean).join(' · ')}</p>
            <div className="tiktok-actions">
              {favoriteButton(video)}
              {allowFeedback && <button onClick={() => hide(video)}>Not interested</button>}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const empty = <div className="empty-state">
    {state.catalog === null && catalogError ? <p role="alert">{catalogError}</p> :
      state.catalog === null && bundled === undefined ? <p role="status">Loading TikTok catalog…</p> :
        <p>{catalog.length ? 'No videos match this selection.' : 'No videos are available in the current TikTok catalog.'}</p>}
    {state.catalog === null && bundled?.length === 0 &&
      <p>Guest playback verification is pending. You can try a public link or import a catalog for this experiment.</p>}
    <a href="#tiktok-manual">Paste TikTok URL</a>
  </div>;

  return (
    <section className="tiktok-page">
      <h1>{headings[page]}</h1>
      <p className="subtle">Experimental · Curated TikTok catalog with recommendations based on this browser.</p>
      {storageError && <p role="alert">This browser could not save your TikTok changes.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {(page === 'tiktok-discovery' || isFeed) && (
        <div className="tiktok-actions tiktok-toolbar">
          <button onClick={() => refresh(false)}>Refresh feed</button>
          <button disabled={catalog.length < 2} onClick={() => refresh(true)}>Shuffle</button>
          <a href="#tiktok-discovery">Browse catalog</a>
        </div>
      )}
      {isFeed && (active ? (
        <>
          <div className="tiktok-stage" ref={stage} onTouchStart={(event) => {
            const point = event.touches[0];
            touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : undefined;
          }} onTouchCancel={() => { touch.current = undefined; }} onTouchEnd={(event) => {
            const start = touch.current;
            const point = event.changedTouches[0];
            touch.current = undefined;
            if (!start || !point) return;
            const dy = start.y - point.clientY;
            if (Math.abs(dy) > Math.max(45, Math.abs(start.x - point.clientX))) navigate(dy > 0 ? 1 : -1);
          }}>
            <div className="tiktok-watch">
              <h2>{active.title}</h2>
              <p className="subtle">{[active.creator, active.category].filter(Boolean).join(' · ')}</p>
              <TikTokPlayer video={active} onPlaying={() => update((value) => rememberTikTok(value, active))}
                onEnded={state.autoplayNext ? () => navigate(1) : undefined} />
            </div>
            <aside className="tiktok-feed-controls">
              <div className="tiktok-actions">
                <button onClick={() => navigate(-1)} disabled={!canNavigate}>Previous</button>
                <button className="primary" onClick={() => navigate(1)} disabled={!canNavigate}>Next</button>
              </div>
              <p className="subtle">Use ↑ or ↓, scroll, or swipe beside the video.</p>
              <div className="tiktok-actions">{favoriteButton(active)} <button onClick={() => hide(active)}>Not interested</button></div>
              <label><input type="checkbox" checked={state.autoplayNext}
                onChange={(event) => update((value) => ({ ...value, autoplayNext: event.target.checked }))} /> Autoplay next</label>
            </aside>
          </div>
        </>
      ) : empty)}
      {page === 'tiktok-discovery' && (
        <>
          <div className="tiktok-actions">
            <label htmlFor="tiktok-category">Category</label>
            <select id="tiktok-category" value={category} onChange={(event) => {
              setCategory(event.target.value);
              setVisible(pageSize);
            }}>
              <option value="">All categories</option>
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
            <a className="secondary" href="#tiktok-feed">Open TikTok Feed</a>
          </div>
          {discovery.length ? cards(discovery.slice(0, visible), true) : empty}
          {hasMore && <div ref={sentinel}><button onClick={() => setVisible((count) => count + pageSize)}>Load more videos</button></div>}
          <details className="panel tiktok-options">
            <summary>Recommendations</summary>
            <fieldset>
              <legend>Favorite categories and interests</legend>
              <div className="tiktok-actions">
                {categories.map((item) => <label key={item}>
                  <input type="checkbox" checked={state.profile.interests.includes(item)} onChange={(event) => {
                    const next = update((value) => ({ ...value, profile: {
                      ...value.profile, interests: event.target.checked ? [...value.profile.interests, item] :
                        value.profile.interests.filter((topic) => topic !== item),
                    } }));
                    rerank(next, false);
                  }} /> {item}
                </label>)}
              </div>
            </fieldset>
            <button onClick={reset}>Reset recommendations</button>
          </details>
          <details className="panel tiktok-options">
            <summary>Manage TikTok catalog</summary>
            <div className="tiktok-actions">
              <label htmlFor="tiktok-import">Import TikTok catalog JSON</label>
              <input id="tiktok-import" type="file" accept=".json,application/json" onChange={importCatalog} />
              <button onClick={exportCatalog}>Export catalog</button>
              <button onClick={() => { replaceCatalog(null); setMessage('Restored the bundled TikTok catalog.'); }}>Restore default catalog</button>
            </div>
            {catalog.length > 0 && <ul className="tiktok-catalog-list">
              {catalog.map((video) => <li key={video.id}>
                <span>{video.title}</span>
                <button aria-label={`Remove ${video.title} (${video.id}) from catalog`} onClick={() => {
                  replaceCatalog(catalog.filter(({ id }) => id !== video.id));
                  setMessage('Video removed from the TikTok catalog.');
                }}>Remove</button>
              </li>)}
            </ul>}
          </details>
        </>
      )}
      {page === 'tiktok-favorites' && (
        <>
          {state.favorites.length ? cards(state.favorites) : <p>No TikTok favorites yet.</p>}
          <h2>TikTok Watch History</h2>
          {state.history.length ? cards(state.history) : <p>No TikTok playback recorded yet.</p>}
        </>
      )}
      {page === 'tiktok-manual' && (
        <>
          <form className="panel tiktok-options" onSubmit={submitLink}>
            <label htmlFor="tiktok-url">TikTok video URL</label>
            <div className="inputs">
              <input id="tiktok-url" value={link} inputMode="url" onChange={(event) => setLink(event.target.value)}
                placeholder="https://www.tiktok.com/@creator/video/…" required />
              <button className="primary" type="submit">Open video</button>
            </div>
          </form>
          {manual && <div className="tiktok-watch">
            <h2>{manual.title}</h2>
            <TikTokPlayer video={manual} onPlaying={() => update((value) => rememberTikTok(value, manual))} />
            <div className="tiktok-actions">{favoriteButton(manual)}
              <button onClick={() => saveManual(manual)}>Add to TikTok catalog</button>
            </div>
          </div>}
        </>
      )}
    </section>
  );
}

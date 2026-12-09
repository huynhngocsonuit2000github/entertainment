import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import {
  chooseVideos,
  feedUrl,
  moveIndex,
  parseFeed,
  readImportedFeed,
  saveImportedFeed,
  serializeFeed,
} from './feed-data';
import type { Video } from './feed-data';
import type { GuestFeedService } from './discovery-data';
import { VideoPlayer } from './player';
import { downloadJson } from './library-data';

export function Feed({
  shorts = false, guest, volume, autoplay, onAutoplay, onVolume, onPlaying, actions,
}: {
  shorts?: boolean;
  guest: GuestFeedService;
  volume: number;
  autoplay: boolean;
  onAutoplay: (enabled: boolean) => void;
  onVolume: (volume: number) => void;
  onPlaying: (video: Video) => void;
  actions: (video: Video) => ReactNode;
}) {
  const name = shorts ? 'shorts' : 'feed';
  const [pool, setPool] = useState<Video[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [index, setIndex] = useState(0);
  const [category, setCategory] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [imported, setImported] = useState(false);
  const [storageNotice, setStorageNotice] = useState('');
  const pendingImport = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);

  const apply = useCallback((items: Video[], filter: string | null) => {
    setVideos(
      chooseVideos(
        items.filter((video) => filter === null || video.category === filter),
      ),
    );
    setIndex(0);
    setRevision((value) => value + 1);
  }, []);

  const accept = useCallback(
    (items: Video[], isImported: boolean) => {
      setPool(items);
      setImported(isImported);
      setCategory(null);
      apply(items, null);
      setError('');
    },
    [apply],
  );

  const loadDefault = useCallback(
    async (signal?: AbortSignal) => {
      if (name === 'feed') return guest.loadBundled(signal);
      const response = await fetch(feedUrl(name), { signal });
      if (!response.ok) throw new Error(`Could not load the curated catalog.`);
      return parseFeed(await response.json());
    },
    [guest, name],
  );

  useEffect(() => {
    const controller = new AbortController();
    const saved = readImportedFeed(name);
    const initial = saved
      ? Promise.resolve(saved)
      : loadDefault(controller.signal);
    initial
      .then((items) => {
        if (!controller.signal.aborted) accept(items, saved !== null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(String(err.message));
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => {
      controller.abort();
      pendingImport.current = pendingImport.current + 1;
    };
  }, [accept, loadDefault, name]);

  const current = videos[index];
  const navigate = useCallback(
    (direction: -1 | 1) => {
      setIndex((value) => moveIndex(value, direction, videos.length));
    },
    [videos.length],
  );

  useEffect(() => {
    if (!shorts || !videos.length) return;

    function onKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input,select,textarea,button,a,[contenteditable]')
      )
        return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        navigate(event.key === 'ArrowDown' ? 1 : -1);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shorts, videos.length, navigate]);

  useEffect(() => {
    const element = stage.current;
    if (!shorts || videos.length < 2 || !element) return;
    let lastGesture = 0;
    let distance = 0;
    function scroll(event: WheelEvent) {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        (event.target instanceof Element && event.target.closest('input,select,textarea'))) return;
      event.preventDefault();
      const now = Date.now();
      if (now - lastGesture < 450) return;
      distance += event.deltaMode ? event.deltaY * 24 : event.deltaY;
      if (Math.abs(distance) >= 36) {
        navigate(distance > 0 ? 1 : -1);
        distance = 0;
        lastGesture = now;
      }
    }
    element.addEventListener('wheel', scroll, { passive: false });
    return () => element.removeEventListener('wheel', scroll);
  }, [navigate, shorts, videos.length]);

  async function importFeed(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const request = ++pendingImport.current;
    try {
      const items = parseFeed(JSON.parse(await file.text()));
      if (request !== pendingImport.current) return;
      accept(items, true);
      setStorageNotice(
        saveImportedFeed(name, items)
          ? ''
          : 'This browser could not save the imported catalog.',
      );
    } catch (err) {
      if (request === pendingImport.current)
        setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function resetFeed() {
    const request = ++pendingImport.current;
    setBusy(true);
    try {
      const items = await loadDefault();
      if (request !== pendingImport.current) return;
      accept(items, false);
      setStorageNotice(
        saveImportedFeed(name, null) ? '' : 'This browser could not clear the saved catalog.',
      );
    } catch (err) {
      if (request === pendingImport.current)
        setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (request === pendingImport.current) setBusy(false);
    }
  }

  const categories = [...new Set(pool.map((video) => video.category))];

  return (
    <section className={shorts ? "shorts-page" : "random-page"}>
      <h1>{shorts ? 'YouTube Shorts' : 'Random Feed'}</h1>
      <p className="subtle">{shorts ? 'Curated Shorts · Use ↑ or ↓, or scroll beside the video.' :
        'A shuffled queue from your curated catalog.'}</p>
      <details className="panel feed-panel" open={!shorts}>
        <summary>{shorts ? 'Shorts feed options' : 'Feed options'}</summary>
        <div className="filters">
          <label>
            Category
            <select
              value={JSON.stringify(category)}
              onChange={(event) => {
                const filter = JSON.parse(event.target.value) as string | null;
                setCategory(filter);
                apply(pool, filter);
              }}
            >
              <option value="null">All</option>
              {categories.map((value) => (
                <option key={value} value={JSON.stringify(value)}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button disabled={!pool.length} onClick={() => apply(pool, category)}>
            ↻ Refresh / Shuffle
          </button>
        </div>
        <label>
          {shorts ? 'Import Shorts JSON' : 'Import feed JSON'}
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={importFeed}
          />
        </label>
        <div className="feed-actions">
          <button
            className="muted"
            disabled={!pool.length}
            onClick={() => downloadJson(`${name}.json`, serializeFeed(pool))}
          >
            {shorts ? 'Export Shorts JSON' : 'Export feed JSON'}
          </button>
          {imported && (
            <button className="muted" disabled={busy} onClick={resetFeed}>
              Restore bundled catalog
            </button>
          )}
        </div>
        <small>{pool.length} videos in this curated catalog</small>
        {storageNotice && <p role="status">{storageNotice}</p>}
      </details>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {current ? (
        <>
          <div ref={stage} className={shorts ? 'shorts-stage' : 'random-stage'}>
            <VideoPlayer
              vertical={shorts}
              key={`${current.id}-${revision}`}
              videoId={current.id}
              autoplay
              preferredVolume={volume}
              onVolumeChange={onVolume}
              onPlaying={() => onPlaying(current)}
              onEnded={() => { if (autoplay) navigate(1); }}
            />
            <div className="feed-caption">
              <h2>{current.title}</h2>
              <div className="watch-actions">{actions(current)}</div>
            </div>
            <div className="navigation"
              onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientY ?? null; }}
              onTouchEnd={(event) => {
                const end = event.changedTouches[0]?.clientY;
                if (shorts && touchStart.current !== null && end !== undefined) {
                  const delta = touchStart.current - end;
                  if (Math.abs(delta) > 35) navigate(delta > 0 ? 1 : -1);
                }
                touchStart.current = null;
              }}>
              <button onClick={() => navigate(-1)}>← Previous</button>
              <span>{index + 1} / {videos.length}</span>
              <button onClick={() => navigate(1)}>Next →</button>
            </div>
            <label className="check">
              <input type="checkbox" checked={autoplay} onChange={(event) => onAutoplay(event.target.checked)} />
              Autoplay next
            </label>
          </div>
          <div className="queue">
            {videos.map((video, i) => (
              <button
                key={video.id}
                className={i === index ? 'selected' : 'muted'}
                onClick={() => setIndex(i)}
              >
                {i + 1}. {video.title}
                <small>{video.category}</small>
              </button>
            ))}
          </div>
        </>
      ) : (
        <section className="player">
          <div className="empty">
            {busy ? 'Loading feed…' : 'No videos available'}
          </div>
        </section>
      )}
    </section>
  );
}

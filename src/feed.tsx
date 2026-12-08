import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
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
import { VideoPlayer } from './player';

export function Feed({ shorts = false }: { shorts?: boolean }) {
  const name = shorts ? 'shorts' : 'feed';
  const [pool, setPool] = useState<Video[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [index, setIndex] = useState(0);
  const [category, setCategory] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [auto, setAuto] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [imported, setImported] = useState(false);
  const [storageNotice, setStorageNotice] = useState('');
  const pendingImport = useRef(0);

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
      const response = await fetch(feedUrl(name), { signal });
      if (!response.ok) throw new Error(`Không tải được ${name}.json`);
      return parseFeed(await response.json());
    },
    [name],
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
        event.target.closest('input,select,textarea,button')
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
          : 'Không lưu được feed trên trình duyệt.',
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
        saveImportedFeed(name, null) ? '' : 'Không xóa được feed đã lưu.',
      );
    } catch (err) {
      if (request === pendingImport.current)
        setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (request === pendingImport.current) setBusy(false);
    }
  }

  function exportFeed() {
    const data = new Blob([serializeFeed(pool)], { type: 'application/json' });
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const categories = [...new Set(pool.map((video) => video.category))];

  return (
    <>
      <h1>{shorts ? 'YouTube Shorts' : 'YouTube Guest Feed'}</h1>
      <p>
        10 video ngẫu nhiên từ thư viện có sẵn. Không đăng nhập, không API Key.
      </p>
      <section className="panel">
        <div className="filters">
          <label>
            Chủ đề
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
          Import feed JSON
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
            onClick={exportFeed}
          >
            Export feed JSON
          </button>
          {imported && (
            <button className="muted" disabled={busy} onClick={resetFeed}>
              Khôi phục feed mặc định
            </button>
          )}
        </div>
        <small>
          {pool.length} video trong thư viện · Không phải feed trực tiếp của
          YouTube.
        </small>
        {storageNotice && <p role="status">{storageNotice}</p>}
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {current ? (
        <>
          <h2>{current.title}</h2>
          <VideoPlayer
            vertical={shorts}
            key={`${current.id}-${revision}`}
            videoId={current.id}
            autoplay
            onEnded={() => {
              if (auto) navigate(1);
            }}
          />
          <div className="navigation">
            <button onClick={() => navigate(-1)}>← Previous</button>
            <span>
              {index + 1} / {videos.length}
            </span>
            <button onClick={() => navigate(1)}>Next →</button>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={auto}
              onChange={(event) => setAuto(event.target.checked)}
            />{' '}
            Tự chuyển khi kết thúc
          </label>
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
            {busy ? 'Đang tải feed…' : 'Chưa có video'}
          </div>
        </section>
      )}
    </>
  );
}

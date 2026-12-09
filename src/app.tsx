import { useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { getVideoId } from './youtube';
import { VideoPlayer } from './player';
import { Feed } from './feed';
function Manual() {
  const [link, setLink] = useState('');
  const [video, setVideo] = useState<string | null>(null);
  const [error, setError] = useState('');
  function play(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const id = getVideoId(link);
    if (!id) {
      setError('Link YouTube không hợp lệ.');
      return;
    }
    setError('');
    setVideo(id);
  }
  return (
    <>
      <h1>Nghe nhạc của bạn.</h1>
      <p>Dán link YouTube và phát bằng trình phát chính thức.</p>
      <form onSubmit={play}>
        <label htmlFor="link">YouTube URL</label>
        <div className="inputs">
          <input
            id="link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            required
          />
          <button type="submit">▶ Phát</button>
        </div>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {video ? (
        <VideoPlayer key={video} videoId={video} autoplay />
      ) : (
        <section className="player">
          <div className="empty">
            <span>♫</span>
            <p>Chưa có video</p>
            <small>Dán link để bắt đầu.</small>
          </div>
        </section>
      )}
      {video && (
        <button className="secondary" onClick={() => setVideo(null)}>
          Dừng và đóng video
        </button>
      )}
    </>
  );
}
function subscribeToHash(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function readTab() {
  switch (window.location.hash) {
    case '#manual':
      return 'manual';
    case '#shorts':
      return 'shorts';
    default:
      return 'feed';
  }
}

export function App() {
  const tab = useSyncExternalStore(subscribeToHash, readTab);
  function setTab(next: ReturnType<typeof readTab>) {
    window.location.hash = next;
  }
  return (
    <main>
      <header>
        <span className="brand">♫ MEDIA / PLAYER</span>
        <span className="tag">V8 · GUEST</span>
      </header>
      <nav className="tabs">
        <button
          aria-pressed={tab === 'manual'}
          onClick={() => setTab('manual')}
        >
          YouTube Player
        </button>
        <button aria-pressed={tab === 'feed'} onClick={() => setTab('feed')}>
          YouTube Feed
        </button>
        <button
          aria-pressed={tab === 'shorts'}
          onClick={() => setTab('shorts')}
        >
          YouTube Shorts
        </button>
      </nav>
      {tab === 'manual' ? (
        <Manual />
      ) : (
        <Feed key={tab} shorts={tab === 'shorts'} />
      )}
      <footer>
        React + TypeScript · YouTube chính thức · Chỉ phát trên mạng được phép
        truy cập.
      </footer>
    </main>
  );
}

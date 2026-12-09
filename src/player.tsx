import { useEffect, useRef, useState } from 'react';

type Player = {
  destroy(): void;
  playVideo(): void;
  pauseVideo(): void;
  setVolume(value: number): void;
};
type PlayerEvent = { target: Player; data: number };
type YouTube = {
  Player: new (
    element: HTMLIFrameElement,
    options: {
      events: {
        onReady: (event: PlayerEvent) => void;
        onStateChange: (event: PlayerEvent) => void;
        onError: (event: PlayerEvent) => void;
      };
    },
  ) => Player;
};
const win = window as Window & {
  YT?: YouTube;
  onYouTubeIframeAPIReady?: () => void;
};
let loading: Promise<YouTube> | undefined;
function loadApi(): Promise<YouTube> {
  if (win.YT?.Player) return Promise.resolve(win.YT);
  if (loading) return loading;
  loading = new Promise<YouTube>((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = window.setTimeout(
      () => fail('YouTube API không phản hồi.'),
      15000,
    );
    function clearLoadingHandlers() {
      window.clearTimeout(timeout);
      script.onerror = null;
      if (win.onYouTubeIframeAPIReady === onApiReady)
        delete win.onYouTubeIframeAPIReady;
    }
    function fail(message: string) {
      clearLoadingHandlers();
      script.remove();
      reject(new Error(message));
    }
    function onApiReady() {
      if (!win.YT?.Player) {
        fail('YouTube API chưa sẵn sàng.');
        return;
      }
      clearLoadingHandlers();
      resolve(win.YT);
    }
    win.onYouTubeIframeAPIReady = onApiReady;
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => fail('Không tải được YouTube IFrame API.');
    document.head.appendChild(script);
  }).catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}
const errors: Record<number, string> = {
  2: 'Video ID hoặc tham số không hợp lệ.',
  5: 'Lỗi trình phát HTML5.',
  100: 'Video không tồn tại hoặc riêng tư.',
  101: 'Chủ video không cho phép nhúng.',
  150: 'Chủ video không cho phép nhúng.',
  153: 'Thiếu Referer hoặc thông tin nhận diện ứng dụng.',
};
type VideoPlayerProps = {
  videoId: string;
  autoplay?: boolean;
  onEnded?: () => void;
  vertical?: boolean;
};

export function VideoPlayer(props: VideoPlayerProps) {
  const [attempt, setAttempt] = useState(0);
  return (
    <PlayerAttempt
      key={`${props.videoId}-${Boolean(props.autoplay)}-${attempt}`}
      {...props}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function PlayerAttempt({
  videoId,
  autoplay = false,
  onEnded,
  vertical = false,
  onRetry,
}: VideoPlayerProps & { onRetry: () => void }) {
  const ended = useRef(onEnded);
  useEffect(() => {
    ended.current = onEnded;
  }, [onEnded]);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('Đang tải YouTube API…');
  const [error, setError] = useState('');
  const [volume, setVolume] = useState(100);
  useEffect(() => {
    let active = true;
    const embed = new URL(`https://www.youtube.com/embed/${encodeURIComponent(videoId)}`);
    embed.search = new URLSearchParams({
      enablejsapi: '1',
      origin: window.location.origin,
      playsinline: '1',
      autoplay: autoplay ? '1' : '0',
    }).toString();
    const iframe = document.createElement('iframe');
    iframe.title = 'Trình phát YouTube';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.src = embed.href;
    // Start the native player even if the separate control script is unavailable.
    host.current?.appendChild(iframe);
    const timer = window.setTimeout(() => {
      if (active) {
        setStatus('Trình phát không phản hồi');
        setError('Hãy thử tải lại trình phát hoặc mở video trên YouTube.');
      }
    }, 25000);
    loadApi()
      .then((api) => {
        if (!active) return;
        player.current = new api.Player(iframe, {
          events: {
            onReady: (e) => {
              if (!active) return;
              clearTimeout(timer);
              setError('');
              setReady(true);
              setStatus('Sẵn sàng — nhấn Play');
              e.target.setVolume(100);
            },
            onStateChange: (e) => {
              if (active && e.data === 0) ended.current?.();
              if (active)
                setStatus(
                  (
                    {
                      [-1]: 'Chưa phát',
                      0: 'Đã kết thúc',
                      1: 'Đang phát',
                      2: 'Tạm dừng',
                      3: 'Đang tải',
                      5: 'Sẵn sàng',
                    } as Record<number, string>
                  )[e.data] ?? 'Đang chờ',
                );
            },
            onError: (e) => {
              if (active) {
                clearTimeout(timer);
                setReady(false);
                setStatus('Lỗi phát video');
                setError(
                  `YouTube error ${e.data}: ${errors[e.data] ?? 'Lỗi không xác định.'}`,
                );
              }
            },
          },
        });
      })
      .catch((e) => {
        if (active) {
          clearTimeout(timer);
          setStatus('Điều khiển ngoài video chưa khả dụng');
          setError(`${String(e.message ?? e)} Hãy dùng nút phát trong khung video hoặc mở trên YouTube.`);
        }
      });
    return () => {
      active = false;
      clearTimeout(timer);
      player.current?.destroy();
      player.current = null;
      iframe.remove();
    };
  }, [videoId, autoplay]);
  return (
    <>
      <section
        className={vertical ? 'player vertical' : 'player'}
        aria-label="Video player"
      >
        <div className="api-host" ref={host} />
      </section>
      <p role="status">{status}</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="controls">
        <button disabled={!ready} onClick={() => player.current?.playVideo()}>
          ▶ Play
        </button>
        <button disabled={!ready} onClick={() => player.current?.pauseVideo()}>
          Ⅱ Pause
        </button>
        <label>
          Volume{' '}
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            disabled={!ready}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              player.current?.setVolume(v);
            }}
          />{' '}
          {volume}%
        </label>
        {error && <button onClick={onRetry}>Tải lại trình phát</button>}
        <a
          className="watch-link"
          href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Xem trên YouTube
        </a>
      </div>
    </>
  );
}

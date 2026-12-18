import { useCallback, useEffect, useRef, useState } from 'react';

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
      () => fail('The YouTube API did not respond.'),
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
        fail('The YouTube API is not ready.');
        return;
      }
      clearLoadingHandlers();
      resolve(win.YT);
    }
    win.onYouTubeIframeAPIReady = onApiReady;
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => fail('Could not load the YouTube controls.');
    document.head.appendChild(script);
  }).catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}
const errors: Record<number, string> = {
  2: 'The video link is invalid.',
  5: 'The player could not load this video.',
  100: 'This video was removed or made private.',
  101: 'The video owner disabled embedded playback.',
  150: 'The video owner disabled embedded playback.',
  153: 'YouTube could not identify this website.',
};
type VideoPlayerProps = {
  videoId: string;
  autoplay?: boolean;
  onEnded?: () => void;
  vertical?: boolean;
  onPlaying?: () => void;
  preferredVolume?: number;
  onVolumeChange?: (volume: number) => void;
};

const privacyEmbedOrigin = 'https://www.youtube-nocookie.com';
const standardEmbedOrigin = 'https://www.youtube.com';
type PlayerError = { kind: 'controls' | 'startup' | 'video'; message: string };

export function VideoPlayer(props: VideoPlayerProps) {
  return <PlayerSession key={`${props.videoId}-${Boolean(props.autoplay)}`} {...props} />;
}

function PlayerSession(props: VideoPlayerProps) {
  const [attempt, setAttempt] = useState({ number: 0, origin: privacyEmbedOrigin });
  const retry = useCallback((switchEmbed: boolean) => {
    setAttempt((current) => ({
      number: current.number + 1,
      origin: switchEmbed
        ? (current.origin === privacyEmbedOrigin ? standardEmbedOrigin : privacyEmbedOrigin)
        : current.origin,
    }));
  }, []);

  return (
    <PlayerAttempt
      key={attempt.number}
      {...props}
      embedOrigin={attempt.origin}
      tryAlternateOnStartup={attempt.number === 0}
      onRetry={retry}
    />
  );
}

function PlayerAttempt({
  videoId,
  autoplay = false,
  onEnded,
  vertical = false,
  embedOrigin,
  tryAlternateOnStartup,
  onRetry,
  onPlaying,
  preferredVolume = 100,
  onVolumeChange,
}: VideoPlayerProps & {
  embedOrigin: string;
  tryAlternateOnStartup: boolean;
  onRetry: (switchEmbed: boolean) => void;
}) {
  const ended = useRef(onEnded);
  const playing = useRef(onPlaying);
  useEffect(() => {
    ended.current = onEnded;
    playing.current = onPlaying;
  }, [onEnded, onPlaying]);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('Loading the player…');
  const [error, setError] = useState<PlayerError>();
  const [volume, setVolume] = useState(preferredVolume);
  const volumeRef = useRef(preferredVolume);
  const [fullscreenError, setFullscreenError] = useState(false);

  async function fullscreen() {
    const frame = host.current?.querySelector('iframe');
    try {
      if (!frame?.requestFullscreen) throw new Error('Fullscreen unavailable');
      await frame.requestFullscreen();
      setFullscreenError(false);
    } catch {
      setFullscreenError(true);
    }
  }
  useEffect(() => {
    let active = true;
    let starting = true;
    let reportedPlaying = false;
    let timer: number | undefined;
    const embed = new URL(`/embed/${encodeURIComponent(videoId)}`, embedOrigin);
    embed.search = new URLSearchParams({
      enablejsapi: '1',
      origin: window.location.origin,
      playsinline: '1',
      autoplay: autoplay ? '1' : '0',
    }).toString();
    const iframe = document.createElement('iframe');
    iframe.title = 'YouTube video player';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.addEventListener('error', startupFailed);
    iframe.src = embed.href;
    // Start the native player even if the separate control script is unavailable.
    host.current?.appendChild(iframe);

    function stopStarting() {
      starting = false;
      window.clearTimeout(timer);
    }

    function startupFailed() {
      if (!active || !starting) return;
      stopStarting();
      if (tryAlternateOnStartup) {
        onRetry(true);
        return;
      }
      setStatus('Playback unavailable');
      setError({ kind: 'startup', message: 'The YouTube embed did not load.' });
    }

    loadApi()
      .then((api) => {
        if (!active || !starting) return;
        timer = window.setTimeout(startupFailed, 10000);
        player.current = new api.Player(iframe, {
          events: {
            onReady: (e) => {
              if (!active) return;
              stopStarting();
              setError(undefined);
              setReady(true);
              setStatus('Ready to play');
              e.target.setVolume(volumeRef.current);
            },
            onStateChange: (e) => {
              if (active && e.data === 0) ended.current?.();
              if (active && e.data === 1 && !reportedPlaying) {
                reportedPlaying = true;
                playing.current?.();
              }
              if (active)
                setStatus(
                  (
                    {
                      [-1]: 'Waiting to play',
                      0: 'Playback ended',
                      1: 'Playing',
                      2: 'Paused',
                      3: 'Buffering',
                      5: 'Ready',
                    } as Record<number, string>
                  )[e.data] ?? 'Waiting',
                );
            },
            onError: (e) => {
              if (active) {
                stopStarting();
                setReady(false);
                setStatus('Playback unavailable');
                setError({
                  kind: 'video',
                  message: errors[e.data] ?? 'YouTube could not play this video.',
                });
              }
            },
          },
        });
      })
      .catch((e) => {
        if (active && starting) {
          window.clearTimeout(timer);
          setStatus('External controls unavailable');
          setError({ kind: 'controls', message: String(e.message ?? e) });
        }
      });
    return () => {
      active = false;
      stopStarting();
      iframe.removeEventListener('error', startupFailed);
      player.current?.destroy();
      player.current = null;
      iframe.remove();
    };
  }, [videoId, autoplay, embedOrigin, onRetry, tryAlternateOnStartup]);
  return (
    <>
      <section
        className={vertical ? 'player vertical' : 'player'}
        aria-label="Video player"
        hidden={error?.kind === 'startup'}
      >
        <div className="api-host" ref={host} />
      </section>
      <p role="status">{status}</p>
      {error && (
        <p role="alert" className="error">
          {error.message}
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
              volumeRef.current = v;
              setVolume(v);
              onVolumeChange?.(v);
              player.current?.setVolume(v);
            }}
          />{' '}
          {volume}%
        </label>
        <button disabled={error?.kind === 'startup'} onClick={fullscreen}>Fullscreen</button>
        {error && <button onClick={() => onRetry(error.kind !== 'video')}>Retry player</button>}
        <a
          className={error ? 'primary' : 'watch-link'}
          href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Watch on YouTube
        </a>
      </div>
      {fullscreenError && <p role="alert">Use the fullscreen control inside the video.</p>}
    </>
  );
}

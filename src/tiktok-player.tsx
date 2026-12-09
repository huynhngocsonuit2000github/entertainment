import { useEffect, useRef, useState } from 'react';
import { tiktokOrigin } from './tiktok-data';
import type { TikTokVideo } from './tiktok-data';

export const tiktokPlayerTimeout = 12000;

type PlayerProps = {
  video: TikTokVideo;
  onPlaying: () => void;
  onEnded?: () => void;
};

type PlayerStatus = 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'timeout' | 'error';
type Command = 'play' | 'pause' | 'mute' | 'unMute';

function TikTokFrame({ video, onPlaying, onEnded, retry }: PlayerProps & { retry: () => void }) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [errorCode, setErrorCode] = useState<string>();
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [muted, setMuted] = useState(true);
  const ready = useRef(false);
  const started = useRef(false);
  const ended = useRef(false);
  function send(type: Command) {
    iframe.current?.contentWindow?.postMessage({ type, 'x-tiktok-player': true }, tiktokOrigin);
  }

  const src = `${tiktokOrigin}/player/v1/${video.id}?autoplay=1&muted=1&loop=0&controls=1&rel=0`;

  useEffect(() => {
    if (status !== 'loading' && status !== 'buffering') return;
    const timer = window.setTimeout(() => setStatus('timeout'), tiktokPlayerTimeout);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    function receive(event: MessageEvent<unknown>) {
      if (event.origin !== tiktokOrigin || event.source !== iframe.current?.contentWindow ||
          !event.data || typeof event.data !== 'object') return;
      const data = event.data as Record<string, unknown>;
      if (data['x-tiktok-player'] !== true) return;
      switch (data.type) {
        case 'onPlayerReady':
          setStatus((current) => ['loading', 'timeout'].includes(current) ? 'ready' : current);
          if (!ready.current) {
            ready.current = true;
            send('mute');
            if (!started.current) send('play');
          }
          break;
        case 'onPlayerError':
          if (data.value && typeof data.value === 'object' && 'errorCode' in data.value &&
              (typeof data.value.errorCode === 'number' || typeof data.value.errorCode === 'string')) {
            setErrorCode(String(data.value.errorCode));
            setStatus('error');
          }
          break;
        case 'onError':
          if (typeof data.code === 'number' || typeof data.code === 'string') {
            setErrorCode(String(data.code));
            setStatus('error');
          }
          break;
        case 'onMute': {
          const muted = data.value ?? data.muted;
          if (typeof muted === 'boolean') setMuted(muted);
          break;
        }
        case 'onStateChange':
          switch (data.value) {
            case 1:
              setStatus('playing');
              ended.current = false;
              if (!started.current) {
                started.current = true;
                onPlaying();
              }
              break;
            case 0:
              setStatus('ended');
              if (started.current && !ended.current) {
                ended.current = true;
                onEnded?.();
              }
              break;
            case 2:
              setStatus('paused');
              break;
            case 3:
              setStatus('buffering');
              break;
          }
          break;
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onEnded, onPlaying]);

  const failed = status === 'error' || status === 'timeout';
  const available = !failed && status !== 'loading';
  return (
    <div className="tiktok-player">
      <div className="tiktok-frame">
        <iframe ref={iframe} src={src} title={`TikTok player: ${video.title}`}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen
          onLoad={() => setFrameLoaded(true)} onError={() => setStatus('error')} />
      </div>
      {status === 'loading' && <p role="status">Loading TikTok player…</p>}
      {status === 'timeout' && <p role="alert">The TikTok player timed out. Retry or open the video on TikTok.</p>}
      {status === 'error' && <p role="alert">This video is unavailable in the TikTok player.</p>}
      <div className="tiktok-actions">
        {available && <>
          <button className="primary" onClick={() => send(status === 'playing' ? 'pause' : 'play')}>
            {status === 'playing' ? 'Pause video' : 'Play video'}
          </button>
          <button onClick={() => send(muted ? 'unMute' : 'mute')}>{muted ? 'Unmute video' : 'Mute video'}</button>
        </>}
        {failed && <button onClick={retry}>Retry player</button>}
        <a className="secondary" href={video.url ?? src.split('?')[0]} target="_blank" rel="noreferrer">Open on TikTok</a>
      </div>
      <details className="panel">
        <summary>Player diagnostics</summary>
        <p>Player state: {status}. Browser load event: {frameLoaded ? 'observed' : 'not observed'}.</p>
        <p>Official player error code: {errorCode ?? 'none reported'}.</p>
        <p>Initialization or buffering timeout: {tiktokPlayerTimeout / 1000} seconds. A timeout alone does not identify its cause.</p>
        <p>A browser load event alone does not confirm playback or guest access.</p>
      </details>
      {status === 'ready' && <p className="subtle">If playback does not start, press Play video or use the player controls.</p>}
    </div>
  );
}

export function TikTokPlayer(props: PlayerProps) {
  const [attempt, setAttempt] = useState(0);
  return <TikTokFrame key={`${props.video.id}:${attempt}`} {...props} retry={() => setAttempt((value) => value + 1)} />;
}

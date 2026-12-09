import { useEffect, useRef, useState } from 'react';
import { facebookEmbedUrl } from './data';
import type { FacebookItem } from './data';

export const facebookPlayerTimeout = 12_000;

type FrameStatus = 'loading' | 'loaded' | 'failed' | 'timed-out' | 'offline';

export function FacebookPlayer({ item }: { item: FacebookItem }) {
  const [attempt, setAttempt] = useState(0);

  return <FacebookFrame key={`${item.id}:${attempt}`} item={item} retry={() => setAttempt((current) => current + 1)} />;
}

function FacebookFrame({ item, retry }: { item: FacebookItem; retry: () => void }) {
  const [status, setStatus] = useState<FrameStatus>(() => navigator.onLine === false ? 'offline' : 'loading');
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const post = item.kind === 'post';

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const fail = () => setStatus('failed');
    node.addEventListener('error', fail);
    return () => node.removeEventListener('error', fail);
  }, []);
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = window.setTimeout(() => setStatus('timed-out'), facebookPlayerTimeout);
    const offline = () => setStatus('offline');
    window.addEventListener('offline', offline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', offline);
    };
  }, [status]);

  return (
    <div className="facebook-player">
      {(status === 'loading' || status === 'loaded') && (
        <div className={`facebook-frame facebook-frame-${item.kind}`}>
          <iframe ref={frame} title={`Facebook embed for ${item.title}`} src={facebookEmbedUrl(item)}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => { setFrameLoaded(true); setStatus((value) => value === 'loading' ? 'loaded' : value); }} />
        </div>
      )}
      {status === 'loading' && <p role="status">Loading Facebook embed…</p>}
      {status === 'loaded' && <p className="subtle">
        {post ? 'Facebook controls what is visible in the embed.' : 'Use Facebook’s native Play button when it appears.'}
        {' '}If the embed is blank or blocked, try again or open it on Facebook.
      </p>}
      {status === 'failed' && <p className="error" role="alert">The Facebook embed could not load. Check your connection or try opening the original link.</p>}
      {status === 'timed-out' && <p className="error" role="alert">Facebook took too long to respond. Check your connection and retry, or open the original link.</p>}
      {status === 'offline' && <p className="error" role="alert">You are offline. Connect to the internet and retry the Facebook embed.</p>}
      <div className="watch-actions">
        <button type="button" onClick={retry}>Retry embed</button>
        <a className="secondary" href={item.url} target="_blank" rel="noopener noreferrer">Open on Facebook</a>
      </div>
      <details className="panel">
        <summary>Player diagnostics</summary>
        <p>Frame status: {status}. Browser load event: {frameLoaded ? "observed" : "not observed"}.</p>
        <p>Initialization timeout: {facebookPlayerTimeout / 1000} seconds. Playback and guest login status cannot be observed from this cross-origin frame.</p>
        <p>A timeout does not identify whether the network, provider, or browser caused the failure.</p>
      </details>
      <p className="subtle">Private, removed, or restricted content may be unavailable to guests.</p>
    </div>
  );
}

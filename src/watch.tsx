import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { followVideo, Thumbnail, VideoMetadata } from './browse-ui';
import { mergeVideos, neighbor, recommendations } from './discovery-data';
import type { GuestFeedService, Region } from './discovery-data';
import type { Video } from './feed-data';
import { VideoPlayer } from './player';
import { watchHref } from './routes';
import type { YouTubeDataService } from './youtube-data';

export function PlaybackQueue({ videos, id, onSelect }: { videos: Video[]; id: string; onSelect: (video: Video) => void }) {
  return (
    <aside className="playback-queue" aria-label="Playback queue">
      <div className="section-heading">
        <h2>Up next</h2><span>{Math.max(0, videos.length - 1)} videos</span>
      </div>
      {videos.length <= 1 && <p className="subtle">Browse more videos to build your queue.</p>}
      <ol>
        {videos.map((video) => (
          <li key={video.id}>
            <a href={watchHref(video.id)} aria-current={video.id === id ? 'true' : undefined}
              onClick={(event) => followVideo(event, () => onSelect(video))}>
              <div className="queue-thumb"><Thumbnail video={video} /></div>
              <div><strong>{video.title}</strong><span>{video.channel ?? video.category}</span></div>
            </a>
          </li>
        ))}
      </ol>
    </aside>
  );
}

export function Watch({
  id, known, context, live, guest, region, autoplay, volume, onVolume, onAutoplay, onSelect, onPlaying, actions,
}: {
  id: string;
  known?: Video;
  context: Video[];
  live?: YouTubeDataService;
  guest: GuestFeedService;
  region: Region;
  autoplay: boolean;
  volume: number;
  onVolume: (volume: number) => void;
  onAutoplay: (enabled: boolean) => void;
  onSelect: (video: Video, queue: Video[]) => void;
  onPlaying: (video: Video) => void;
  actions: (video: Video) => ReactNode;
}) {
  const [curated, setCurated] = useState<Video[]>([]);
  const [details, setDetails] = useState<Video>();
  const [copyStatus, setCopyStatus] = useState('');
  const current = details ?? known ?? curated.find((video) => video.id === id) ??
    { id, title: 'YouTube video', category: 'YouTube' };
  const queue = context.length > 1 ? context :
    mergeVideos([current], recommendations(current, curated));
  const previous = neighbor(queue, id, -1);
  const next = neighbor(queue, id, 1);

  useEffect(() => {
    if (context.length > 1) return;
    const controller = new AbortController();
    guest.load(controller.signal).catch(() => []).then(async (videos) => {
      if (controller.signal.aborted) return;
      setCurated(videos);
      if (!videos.some((video) => video.id === id) && !known) {
        const legacy = await guest.loadLegacy(controller.signal);
        const match = legacy.find((video) => video.id === id);
        if (match && !controller.signal.aborted) setCurated(mergeVideos(videos, [match]));
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, [context.length, guest, id, known]);

  useEffect(() => {
    if (!live || known?.channel) return;
    const controller = new AbortController();
    live.details([id], region, controller.signal).then(([video]) => {
      if (!controller.signal.aborted) setDetails(video);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [id, known?.channel, live, region]);

  async function copy() {
    const url = `https://www.youtube.com/watch?v=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus('Video link copied.');
    } catch {
      setCopyStatus(url);
    }
  }

  return (
    <div className="watch-layout">
      <section className="watch-main">
        <VideoPlayer videoId={id} autoplay preferredVolume={volume} onVolumeChange={onVolume}
          onPlaying={() => onPlaying(current)}
          onEnded={() => { if (autoplay && next) onSelect(next, queue); }} />
        <h1>{current.title}</h1>
        <VideoMetadata video={current} includeCategory />
        <div className="watch-actions">
          {actions(current)}
          <button onClick={copy}>Copy video URL</button>
        </div>
        {copyStatus && <p role="status" className="copy-status">{copyStatus}</p>}
        <div className="watch-navigation">
          <button disabled={!previous} onClick={() => previous && onSelect(previous, queue)}>← Previous</button>
          <button disabled={!next} onClick={() => next && onSelect(next, queue)}>Next →</button>
          <label className="check">
            <input type="checkbox" checked={autoplay} onChange={(event) => onAutoplay(event.target.checked)} />
            Autoplay next
          </label>
        </div>
        {current.description && <details className="panel description"><summary>Video description</summary><p>{current.description}</p></details>}
      </section>
      <PlaybackQueue videos={queue} id={id} onSelect={(video) => onSelect(video, queue)} />
    </div>
  );
}

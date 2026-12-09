import { tiktokEnabled } from './tiktok-data';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent, ReactNode } from 'react';
import { categories } from './discovery-data';
import type { Category } from './discovery-data';
import type { Video } from './feed-data';
import { browseHref, watchHref } from './routes';
import type { Page, Route } from './routes';

const glyphs = {
  menu: 'M3 6h18M3 12h18M3 18h18',
  search: 'm21 21-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1m12-7a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  moon: 'M21 13a9 9 0 1 1-10-10 8 8 0 0 0 10 10Z',
  settings: 'M4 7h16M4 17h16M9 4v6m6 4v6',
  home: 'm3 10 9-7 9 7v10H3Zm6 10v-6h6v6',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 15l1-5 5-1-1 5-5 1Z',
  shorts: 'm9 3 9 3-3 4 3 4-9 7-3-4 3-4-3-4 3-6Zm2 7 4 2-4 3Z',
  music: 'M9 18V5l11-2v12M9 18c0 3-6 3-6 0s6-3 6 0Zm11-3c0 3-6 3-6 0s6-3 6 0Z',
  game: 'M7 7h10c3 0 4 5 4 8 0 3-3 3-6 0H9c-3 3-6 3-6 0 0-3 1-8 4-8Zm0 5h4m-2-2v4m6-2h.1m2-1h.1',
  tech: 'M4 4h16v12H4Zm5 16h6m-3-4v4m-3-8 2-2-2-2m5 4h2',
  entertainment: 'M3 7h18v13H3Zm0 0 2-4h16l-2 4M8 3l-2 4m9-4-2 4',
  history: 'M3 12a9 9 0 1 1 3 7m-3-1v-5h5m4-6v5l3 2',
  heart: 'M20 5c-3-3-7 0-8 2-1-2-5-5-8-2-6 6 8 15 8 15s14-9 8-15Z',
  list: 'M4 5h16M4 10h16M4 15h8m5-1v8m-4-4h8',
  link: 'm9 15 6-6m-5-2 3-3a4 4 0 0 1 6 6l-3 3M8 11l-3 3a4 4 0 0 0 6 6l3-3',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 5-5m3-5c1-1 2-2 4-2h3m-4-4 4 4-4 4',
  refresh: 'M20 10a8 8 0 1 0-1 8m1-14v6h-6',
  play: 'm9 5 12 7-12 7Z',
  hide: 'M4 4l16 16M3 12s3-6 9-6c2 0 4 1 6 2m3 4s-3 6-9 6c-2 0-4-1-6-2',
  close: 'm6 6 12 12M18 6 6 18',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
} as const;

export function Icon({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={glyphs[name]} />
    </svg>
  );
}

type NavItem = [label: string, page: Page, icon: keyof typeof glyphs, category?: Category];
const navGroups: { label?: string; items: NavItem[] }[] = [
  { items: [['Home', 'home', 'home'], ['Explore', 'explore', 'compass'], ['Shorts', 'shorts', 'shorts']] },
  { label: 'Categories', items: [
    ['Music', 'explore', 'music', 'Music'], ['Gaming', 'explore', 'game', 'Gaming'],
    ['Technology', 'explore', 'tech', 'Technology'], ['Entertainment', 'explore', 'entertainment', 'Entertainment'],
  ] },
  { label: 'Your library', items: [
    ['History', 'history', 'history'], ['Favorites', 'favorites', 'heart'], ['Playlists', 'playlists', 'list'],
  ] },
  { items: [['Paste Video URL', 'manual', 'link'], ['Random Feed', 'feed', 'shuffle'], ['Settings', 'settings', 'settings']] },
];

const tiktokNav: typeof navGroups[number] = { label: 'TikTok', items: [
  ['TikTok Discovery', 'tiktok-discovery', 'compass'], ['TikTok Feed', 'tiktok-feed', 'shorts'],
  ['TikTok Favorites', 'tiktok-favorites', 'heart'], ['Paste TikTok URL', 'tiktok-manual', 'link'],
] };

export function Sidebar({ route, onNavigate, children }: { route: Route; onNavigate: () => void; children?: ReactNode }) {
  return (
    <nav className="sidebar" id="sidebar" aria-label="Main navigation">
      {(tiktokEnabled() ? [navGroups[0], tiktokNav, ...navGroups.slice(1)] : navGroups).map(({ label, items }) => (
        <div className="nav-group" key={items[0][0]}>
          {label && <h2>{label}</h2>}
          {items.map(([label, page, icon, category]) => (
            <a key={label} href={browseHref(page, category)} title={label}
              aria-current={route.page === page && route.category === (category ?? 'All') ? 'page' : undefined}
              onClick={onNavigate}>
              <Icon name={icon} /><span>{label}</span>
            </a>
          ))}
        </div>
      ))}
      {children}
    </nav>
  );
}

export function SearchBar({ query, history, onSearch, onClear }: {
  query: string;
  history: string[];
  onSearch: (query: string) => void;
  onClear: () => void;
}) {
  const [input, setInput] = useState(query);
  const [open, setOpen] = useState(false);
  const suggestions = history.filter((term) => term.toLowerCase().includes(input.trim().toLowerCase())).slice(0, 6);
  function submit(value: string) {
    const term = value.trim();
    if (!term) return;
    setInput(term);
    setOpen(false);
    onSearch(term);
  }
  return (
    <form className="global-search" role="search" onSubmit={(event) => { event.preventDefault(); submit(input); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
      <div className="search-input">
        <input type="search" aria-label="Search videos" value={input} placeholder="Search for videos"
          maxLength={120} autoComplete="off" onFocus={() => setOpen(true)}
          onChange={(event) => { setInput(event.target.value); setOpen(true); }} />
        <button className="icon-button" type="submit" aria-label="Search"><Icon name="search" /></button>
      </div>
      {open && history.length > 0 && (
        <div className="suggestions">
          {suggestions.map((term) => (
            <button type="button" key={term} onClick={() => submit(term)}><Icon name="history" />{term}</button>
          ))}
          <button type="button" className="clear-history" onClick={onClear}>Clear search history</button>
        </div>
      )}
    </form>
  );
}

export function CategoryBar({ route }: { route: Route }) {
  return (
    <nav className="category-bar" aria-label="Video categories">
      {(Object.keys(categories) as Category[]).map((name) => (
        <a key={name} aria-current={route.category === name ? 'page' : undefined}
          href={browseHref(route.page, name, route.query, route.order, route.collection)}>{name}</a>
      ))}
    </nav>
  );
}

export function thumbnailUrl(video: Video, size = 'hqdefault') {
  return video.thumbnail ?? `https://i.ytimg.com/vi/${video.id}/${size}.jpg`;
}

export function Thumbnail({ video, eager = false }: { video: Video; eager?: boolean }) {
  const url = thumbnailUrl(video, eager ? 'maxresdefault' : 'mqdefault');
  return (
    <img src={url} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer"
      onError={(event) => {
        const image = event.currentTarget;
        if (!image.dataset.retried) {
          image.dataset.retried = 'true';
          image.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
        } else image.hidden = true;
      }} />
  );
}

export function VideoMetadata({ video, includeCategory = false }: { video: Video; includeCategory?: boolean }) {
  const date = video.publishedAt && new Date(video.publishedAt);
  return (
    <div className="video-metadata">
      {video.channel && <span className="channel">{video.channel}</span>}
      <span className="video-details">
        {video.views !== undefined && <span>{new Intl.NumberFormat(undefined, { notation: 'compact' }).format(video.views)} views</span>}
        {date && Number.isFinite(date.getTime()) && (
          <time dateTime={video.publishedAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(date)}</time>
        )}
        {(includeCategory || (!video.channel && !video.views && !video.publishedAt)) && <span>{video.category}</span>}
      </span>
    </div>
  );
}

export type PlayVideo = (video: Video, pool: Video[]) => void;
export function followVideo(event: MouseEvent<HTMLAnchorElement>, action: () => void) {
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  action();
}

export function VideoCard({ video, onWatch, actions }: { video: Video; onWatch: () => void; actions?: ReactNode }) {
  return (
    <article className="video-card">
      <a href={watchHref(video.id)} className="video-link" onClick={(event) => followVideo(event, onWatch)}>
        <div className="thumbnail" aria-hidden="true">
          <Icon name="play" />
          <Thumbnail video={video} />
          <span className="thumbnail-play"><Icon name="play" /></span>
          {video.duration && <span className="duration">{video.duration}</span>}
        </div>
        <h3>{video.title}</h3>
      </a>
      <VideoMetadata video={video} />
      {actions && <div className="card-actions">{actions}</div>}
    </article>
  );
}

export function VideoGrid({ videos, onWatch, actions, loading = false }: {
  videos: Video[];
  onWatch: PlayVideo;
  actions?: (video: Video) => ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="video-grid" aria-busy={loading}>
      {loading && Array.from({ length: 8 }, (_, index) => (
        <div className="skeleton" key={index} aria-hidden="true"><div /><span /><span /></div>
      ))}
      {videos.map((video) => (
        <VideoCard key={video.id} video={video} onWatch={() => onWatch(video, videos)} actions={actions?.(video)} />
      ))}
    </div>
  );
}

export function InfiniteScroll({ load, busy, auto }: { load: () => void; busy: boolean; auto: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (busy || !auto || typeof IntersectionObserver === 'undefined' || !element.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) load();
    }, { rootMargin: '0px 0px 320px' });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [auto, busy, load]);
  return (
    <div ref={element} className="pagination">
      <button type="button" disabled={busy} onClick={load}>{busy ? 'Loading videos…' : 'Load more'}</button>
    </div>
  );
}

export function PlaylistDialog({ title, playlists, onAdd, onCreate, onClose }: {
  title: string;
  playlists: { id: string; name: string }[];
  onAdd: (id: string) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim()) onCreate(name.trim());
  }
  return (
    <dialog className="dialog" ref={dialog} onCancel={onClose}>
      <div className="section-heading"><h2>Add to playlist</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      <p>{title}</p>
      {playlists.length > 0 && (
        <ul className="playlist-options">{playlists.map(({ id, name }) => (
          <li key={id}><button onClick={() => onAdd(id)}>{name}</button></li>
        ))}</ul>
      )}
      <form onSubmit={submit}>
        <label htmlFor="new-playlist">New playlist</label>
        <div className="inputs">
          <input id="new-playlist" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
          <button type="submit">Create and add</button>
        </div>
      </form>
    </dialog>
  );
}

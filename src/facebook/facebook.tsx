import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { Icon } from '../browse-ui';
import { moveIndex } from '../feed-data';
import { downloadJson } from '../library-data';
import {
  loadFacebookCatalog, makeFacebookItem, mergeFacebookItems, parseFacebookCatalog, readFacebookLibrary,
  recommendFacebook, rememberFacebookOpen, saveFacebookLibrary,
} from './data';
import type { FacebookItem, FacebookKind, FacebookLibrary } from './data';
import { FacebookPlayer } from './player';
import { facebookHref } from './routes';
import type { FacebookView } from './routes';

const views = {
  discovery: 'Facebook discovery',
  videos: 'Facebook videos',
  reels: 'Facebook Reels',
  posts: 'Facebook posts',
  favorites: 'Facebook favorites',
  history: 'Facebook history',
  paste: 'Paste Facebook URL',
} satisfies Record<FacebookView, string>;

const kinds: Record<FacebookKind, string> = { video: 'Video', reel: 'Reel', post: 'Post' };
const sidebarViews = [
  ['discovery', 'compass'], ['videos', 'play'], ['reels', 'shorts'], ['posts', 'entertainment'], ['paste', 'link'],
] as const;

export function FacebookSidebar({ view, onNavigate }: { view?: FacebookView; onNavigate: () => void }) {
  return (
    <div className="nav-group">
      <h2>Facebook</h2>
      {sidebarViews.map(([item, icon]) => (
        <a key={item} href={facebookHref(item)} title={views[item]} aria-current={item === view ? 'page' : undefined} onClick={onNavigate}>
          <Icon name={icon} /><span>{views[item]}</span>
        </a>
      ))}
    </div>
  );
}

export function FacebookArea({ view }: { view: FacebookView }) {
  const [library, setLibrary] = useState(readFacebookLibrary);
  const [bundled, setBundled] = useState<FacebookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [notice, setNotice] = useState('');
  const [importError, setImportError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setStorageAvailable(saveFacebookLibrary(library));
  }, [library]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    loadFacebookCatalog(controller.signal).then((items) => {
      if (!controller.signal.aborted) setBundled(items);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('The curated Facebook catalog could not load. Your imported links are still available.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]);

  const catalog = mergeFacebookItems(bundled, library.imported);

  function opened(item: FacebookItem) {
    setLibrary((state) => ({ ...state, history: rememberFacebookOpen(state.history, item) }));
  }

  function favorite(item: FacebookItem) {
    setLibrary((state) => ({
      ...state,
      favorites: state.favorites.some(({ id }) => id === item.id)
        ? state.favorites.filter(({ id }) => id !== item.id)
        : [item, ...state.favorites],
    }));
  }

  function addLink(item: FacebookItem) {
    const existing = catalog.find(({ id }) => id === item.id);
    const savedItem = existing ?? item;
    setLibrary((state) => ({
      ...state,
      imported: existing ? state.imported : mergeFacebookItems(state.imported, [item]),
      history: rememberFacebookOpen(state.history, savedItem),
    }));
    return savedItem;
  }

  async function importLinks(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNotice('');
    setImportError('');
    try {
      const entries = parseFacebookCatalog(JSON.parse(await file.text()));
      const bundledIds = new Set(bundled.map(({ id }) => id));
      setLibrary((state) => ({
        ...state,
        imported: mergeFacebookItems(state.imported, entries.filter(({ id }) => !bundledIds.has(id))),
      }));
      setNotice(entries.length ? 'Catalog imported. Duplicate links were skipped.' : 'This catalog has no links to import.');
    } catch (error) {
      setImportError(error instanceof SyntaxError ? 'Choose a valid catalog JSON file.' :
        error instanceof Error ? error.message : 'The catalog could not be imported.');
    }
  }

  const playerActions = (item: FacebookItem) => (
    <FavoriteButton item={item} saved={library.favorites.some(({ id }) => id === item.id)} onClick={() => favorite(item)} />
  );

  return (
    <section className="facebook-area">
      <header className="section-heading">
        <div>
          <h1>{views[view]}</h1>
          <p>Experimental Facebook embeds. Real Guest playback is unverified.</p>
        </div>
      </header>
      <nav className="category-bar" aria-label="Facebook navigation">
        {Object.entries(views).map(([name, title]) => (
          <a key={name} href={facebookHref(name as FacebookView)} aria-current={name === view ? 'page' : undefined}>{title}</a>
        ))}
      </nav>
      {!storageAvailable && <p className="notice" role="status">This browser could not save your Facebook changes.</p>}
      {view === 'paste' ? <PasteFacebook open={addLink} actions={playerActions} /> : (
        <>
          {view === 'discovery' && <p className="subtle">Browse a curated catalog and links you import. Recommendations use activity on this device.</p>}
          {view === 'history' && <p className="subtle">Links opened in Entertainment. Facebook playback is unverified.</p>}
          {['discovery', 'videos', 'reels', 'posts'].includes(view) && (
            <details className="panel facebook-catalog">
              <summary>Facebook catalog</summary>
              <p>{loading ? 'Loading curated links…' : `${bundled.length} curated · ${library.imported.length} imported`}</p>
              <div className="feed-actions">
                <label>Import Facebook catalog<input type="file" accept=".json,application/json" onChange={importLinks} /></label>
                <button type="button" onClick={() => downloadJson('entertainment-facebook.json', JSON.stringify({ items: catalog }, null, 2))}>Export Facebook catalog</button>
              </div>
              {notice && <p role="status">{notice}</p>}
              {importError && <p className="error" role="alert">{importError}</p>}
            </details>
          )}
          {loadError && view !== 'favorites' && view !== 'history' && <p className="error" role="alert">{loadError}</p>}
          <FacebookFeed key={view} view={view} catalog={catalog} library={library} loading={loading}
            opened={opened} actions={playerActions} refresh={() => setRevision((value) => value + 1)} />
        </>
      )}
    </section>
  );
}

function FavoriteButton({ item, saved, onClick }: { item: FacebookItem; saved: boolean; onClick: () => void }) {
  return (
    <button type="button" className="icon-button favorite" title={saved ? 'Remove from Facebook favorites' : 'Add to Facebook favorites'}
      aria-label={saved ? `Remove ${item.title} from Facebook favorites` : `Add ${item.title} to Facebook favorites`}
      aria-pressed={saved} onClick={onClick}><Icon name="heart" /></button>
  );
}

type Actions = (item: FacebookItem) => ReactNode;

function PasteFacebook({ open, actions }: { open: (item: FacebookItem) => FacebookItem; actions: Actions }) {
  const [url, setUrl] = useState('');
  const [selected, setSelected] = useState<FacebookItem>();
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const item = open(makeFacebookItem(url));
      setSelected(item);
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'This Facebook link could not be opened.');
    }
  }

  return (
    <>
      <form onSubmit={submit} className="panel facebook-catalog">
        <label htmlFor="facebook-url">Facebook permalink</label>
        <div className="inputs">
          <input id="facebook-url" value={url} onChange={(event) => setUrl(event.target.value)}
            inputMode="url" placeholder="https://www.facebook.com/…" required />
          <button type="submit" className="primary">Open and add to catalog</button>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
      </form>
      {selected && (
        <section className="facebook-watch" aria-label="Selected Facebook item">
          <div className="section-heading"><h2>{selected.title}</h2>{actions(selected)}</div>
          <FacebookPlayer key={selected.id} item={selected} />
        </section>
      )}
    </>
  );
}

const listKinds = { videos: 'video', reels: 'reel', posts: 'post' } as const;
const pageSize = 12;

function FacebookFeed({ view, catalog, library, loading, opened, actions, refresh }: {
  view: Exclude<FacebookView, 'paste'>;
  catalog: FacebookItem[];
  library: FacebookLibrary;
  loading: boolean;
  opened: (item: FacebookItem) => void;
  actions: Actions;
  refresh: () => void;
}) {
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [ranking, setRanking] = useState(() => ({ library, seed: 0, shuffle: false }));
  const [queue, setQueue] = useState<FacebookItem[]>([]);
  const [index, setIndex] = useState(0);
  const focus = useRef<HTMLElement>(null);
  const lastWheel = useRef(0);
  const favoriteOrHistory = view === 'favorites' || view === 'history';
  const kind = listKinds[view as keyof typeof listKinds];
  const pool = favoriteOrHistory ? library[view] : catalog.filter((item) => !kind || item.kind === kind);
  const categories = [...new Set(pool.map((item) => item.category))].sort();
  const matches = pool.filter((item) => !category || item.category === category);
  const items = favoriteOrHistory ? matches : recommendFacebook(matches, ranking.library, ranking.seed, ranking.shuffle);
  const selected = queue[index];

  useEffect(() => {
    if (selected) focus.current?.focus();
  }, [selected]);

  function reorder(shuffle: boolean) {
    setRanking((state) => ({ library, seed: state.seed + 1, shuffle }));
    setLimit(pageSize);
    if (!shuffle) refresh();
  }

  function select(item: FacebookItem) {
    setQueue(items);
    setIndex(items.findIndex(({ id }) => id === item.id));
    opened(item);
  }

  function navigate(direction: -1 | 1) {
    if (queue.length < 2) return;
    const next = moveIndex(index, direction, queue.length);
    setIndex(next);
    opened(queue[next]);
  }

  function navigateReel(event: KeyboardEvent<HTMLElement>) {
    if (selected?.kind !== 'reel' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      navigate(event.key === 'ArrowUp' ? -1 : 1);
    }
  }

  return (
    <>
      {selected && (
        <section className="facebook-watch" aria-label="Selected Facebook item" ref={focus} tabIndex={-1} onKeyDown={navigateReel}>
          <div className="section-heading">
            <h2>{selected.title}</h2>
            <div className="watch-actions">{actions(selected)}
              <button type="button" onClick={() => { setQueue([]); setIndex(0); }}>Close Facebook embed</button>
            </div>
          </div>
          <FacebookPlayer key={selected.id} item={selected} />
          {selected.kind === 'reel' && queue.length > 1 && <p className="subtle">Use ↑ and ↓ or scroll over the navigation controls.</p>}
          <div className="navigation facebook-queue" onWheel={(event) => {
            const now = Date.now();
            if (selected.kind === 'reel' && Math.abs(event.deltaY) > 32 && now - lastWheel.current > 400) {
              lastWheel.current = now;
              navigate(event.deltaY < 0 ? -1 : 1);
            }
          }}>
            <button type="button" disabled={queue.length < 2} onClick={() => navigate(-1)}>Previous</button>
            <span>{index + 1} / {queue.length}</span>
            <button type="button" disabled={queue.length < 2} onClick={() => navigate(1)}>Next</button>
          </div>
        </section>
      )}
      {!favoriteOrHistory && (
        <div className="feed-actions facebook-toolbar">
          {categories.length > 0 && <label className="inline-field">Category
            <select value={category} onChange={(event) => { setCategory(event.target.value); setLimit(pageSize); }}>
              <option value="">All categories</option>
              {categories.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>}
          <button type="button" onClick={() => reorder(true)} disabled={matches.length < 2}><Icon name="shuffle" />Shuffle</button>
          <button type="button" onClick={() => { setCategory(''); reorder(false); }} disabled={loading}><Icon name="refresh" />Refresh</button>
        </div>
      )}
      {!favoriteOrHistory && loading && <p role="status">Loading Facebook catalog…</p>}
      {items.length ? (
        <>
          <div className="video-grid facebook-grid">
            {items.slice(0, limit).map((item) => (
              <article key={item.id} className="panel facebook-card">
                <div className="facebook-card-symbol" aria-hidden="true"><Icon name={item.kind === 'reel' ? 'shorts' : item.kind === 'post' ? 'entertainment' : 'play'} /></div>
                <h3>{item.title}</h3>
                <p>{[kinds[item.kind], item.category, item.publisher].filter(Boolean).join(' · ')}</p>
                <div className="watch-actions">
                  <button type="button" aria-label={`Open embed for ${item.title}`} onClick={() => select(item)}>Open embed</button>
                  {actions(item)}
                </div>
              </article>
            ))}
          </div>
          {items.length > limit && <button type="button" className="facebook-more" onClick={() => setLimit((value) => value + pageSize)}>Load more Facebook items</button>}
        </>
      ) : (!loading || favoriteOrHistory) && (
        <div className="empty-state">
          <h2>{view === 'history' ? 'No Facebook links opened yet' : view === 'favorites' ? 'No Facebook favorites yet' : 'No links in this view'}</h2>
          <a className="secondary" href={facebookHref('paste')}>Paste a Facebook link</a>
        </div>
      )}
    </>
  );
}

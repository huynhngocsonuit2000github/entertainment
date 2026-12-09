import { useState } from 'react';
import type { ChangeEvent, Dispatch, FormEvent, ReactNode, SetStateAction } from 'react';
import { VideoGrid } from './browse-ui';
import type { PlayVideo } from './browse-ui';
import { regions } from './discovery-data';
import type { Region } from './discovery-data';
import type { Video } from './feed-data';
import { configuredKey, downloadJson, parseLibrary } from './library-data';
import type { Library, Preferences } from './library-data';

type SetLibrary = Dispatch<SetStateAction<Library>>;

export function LibraryPage({ page, library, setLibrary, actions, onWatch }: {
  page: 'history' | 'favorites' | 'playlists';
  library: Library;
  setLibrary: SetLibrary;
  actions: (video: Video) => ReactNode;
  onWatch: PlayVideo;
}) {
  const [playlistId, setPlaylistId] = useState('');
  const [newName, setNewName] = useState('');
  const list = library.playlists.find((playlist) => playlist.id === playlistId) ?? library.playlists[0];
  const videos = page === 'playlists' ? list?.videos ?? [] : library[page];
  const heading = page === 'history' ? 'Watch history' : page === 'favorites' ? 'Favorites' : 'Playlists';

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const id = crypto.randomUUID();
    setLibrary((state) => ({ ...state, playlists: [...state.playlists, { id, name, videos: [] }] }));
    setPlaylistId(id);
    setNewName('');
  }

  return (
    <section className="library-page">
      <div className="section-heading">
        <div><h1>{heading}</h1>{page === 'history' && <p>Your recently watched videos</p>}</div>
        {page === 'history' && videos.length > 0 && (
          <button onClick={() => setLibrary((state) => ({ ...state, history: [] }))}>Clear history</button>
        )}
      </div>
      {page === 'playlists' && (
        <div className="panel playlist-panel">
          <form onSubmit={create}>
            <label htmlFor="playlist-name">Create a playlist</label>
            <div className="inputs">
              <input id="playlist-name" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={80} required />
              <button type="submit">Create</button>
            </div>
          </form>
          {list && (
            <>
              <label className="inline-field">Playlist
                <select value={list.id} onChange={(event) => setPlaylistId(event.target.value)}>
                  {library.playlists.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <form key={list.id} onSubmit={(event) => {
                event.preventDefault();
                const name = String(new FormData(event.currentTarget).get('name')).trim();
                if (name) setLibrary((state) => ({ ...state, playlists: state.playlists.map((playlist) =>
                  playlist.id === list.id ? { ...playlist, name } : playlist) }));
              }}>
                <label htmlFor="rename-playlist">Playlist name</label>
                <div className="inputs">
                  <input id="rename-playlist" name="name" maxLength={80} defaultValue={list.name} required />
                  <button type="submit">Rename</button>
                </div>
              </form>
              <button onClick={() => {
                if (window.confirm(`Delete “${list.name}”?`)) {
                  setLibrary((state) => ({ ...state, playlists: state.playlists.filter(({ id }) => id !== list.id) }));
                }
              }}>Delete playlist</button>
            </>
          )}
        </div>
      )}
      {!videos.length && (
        <div className="empty-state">
          <h2>{page === 'history' ? 'Nothing watched yet' : page === 'favorites' ? 'No favorites yet' : 'No videos here yet'}</h2>
          <p>{page === 'playlists' ? 'Add a video to a playlist from any video card.' : 'Explore the catalog to find something to watch.'}</p>
          <a className="secondary" href="#explore">Explore videos</a>
        </div>
      )}
      <VideoGrid videos={videos} onWatch={onWatch} actions={(video) => (
        <>
          {actions(video)}
          {page === 'playlists' && list && (
            <button aria-label={`Remove ${video.title} from ${list.name}`} onClick={() => setLibrary((state) => ({
              ...state, playlists: state.playlists.map((playlist) => playlist.id === list.id
                ? { ...playlist, videos: playlist.videos.filter(({ id }) => id !== video.id) } : playlist),
            }))}>Remove</button>
          )}
        </>
      )} />
    </section>
  );
}

export function Settings({ library, setLibrary, preferences, update, personalKey, onKey, children }: {
  library: Library;
  setLibrary: SetLibrary;
  preferences: Preferences;
  update: (changes: Partial<Preferences>) => void;
  personalKey: string;
  onKey: (key: string) => boolean;
  children?: ReactNode;
}) {
  const [key, setKey] = useState(personalKey);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const effectiveKey = configuredKey(personalKey);
  async function importLibrary(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    try {
      setLibrary(parseLibrary(JSON.parse(await file.text())));
      setNotice('Personal library imported.');
    } catch {
      setError('Choose a valid personal library JSON exported by Entertainment.');
    }
  }
  return (
    <section className="settings-page">
      <h1>Settings</h1>
      <section className="panel">
        <h2>Discovery</h2>
        <label className="inline-field">Region
          <select value={preferences.region} onChange={(event) => update({ region: event.target.value as Region })}>
            {Object.entries(regions).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={preferences.live && Boolean(effectiveKey)} disabled={!effectiveKey}
            onChange={(event) => update({ live: event.target.checked })} />
          Enable live YouTube discovery
        </label>
        <p>Guest mode uses a curated catalog. A YouTube Data API v3 key enables live search and regional results.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          const value = key.trim();
          const saved = onKey(value);
          setError('');
          setNotice(saved ? (value ? 'Personal API key saved.' : 'Personal API key removed.') :
            'The key is available for this visit. Your browser could not save it.');
        }}>
          <label htmlFor="api-key">Personal YouTube API key</label>
          <div className="inputs">
            <input id="api-key" type="password" autoComplete="off" spellCheck={false}
              placeholder={effectiveKey && !personalKey ? 'Using the site’s API key' : 'Optional'}
              value={key} onChange={(event) => setKey(event.target.value)} />
            <button type="submit">Save key</button>
          </div>
        </form>
        {personalKey && <button onClick={() => { setKey(''); setNotice(onKey('') ? 'Personal API key removed.' : 'The key could not be removed from browser storage.'); }}>Remove personal key</button>}
        <p>Keys are visible to browsers. Restrict your key to this website and YouTube Data API v3 in Google Cloud.</p>
      </section>
      {children}
      <section className="panel">
        <h2>Appearance and playback</h2>
        <label className="inline-field">Theme
          <select value={preferences.theme} onChange={(event) => update({ theme: event.target.value as Preferences['theme'] })}>
            <option value="dark">Dark</option><option value="light">Light</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={preferences.autoplay} onChange={(event) => update({ autoplay: event.target.checked })} />
          Autoplay next video
        </label>
        <label className="inline-field">Default volume
          <input type="range" min="0" max="100" value={preferences.volume} onChange={(event) => update({ volume: Number(event.target.value) })} />
          {preferences.volume}%
        </label>
      </section>
      <section className="panel">
        <h2>Personal library</h2>
        <p>Export favorites, playlists, watch and search history, and preferences. Importing replaces your current library on this browser.</p>
        <div className="feed-actions">
          <button onClick={() => downloadJson('entertainment-library.json', JSON.stringify(library, null, 2))}>Export library JSON</button>
          <label>Import library JSON<input type="file" accept=".json,application/json" onChange={importLibrary} /></label>
        </div>
        <button disabled={!library.searches.length} onClick={() => setLibrary((state) => ({ ...state, searches: [] }))}>Clear search history</button>
      </section>
      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
    </section>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon, PlaylistDialog, SearchBar, Sidebar } from './browse-ui';
import { Discovery } from './discovery';
import { readRecommendations, recordDisplayed, recordWatch, resetRecommendations, saveRecommendations } from './recommendation-data';
import { RecommendationSettings } from './recommendation-settings';
import { GuestFeedService, recommendations } from './discovery-data';
import { Feed } from './feed';
import { FacebookArea, FacebookSidebar } from './facebook/facebook';
import { ExperimentalFeatures, useExperimentalFeature } from './experimental';
import type { Video } from './feed-data';
import { addToPlaylist, configuredKey, readPersonalKey, rememberVideo, savePersonalKey, toggleFavorite, useLibrary } from './library-data';
import type { Preferences } from './library-data';
import { LibraryPage, Settings } from './library-pages';
import { VideoPlayer } from './player';
import { browseHref, isTikTokPage, useRoute, watchHref } from './routes';
import { TikTok } from './tiktok';
import { YouTubeDataService } from './youtube-data';
import { getVideoId } from './youtube';
import { Watch } from './watch';

function Manual({ volume, onVolume, onPlaying }: {
  volume: number;
  onVolume: (value: number) => void;
  onPlaying: (video: Video) => void;
}) {
  const [link, setLink] = useState('');
  const [request, setRequest] = useState<{ id: string; submission: number }>();
  const [error, setError] = useState('');
  function play(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = getVideoId(link);
    if (!parsed) {
      setError('Enter a valid YouTube video URL.');
      return;
    }
    setError('');
    setRequest((current) => ({ id: parsed, submission: (current?.submission ?? 0) + 1 }));
  }
  return (
    <section className="manual-page">
      <h1>Paste Video URL</h1>
      <form className="panel" onSubmit={play}>
        <label htmlFor="link">YouTube URL</label>
        <div className="inputs">
          <input id="link" value={link} onChange={(event) => setLink(event.target.value)} type="url"
            placeholder="https://www.youtube.com/watch?v=…" required />
          <button type="submit" className="primary"><Icon name="play" /> Play</button>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
      </form>
      {request ? (
        <>
          <VideoPlayer key={request.submission} videoId={request.id} autoplay preferredVolume={volume}
            onVolumeChange={onVolume}
            onPlaying={() => onPlaying({ id: request.id, title: 'YouTube video', category: 'YouTube' })} />
          <button className="secondary" onClick={() => setRequest(undefined)}>Close player</button>
        </>
      ) : <div className="empty-state"><Icon name="link" /><p>Paste a YouTube link to start watching.</p></div>}
    </section>
  );
}

const guest = new GuestFeedService();
const noQueue: Video[] = [];

export function App() {
  const route = useRoute();
  const facebook = useExperimentalFeature('facebook');
  const { library, setLibrary, storageAvailable } = useLibrary();
  const preferences = library.preferences;
  const [personalKey, setPersonalKey] = useState(readPersonalKey);
  const [fallback, setFallback] = useState('');
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [recommendation, setRecommendation] = useState(readRecommendations);
  const [recommendationStorageAvailable, setRecommendationStorageAvailable] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [queue, setQueue] = useState<Video[]>([]);
  const [playlistVideo, setPlaylistVideo] = useState<Video>();
  const [toast, setToast] = useState('');
  const key = configuredKey(personalKey);
  const liveService = useMemo(() => key ? new YouTubeDataService(key) : undefined, [key]);
  const live = preferences.live && !fallback ? liveService : undefined;

  useEffect(() => {
    setRecommendationStorageAvailable(saveRecommendations(recommendation));
  }, [recommendation]);
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
  }, [preferences.theme]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!mobileOpen) return;
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileOpen(false);
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [mobileOpen]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route.page, route.id, route.query, route.category, route.order, route.collection, route.facebookView]);

  function update(changes: Partial<Preferences>) {
    if (changes.live || changes.region) setFallback('');
    setLibrary((state) => ({ ...state, preferences: { ...state.preferences, ...changes } }));
  }
  function onKey(value: string) {
    setPersonalKey(value);
    setFallback('');
    const saved = savePersonalKey(value);
    update({ live: value ? true : Boolean(configuredKey(value)) && preferences.live });
    return saved;
  }
  function refreshFeed(shuffled = false) {
    live?.clearCache();
    setShuffle(shuffled && !live);
    setRefresh((value) => value + 1);
  }
  function search(query: string) {
    setLibrary((state) => ({
      ...state, searches: [query, ...state.searches.filter((term) => term.toLowerCase() !== query.toLowerCase())].slice(0, 20),
    }));
    const category = route.page === 'home' || route.page === 'explore' || route.page === 'search' ? route.category : 'All';
    window.location.hash = browseHref('search', category, query, 'relevance', route.collection);
    setMobileOpen(false);
  }

  const onPlaying = useCallback((video: Video) => {
    setLibrary((state) => rememberVideo(state, video));
    setRecommendation((state) => recordWatch(state, video));
  }, [setLibrary]);
  const onPresented = useCallback((videos: Video[]) => {
    if (videos.length) setRecommendation((state) => recordDisplayed(state, videos));
  }, []);
  function notInterested(video: Video) {
    setRecommendation((state) => state.hidden.includes(video.id) ? state : { ...state, hidden: [...state.hidden, video.id] });
    setToast('Video hidden from Guest discovery.');
  }
  function selectVideo(video: Video, nextQueue: Video[]) {
    setQueue(nextQueue);
    window.location.hash = watchHref(video.id);
  }
  function watch(video: Video, pool: Video[]) {
    const index = pool.findIndex(({ id }) => id === video.id);
    selectVideo(video, index >= 0
      ? [...pool.slice(Math.max(0, index - 12), index), video, ...recommendations(video, pool.slice(index + 1))]
      : [video, ...recommendations(video, pool)]);
  }
  function actions(video: Video) {
    const saved = library.favorites.some(({ id }) => id === video.id);
    return (
      <>
        <button className="icon-button favorite" aria-label={saved ? `Remove ${video.title} from favorites` : `Add ${video.title} to favorites`}
          title={saved ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={saved}
          onClick={() => {
            setLibrary((state) => toggleFavorite(state, video));
            if (recommendation.favoritesBaseline.includes(video.id)) {
              setRecommendation((state) => ({ ...state, favoritesBaseline: state.favoritesBaseline.filter((id) => id !== video.id) }));
            }
          }}>
          <Icon name="heart" />
        </button>
        <button className="icon-button" aria-label={`Add ${video.title} to playlist`} title="Add to playlist" onClick={() => setPlaylistVideo(video)}>
          <Icon name="list" />
        </button>
      </>
    );
  }
  const watchContext = queue.some(({ id }) => id === route.id) ? queue : noQueue;
  const known = watchContext.find(({ id }) => id === route.id) ?? library.history.find(({ id }) => id === route.id) ??
    library.favorites.find(({ id }) => id === route.id) ??
    library.playlists.flatMap(({ videos }) => videos).find(({ id }) => id === route.id);
  const playback = {
    volume: preferences.volume,
    onVolume: (volume: number) => update({ volume }),
    onPlaying,
  };

  return (
    <div className={`app-shell${desktopCollapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
      <a href="#content" className="skip-link" onClick={(event) => {
        event.preventDefault();
        document.getElementById('content')?.focus();
      }}>Skip to content</a>
      <header className="site-header">
        <div className="brand-area">
          <button type="button" className="icon-button menu-toggle" aria-label="Toggle sidebar" aria-controls="sidebar"
            title="Toggle sidebar" onClick={() => {
              if (window.matchMedia('(max-width: 760px)').matches) setMobileOpen(!mobileOpen);
              else setDesktopCollapsed(!desktopCollapsed);
            }}><Icon name="menu" /></button>
          <a className="brand" href="#home" onClick={() => setMobileOpen(false)}>
            <span className="brand-icon"><Icon name="play" /></span><span>Entertainment</span>
          </a>
        </div>
        <SearchBar key={route.query} query={route.query} history={library.searches} onSearch={search}
          onClear={() => setLibrary((state) => ({ ...state, searches: [] }))} />
        <div className="header-actions">
          <button className="icon-button" aria-label={preferences.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title="Switch theme" onClick={() => update({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })}>
            <Icon name={preferences.theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <a href="#settings" className="icon-button" aria-label="Open settings" title="Settings" onClick={() => setMobileOpen(false)}>
            <Icon name="settings" />
          </a>
        </div>
      </header>
      <Sidebar route={route} onNavigate={() => setMobileOpen(false)}>
        {facebook.enabled && <FacebookSidebar view={route.facebookView} onNavigate={() => setMobileOpen(false)} />}
      </Sidebar>
      {mobileOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <main id="content" className="main-content" tabIndex={-1}>
        {(!storageAvailable || !recommendationStorageAvailable) && <p className="notice" role="status">This browser cannot save some changes.</p>}
        {(route.page === 'home' || route.page === 'explore' || route.page === 'search') && (
          <Discovery key={JSON.stringify([route, preferences.region, refresh, Boolean(live), recommendation.language])}
            route={route} region={preferences.region} guest={guest} live={live} fallback={fallback}
            recommendation={recommendation} history={library.history} favorites={library.favorites} seed={refresh}
            onPresented={onPresented} onNotInterested={notInterested}
            onLanguage={(language) => setRecommendation((state) => ({ ...state, language }))}
            onShuffle={() => refreshFeed(true)} onLiveFailure={setFallback} onRefresh={() => refreshFeed()} onRegion={(region) => update({ region })} onRetryLive={() => {
              liveService?.clearCache();
              setFallback('');
              setShuffle(false);
            }} shuffle={shuffle && !route.query} onWatch={watch} actions={actions} />
        )}
        {route.page === 'watch' && route.id && (
          <Watch key={route.id} id={route.id} known={known} context={watchContext} guest={guest} live={live}
            region={preferences.region} autoplay={preferences.autoplay} {...playback}
            onAutoplay={(autoplay) => update({ autoplay })} onSelect={selectVideo} actions={actions} />
        )}
        {(route.page === 'feed' || route.page === 'shorts') && (
          <Feed key={route.page} shorts={route.page === 'shorts'} guest={guest} {...playback}
            autoplay={preferences.autoplay} onAutoplay={(autoplay) => update({ autoplay })} actions={actions} />
        )}
        {route.page === 'manual' && <Manual {...playback} />}
        {isTikTokPage(route.page) && <TikTok page={route.page} />}
        {(route.page === 'favorites' || route.page === 'history' || route.page === 'playlists') && (
          <LibraryPage key={route.page} page={route.page} library={library} setLibrary={setLibrary} actions={actions} onWatch={watch} />
        )}
        {route.page === 'facebook' && (
          facebook.enabled && route.facebookView ? <FacebookArea view={route.facebookView} /> :
            <section className="empty-state">
              <h1>Facebook experiments are off</h1>
              <p>Enable experimental Facebook embeds in Settings for this browser.</p>
              <a className="secondary" href="#settings">Open Settings</a>
            </section>
        )}
        {route.page === 'settings' && (
          <Settings library={library} setLibrary={setLibrary} preferences={preferences} update={update} personalKey={personalKey} onKey={onKey}>
            <ExperimentalFeatures>
              <label className="check">
                <input type="checkbox" checked={facebook.enabled} onChange={(event) => facebook.update(event.target.checked)} />
                Enable experimental Facebook integration
              </label>
              <p>Applies to this browser. Real Facebook Guest playback is unverified.</p>
              {!facebook.saved && <p role="status">This browser could not save the experiment setting.</p>}
            </ExperimentalFeatures>
            <RecommendationSettings preferences={recommendation} update={setRecommendation} guest={guest}
              reset={() => {
                setRecommendation(resetRecommendations(library.history, library.favorites));
                setShuffle(false);
              }} />
          </Settings>
        )}
      </main>
      {playlistVideo && (
        <PlaylistDialog title={playlistVideo.title} playlists={library.playlists}
          onClose={() => setPlaylistVideo(undefined)}
          onAdd={(id) => {
            setLibrary((state) => addToPlaylist(state, id, playlistVideo));
            setPlaylistVideo(undefined);
            setToast('Saved to playlist.');
          }}
          onCreate={(name) => {
            const id = crypto.randomUUID();
            setLibrary((state) => ({ ...state, playlists: [...state.playlists, { id, name, videos: [playlistVideo] }] }));
            setPlaylistVideo(undefined);
            setToast('Playlist created.');
          }} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

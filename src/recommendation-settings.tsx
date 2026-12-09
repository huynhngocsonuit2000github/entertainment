import { useState } from 'react';
import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { collections, parseCustomCatalog } from './catalog';
import type { Collection } from './catalog';
import type { GuestFeedService } from './discovery-data';
import { readImportedFeed, saveImportedFeed, serializeFeed } from './feed-data';
import { downloadJson } from './library-data';
import type { RecommendationPreferences } from './recommendation-data';

export function RecommendationSettings({ preferences, update, reset, guest }: {
  preferences: RecommendationPreferences;
  update: Dispatch<SetStateAction<RecommendationPreferences>>;
  reset: () => void;
  guest: GuestFeedService;
}) {
  const [imported, setImported] = useState(() => readImportedFeed('feed') !== null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [resetNotice, setResetNotice] = useState(false);

  async function importCatalog(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNotice('');
    setError('');
    try {
      const videos = parseCustomCatalog(JSON.parse(await file.text()));
      if (!saveImportedFeed('feed', videos)) throw new Error('This browser could not save the catalog.');
      setImported(true);
      setNotice(`Imported ${videos.length} ${videos.length === 1 ? 'video' : 'videos'} into Guest discovery and Random Feed.`);
    } catch (failure) {
      setError(failure instanceof SyntaxError ? 'Choose a valid catalog JSON file.' :
        failure instanceof Error ? failure.message : 'The catalog could not be imported.');
    }
  }
  async function exportCatalog() {
    setError('');
    try {
      downloadJson('entertainment-catalog.json', serializeFeed(await guest.load()));
    } catch {
      setError('The active catalog could not be exported.');
    }
  }

  return (
    <>
      <section className="panel">
        <h2>Recommendations</h2>
        <p>Choose the topics you want to see more often. Your recommendations are generated in this browser from the Guest catalog.</p>
        <fieldset className="interest-list">
          <legend>Interests</legend>
          {(Object.entries(collections) as [Collection, string][]).map(([value, label]) => (
            <label className="check" key={value}>
              <input type="checkbox" checked={preferences.interests.includes(value)} onChange={(event) => {
                const checked = event.target.checked;
                update((state) => ({
                  ...state,
                  interests: checked ? [...new Set([...state.interests, value])] : state.interests.filter((key) => key !== value),
                }));
              }} />{label}
            </label>
          ))}
        </fieldset>
        <button onClick={() => {
          reset();
          setResetNotice(true);
        }}>Reset recommendations</button>
        {resetNotice && <p role="status">Recommendations reset. Your personal library is still available.</p>}
      </section>
      <section className="panel">
        <h2>Guest catalog</h2>
        <p>Import a JSON catalog to use it in Guest discovery and Random Feed.</p>
        <div className="feed-actions">
          <button onClick={exportCatalog}>Export video catalog</button>
          <label>Import video catalog<input type="file" accept=".json,application/json" onChange={importCatalog} /></label>
          {imported && <button onClick={() => {
            setNotice('');
            setError('');
            if (!saveImportedFeed('feed', null)) {
              setError('This browser could not remove the imported catalog.');
              return;
            }
            setImported(false);
            setNotice('Bundled catalog restored.');
          }}>Restore bundled catalog</button>}
        </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert" className="error">{error}</p>}
      </section>
    </>
  );
}

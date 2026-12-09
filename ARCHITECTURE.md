# Architecture

Entertainment runs entirely in the browser. React and TypeScript implement the UI, Vite builds the static site, GitHub Pages hosts it, and LocalStorage holds personal data. The app uses the official YouTube Data and IFrame APIs.

| Location | Responsibility |
| --- | --- |
| `src/app.tsx`, `src/routes.ts` | Application shell, hash routes, manual player, and active playback queue |
| `src/browse-ui.tsx`, `src/discovery.tsx` | Search and navigation, discovery views, reusable cards and grid, and the pagination observer |
| `src/discovery-data.ts` | Guest provider, category and region mappings, filtering, pagination, and queue recommendations |
| `src/youtube-data.ts` | Data API requests, regional category checks, video enrichment, expiry and error handling |
| `src/watch.tsx`, `src/player.tsx` | Watch and playback queue, shared IFrame API loader, iframe lifecycle and controls |
| `src/feed.tsx`, `src/feed-data.ts`, `src/youtube.ts` | Preserved Random Feed and Shorts, legacy catalog imports, shared video data and YouTube URL validation |
| `src/library-data.ts`, `src/library-pages.tsx` | Browser persistence, library JSON, favorite and playlist operations, and Settings |
| `public/`, `.github/workflows/` | Bundled catalogs, pull request CI, and Pages publishing |
| `tests/` | Unit and UI tests with mocked YouTube integrations and production-path smoke checks |

## Routing and discovery

The default route opens Home. Hash routing supports discovery, search, Watch, and library deep links inside the Pages project entry point. Earlier links using `#manual`, `#feed`, and `#shorts` remain valid. Public catalogs use Vite's `BASE_URL`.

Guest mode uses the existing feed import if available, otherwise it caches the bundled catalog in memory. It performs local keyword matching, category filtering, sorting on known metadata, shuffle, and pagination on a stable snapshot. Results are deduplicated by YouTube video ID.

Live mode requests regional popular charts and falls back to a category search when a chart is unavailable. Explicit keyword searches use `search.list` with the video type and embedding filter, then enrich IDs in a batched `videos.list` request while preserving search order. In categories the app validates regional assignability via `videoCategories.list`. Video details exclude non-embeddable, private, and known region-restricted items. Unknown playback restrictions are reported by the player. Bounded in-memory caches save repeat requests. The discovery screen debounces submitted queries, cancels superseded requests, and uses the provider's pagination cursor. A request in flight is guarded against duplicate loading.

Provider-wide request failures switch to Guest results for the current visit and show a retry action. An unavailable category falls back within that category. Guest regional preferences carry over when live discovery resumes.

## Playback and storage

Watch starts the existing shared official iframe integration. The player keeps native controls, including when the remote script fails, and handles retry, volume, fullscreen, end-of-video, and unavailable-video errors. Playback history updates when the player reports that it is playing. For in-app Watch navigation, the queue is derived from the source results. Direct Watch links can use the curated catalog for metadata and related videos. YouTube and the browser determine when embeds and autoplay are permitted.

The existing per-feed import keys `entertainment:imported:feed` and `entertainment:imported:shorts` remain readable. The personal library uses `entertainment:library:v1`. It stores a deduplicated recently watched list, favorites, playlists, searches and preferences. Validated imports replace the personal library while leaving the catalog imports and API key in their own storage. Live metadata carries a 29-day expiry and is discarded when an expired entry is read. The video reference can still be opened. The optional personal API key uses a separate browser storage key and is excluded from exported library JSON.

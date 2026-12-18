# Architecture

Entertainment runs entirely in the browser. React and TypeScript implement the UI, Vite builds the static site, GitHub Pages hosts it, and LocalStorage holds personal data. The app uses the official YouTube Data and IFrame APIs.

| Location | Responsibility |
| --- | --- |
| `src/app.tsx`, `src/routes.ts` | Application shell, hash routes, manual player, and active playback queue |
| `src/browse-ui.tsx`, `src/discovery.tsx` | Search and navigation, discovery views, reusable cards and grid, and the pagination observer |
| `src/discovery-data.ts`, `src/catalog.ts` | Guest provider, manifest and catalog validation, filtering, pagination, and Watch queue helpers |
| `src/recommendation-data.ts`, `src/recommendation-settings.tsx` | Deterministic local ranking, exposure and feedback, preferences, and catalog import/export |
| `src/youtube-data.ts` | Data API requests, regional category checks, video enrichment, expiry and error handling |
| `src/watch.tsx`, `src/player.tsx` | YouTube Watch and playback queue, IFrame API loader, iframe lifecycle and controls |
| `src/facebook/` | Facebook-specific routes, catalog validation and ranking, library, and native Meta embeds |
| `src/experimental.tsx` | Browser-local opt-in flags for experimental providers |
| `src/feed.tsx`, `src/feed-data.ts`, `src/youtube.ts` | Preserved Random Feed and Shorts, legacy catalog imports, shared video data and YouTube URL validation |
| `src/library-data.ts`, `src/library-pages.tsx` | Browser persistence, library JSON, favorite and playlist operations, and Settings |
| `public/`, `.github/workflows/` | Bundled catalogs, pull request CI, and Pages publishing |
| `tests/` | Unit and UI tests with mocked YouTube integrations and production-path smoke checks |

## Experimental TikTok provider

The `VITE_EXPERIMENTAL_TIKTOK` build flag guards TikTok hash routes and sidebar links. The provider requests its own catalog through `BASE_URL` while a TikTok route is active. The official player iframe is recreated per video and retry. Its message handler requires the exact TikTok origin and current iframe source, then validates supported payloads before updating the player or queue. A timeout handles missing initialization or stalled buffering. Playing events update provider history and a completion event can advance the finite queue.

TikTok data uses `entertainment:tiktok:v1` for catalog overrides, favorites, history, and recommendation signals. It reuses the local ranking and exposure logic with provider-specific IDs and a stable queue between refreshes. [Catalog and playback verification](docs/tiktok-guest.md)

## Routing and discovery

The default route opens Home. Hash routing supports discovery, search, Watch, and library deep links inside the Pages project entry point. Earlier links using `#manual`, `#feed`, and `#shorts` remain valid. Public catalogs use Vite's `BASE_URL`.

Guest mode uses the existing feed import if available. Otherwise it loads `public/catalogs/index.json` and the seven collections under the Vite base path. Bundled JSON is validated and cached in memory. Existing `feed.json` stays available for resolving metadata on legacy Watch links. Random Feed uses the active Guest catalog and Shorts keeps its separate source.

Guest discovery matches words against titles, channels, categories and tags, filters by category, collection and language, and paginates a stable list. Guest Home ranks unseen results first, learns from watch and favorite evidence and topic choices, and reserves every fourth position for a less represented topic when an equally fresh candidate is available. Shuffle uses a seeded ordering. The list keeps its ranking while further pages load. Refresh rebuilds it using the latest local signals. Not Interested hides that ID from local discovery. IDs are unique across bundled collections and custom uploads.

Interests, language, recent impressions, category watch counts, and hidden IDs are saved under `entertainment:recommendations:v1`. The player reports watch activity once per video session, including across reconnects. Reset clears the profile and ignores pre-reset library signals until new activity occurs. The separate personal library stays readable and exportable.

Live mode requests regional popular charts and falls back to a category search when a chart is unavailable. Explicit keyword searches use `search.list` with the video type and embedding filter, then enrich IDs in a batched `videos.list` request while preserving search order. In categories the app validates regional assignability via `videoCategories.list`. Video details exclude non-embeddable, private, and known region-restricted items. Unknown playback restrictions are reported by the player. Bounded in-memory caches save repeat requests. The discovery screen debounces submitted queries, cancels superseded requests, and uses the provider's pagination cursor. A request in flight is guarded against duplicate loading.

Provider-wide request failures switch to Guest results for the current visit and show a retry action. An unavailable category falls back within that category. Guest regional preferences carry over when live discovery resumes.

## Playback and storage

Watch, Paste Video URL, Random Feed, and Shorts use the shared YouTube iframe integration. The player starts with YouTube's privacy-enhanced embed. If the frame reports a load error or the attached IFrame API times out waiting for readiness, the first attempt retries once with the standard embed. If YouTube reports an HTML5 error during playback, the player reloads near the last position recorded by the IFrame API. If that reload fails, it tries the other embed once. A remaining error offers Retry player and a direct YouTube link with the saved position when available. If only the API script fails, the iframe remains available for native playback and Retry player tries the other embed. For in-app Watch navigation, the queue is derived from the source results. Direct Watch links can use the curated catalog for metadata and related videos. YouTube and the browser determine when embeds and autoplay are permitted.

The existing per-feed import keys `entertainment:imported:feed` and `entertainment:imported:shorts` remain readable. The personal library uses `entertainment:library:v1`. It stores a deduplicated recently watched list, favorites, playlists, searches and preferences. Validated imports replace the personal library while leaving the catalog imports and API key in their own storage. Live metadata carries a 29-day expiry and is discarded when an expired entry is read. The video reference can still be opened. The optional personal API key uses a separate browser storage key and is excluded from exported library JSON.

## Experimental provider boundary

Facebook uses the `#facebook` namespace. Only the top-level router, sidebar slot, and Settings section connect it to the shared app. Its enable flag is stored under `entertainment:experimental:facebook` and defaults to off. With the flag off, a Facebook route renders an opt-in message before the catalog or any Meta iframe mounts. Other providers can use their own route, catalog, key, and sidebar section.

The Facebook catalog combines the static Vite-base-relative JSON files under `public/facebook/` with browser imports. Permalinks are normalized and deduplicated by content type and ID. The separate `entertainment:facebook:library:v1` record holds imported entries, favorites, and recently opened links. Curated entries win when the same link is imported again. Feedback from opens and favorites informs discovery ranking, while the Watch queue keeps the order it had when the item was selected.

The Facebook iframe uses Meta-hosted Video Player and Embedded Posts URLs. The interface owns the attempt timeout, error messages, retry, and original permalink. Meta owns native media controls. The browser’s iframe load event cannot establish playback or identify a restriction inside the frame. History records an intentional open and the app leaves autoplay-next and programmatic playback to integrations with verified event APIs. The isolated Playwright proof in `tests/manual/` remains available for external testing. [Meta references and manual verification](docs/facebook-guest.md)

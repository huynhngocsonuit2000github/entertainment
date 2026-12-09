# Architecture

Entertainment is a static React and TypeScript application. Vite serves source for development and builds the production site. The application runs in the browser and uses public JSON and the official YouTube IFrame API.

| Location | Responsibility |
| --- | --- |
| `src/main.tsx` | React startup and global stylesheet |
| `src/app.tsx` | Hash navigation and manual YouTube player form |
| `src/youtube.ts` | YouTube host, protocol, URL, and video ID validation |
| `src/player.tsx` | Shared IFrame API loader, player lifecycle, controls, and errors |
| `src/feed.tsx` | Feed and Shorts UI, sampling, navigation, and import/export |
| `src/feed-data.ts` | Feed validation, queue helpers, base-relative URLs, and LocalStorage |
| `public/` | Bundled feed and Shorts JSON catalogs |
| `tests/` | Unit tests, mock-player UI and lifecycle tests, and build preview checks |
| `.github/workflows/` | Pull request CI and GitHub Pages deployment |

## Navigation and data

The default page opens YouTube Feed. The `#manual`, `#feed`, and `#shorts` hashes keep browser history and refresh inside the same GitHub Pages entry point. Development uses `/`. Production builds and previews use `/entertainment/`. The feed URL joins Vite's `BASE_URL` with the JSON filename.

Feed JSON is normalized into video entries and deduplicated by ID. Refresh and category changes sample up to ten shuffled entries. Navigation wraps and the ended event advances the queue when enabled. Imports are stored independently under `entertainment:imported:feed` and `entertainment:imported:shorts`. Unavailable storage leaves an imported library usable during the current visit. Invalid stored data falls back to the bundled catalog.

## Playback

Each player starts an official YouTube iframe with its page origin and a cross-origin referrer policy. A shared loader requests the IFrame API for custom controls and end-of-video events. The iframe can offer its native controls during a script failure. Each player owns the iframe and destroys the API instance on unmount. Player callbacks update status and report YouTube error codes. The UI offers retry after a failure and a direct YouTube link for the current video. Browser and YouTube restrictions govern playback and embedding availability. The bundled JSON feeds are curated catalogs.

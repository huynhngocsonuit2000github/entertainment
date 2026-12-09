# Entertainment V10

Entertainment is a frontend-only YouTube discovery and playback app. Open Home to browse the curated catalog, search, and watch videos without an account or API key.

[Open Entertainment](https://huynhngocsonuit2000github.github.io/entertainment/)

## Browse and watch

- Home and Explore offer category filters, lazy-loaded thumbnails, shuffle or refresh, and automatic pagination with a Load more button.
- Search looks through the selected source. The search box suggests recent queries from this browser. Submit a query to search, then sort by relevance, upload date, or view count.
- Watch opens the official YouTube IFrame player with playback controls, a queue, related videos, and an autoplay-next option. Use Watch on YouTube if the owner has disabled embeds. Browser autoplay policy may require pressing Play inside the video.
- Shorts plays the bundled curated Shorts catalog in a vertical player. Use Next and Previous, Up and Down outside controls, scroll beside the iframe, or swipe on the navigation controls. The Shorts feed options support refresh, JSON import and export, and restoring the bundled catalog.
- Paste Video URL accepts standard YouTube watch, share, Shorts, live, embed, and Music links. Random Feed preserves the original shuffled queue of up to ten videos and the separate feed import.
- History tracks videos that report playback through the IFrame API. Favorites, custom playlists, playback preferences, theme, region, and search history live in this browser. Settings can export a personal library JSON or replace the library with an import. API keys and the two feed imports are excluded from the personal library export.

## Guest and live discovery

Guest mode opens by default. It searches the bundled `public/feed.json` or the catalog imported through Random Feed. The finite catalog has limited categories and metadata. Fields such as upload dates, channel names, durations, and view counts appear where the catalog supplies them. Region changes affect live requests. The Shorts module always uses its dedicated curated catalog or a user import.

To enable live search and popular videos, enable **YouTube Data API v3** for a Google Cloud project and create an API key. Set **Application restrictions** to **Websites**, and **API restrictions** to **Restrict key → YouTube Data API v3**. Allow only your deployment origin and any development origins you use, such as `https://huynhngocsonuit2000github.github.io/*`, `http://localhost:5173/*`, and the local preview origin when needed. Cross-origin requests typically send the origin as the referrer, so a path-only restriction on `/entertainment/` can prevent requests from working. Add production restrictions before deploying the key. [Google Cloud API key restrictions](https://cloud.google.com/api-keys/docs/add-restrictions-api-keys)

For personal use, save the key in **Settings → Discovery**. Saving a personal key enables Live Discovery and stores the key in this browser. You can disable Live Discovery without removing the key. For a build-time key, copy `.env.example` to `.env.local` and set `VITE_YOUTUBE_API_KEY`. Users can then enable live discovery in Settings. The Pages workflow accepts the optional GitHub Actions secret with the same name.

Vite embeds build-time keys in the public JavaScript, including keys passed via GitHub Actions secrets. Personal keys are visible to the browser and its developer tools. Use an API-restricted, website-restricted key. Keep key values out of version control.

The app submits live keyword searches only after explicit submission and a short debounce. It cancels obsolete requests in the browser and caches successful responses briefly. YouTube quota, unavailable categories, invalid keys, and network failures can return the user to matching Guest results. Discovery follows YouTube's regional category and embedding availability. Search and popular charts use the official Data API, and Shorts stays curated.

Catalog imports accept an array or an object with a `videos` array. Entries may be YouTube IDs, YouTube URLs, or objects with an `id` or `url`, optional `title` and `category`, and optional `channel`, `duration` (`m:ss` or `h:mm:ss`), `views`, and `publishedAt`.

## Development and deployment

Use Node.js 24 LTS and npm. Run `nvm use` if you use nvm.

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:production
npm run preview
```

Development uses `/`. Production builds and previews use `/entertainment/`. URLs such as `/entertainment/#search?q=music`, `/entertainment/#watch/jNQXAC9IVRw`, and `/entertainment/#shorts` support direct entry and refresh on GitHub Pages.

Pull requests into `main` run CI. Pushes to `main` validate and deploy automatically. See [architecture](ARCHITECTURE.md) and the [deployment runbook](docs/deployment.md).

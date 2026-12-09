# TikTok Guest Mode verification

Entertainment uses TikTok's single-video Embed Player at `https://www.tiktok.com/player/v1/{id}`. TikTok determines whether the video is public, embeddable, and available in the viewer's region. Entertainment's curated catalog, recommendations and queue are local. The queue uses one official iframe at a time. TikTok playlist URLs, profiles, photos, LIVE and shortened share links are outside the supported URL format. [TikTok Embed Player](https://developers.tiktok.com/docs/en/embed-player) · [TikTok video embeds](https://developers.tiktok.com/doc/embed-videos/)

The experiment defaults to off. A regular build hides the sidebar group and routes the TikTok hashes to Home. The flag is a build setting. The Pages workflow uses the default.

## Catalog format

The app automatically requests `public/catalogs/tiktok.json` through the Vite base path when an enabled TikTok page opens. Import accepts the same object or a plain array. The `videos` array supports the following fields.

| Field | Meaning |
| --- | --- |
| `id` | TikTok video ID as a string to preserve precision |
| `url` | Full HTTPS TikTok permalink ending in `/@creator/video/{id}`. Either `id` or `url` is required. If both are present, their IDs must match. |
| `title` or `caption` | Verified caption or display title |
| `creator`, `category`, `language` | Creator, category, and a two- or three-letter language code such as `vi` |
| `tags`, `thumbnail` | An array of tags and an HTTPS thumbnail URL when available |

Import deduplicates by ID, drops sharing parameters from permalinks, and leaves the active catalog in place when validation fails. ID entries use the official player URL if no original permalink is available. An imported catalog applies only in that browser. Import can support a manual test before a catalog change, while the release check below requires a populated bundled catalog.

## Before enabling the feature by default

1. On a network authorized to access TikTok, open the official documentation and confirm the player URL, options, commands and event payloads. Check TikTok documentation for any official playlist embed capability separately. The app's queue uses single-video embeds.
2. Find public video permalinks through TikTok or creator-published references. Start with at least 10 distinct candidates. Favor Vietnamese comedy, entertainment, food, travel, technology, gaming, facts, animals, lifestyle, and music. Record the original permalink and only metadata supplied by the source.
3. Put the candidates in the bundled catalog in a temporary checkout. Run Node.js 24 and the following commands. Use a fresh browser profile with zero TikTok cookies, no TikTok account session, and no Entertainment LocalStorage. Use a normal browser with its autoplay policy intact.

   ```sh
   npm ci
   VITE_EXPERIMENTAL_TIKTOK=true npm run build
   npm run preview
   ```

4. Open `http://localhost:4173/entertainment/` and select **TikTok Feed** from the sidebar. Check that the page automatically loads the bundled videos with no paste, import, login, API key, or token. Verify the 9:16 player and catalog labels.
5. For at least 10 distinct IDs, observe the video picture moving and its playback time advancing for at least two seconds. When autoplay stays paused, use **Play video** and repeat with the native Play control. Record the ID, source URL, region, browser/version, visible sign-in state, autoplay or click, measured time advance, and result. An iframe HTTP status or ready event alone provides no playback evidence.
6. Confirm Next and Previous and wraparound, Up and Down, wheel beside the frame, and mobile swipes on the surrounding controls. Let a video reach its end with **Autoplay next** checked and confirm the next video starts or presents Play. Uncheck it and repeat. Test native and external play/pause and mute/unmute. Cross-origin iframe input is handled by TikTok, so perform app gestures on the surrounding controls.
7. Reload and check that favorites, played history, interests and Not Interested feedback persist. Check Shuffle, Refresh, Reset recommendations, category filters, pagination, individual URL add, import, export, removal, and default restoration. On a narrow phone viewport, check the sidebar, frame, controls and horizontal overflow.
8. Try an off-domain URL and a known unavailable public permalink. Confirm URL validation, an unavailable state or bounded timeout, and Retry. To reproduce timeout, block only the iframe request in browser devtools while leaving the app accessible. Confirm the app stops showing Loading and its feed controls remain usable.
9. Exclude private, deleted, unavailable, login-gated or non-embeddable items from the default catalog. Include only confirmed guest-playable entries, aiming for 100. Keep the flag off by default until the 10-video gate passes. Save screenshots and sanitized browser diagnostics and record the actual number verified.
10. After an approved release enables the flag, repeat the fresh-browser checks on the deployed Pages URL. Confirm YouTube Watch and Shorts still work in the same release. [Production site](https://huynhngocsonuit2000github.github.io/entertainment/)

## Current evidence

The Cloud proxy denied the official documentation, player, and production hosts. A fresh Chromium proof started with zero cookies and reported `ERR_TUNNEL_CONNECTION_FAILED` for the iframe. It received no player events and observed no advancing media. **0 default videos are verified.** The bundled catalog is empty. Automated tests use synthetic catalog fixtures and mocked iframe messages for application behavior. Direct TikTok protocol compatibility, guest playback and playlist support remain unverified.

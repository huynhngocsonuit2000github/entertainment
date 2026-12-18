# Progress

## Interrupted YouTube playback

- The shared player can reconnect from the last recorded position on an HTML5 error during playback. Recovery stops after one reload and one attempt with the other embed.
- Regression tests exercise recovery, timestamps, late callbacks, and the retry limit. The Cloud proxy rejects direct YouTube requests, so real playback remains unverified.

## YouTube embed recovery

- Watch and Paste Video URL use the same recovery path for a blocked or stalled YouTube iframe. Retry preserves the video and its playback settings.
- Regression coverage exercises embed switching, provider errors, the direct link, and resubmitting a pasted URL. Real playback is unverified because the Cloud proxy rejects YouTube requests.

## Player diagnostics (pending validation)

- Added observable frame load and initialization status for Facebook and TikTok, plus official TikTok error codes when reported.
- Diagnostics do not establish the cause of network failures or verify Guest playback. No changes to embed origins, access controls, or feature flags.

## V12 experimental Facebook integration

- Added Facebook discovery, Videos, Reels, Posts, Paste URL, favorites, and opened-link history behind a browser-local Settings switch that defaults to off.
- Added five publisher-linked entries and validated JSON import and export. Recommendations and the playback queue are local to the Facebook provider.
- The earlier fresh-session browser probe was blocked by the Cloud proxy. Real guest playback remains unverified. See [the manual checklist](docs/facebook-guest.md).

## V11 Vietnamese discovery

- Guest Home ranks the Vietnamese-first catalog from local activity and interests. Category and language filters, feedback, shuffle, refresh, and reset are available without an account.
- Bundled collections include source references. The release tests check catalog validation, cross-collection deduplication, recommendation signals, and production asset paths.
- Direct YouTube requests were blocked in the implementation environment. Catalog metadata is backed by recorded listings and publisher references. Current YouTube playback and availability are unverified.

## Experimental TikTok integration

- Added the opt-in TikTok sidebar routes, curated feed, player controls, and local catalog, favorites, history, and recommendations.
- Mocked player tests exercise origin and source validation, playback state, completion, feed navigation, and timeouts. The separate Chromium playback proof was blocked by the Cloud proxy. The default catalog has no verified entries, and the flag defaults to off. [Owner verification checklist](docs/tiktok-guest.md)

## V10 discovery platform

- Home opens with the curated Guest catalog. Explore, search, Watch, and the browser-local library are available without setup.
- Live YouTube Data API v3 discovery is opt-in and falls back to curated results on service failure. Settings supports a personal key or an optional restricted build-time key.
- Manual playback, Random Feed, and Shorts use the existing IFrame integration and retain their entry points and catalog formats.
- Unit and UI suites cover local and live discovery, pagination and deduplication, playback routes and lifecycle, and library persistence. The production smoke test loads the built JavaScript, CSS, and both catalogs from the Pages base path.
- Check the CI and deployment runs linked below for release results. The mocked player suite verifies lifecycle and controls.

## YouTube playback recovery

- The official embed loads independently of the API script used by the external controls. A failed or stalled player provides a retry and a direct link to the current video.
- Regression tests cover the embed URL, API failure, retry, and a player that never reports readiness.

## Initial import

- Baseline: `personal-media-player-v8.zip`. Its package declares `8.0.0`, and the interface displays V8.
- Imported the source and bundled catalogs into the repository root. Added hash navigation, feed export, LocalStorage persistence, testing, and GitHub Actions workflows.
- GitHub Pages is configured to use GitHub Actions. The `github-pages` environment allows deployments from `main`.
- GitHub Actions runs record remote validation and deployment status. Automated playback tests use a mock of the IFrame API.

[Actions runs](https://github.com/huynhngocsonuit2000github/entertainment/actions)

# Changelog

## Interrupted YouTube playback

- Reconnect after a YouTube HTML5 playback error and resume near the last position. Retry with the other official embed if the first reconnect fails.
- Include the saved position in the direct YouTube link after an error and ignore late state events from the failed player.

## YouTube embed recovery

- Start Watch and pasted URLs with YouTube's privacy-enhanced embed and retry with the standard embed if initialization fails.
- Highlight Watch on YouTube when the embed or its controls fail. Pressing Play again in Paste Video URL restarts the current video.

## Player diagnostics (pending validation)

- Added observable frame load and initialization status for Facebook and TikTok, plus official TikTok error codes when reported.
- Diagnostics do not establish the cause of network failures or verify Guest playback. No changes to embed origins, access controls, or feature flags.

## 12.0.0

- Added opt-in experimental Facebook discovery, video and post embeds, and a vertical Reel view.
- Added Facebook permalink entry, a next/previous queue, local ranking, favorites, opened-link history, and catalog JSON import and export.
- Added a five-entry source-backed starter catalog and a reproducible manual Guest Mode checklist. Real guest playback remains unverified.

## 11.0.0

- Added Vietnamese-first Guest recommendations from locally stored activity, interests, and feedback.
- Split the bundled catalog into seven collections and retained the video source and metadata references.
- Added local language filtering, Not Interested, separate Shuffle and Refresh controls, recommendation reset, and custom catalog import and export.
- Preserved Watch, Random Feed, Shorts, manual playback, the personal library, and optional live YouTube discovery.

## 10.0.0

- Added discovery-first Home and Explore, category and region controls, paginated search, and Guest and optional live YouTube sources.
- Added hash-linked Watch pages, playback queues, personal history, favorites, custom playlists, and library JSON import and export.
- Upgraded curated Shorts with a viewport-height vertical player, wheel and touch navigation, and shared favorites and playback preferences.
- Kept manual YouTube URL playback, the shuffled Random Feed, and independent catalog imports and exports.
- Added optional API key configuration, quota and embedding error handling, and automated discovery and deployment coverage.

## YouTube playback

- Load the YouTube iframe immediately and attach the IFrame API when available.
- Request playback after manual form submission and show retry and direct YouTube actions when needed.

## Initial repository import

- Imported the supplied Personal Media Player V8 source, including manual playback, curated Feed and Shorts libraries, and the existing responsive dark interface.
- Added hash navigation and configured production assets and feeds for the GitHub Pages project path.
- Added feed export, browser-local persistence for imported libraries, and a control to restore the bundled catalog.
- Improved YouTube IFrame script error cleanup and retry behavior.
- Added Node.js 24, a dependency lockfile, linting, automated tests, pull request CI, and validated Pages deployment from `main`.

## Experimental TikTok integration

- Added opt-in Discovery, Feed, Favorites and History, URL playback, and catalog management for TikTok.
- Added a vertical official player with validated playback messages, navigation, autoplay controls, retry, and timeout handling.
- Kept the feature flag off by default and the bundled catalog empty pending fresh-browser playback verification.

# Experimental Facebook embeds

Facebook starts off in each browser. Enable it in **Settings → Experimental features** to expose the Facebook sidebar and routes. Setting this flag makes the app available for testing. Real Guest playback remains unverified.

## Embed mechanisms

- Meta’s Relay documentation uses `www.facebook.com/plugins/video.php` for a published Facebook video. Entertainment requests that iframe for video permalinks, and tests Reels through the same experimental adapter with a vertical frame. [Meta Relay example](https://github.com/meta/relay/blob/eaa7a9e5fbaaf99f56bb45120385ea0425175cf4/website/docs/principles-and-architecture/videos.mdx) · [Meta Embedded Video Player](https://developers.facebook.com/docs/plugins/embedded-video-player/)
- Public post permalinks use the Meta Embedded Posts iframe, `www.facebook.com/plugins/post.php`. Meta controls which content is visible in the frame. [Meta Embedded Posts](https://developers.facebook.com/docs/plugins/embedded-posts/)
- Meta also documents tokenless post and Reel oEmbed in its WordPress plugin. That reference fetches the embed HTML server-side. The Entertainment app requests Meta iframes directly and keeps backend services, tokens, and account sign-in outside its architecture. [Meta oEmbed reference](https://github.com/meta/meta-embeds-for-wordpress/tree/948c1a0807f4dca37d8c58ec729df06ecb6dfcca)
- Live video permalinks with a video ID use the standard video adapter. Active broadcasts and their guest restrictions remain unverified. Next and Previous are manual. Facebook iframe loading does not provide confirmed playback, end-of-video, or sign-in events to the app. History records links deliberately opened in Entertainment.

Direct https URLs for `facebook.com/watch/?v=…`, `facebook.com/<page>/videos/<id>/`, `facebook.com/reel/<id>/`, and `facebook.com/<page>/posts/<id>/` are accepted. Use the original permalink after opening shortened or share links. Browser privacy settings, removal, privacy restrictions, region restrictions, and Meta availability may affect the iframe. The timeout detects a missing browser load event. The UI keeps Retry embed and Open on Facebook available even when a browser reports a frame load for an unavailable embed.

## Catalog and local data

The starter catalog has **five source-backed entries**, two videos and three Reels. Two Reels are Vietnamese technology demos. The other entries are Meta developer talks and a science Reel. The sources are publisher links. Current public availability and actual playback are unverified for all five.

- [Meta Relay developer video](https://github.com/meta/relay/blob/eaa7a9e5fbaaf99f56bb45120385ea0425175cf4/website/docs/principles-and-architecture/videos.mdx) and [Meta Infer Mobile@Scale talk](https://github.com/meta/infer/blob/ceed22966a411b2ac6b054595040fd8e4f2158d2/website/blog/2016-04-07-mobileatscale-london-talk.md)
- [CuongIT Auto Video Gen demo](https://github.com/Cuongyd196/auto-video-gen/blob/86cda98a59b1126bd5e95b6839e87ee67b9fd396/README.md) and [CuongIT Remotion demo](https://github.com/Cuongyd196/remotion-cuongit-template/blob/206b4b73ba6b04fab802ad8a2ee1381461bd0892/README.md)
- [Mente en Órbita publisher release log](https://github.com/efrencuenta245-web/mente-en-orbita/blob/02a9c795fdcc25d8d2faddbe2b6d9ac0fcb94057/publicados.md)

Discovery combines the curated files in `public/facebook/` with links imported or saved on this device. Local rankings use categories from opened and favorited links. The Facebook catalog is independent of Facebook’s personalized News Feed. A catalog can be a JSON array or an object with an `items` array. Entries accept a permalink string or an object with `url` and optional `title`, `category`, `publisher`, and HTTPS `source`. Import merges new IDs into the local catalog. Export downloads the combined catalog. Facebook’s toggle, imported items, favorites, and opened-link history are local to the browser and separate from YouTube and other providers.

## Manual Guest Mode checklist

1. Open the [deployed app](https://huynhngocsonuit2000github.github.io/entertainment/) in a fresh browser profile with an empty Facebook cookie jar. Use the browser’s normal privacy configuration and leave Facebook signed out.
2. Confirm Facebook starts off. Visit `#facebook` directly and confirm the opt-in message appears. In Settings, enable experimental Facebook. Open Facebook discovery and confirm the five catalog entries are available across the video and Reel views.
3. Open a standard video and a Reel whose publisher lists them as public. Press the native Play control. Observe actual motion and an advancing time indicator for several seconds, and confirm a sign-in prompt does not stop playback. An iframe load or HTTP response alone does not pass this check.
4. Open a known public post and verify the actual post appears. Try a private or removed link and check that no playback success is reported. Retry or use the original-link fallback. To test live video, repeat the actual playback check while the public broadcast is live.
5. At a mobile viewport, open a Reel and check its vertical frame, Next and Previous, and the native fullscreen control if it appears. At desktop size, focus the selected Reel and test Up/Down and scroll over the navigation controls.
6. Save a favorite and open multiple links. Verify Facebook Favorites and History after reload. Test Shuffle and Refresh. Export a catalog, re-import it, and check for duplicates. Paste an invalid host and confirm the app rejects it before creating an iframe.
7. Disable the feature in Settings and confirm Facebook navigation and embeds stay off after reload. Confirm YouTube Home, Watch, and Shorts remain usable. Record actual playback separately for video, Reel, posts, and live.

## Results and browser compatibility

The earlier isolated Chromium proof started each case with zero cookies. Meta iframe and oEmbed requests and direct browser access to GitHub Pages failed with `ERR_TUNNEL_CONNECTION_FAILED`. The published Cloud configuration rejected requests for Meta egress. Actual external playback, sign-in behavior, and availability of each starter entry remain **NOT VERIFIED**. The integration’s desktop and mobile smoke tests use a mocked Meta iframe and local production build. These tests establish app behavior in Chromium and leave actual Facebook and other browser results open.

The standalone external proof remains available in `tests/manual/` and is outside the production bundle. Use Node.js 24, Chromium, and a locally available Playwright installation:

```sh
FACEBOOK_POC_PLAYWRIGHT=/absolute/path/to/playwright-core/index.mjs \
FACEBOOK_POC_CHROMIUM=/usr/bin/chromium \
node tests/manual/facebook-guest.mjs
```

Set `FACEBOOK_POC_ARTIFACTS` for a specific output directory. Optional `FACEBOOK_POC_VIDEO_URL`, `FACEBOOK_POC_REEL_URL`, `FACEBOOK_POC_POST_URL`, and `FACEBOOK_POC_LIVE_URL` values select individual public permalinks. The proof takes screenshots and reports browser diagnostics and observed media timing.

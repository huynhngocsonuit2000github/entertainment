# Facebook Guest playback verification

The V12 proof of concept runs outside the Entertainment application. Its browser can request the Meta embed and look for the native Play control. A passing video result requires the underlying media time to advance. Each attempt starts with an isolated Chromium context, an empty cookie jar, and no account, app key, or access token.

## Meta mechanisms reviewed

- Meta’s Relay documentation embeds a published Facebook for Developers video through `www.facebook.com/plugins/video.php`. The proof requests that same public permalink through the iframe player. Current player behavior and native fullscreen remain unverified. [Meta Relay example](https://github.com/meta/relay/blob/eaa7a9e5fbaaf99f56bb45120385ea0425175cf4/website/docs/principles-and-architecture/videos.mdx) · [Meta Embedded Video Player](https://developers.facebook.com/docs/plugins/embedded-video-player/)
- Meta’s WordPress reference documents tokenless oEmbed for Facebook post and Reel permalinks. The reference fetches `graph.facebook.com/v25.0/oembed_post` and `graph.facebook.com/v25.0/oembed_video` from the WordPress server, then renders the embed through Meta’s SDK in the browser. The proof separately tries the public endpoints with a browser-origin request and credentials omitted. Frontend-only support, CORS, SDK playback events, and signed-out playback remain unverified. [Meta’s tokenless oEmbed reference](https://github.com/meta/meta-embeds-for-wordpress/tree/948c1a0807f4dca37d8c58ec729df06ecb6dfcca) · [Meta oEmbed Read](https://developers.facebook.com/docs/features-reference/oembed-read/)
- The proof requests `plugins/post.php` using the post permalink published in the Meta reference. It also tests the regular video iframe with a Reel permalink from its publisher’s release log. The Reel iframe request is a compatibility probe. [Meta Embedded Posts](https://developers.facebook.com/docs/plugins/embedded-posts/) · [Publisher Reel release log](https://github.com/efrencuenta245-web/mente-en-orbita/blob/02a9c795fdcc25d8d2faddbe2b6d9ac0fcb94057/publicados.md)
- Live playback requires a public event that is still live and a browser observation during that event. The initial run had no confirmed live event. Programmatic controls, watch progress, and automatic next require documented playback events that work in Guest Mode. [Meta player API](https://developers.facebook.com/docs/plugins/embedded-video-player/api/)

Meta’s direct developer pages, the player and post endpoints, the Graph endpoints, and the Entertainment production URL were blocked by the Cloud proxy. The Cloud Runtime network change was rejected because the published configuration disallows access. The Meta-owned references above were readable through GitHub. The proxy failure happened before Facebook could reveal a sign-in prompt, privacy restriction, availability error, or native controls.

## Observed results

| Check | Result | Evidence |
| --- | --- | --- |
| Fresh isolated Chromium context | PASS | Zero cookies before every browser attempt |
| Invalid link on the proof page | PASS | An off-domain permalink was rejected before creating an iframe |
| Public video iframe and Reel probe | BLOCKED | Both requests failed with `net::ERR_TUNNEL_CONNECTION_FAILED` |
| Actual Facebook video and Reel playback | NOT VERIFIED | No advancing media clock or native Play control was observed |
| Post iframe and browser-origin tokenless oEmbed | BLOCKED | Requests failed before Meta returned a response |
| Livestreams, native fullscreen, unavailable-content handling, and player events | NOT VERIFIED | No authenticated or guest playback result was available |
| Facebook navigation, catalog browsing, queue, and watch history | BLOCKED | Release work is gated on actual Guest playback |
| Verified default catalog | BLOCKED | 0 verified entries. The proof permalinks are test candidates |
| Existing Entertainment behavior | PASS | 64 automated tests, type checking, lint, and production-path smoke tests passed. Real Chromium exercised desktop and mobile Guest browsing, pagination, favorites, Watch iframe setup, and Shorts layout |
| Production browser access | BLOCKED | The first request to the production URL failed with the same tunnel error |

The V11 Pages workflow succeeded independently of the browser probe. V12 has no production deployment. [V11 deployment](https://github.com/huynhngocsonuit2000github/entertainment/actions/runs/48235028668)

## Catalog and application boundary

A future verified release can bundle separate video and Reel JSON catalogs with a canonical Facebook permalink, content type, category, publisher, and only metadata verified from that source. No test candidate qualifies for the default catalog until it plays in a signed-out browser. Published favorites and watch history need provider-specific identifiers. Actual watch history should use a verified playback event. The proof lives in `tests/manual/` and is outside Vite’s build inputs and public assets.

## Run the proof

Use Node.js 24, Chromium, and a locally available Playwright installation. Playwright can live in a separate temporary directory. The proof serves a static HTML page on loopback for the test and closes that listener when it finishes.

```sh
FACEBOOK_POC_PLAYWRIGHT=/absolute/path/to/playwright-core/index.mjs \
FACEBOOK_POC_CHROMIUM=/usr/bin/chromium \
node tests/manual/facebook-guest.mjs
```

The command prints the screenshots and browser diagnostics directory. Set `FACEBOOK_POC_ARTIFACTS` for a specific output directory. Set `FACEBOOK_POC_VIDEO_URL`, `FACEBOOK_POC_REEL_URL`, `FACEBOOK_POC_POST_URL`, or `FACEBOOK_POC_LIVE_URL` to try a different public permalink. Playback timing comes from the real browser. The proof uses no mocks.

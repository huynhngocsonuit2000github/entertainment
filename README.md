# Entertainment

Entertainment is a Vietnamese-language web application for playing YouTube links, shuffling a curated feed, and browsing Shorts in a vertical player. It uses React, TypeScript, Vite, and the official YouTube IFrame API. The supplied source archive identifies itself as Personal Media Player V8.

[Production website](https://huynhngocsonuit2000github.github.io/entertainment/)

## Local development

Use Node.js 24 LTS and npm. If you use nvm, run `nvm use` from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. To validate changes and serve the production build locally, run:

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:production
npm run preview
```

Open the preview URL with the `/entertainment/` path. Keep the path when opening `#manual`, `#feed`, or `#shorts` directly.

## Using the feeds and player

- **YouTube Player** accepts watch, share, Shorts, live, embed, and YouTube Music links. **Phát** requests autoplay. Use the play button inside the video if the browser requires another click.
- **YouTube Feed** and **YouTube Shorts** sample up to ten distinct videos from the selected category. Refresh / Shuffle generates a fresh sample. Next and Previous wrap around. In Shorts, Up and Down navigate when focus is outside the controls.
- Feed playback requests browser autoplay and can advance on the ended event. Browser policy may require pressing Play. Availability and embedding permissions are controlled by YouTube and video owners. If the player reports a loading or playback error, choose **Tải lại trình phát** to retry or **Xem trên YouTube** to open the current video directly.
- Import replaces the current tab's library and stores it in that browser when LocalStorage is available. The two libraries are independent. Export downloads the full active library. **Khôi phục feed mặc định** reloads the bundled library and removes the saved import.
- Bundled libraries live in `public/feed.json` and `public/shorts.json`. They are curated catalogs. Imports accept a top-level array or an object with a `videos` array. Entries may be ID strings, YouTube URL strings, or objects with an `id` or `url` and optional `title` and `category`.

```json
{
  "videos": [
    { "id": "jNQXAC9IVRw", "title": "Me at the zoo", "category": "Entertainment" }
  ]
}
```

## Delivery

Pull requests into `main` run CI. Pushes to `main` run validation and deploy through GitHub Actions. The deployment workflow also supports manual runs from `main`.

See [AGENTS.md](AGENTS.md) for the Codex workflow, [ARCHITECTURE.md](ARCHITECTURE.md) for implementation details, and the [deployment runbook](docs/deployment.md) for GitHub Pages setup and verification.

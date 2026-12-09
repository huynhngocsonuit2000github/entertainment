# GitHub Pages deployment

The repository publishes the static `dist/` artifact from `main` to the following URL.

[Production website](https://huynhngocsonuit2000github.github.io/entertainment/)

## Repository setup

1. Open **Settings → Pages**. Under **Build and deployment → Source**, select **GitHub Actions**.
2. Under **Settings → Environments → github-pages**, open **Deployment branches and tags**. Select **Selected branches and tags**, then add a deployment branch rule for `main` if it is missing.
3. Under **Settings → Actions → General**, ensure the repository permits the official GitHub Actions used by the workflows.
4. Open **Actions → Deploy GitHub Pages → Run workflow**, select `main`, and run it. Pushes to `main` also trigger deployment.

For optional live discovery, add the restricted `VITE_YOUTUBE_API_KEY` as a GitHub Actions repository secret before the build. Vite writes the key into the public JavaScript bundle. Configure the key's website and API restrictions as described in [README](../README.md). The default Guest path remains available with an empty build key.

The deploy job requests `pages: write` and `id-token: write`. It uses the `github-pages` environment and publishes a validated build. The workflow skips builds started manually against other branches or tags. Pull request CI has read-only contents access.

## Verify a release

1. Open **Actions → Deploy GitHub Pages**, select the run for the deployed commit, and confirm that both jobs succeeded.
2. Open the production site. Confirm that its JavaScript and CSS load under `/entertainment/assets/` and that `catalogs/index.json`, all files it lists, `feed.json`, `shorts.json`, and the two `facebook/` catalogs return JSON from the same project path.
3. Open `/entertainment/#watch/jNQXAC9IVRw` and `/entertainment/#shorts`, then refresh each route. Confirm the Watch and Shorts pages reopen on the same project path.
4. To verify real playback, start a known embeddable video and observe playback in the IFrame. For live discovery, enable it in Settings with an authorized key and submit a keyword search.

[GitHub Pages settings](https://github.com/huynhngocsonuit2000github/entertainment/settings/pages)
[Deployment workflow runs](https://github.com/huynhngocsonuit2000github/entertainment/actions/workflows/deploy.yml)

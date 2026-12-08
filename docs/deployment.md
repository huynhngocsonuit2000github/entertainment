# GitHub Pages deployment

The repository publishes the static `dist/` artifact from `main` to the following URL.

[Production website](https://huynhngocsonuit2000github.github.io/entertainment/)

## Repository setup

1. Open **Settings → Pages**. Under **Build and deployment → Source**, select **GitHub Actions**.
2. Under **Settings → Environments → github-pages**, open **Deployment branches and tags**. Select **Selected branches and tags**, then add a deployment branch rule for `main` if it is missing.
3. Under **Settings → Actions → General**, ensure the repository permits the official GitHub Actions used by the workflows.
4. Open **Actions → Deploy GitHub Pages → Run workflow**, select `main`, and run it. Pushes to `main` also trigger deployment.

The deploy job requests `pages: write` and `id-token: write`. It uses the `github-pages` environment and publishes a validated build. The workflow skips builds started manually against other branches or tags. Pull request CI has read-only contents access.

## Verify a release

1. Open **Actions → Deploy GitHub Pages**, select the run for the deployed commit, and confirm that both jobs succeeded.
2. Open the production site. Confirm that its JavaScript and CSS load under `/entertainment/assets/` and that `feed.json` and `shorts.json` return JSON from the same project path.
3. Open `/entertainment/#shorts`, refresh, and confirm the Shorts tab is still selected. If manually verifying playback, use an embeddable video and observe playback in the IFrame.

[GitHub Pages settings](https://github.com/huynhngocsonuit2000github/entertainment/settings/pages)
[Deployment workflow runs](https://github.com/huynhngocsonuit2000github/entertainment/actions/workflows/deploy.yml)

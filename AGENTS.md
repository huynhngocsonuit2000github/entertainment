# Codex development instructions

Follow this process for every feature request.

1. Read this file, `ARCHITECTURE.md`, and `PROGRESS.md`.
2. Inspect the existing implementation and reproduce the relevant behavior.
3. Identify affected components, dependencies, and compatibility requirements before editing.
4. Create a feature branch from current `main` and implement the requested feature.
5. Preserve existing behavior, UI, playback controls, and storage compatibility except where the request changes them.
6. Add or update focused automated tests. Mock the external YouTube API.
7. Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:production`.
8. Update the applicable documentation, `PROGRESS.md`, and `CHANGELOG.md`.
9. Push the feature branch and open a pull request against `main`.
10. Merge only when authorized and after all required checks pass.
11. Allow the GitHub Actions workflow to deploy from `main`.
12. Verify the workflow run and public website when accessible. Report any inaccessible, pending, or failed checks accurately.

Keep the application frontend-only and compatible with the GitHub Pages project path. Use the official YouTube IFrame API and respect YouTube embedding controls. Keep dependencies focused and protect existing imports. Exclude archives, credentials, dependencies, and generated files from Git. Report real video playback only after observing it in a browser.

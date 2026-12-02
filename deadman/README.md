# Dead Man's Draw — Piapot Saloon

A browser duel for the Six-Shooter rules. Two gunslingers, or you against the Saloon Keeper, on a walnut pegboard. No server and no accounts. It is a static site, a home-screen app, and it plays offline after the first load.

Pass & play hides each pick behind a handoff. The Saloon Keeper uses the House Drop: on a tied draw of 7 or more, only the Keeper fires. Chips, if you want them, stay in this browser.

## Play locally

```bash
npm ci
npm run dev
```

The dev server listens on port 4317. `npm test` runs the rules engine, including a seeded Monte Carlo (a fair duel splits about 50/50; the house wins about 55–56%). `npm run build` typechecks and writes the site to `dist/`.

## Publish with GitHub Actions

The workflow in `.github/workflows/pages.yml` tests, builds, and deploys on every push to `main`.

1. Push this project to a public GitHub repository.
2. In the repo, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main`, or run the **Deploy to GitHub Pages** workflow by hand.
5. The site is served at `https://<user>.github.io/<repo>/`.

Asset URLs are relative (`base: './'`), so the same build works at a project subpath and at a domain root. You do not set the repository name at build time.

The first deployment needs the `github-pages` environment. GitHub creates it when Pages is set to Actions. If the deploy job waits for a reviewer, approve it once under **Settings → Environments**.

## Publish by uploading the files

Use this when you do not want Actions to deploy for you.

```bash
npm ci
npm test
npm run build
```

Upload the **contents** of `dist/` (the files inside it, including `index.html`, `assets/`, `icons/`, and `.nojekyll`). Two ways:

- **Branch.** From a clean checkout, publish `dist/` as the root of a `gh-pages` branch. [peaceiris/actions-gh-pages](https://github.com/peaceiris/actions-gh-pages) and `npx gh-pages -d dist` both do that. Then **Settings → Pages → Deploy from a branch → `gh-pages` / root**.
- **Drag and drop.** If your host has an upload box, give it the files inside `dist/`. GitHub's own "upload a folder" flow is the branch method above.

Do not upload the `dist` folder as a nested directory. `index.html` has to sit at the site root the Pages URL points at.

## Phone and home screen

The layout is mobile-first. On a narrow screen the board is wider than the glass: swipe it, or jump to North, the street, or South. Cards scroll sideways. Pass & play uses a full-screen handoff so the first player’s card is not on the page when the phone is passed.

iPhone: open the site in Safari, tap **Share**, then **Add to Home Screen**. The manifest, icons, and service worker are what make that a standalone app that still opens offline. Older iOS Safari is in scope: the build targets Safari 14, skips `dialog` and other newer surfaces, and turns animation off when the system asks for reduced motion. Sound uses the Web Audio API and stays silent if that API is missing.

## The board and the type

The pegboard is the Piapot Saloon layout: rounds won, a six-chamber cylinder, open and cover, spare pegs, Ten Paces, the tie plaque, and the Six-Shooter numbers burned onto the two figures. Red in the laser file is a hole. Here those holes take the pegs.

[Rye](https://fontsource.org/fonts/rye) by Astigmatic is self-hosted (no call to Google Fonts) under the SIL Open Font License. The license text is `public/fonts/Rye-OFL.txt`.

## Rules engine

`src/engine/` is the game, with no DOM. `src/ui.ts` only shows what the engine already decided. Tests cover the hit table, Quick Draw, Aim, Fan, cover, range, ties, the House Drop, wounds, overflow, and downs.

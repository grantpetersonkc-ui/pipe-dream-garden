# Pipe Dream Garden

A calm, offline vine puzzle for iPhone. Connect each seed to its matching flower with a vine of **exactly** the length shown on the seed, and fill every cell.

## Files to host
`index.html`, `manifest.json`, `sw.js`, `icon-512.png`, `icon-192.png`, `apple-touch-icon.png`. The `tools/` folder is only for development.

## Put it on your iPhone
1. Create a GitHub repo, upload the files above to the root, then go to **Settings → Pages**, set Source to "Deploy from a branch", choose `main` and `/ (root)`, and save. Wait a minute for the `https://<you>.github.io/<repo>/` URL.
2. Open that URL in **Safari** on the iPhone.
3. Tap **Share → Add to Home Screen → Add**.
4. **Open it once from the home-screen icon while you're online.** iOS gives home-screen apps separate storage from Safari, so this first launch is what caches the game for the app. After that it works fully offline.

Progress is saved on the device in the home-screen app. It won't carry over from progress made in a Safari tab.

**Updating:** after changing any file, bump `VERSION` in `sw.js` (for example `pdg-v2`). The phone picks up the new version the next time you open the app while online. Close and reopen it once more to see the change.

## Development
- `node tools/build-levels.js` regenerates all 150 seeded levels and embeds them in `index.html`.
- `node tools/test.js` checks that every level is legal, has exactly one solution (found by an independent solve from the visible clues only), and comes out the same when regenerated from its seed.
- `node tools/make-icons.js` redraws the icons (needs Playwright).

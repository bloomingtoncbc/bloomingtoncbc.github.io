# bloomingtoncbc.org

Astro website for the Bloomington MN Christmas Bird Count (`https://bloomingtoncbc.org`), deployed to GitHub Pages. See `README.md` for page editing, annual updates, and CBC Scout link regeneration.

## Commands

| Command | Purpose / notes |
| --- | --- |
| `npm ci` | Install pinned dependencies (Node `>=22.23.4`) |
| `npm run dev` | Start local Astro dev server at `http://localhost:4321` |
| `npm run build` | Build static site into `dist/` |
| `npm run preview` | Preview built site locally (needed when generating area PDFs) |
| `npm test` | Run `node --test` unit tests |
| `node scripts/import-areas.mjs <file.kml>` | Update `src/data/circle-areas.json` from a CBC Circle Manager KML export |
| `node scripts/area-pdfs.mjs http://localhost:4321` | Regenerate `public/area-maps/area-*.pdf` and `circle.pdf` against a running preview server (requires Chrome; set `CHROME` if not on PATH) |

## Layout

- `src/pages/`: Astro and Markdown pages; file path maps to URL (`/print/[map].astro` exists only for PDF generation).
- `src/data/`: Area outlines (`circle-areas.json`), staffing (`areaStaffing.ts`), CBC Scout links (`areaScoutLinks.ts`), and generated forecast JSON (`cbc-forecast.json`, `cbc-forecast-weather-findings.json`).
- `src/scripts/`: Client map and forecast scripts (`areaMap.ts`, `cbcForecast.ts`, `ebirdLayers.ts`, `microhabitats.ts`).
- `src/consts.ts`: Navigation menu and `EBIRD_DATA_URL`.
- `public/`: Static assets including `CNAME`, `area-maps/*.pdf`, `data/mnbl-microhabitats.json`, and `effort.html` / `effort-form.js`.
- `data/cbc-forecast/bloomington-model.json`: Derived model parameters used by `.github/workflows/cbc-forecast.yml`.
- `data/microhabitats/mnbl-profiles.json`: Derived species profiles the same workflow uses to re-score `public/data/mnbl-microhabitats.json`.
- `test/`: Node test runner specs.
- Gitignored build and local state: `dist/`, `.astro/`, `.factory/`.

## Rules and invariants

- Keep `/print/` pages excluded from the sitemap (`astro.config.mjs`) and free of live eBird layers.
- Keep `redirects` in `astro.config.mjs` (`/home` -> `/`, `/cbc-forecast/weather-findings` -> `/cbc-forecast/#species-tables`) so existing links stay valid.
- After changing `src/data/circle-areas.json`, `src/data/areaStaffing.ts`, or `src/data/areaScoutLinks.ts`, regenerate `public/area-maps/*.pdf` (`npm run build`, `npm run preview`, `node scripts/area-pdfs.mjs http://localhost:4321`, then `npm run build`) and commit the PDFs.
- Keep `public/CNAME` (`bloomingtoncbc.org`) and `site` in `astro.config.mjs` in sync.
- Never commit raw Audubon CBC count tables; `data/cbc-forecast/bloomington-model.json` and `data/microhabitats/mnbl-profiles.json` store derived values only.
- Replace `public/data/mnbl-microhabitats.json` from a full microhabitat build only together with that build's profiles file (see `README.md`).

## CI and deploy

`.github/workflows/deploy.yml` builds with `withastro/action` and deploys to GitHub Pages on every push to `main` and on `workflow_dispatch`. `.github/workflows/cbc-forecast.yml` runs daily at 11:30 UTC (5:30 AM CST) on `main`, updates the forecast JSON using `lizmstanley/cbc-forecast`, re-scores `public/data/mnbl-microhabitats.json` for it with `reweather` from `lizmstanley/birdspotter-microhabitats`, pushes to `main`, and dispatches `deploy.yml`.

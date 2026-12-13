# bloomingtoncbc.org

Website for the Bloomington MN Christmas Bird Count. Built with [Astro](https://astro.build) and deployed to GitHub Pages on every push to `main`.

## Local development

```
npm install
npm run dev
```

## Editing pages

Each page is a file under `src/pages/`. The URL matches the file path, so `src/pages/count-info/maps.astro` is `/count-info/maps/`.

- Most pages are Markdown (`.md`). Edit the text directly. The `title` in the frontmatter is the banner heading.
- Google embeds (Docs, Sheets, Forms, My Maps, NOAA) are `<iframe>` tags inside the Markdown.
- The navigation menu lives in `src/consts.ts`.

## Count circle map

The Maps page draws the circle and its areas with MapLibre on an OpenFreeMap street map. Clicking an area on the map shows that area and its details, and `#area-7` in the address opens it directly. The map code is shared with the print pages in `src/scripts/areaMap.ts`.

- **Area outlines** are in `src/data/circle-areas.json`. To change them, export the map from CBC Circle Manager with **Export Map as KML**, then run `node scripts/import-areas.mjs <file.kml>`. It keeps the polygons named `Area N`, the `Full ... Circle` outline, and any other polygon as a not-counted area, and gives neighboring areas different colors.
- **Area details** (size, hotspots, minimum and ideal staffing, mode, and notes) are in `src/data/areaStaffing.ts`.
- **CBC Scout links** are in `src/data/areaScoutLinks.ts`, one per area. Each area's panel and print page shows the link as a QR code, made at build time with `qrcode-generator` at medium error correction. The link carries any area leaders' names and emails, the area's **Note for counters**, and the circle's results email, so anyone who sees the page can read them. It also sets where **Share effort** in CBC Scout sends a party's count-day effort: the `/effort` page, which opens the effort report form with the area and effort filled in. Make the links again after you change area leaders, a note, the results email, or the effort form address in CBC Circle Manager:
  1. Open https://lizstanley.com/birdspotter/cbc/manager/. If the circle isn't in this browser, use **Restore Backup** with your latest backup file.
  2. In **Edit Circle Info**, check that **How counters send their effort** is **Web form or site**, with the address `https://bloomingtoncbc.org/effort#{area},{participants},{foot_hours},{foot_miles},{car_hours},{car_miles}`.
  3. For each area, open it, click **Share Area**, tick **Leave out phone numbers** if it shows, click **Copy Link**, and paste the link over that area's link in `src/data/areaScoutLinks.ts`.
  4. Make the area map PDFs again (next item), since they carry the QR codes.
- **Area map PDFs** are in `public/area-maps/`, one per area plus `circle.pdf`, each made from a print page at `/print/area-7/` or `/print/circle/`. After changing outlines, details, or CBC Scout links, make them again: run `npm run build`, then `npm run preview`, then in another terminal `node scripts/area-pdfs.mjs http://localhost:4321`, then `npm run build` again and commit the PDFs. It needs Google Chrome; set `CHROME` to its path if `google-chrome` isn't on the PATH.
- **eBird layers** on the Maps page show the circle's hotspots and the last 7 days of sightings, with notable sightings in red. They load from `EBIRD_DATA_URL` in `src/consts.ts`. If it can't be reached, the map shows without them. The print pages don't show them. The code is in `src/scripts/ebirdLayers.ts`.

## Each year

1. Update `COUNT_NUMBER` and `COUNT_DATE` in `src/consts.ts`. The announcement bar and the home page countdown read from them.
   GitHub turns off a public repo's scheduled workflows after 60 days without activity, so check that the **CBC Forecast** workflow is still on: Actions > CBC Forecast > **Enable workflow**, or `gh workflow enable cbc-forecast.yml`.
2. Add a results page: copy `src/pages/results/2025.md` to the new year, update the text and the Sheets embed link.
3. Add the new year to the `Results` menu in `src/consts.ts`.
4. Update the count sheet link and embed in `src/pages/count-info/count-sheet.md`.
5. The CBC Forecast page updates itself. The **CBC Forecast** workflow (`.github/workflows/cbc-forecast.yml`) runs every morning at 5:30 AM Central. From 14 days before `COUNT_DATE` through count day, it runs [cbc-forecast](https://github.com/lizmstanley/cbc-forecast) for `COUNT_DATE` from Bloomington's model file, and re-scores the microhabitat map's species picks and weather notes in `public/data/mnbl-microhabitats.json` for that forecast with the `reweather` command from [birdspotter-microhabitats](https://github.com/lizmstanley/birdspotter-microhabitats) (pinned by `ref:` in the workflow) and the species profiles in `data/microhabitats/mnbl-profiles.json`. It checks the site still tests and builds with both new files, commits them to `main` when they changed, and starts the deploy. On other days it does nothing. A run takes a few minutes; start one by hand from the Actions tab with **Run workflow**. Set the `EBIRD_API_KEY` repository secret to add the "Seen this week" column; without it the forecast runs without eBird sightings. Until the file's `date` matches `COUNT_DATE`, the page says when the forecast will appear.
6. Refit the model file once the newest count is in the MOU's published CBC results, or after a new Audubon download (see next section).

## Microhabitat profiles file

`data/microhabitats/mnbl-profiles.json` holds per-species values derived from the Audubon download, which the daily workflow uses to re-score the microhabitat map. A full build in [birdspotter-microhabitats](https://github.com/lizmstanley/birdspotter-microhabitats) with a local Audubon download writes it as `cache/effort_adjusted_profiles_mnbl.json`, or `cache/effort_adjusted_profiles.json` when that older file already exists. After a new Audubon download, or when a full build replaces `public/data/mnbl-microhabitats.json`, copy that build's profiles file over `data/microhabitats/mnbl-profiles.json` in the same commit.

## CBC Forecast model file

`data/cbc-forecast/bloomington-model.json` is Bloomington's model file. The daily forecast reads it with public weather, so it needs no bird counts. It holds only derived values: fitted values, the weather effects learned from nearby circles, summaries of past counts, and the date of the Audubon data for the citation. It never holds a count's species list, numbers, or counters. The Audubon download it was fitted from stays on your computer and never goes in this repo.

To refit it, on your own computer with Docker and [uv](https://docs.astral.sh/uv/), outside this repo:

1. Check out cbc-forecast at the commit the workflow pins (`ref:` in `.github/workflows/cbc-forecast.yml`), or at a newer one and update `ref:` to match. In a checkout you used before, delete `.cache/moumn/` first, so `load-cbc` fetches the newest MOU count.
2. Put the Audubon CBC raw data download in its `audubon/` folder, with the file name `circles/bloomington.toml` gives, or change `path` there. The MOU's published CBC results add the counts newer than the download.
3. Start the database, load, and fit:

   ```sh
   uv run cbc-forecast db up
   for command in load-cbc load-airport-weather load-north-snow load-lake-ice load-rivers load-land-cover; do
     uv run cbc-forecast $command --circle bloomington
   done
   uv run cbc-forecast fit-model --circle bloomington --out output/bloomington
   uv run cbc-forecast pooled-fit --circle bloomington --region US-MN --region US-WI --region US-IA \
     --model models/bloomington.json --out output/bloomington
   ```

   `fit-model` writes the model file without the weather learned from nearby circles; `pooled-fit` adds it, but only when it beats the version without weather, and it prints which. Always run both. The first `pooled-fit` run fetches the temperature before every count in the three states for the water ice estimate, about 6,350 requests half a second apart, and keeps them in `.cache/iemre/`, so later runs read the cache.

4. Copy `models/bloomington.json` over `data/cbc-forecast/bloomington-model.json` here.
5. Copy cbc-forecast's `results/species_weather_findings.json` over `src/data/cbc-forecast-weather-findings.json` here, from the same commit. It holds only effect sizes, never a count's own values. The CBC Forecast page merges it into a "Weather that matters" column in the species tables, in words only. An input the page has no name for fails the build; add it to `TERM_NAMES` in `src/scripts/weatherFindings.ts`, named so it reads as more of the input.
6. Update the pooled fit's circles, counts, and scores in "How it works" in `src/pages/cbc-forecast.astro` from what `pooled-fit` printed and `output/bloomington/pooled_fit.json` (the scores with forecast weather are `stand_ins` and `without_weather` under `forecast.chances.scores` and `forecast.numbers.scores`), and the circle count wherever else the CBC Forecast pages name it (search for `187`). If it left the pooled fit out, take that paragraph out. Check the water ice paragraph against `forecast.water_ice` in `pooled_fit.json`: `is_estimable` says whether still and moving water each take the estimate. Update the gull ratios in the same section from `median_ratio_similar` under `model.past.totals.gulls` in the model file (`low`, `middle`, and `high` are the mildest, middle, and coldest thirds).

## Analytics

To turn on Google Analytics 4 for every page, set `GA_MEASUREMENT_ID` in `src/consts.ts` to the measurement ID (`G-...`). Empty turns it off. The tag loads only in production builds.

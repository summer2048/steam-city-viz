# City of Steam

**English** · [中文](README_CN.md)

**[Visit City of Steam](https://summer2048.github.io/steam-city-viz/) · [Go straight to the map](https://summer2048.github.io/steam-city-viz/#map)**

Explore a hand-drawn city built from 124,146 Steam games. Follow the balloon as the skyline grows year by year, then wander through neighborhoods of 285 Steam tags. Save games and tags you like and use them to plan a game or find something to play.

The site works in desktop and mobile browsers. Switch between English and Chinese at any time. Data comes from [FronkonGames/steam-games-dataset](https://huggingface.co/datasets/FronkonGames/steam-games-dataset).

![The Game Tag Atlas at night with the 2018–2024 release timeline](docs/screenshots/atlas-street.jpg)

## Your first visit

The same five buttons stay at the top in every scene. Start anywhere. **How to explore** on the title screen introduces the whole visit. Open **Guide** for the current scene or choose **All routes** to return to the overview.

1. **Prologue and Skyline** — Scroll to watch the city grow, or jump to Skyline for the whole view.
2. **Tag Map** — Select a block to zoom in, a building to enter, then a cover to see game details. The ♡ on a building card saves its tag. The ♡ on a cover saves that game.
3. **Plan a game or Find a game** — In Plan, add Cozy to Farming Sim to compare the results. In Find, try Stardew Valley and Hollow Knight together and open a recommendation to see why it fits.

[See the mobile layout](docs/screenshots/mobile.jpg) · [Preview the map guide](docs/screenshots/guide.jpg)

### Prologue and Skyline

Scroll down and a hot-air balloon carries you from 1997 to 2026 while the city is built, one year at a time. The Skyline stop shows the whole city at once.

| What you see | What it means |
| --- | --- |
| One window | 10 games |
| A lit window | Games with at least 10 reviews (review count measures attention, not players) |
| A gold window | The top 1% by review count: 1,241 games that together hold 80% of all reviews |
| A cluster of towers | Every game released that year |
| Scaffolding in 2026 | The full year, projected from January's pace |

Search for a game you played to find its window, or show only the golden 1%. Reviews were collected only up to about May 2025, so the newest towers look darker than the real city; the Skyline says so.

### Game Tag Atlas

Each pavilion represents a Steam tag. Nearby pavilions form a block. Open Farming Sim and select 2018, then 2024. The pavilion grows in place as its annual releases rise from 14 to 194.

#### Reading the map

| Look at | What it shows |
| --- | --- |
| Horizontal position | Farther right means a higher share of the tag’s 2018–2024 releases reached 500 reviews, adjusted for release year |
| Vertical position | Higher up means a larger share of those games came out in 2022–2024 |
| Building size | Releases with that tag in the selected year, on a common logarithmic scale |
| Timeline bars | Distinct releases across the city, or releases with the selected tag when a pavilion is open. One game can belong to several tags |

Drag or play the **2018–2024** timeline. Select a year to see its recorded count. Between years, **≈** marks a linear estimate from the two adjacent annual counts. Pavilion positions and both axes stay fixed as the year changes.

#### Exploring and saving favorites

- Drag to pan and use the wheel to zoom. On a phone, drag with one finger and pinch with two. Choose **Fit** to see the whole city.
- Open a block to see its pavilions. Select a building to follow white routes to related tags and browse up to 48 of its most-reviewed games. The cover mosaic spans all release years. Size covers by reviews, rating, list price, playtime, owners or estimated gross.
- Search for a tag, pavilion or game. Hover over a pavilion for a statistical summary. Open **Metric definitions** for details. The × in the upper left or Esc clears the selection without moving the camera.
- Tap ♡ to save a favorite. On desktop you can also drag buildings, pavilion cards and covers into **Liked**. Your browser stores these likes locally for both Plan and Find.

#### From sunrise to nightfall

The sun is already up in 2018, reaches its highest point around 2021 and sets in 2023. By 2024 the city is lit for the night. Shadows turn with the sun and are shortest at noon. The map reuses 20 illustrated lamp designs at 235 sites chosen by the density of nearby pavilions. Busy streets have more double-arm lamps, while remote stretches can be unlit. The posts stay visible by day and light up as night falls.

Pause the timeline to hold the year while watching gannets dive, resurface and take off again. **Pause motion** in the upper right stops both the timeline and the ambient animation.

Birds, clouds and boats animate independently at up to 60 frames per second. During playback, buildings update about 10 times per second, dropping to about 6 on phones that struggle to keep up. Panning, zooming and scrubbing bypass this limit. Actual frame rates depend on the device.

### Planning and finding games

**Plan a game** asks how a lane is doing, where a lane is one tag or a combo of tags.

- Build the lane from cards: search for a tag, or drag or click tags in from Liked; drag a card back out to keep it. A liked game dragged in becomes the benchmark, and a click adds any of its tags.
- *Try adding* suggests only tags that still leave enough games to judge (at least 40 from 2018–2024, with at least 5 successes), tinted pale blue when adding the tag lifts the success rate and pale peach when it lowers it. Tags that would leave too little data are greyed out.
- The lane page gives year-adjusted success against the market with a 95% range, how crowded the lane is getting, a blue / red ocean call for single tags, companion tags, store-page practice and the games that made it.
- **Compare plans** sets up to three plans side by side by price tier and number of languages, with bootstrap ranges.
- Success can mean 500+ reviews, 200k+ owners (top of the owner band) or an estimated $1M gross.

**Find a game** recommends games from your likes.

1. *Choose your favorites* holds up to five games and any number of tags as cards, starting from Liked. Choose what matters: similar gameplay, rated as well or better, similar price, hidden gems, more of the tags.
2. Six picks, each carrying at least one of the tags (any game when there are none).
3. Click a pick to see why it was chosen, item by item. Picks can be dragged to Liked or back into step 1.

Every Plan and Find view has its own link (`#map/studio/…`), and so does a selected pavilion (`#map?tag=…`).

| Prologue | Skyline | The whole atlas |
| --- | --- | --- |
| ![Prologue](docs/screenshots/timeline.jpg) | ![Skyline: the whole city, 1997–2026](docs/screenshots/skyline.jpg) | ![The Game Tag Atlas, whole map](docs/screenshots/atlas.jpg) |
| **A pavilion** | **Plan a game** | **Find a game** |
| ![Farming Sim open, with its covers and routes](docs/screenshots/pavilion.jpg) | ![Planning a Farming Sim game](docs/screenshots/plan.jpg) | ![Find a game from two favorite games](docs/screenshots/find.jpg) |

### Data and methods

`data.html` (not linked from the main page; open it by its address) has charts for the headline numbers, niches, distributions and games, how each number is computed, what this data cannot tell you, and a CSV download for every table.

## Running it

The easiest way is the [live site](https://summer2048.github.io/steam-city-viz/). To run it locally there is nothing to install; you only need Python:

```bash
python scripts/serve.py
```

On macOS and Linux use `python3`. Open <http://localhost:8765> or [go straight to the map](http://localhost:8765/#map). If a change doesn't show, force-reload with Ctrl+Shift+R.

`serve.py` pins the MIME types the site needs: on Windows, plain `python -m http.server` can serve `.js` as `text/plain`, and browsers then refuse to load the modules. Pushes to `main` deploy `site/` to GitHub Pages (`.github/workflows/pages.yml`).

## Layout

```
site/                    The site: fully static, no build step, no third-party libraries
  index.html             Prologue, Skyline and the Game Tag Atlas
  data.html              Data and methods
  js/city.js             Prologue and Skyline; hands over to the atlas
  js/draw.js             Hand-drawn helpers (balloon, clouds) and shared strings
  js/tag-atlas.js        The atlas page: side panel, search, pavilions, blocks, covers
  js/guide.js            Route overview and scene-specific guides
  js/tag-time.js         Year playback and annual release bars
  js/tag-map-view.js     The atlas map: camera, pavilions, labels, routes, picking
  js/tag-terrain.js      Ground: the elevated terrain mesh in WebGL, baked chunks as the fallback
  js/tag-projection.js   The bent ground projection; js/tag-routes.js lays streets and door paths on it
  js/tag-life.js         Map life: animals, sun and shadows, clouds and cloud shadows, the balloon, blossom
  js/tag-sea.js          The sea: boats, whales, dolphins, swells and glints; js/tag-birds.js, the seabirds
  js/studio.js           Top bar, Liked sidebar, Plan a game and Find a game
  js/gamedb.js           Per-game queries: year-adjusted success, lanes, plans, recommendations
  js/datapage.js         The data page (with js/lens.js)
  data/                  Preprocessed data (below)
scripts/                 Data, map and art-kit build scripts
artkit/                  Art kits: tag-atlas/ for the atlas; batch-01…08 for the retired district map
docs/screenshots/        Screenshots in this README
```

Kept for reference but no longer linked:
- the original Toronto district map: `js/districts.js`, `js/toronto.js`, `js/models.js`, `js/sprites.js`, `site/sprites/` and `models.html` (old `#map?view=districts` links open the atlas);
- an early cover wall: `wall.html`, with `js/main.js`, `js/layouts.js` and `js/wall.js`;
- `artkit.html`.

`js/explore.js` was the district map's toolbar; a few of its helpers are still shared.

## Data files

| File | Used by | Contents |
| --- | --- | --- |
| `site/data/cols.bin` + `meta.json`, `names.json` | Prologue, data page | Numeric columns per game (release date, reviews, list price, positive share, genre, cover colour…), names and cover URLs |
| `site/data/city.json` | Prologue | Per-year statistics and the 2026 projection |
| `site/data/ext.bin` + `ext.json`, `detail/` | Data page | Tags, genres, platforms, play modes, languages, owner ranges; descriptions and developers (512 games per file) |
| `site/data/tag-atlas/atlas.json` | Atlas | The 285 pavilions (place, figures, block, related tags), the terrain and the axes |
| `site/data/tag-atlas/annual.json` | Atlas | Annual release counts by tag and citywide. Rebuild from local game lists with `python scripts/tag_years.py` |
| `site/data/tag-atlas/navigation.json` | Atlas | Streets, entrances, animal walks, slopes and building shadows |
| `site/data/tag-atlas/*.webp`, `mesh/`, `sprites/` | Atlas | Baked ground, terrain mesh tiles, and the hand-drawn pavilions and props |
| `site/data/tag-atlas/games.json` + `groups/`, `stats.json`, `covers/` | Atlas | Every game a pavilion holds (83,115, every year), each pavilion's games by reviews, its hover figures, and the covers shown first |
| `site/data/studio/games.json` + `meta.json` | Plan, Find | The per-game table they query (83,353 games, 9.5 MB, loaded on first use) and tag families |
| `site/data/studio/offmap.json` | Atlas search | The 238 tagged entries no pavilion holds, so search can explain them |
| `site/data/diorama.json`, `lod*.webp` | Retired | The district map's genre layout; the cover wall's thumbnail atlases |

Covers the atlas doesn't ship load from Steam's CDN, so seeing them needs an internet connection.

## Rebuilding the data

The data is in the repository, so you normally don't need to rebuild it.

**Prologue and data page.** Install the dependencies and download the dataset. The parquet file's tag column is empty and it has no discount percentage; both exist only in `games.csv` (401 MB), so keep both files in `data_raw/`.

```bash
pip install pandas pyarrow pillow numpy requests
mkdir -p data_raw work
curl -L -o data_raw/games.parquet https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/data/train-00000-of-00001.parquet
curl -L -o data_raw/games.csv https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/games.csv
```

```bash
python scripts/fetch_thumbs.py data_raw/games.parquet work
python scripts/build_data.py data_raw/games.parquet work site/data
python scripts/build_city.py data_raw/games.parquet site/data/city.json
python scripts/build_extra.py data_raw/games.parquet data_raw/games.csv site/data
```

`fetch_thumbs.py` downloads every cover (about 6 minutes). `build_extra.py` alone refreshes the data page's columns and game details without the covers.

**Atlas games, Plan and Find.** These use the per-game table built by [Steam Galaxy](https://github.com/summer2048/steam-galaxy-viz); point the scripts at a checkout of it. The first refills the pavilions and their hover figures without touching the map; the second copies the table Plan and Find query:

```bash
python scripts/build_tag_games.py --galaxy ../steam-galaxy-viz
python scripts/build_studio.py --galaxy ../steam-galaxy-viz --out site/data/studio
```

**The atlas map.** `scripts/build_tag_atlas.py`, with the `tag_*.py` modules, plans the blocks, streets, footpaths, ground, terrain and scenery. It needs the production art pack and its catalog, which are not in the repository, plus the Galaxy export. `scripts/verify_tag_atlas.py` audits the shipped map.

On Windows, run the scripts with `python -X utf8 …`; otherwise printing names that contain ™ or ® raises an encoding error.

## Hand-drawn art

The art is generated piece by piece from written prompts, one transparent sprite per building or prop, all in one isometric angle and light. The atlas's pavilions and props come from a production art pack; the pieces added since, and the environment art (ground, shorelines, street furniture), live in `artkit/tag-atlas/` with their full prompts (`街坊与岸线素材.md`). `build_tag_atlas.py` places all of them into `site/data/tag-atlas/sprites/`.

The `artkit/batch-01`…`08` kit belongs to the retired district map: ChatGPT drew its 64 components from the prompts in [`artkit/PROMPTS.md`](artkit/PROMPTS.md), and [`artkit/INTEGRATION.md`](artkit/INTEGRATION.md) records how they were wired in. Its original images are in [`artkit-output.zip` on Releases](https://github.com/summer2048/steam-city-viz/releases/download/artkit-raw-v1/artkit-output.zip), and `scripts/artkit_sprites.py` turns them into `site/sprites/`.

## Definitions

- **Review count**: positive plus negative reviews, a measure of attention. It is neither sales nor player count.
- **Collection dates**: the dataset doesn't state them, so both are read from the data and recorded in `scripts/snapshot.py`. Store data runs to 2026-01-31. Reviews, owners and playtime were collected only up to about 2025-05-31, so the 17,062 games released after that show 0 reviews, and every review-based figure leaves them out.
- **Price**: the dataset records the price on the collection day, when a third of games were on sale. `scripts/prices.py` rebuilds the list price from the discount, and the whole site uses list prices.
- **Tags**: voted by players. Only 67% of games have tags, newer games less often, and tagged games already get more attention, so tag figures are for comparing tags with each other.
- **Year-adjusted success**: each game is compared with the success rate of its own release year across the market (2018–2024). A lane's ratio is its successes over the number expected, so 1× means the same as the market; its 95% range uses Byar's approximation.
- **Enough data**: a lane needs at least 40 games from 2018–2024 and at least 5 successes before Plan judges it.
- **Owners** are the top of SteamSpy's owner band. **Estimated gross** is owners × list price, before Steam's cut and discounts, so both are upper bounds.

## Notes

Unofficial project. Game covers are copyright of their respective publishers.

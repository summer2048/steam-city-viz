# City of Steam

**English** · [中文](README_CN.md)

An interactive, hand-drawn city built from 124,146 Steam games. A scroll-driven prologue builds the city one release year at a time; then the **Game Tag Atlas** turns 285 Steam tags into a map of pavilions you can stroll through, plan a game against, or use to find something to play. Desktop browsers, in English or Chinese. Data comes from [FronkonGames/steam-games-dataset](https://huggingface.co/datasets/FronkonGames/steam-games-dataset).

**Live site: <https://summer2048.github.io/steam-city-viz/>** (open it in a desktop browser)

![The Game Tag Atlas at street level](docs/screenshots/atlas-street.jpg)

## What's on the site

The switch at the top right of every page has three stops: **Prologue**, **Skyline** and **Tag Atlas**. Under the atlas hang its three modes, **Stroll · Plan · Find**. EN / 中文 sits beside it.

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

Each pavilion is one Steam tag. **Across**: the share of the tag's 2018–2024 games that reached 500 reviews, adjusted for release year. **Up**: the share of those games released in 2022–2024. Nearby pavilions share a block; streets, footpaths, hills, and a sea with islets, boats and birds make up the rest of the town.

**Stroll** is the map itself.

- Drag, scroll or pinch to move. Hover a pavilion for its figures: games across every year, share of new releases, 500-review rate, average positive rating, median reviews and list price, and its most-reviewed game. Terms marked * are explained under the map.
- Select a pavilion to open it: its two map figures, related tags joined by white street routes, and its 48 best-known games as a cover mosaic. Covers can be sized by reviews, rating, list price, playtime, owners or estimated gross. A pavilion holds its tagged games from every year (Farming Sim opens with Stardew Valley), while its place on the map is measured on 2018–2024 releases.
- Hover a block to list its pavilions; open it to see them up close. The × at the map's top left or Esc leaves a block or lets go of a pavilion (so does clicking the selected pavilion again), and the camera stays where it is.
- Search finds tags, pavilions and games. The few tagged entries no pavilion holds (mostly software) still turn up, marked "not on the map", with the reason.
- The map is alive: the balloon from the prologue, animals on the streets, boats, whales and seabirds at sea, drifting clouds and their shadows, shadows that turn with the sun, glints on open water, chimney steam at middle distance and blossom in close views. **Pause motion** stops all of it.

**♥ Liked**, the sidebar on the left, collects tags and games for the other two modes. Drag a pavilion card, a cover or a building held on the map onto it, or tap a ♡. Likes stay in this browser.

**Plan a game** asks how a lane is doing, where a lane is one tag or a combo of tags.

- Build the lane from cards: search for a tag, or drag or click tags in from Liked; drag a card back out to keep it. A liked game dragged in becomes the benchmark, and a click adds any of its tags.
- *Try adding* suggests only tags that still leave enough games to judge (at least 40 from 2018–2024, with at least 5 successes), tinted pale blue when adding the tag lifts the success rate and pale peach when it lowers it. Tags that would leave too little data are greyed out.
- The lane page gives year-adjusted success against the market with a 95% range, how crowded the lane is getting, a blue / red ocean call for single tags, companion tags, store-page practice and the games that made it.
- **Compare plans** sets up to three plans side by side by price tier and number of languages, with bootstrap ranges.
- Success can mean 500+ reviews, 200k+ owners (top of the owner band) or an estimated $1M gross.

**Find a game** recommends games from your likes.

1. *Recommend based on* holds up to five games and any number of tags as cards, starting from Liked. Choose what matters: similar gameplay, rated as well or better, similar price, hidden gems, more of the tags.
2. Six picks, each carrying at least one of the tags (any game when there are none).
3. Click a pick to see why it was chosen, item by item. Picks can be dragged to Liked or back into step 1.

Every Plan and Find view has its own link (`#map/studio/…`), and so does a selected pavilion (`#map?tag=…`).

| Prologue | Skyline | The whole atlas |
| --- | --- | --- |
| ![Prologue](docs/screenshots/timeline.jpg) | ![Skyline: the whole city, 1997–2026](docs/screenshots/skyline.jpg) | ![The Game Tag Atlas, whole map](docs/screenshots/atlas.jpg) |
| **A pavilion** | **Plan a game** | **Find a game** |
| ![Farming Sim open, with its covers and routes](docs/screenshots/pavilion.jpg) | ![Plan a game: Deckbuilding + Rogue-lite](docs/screenshots/plan.jpg) | ![Find a game from three liked games](docs/screenshots/find.jpg) |

### Data and methods

`data.html` (not linked from the main page; open it by its address) has charts for the headline numbers, niches, distributions and games, how each number is computed, what this data cannot tell you, and a CSV download for every table.

## Running it

The easiest way is the [live site](https://summer2048.github.io/steam-city-viz/). To run it locally there is nothing to install; you only need Python:

```bash
python scripts/serve.py
```

On macOS and Linux use `python3`. Then open <http://localhost:8765> in a desktop browser; `#map` skips the prologue and opens the atlas. If a change doesn't show, force-reload with Ctrl+Shift+R.

`serve.py` pins the MIME types the site needs: on Windows, plain `python -m http.server` can serve `.js` as `text/plain`, and browsers then refuse to load the modules. Pushes to `main` deploy `site/` to GitHub Pages (`.github/workflows/pages.yml`).

## Layout

```
site/                    The site: fully static, no build step, no third-party libraries
  index.html             Prologue, Skyline and the Game Tag Atlas
  data.html              Data and methods
  js/city.js             Prologue and Skyline; hands over to the atlas
  js/draw.js             Hand-drawn helpers (balloon, clouds) and shared strings
  js/tag-atlas.js        The atlas page: side panel, search, pavilions, blocks, covers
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

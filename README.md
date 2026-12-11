# City of Steam

**English** · [中文](README_CN.md)

An interactive, hand-drawn city built from 124,146 Steam games. Desktop browsers only; the site is in English by default, with a Chinese option. Data comes from [FronkonGames/steam-games-dataset](https://huggingface.co/datasets/FronkonGames/steam-games-dataset).

**Live site: <https://summer2048.github.io/steam-city-viz/>** (open it in a desktop browser)

![Toronto map: a close-up of downtown](docs/screenshots/downtown.jpg)

## What it is

The site has three parts:

1. **Timeline (the opening)**: scroll down and a hot-air balloon carries you from 1997 to 2026 while the city is built one year at a time.
2. **Game Tag Atlas**. Each pavilion represents a tag. The horizontal axis shows the year-adjusted share reaching 500 reviews. The vertical axis shows the share of 2018–2024 releases that came out in 2022–2024. Nearby pavilions form blocks of up to 20. The building-only clearance is 0.8 of a tile, with extra room behind tall facades. Long ridges and a waterfront shelf set the grade. Dirt, brick and slate footpaths follow the ground to openings in the curb. Each pavilion has one map label that changes style on hover or selection. Select a pavilion to see its survey point, related tags and game covers. “Original districts” opens the Toronto map.

   The Stroll · Plan · Find switch hanging under the Tag Atlas stop picks one of three ways in, adapted from [Steam Galaxy](https://github.com/summer2048/steam-galaxy-viz):
   - **Stroll** is the map itself. Its figures are each pavilion's two map coordinates, plus small hover cards: a pavilion's basic figures on the map, a game's figures on its cover, one for each cover-size option (reviews, rating, list price, playtime, owners, est. gross), with the one sizing the covers highlighted. Terms marked * are explained under the map. An open pavilion appears as a card (its building and name) with a grip, and covers say "Drag to Liked" under the mouse; until your first drag the card nudges toward the list. On the map itself, hold a building for a moment and drag: it lifts off as its card (a quick drag still pans, a click still opens it, Esc cancels). Drag that card, the pavilion card or any cover onto **♥ Liked**, the sidebar on the left (or onto the Liked button), or tap its ♡. The sidebar keeps each tag as a card with its building and each game as a card with its cover; whatever was just added lights up, and the Liked button counts it. Choosing is two steps: select a pavilion, and the side panel widens to show its 48 best-known games on one page under the pavilion's details, as in Steam Galaxy, so the covers never hide the map; select a cover for its details, or tap the ♡ in its corner. Cover area follows the chosen metric, and a game whose share would leave its cover too small to recognise is left out. A pavilion holds its tagged games from every release year (Farming Sim opens with Stardew Valley), while its place on the map is still measured on 2018–2024 releases. Covers can be sized by reviews, rating, list price, playtime, owners or estimated gross, but no values are printed. The few tagged entries with no pavilion tag (mostly software) still turn up in search, marked “not on the map”, with the reason.
   - **Plan a game**: pick a lane (one tag or a combo) to see its year-adjusted success against the market, how crowded it is getting, the blue / red ocean call for single tags, companion tags, store-page practice and the games that made it. The lane is built from cards: search for a tag, or drag or click tags in from Liked, and drag a card back out to keep it. A liked game dragged in (or picked under *Games you liked*) becomes the benchmark, and a click adds any of its tags. *Try adding* suggests only tags that still leave enough games to judge (at least 40 from 2018–2024, with at least 5 successes), tinted pale blue when adding the tag lifts the year-adjusted success rate and pale peach when it lowers it; the benchmark's tags carry the same tint. A tag that would leave too little data is greyed out, and so is a liked game with nothing left to add. Then compare up to three plans by price tier and number of languages, with bootstrap ranges. Success can mean 500+ reviews, 200k+ owners or an estimated $1M gross.
   - **Find a game**: step 1, *Recommend based on*, holds up to five games and any number of tags as cards. It starts from your likes; add more by searching games or tags, or by dragging cards in from Liked. Its cards can be dragged back to Liked. A pick must carry at least one of the tags (any game when there are none) and is scored against the games, by simple rules, on what you choose: gameplay, rating, price, hidden gems, and more of the tags. Step 2 gives six picks. Click one to see in step 3 why it was chosen, compared item by item, or drag it to Liked or into step 1.

   Likes stay in this browser. Every Plan and Find view has its own link (`#map/studio/…`).
3. **Data and methods** (`data.html`, not linked from the main page; open it by its address): charts for the headline numbers, how each number is computed, what this data cannot tell you, and a CSV download for every table.

| Timeline | The whole map | One district |
| --- | --- | --- |
| ![Timeline opening](docs/screenshots/timeline.jpg) | ![The whole Toronto map](docs/screenshots/map.jpg) | ![Old Town & East End, home of Adventure](docs/screenshots/district.jpg) |

## How to read the city

| What you see | What it means |
| --- | --- |
| One window | 10 games |
| A lit window | Games with at least 10 reviews (review count measures attention, not player count) |
| A ring at a building's base | The building holds games that match the current filter or lens; the number on the ring is how many match |
| A gold window | Games in the top 1% by review count (1,241 games that together hold 80% of all reviews) |
| A cluster of buildings for one year | Every game released that year |
| Scaffolding in 2026 | Full-year size projected from the first months' releases |
| A district on the map | One game genre |
| A building on the map | One or more games: the better known a game is, the closer it sits to the centre and the more likely it gets a tower of its own; small houses at the edge hold hundreds each |
| A billboard | Cycles through the district's games, better-known ones more often; click it to get a handful of games to pick from |

Windows and years in the table above refer to the opening timeline. The billboards, building rings and place names below belong to the original Toronto districts.

| Genre | District |
| --- | --- |
| Action | Entertainment District |
| Strategy | Financial District |
| RPG | University & Annex |
| Casual | Kensington & West End |
| Adventure | Old Town & East End |
| Simulation | Port Lands |
| Sports | Exhibition Place |
| Racing | Lake Shore West |
| Other | Toronto Islands |

## Running it

The easiest way is the [live site](https://summer2048.github.io/steam-city-viz/). To run it locally, there is nothing to install; you only need Python:

```bash
python scripts/serve.py
```

On macOS and Linux, use `python3` instead of `python`. Then open <http://localhost:8765> in a desktop browser.

If you changed the code and don't see the change, force-reload with Ctrl+Shift+R.

## Controls

- **Top right, on every page**: EN / 中文, then a three-stop switch: **Prologue** (the story from the start), **Skyline** (the whole city, 1997–2026) and **Tag Atlas**. While you scroll the story, its knob rides between the first two stops, and you can drag it. Under Tag Atlas hangs **Stroll · Plan · Find**: from the story it opens the atlas straight in that mode.
- **Timeline**: scroll to move forward; search for a game to find its window; or show only the gold 1%.
- **Entering the map**: click Tag Atlas (or one of Stroll · Plan · Find) at any time, or scroll to the panorama and click "Walk into the districts".
- **Tag atlas** supports dragging, scrolling and pinch zoom. Curved streets link clusters of pavilions to open courtyards. Lamp groups follow curbs, and benches and reeds occupy waterfront sites. Category labels grow more numerous towards street level. Hover over a block to list its pavilions and Steam tags. Hover over any pavilion, even while another is selected, for its basic figures (terms marked * are explained under the map): games across every year, the share of new releases, the 500-review rate, the average positive rating, median reviews and list price, and its most-reviewed game. At street scale the numbered markers follow the same order as the list. On a touchscreen, tap open ground in a block to open its directory. Select a name, pavilion or numbered group to explore. Select a paved footpath to enter. After selecting a pavilion, follow its white main-street routes to explore shared games. Neighbours can connect directly through a shared courtyard. A shared section offers a choice of destinations. Leave a block, or let go of the selected pavilion, with the × at the map's top left or Escape; clicking the selected pavilion again also lets go. The camera stays where it is. The light warms on the sun's side of the map and as the sun sinks, cloud shadows drift over land and sea, open water glints, chimneys steam at middle distance and blossom drifts in close views. The motion control pauses all of it, along with street animals, boats, seabirds, the balloon and moving shadows.
- **Original districts** (retired): the Toronto district map is no longer linked from the site, and old `#map?view=districts` links open the tag atlas. The tools below belonged to it; its code (`js/districts.js`) is still in the repository.
- **Lenses**: three buttons along the top. "Attention" is the city as is; "Well rated" rings buildings that hold games with well-supported positive reviews; "Hidden gems" rings well-reviewed games that have few reviews. Buildings never move, they only get ringed.
- **Filters**: price, release year, play modes, languages, platforms, and tags (up to three). With a filter on, every building and district shows "N of M match".
- **Billboards**: three ways to draw games — "Best known", "Hidden gems" and "Anything" — all of which respect the current filter.
- **Game card**: description, developer, tags (click a tag to add it to the filter), where the game stands among similar games, plus "Find similar", "Add to compare", "Show on map" and "Compare with games like it".
- **Comparison**: the reference group is whatever games the current filter selects. The panel shows six numbers for the group, a price-vs-reviews scatter plot, and the percentile of each game you picked within the group.
- **Copy link**: the filter, lens, current district, open card and picked games are all stored in the URL, so a link can be shared as is.

## Layout

```
site/            The site itself (fully static: no build step, no third-party libraries)
  index.html     Entry point
  data.html      Data and methods page
  js/city.js       Part 1: the timeline
  js/districts.js  Part 2: the Toronto map
  js/toronto.js    Toronto geography: shoreline, river, roads, landmark positions, districts
  js/models.js     Code-drawn building components (36 landmarks, 13 kinds of ordinary building), now a fallback and the grey-box reference
  js/sprites.js    Loads the hand-drawn art and swaps it in for the components above
  js/draw.js       Hand-drawn drawing helpers and the English/Chinese strings shared by both parts
  js/lens.js       Filters, lenses, reference-group statistics, similar games (pure computation, shared by the map and the data page)
  js/explore.js    The map's top toolbar: search, lenses, filters, share link
  js/datapage.js   Charts and tables for the data and methods page
  js/tag-atlas.js  Part 2: the Game Tag Atlas (map view in js/tag-map-view.js)
  js/tag-terrain.js     The atlas's ground: the elevated terrain mesh in WebGL, with baked chunks as the fallback
  js/tag-projection.js  The atlas's bent ground projection; js/tag-routes.js lays the streets and door paths on it
  js/tag-life.js        Life on the map: street animals, the sun and its shadows, clouds and cloud shadows, the balloon, blossom
  js/tag-sea.js         The sea: boats, whales, dolphins, swells and glints; the islets' seabirds are in js/tag-birds.js
  js/studio.js     The atlas's top bar, likes sidebar, Plan a game and Find a game
  js/gamedb.js     Queries over the per-game table: success rates, lanes, plans, recommendations (shared with Steam Galaxy's scripts/db.js)
  data/            Preprocessed data
  sprites/         Hand-drawn art for the map (generated by scripts/artkit_sprites.py)
  models.html      Overview page of every building component
  wall.html        An early cover-wall version, kept for reference (js/main.js, js/layouts.js, js/wall.js)
scripts/         Data processing and art-kit scripts
artkit/          Hand-drawn art kit: ChatGPT prompts, reference images, integration notes
output/          The original images ChatGPT drew (not in the repo; download from Releases)
docs/screenshots/  Screenshots used in this README
```

## Data files

| File | Contents |
| --- | --- |
| `site/data/cols.bin` + `meta.json` | Numeric columns per game: release date, review count, list price, positive-review share, genre, cover colour, and so on |
| `site/data/ext.bin` + `ext.json` | Columns for filtering and comparison: top 8 tags, all genres, platforms and play modes, languages, owner ranges, and so on, plus the tag table and collection dates |
| `site/data/detail/000.json` … | Description, developer and publisher per game, 512 games per file, loaded only when a card opens (about 27 MB in all) |
| `site/data/names.json` | Game names and cover URLs |
| `site/data/studio/games.json` + `meta.json` | The per-game table Plan a game and Find a game query (83,353 games, 9.5 MB, loaded on first use), tag families, and which covers the atlas ships |
| `site/data/tag-atlas/games.json` + `groups/` | Every game a pavilion holds (83,115, every year, 5.4 MB): appid, name, year, reviews, positive reviews, home pavilion, list price, median hours played, owners (band top); `groups/` lists each pavilion's games by reviews. Cover sizes and the cover hover card read only this |
| `site/data/tag-atlas/stats.json` | Each pavilion's hover figures over every year it holds: games, games with 10+ reviews, their mean positive share, median reviews, median list price, free share, most-reviewed game |
| `site/data/studio/offmap.json` | The 238 tagged entries no pavilion holds (none of their tags has one; mostly software), so the atlas's search can still explain them |
| `site/data/city.json` | Per-year statistics and the 2026 projection |
| `site/data/diorama.json` | The best-known games in each genre |
| `site/data/lod*.webp` | Cover thumbnail atlases (used only by `wall.html`) |

Full-size covers load straight from Steam's CDN, so seeing covers needs an internet connection.

## Rebuilding the data

The data is already in the repo, so you normally don't need to rebuild it. If you do:

```bash
pip install pandas pyarrow pillow numpy requests
```

```bash
mkdir -p data_raw work
```

```bash
curl -L -o data_raw/games.parquet https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/data/train-00000-of-00001.parquet
```

```bash
curl -L -o data_raw/games.csv https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/games.csv
```

The parquet file's tag column is empty and it has no discount percentage; both exist only in `games.csv` (401 MB), so download both files and keep them in the same directory.

```bash
python scripts/fetch_thumbs.py data_raw/games.parquet work
```

```bash
python scripts/build_data.py data_raw/games.parquet work site/data
```

```bash
python scripts/build_city.py data_raw/games.parquet site/data/city.json
```

```bash
python scripts/build_diorama.py data_raw/games.parquet site/data/diorama.json
```

```bash
python scripts/build_extra.py data_raw/games.parquet data_raw/games.csv site/data
```

`fetch_thumbs.py` downloads every game's cover and takes about 6 minutes. If you only want to refresh the filter columns and game details, run just the last command, `build_extra.py`; it doesn't need the covers.

The pavilions' game lists and Plan a game / Find a game use the per-game table built by [Steam Galaxy](https://github.com/summer2048/steam-galaxy-viz). To refresh them, point these scripts at a checkout of that project. The first refills the pavilions (every release year) and their hover figures without touching the map; the second copies the table Studio queries:

```bash
python scripts/build_tag_games.py --galaxy ../steam-galaxy-viz
```

```bash
python scripts/build_studio.py --galaxy ../steam-galaxy-viz --out site/data/studio
```

On Windows, run these scripts with `-X utf8` (for example `python -X utf8 scripts/build_city.py …`), otherwise printing game names that contain ™ or ® to the console raises an encoding error.

## Hand-drawn art kit

The buildings, boats and trees on the map are hand-drawn images generated with ChatGPT: one image per component, showing the same building from four sides. All 64 components are in use; any component without hand-drawn art falls back to its code-drawn version.

- Instructions and every prompt are in [`artkit/PROMPTS.md`](artkit/PROMPTS.md).
- `artkit/batch-01` to `batch-08` hold the grey-box reference images for the 64 components, 8 per batch.
- The images ChatGPT drew go in `output/batch-01` to `batch-08`, named `<component>.png`. They total 56 MB and aren't in the repo; if you need them, [download `artkit-output.zip` from Releases](https://github.com/summer2048/steam-city-viz/releases/download/artkit-raw-v1/artkit-output.zip) and unzip it at the project root. You don't need them to run the site: the processed art is already in `site/sprites/`.
- How the art is wired in, the trade-offs, and development notes are in [`artkit/INTEGRATION.md`](artkit/INTEGRATION.md).

After replacing or redrawing an original image, regenerate the map art (needs `pillow` and `numpy`, takes about three minutes):

```bash
python scripts/artkit_sprites.py
```

Open <http://localhost:8765/models.html> to see all the hand-drawn art. Add `?noart` to the URL (for example `http://localhost:8765/?noart#map`) to switch back to the code-drawn version for comparison; `#map` skips the timeline and goes straight to the map.

## Definitions

- **Genre**: when a game has several genres, it goes into the rarest of its main genres (Racing < Sports < RPG < Strategy < Simulation < Adventure < Action < Casual); games in none of these go to "Other".
- **Review count**: positive plus negative reviews, used as a measure of how much attention a game gets. It is neither sales nor player count.
- **Collection dates**: the dataset doesn't state them; both dates are read from the data itself and recorded in `scripts/snapshot.py`. Store data runs to 2026-01-31; review counts, owners and playtime were only collected up to around 2025-05-31, so the 17,062 games released after that show 0 reviews. Every review-based statistic on the map and data page excludes these games. The timeline still draws the raw data, so 2025 and 2026 look darker than they really are; the closing note says so.
- **Price**: the dataset records the discounted price on the collection day (a third of games were on sale that day). `scripts/prices.py` recovers the list price from the discount percentage, and the whole site uses list prices.
- **Tags**: voted by players. Only 67% of games have tags, and newer games are more likely to lack them. Tagged games already get more attention, so numbers filtered by tag are only fit for comparing tags with each other.
- **Well-supported acclaim**: at least 50 reviews, and a 95% Wilson lower bound on the positive-review share of at least 80%. **Hidden gem**: well-supported acclaim with no more than 1,000 reviews (the cap can be changed in the filters).
- **Adults-only games**: the 4,598 games rated 18+ or carrying the matching tags are hidden on the map by default and can be shown from the filters; the data page includes them.
- 81 games have no cover URL and use a dark grey placeholder.

## Notes

Unofficial project. Game covers are copyright of their respective publishers.

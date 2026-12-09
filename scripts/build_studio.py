"""Copy the per-game table that Plan a game and Find a game query, from a Steam Galaxy checkout.

Usage: python scripts/build_studio.py --galaxy ../steam-galaxy-viz --out site/data/studio

Writes
  games.json  the Galaxy's data/games.json unchanged: 83,353 tagged games as base64 typed columns, read by site/js/gamedb.js
  meta.json   tag -> family (from the Galaxy's tag_families.csv) and the AppIDs whose covers the atlas already ships
              in site/data/tag-atlas/covers, so Studio shows those offline and asks Steam's CDN for the rest
  offmap.json the tagged games the atlas does not hold (it keeps 2018-2024 releases with a pavilion tag), so its search
              can still find Stardew Valley or Dota 2, say why they are not on the map and point to their pavilions:
              rows of [appid, name, year, reviews (for ranking only), [up to 3 pavilion ids, the game's own tag order]]
Run it after build_tag_atlas.py, which fills the covers folder and writes the atlas's own game list.
"""
import argparse
import base64
import csv
import json
import shutil
import sys
from array import array
from pathlib import Path


def column(b64, code):
    a = array(code, base64.b64decode(b64))
    if sys.byteorder == 'big':
        a.byteswap()   # the columns are little-endian
    return a


def offmap(games, atlas_dir):
    """The tagged games missing from the atlas, with the pavilions their tags lead to."""
    on_map = {r[0] for r in json.loads((atlas_dir / 'games.json').read_text(encoding='utf8'))['rows']}
    pavilion = {t['tag']: t['id'] for t in json.loads((atlas_dir / 'atlas.json').read_text(encoding='utf8'))['tags']}
    col = lambda k, code: column(games['cols'][k][1], code)
    appid, year, reviews = col('appid', 'I'), col('year', 'H'), col('reviews', 'I')
    off, ids, names, tags = column(games['tag_off'], 'I'), column(games['tag_ids'], 'H'), games['names'].split('\n'), games['tags']
    rows = []
    for i in range(games['n']):
        if appid[i] in on_map:
            continue
        own = [pavilion[tags[t]] for t in ids[off[i]:off[i + 1]] if tags[t] in pavilion]
        rows.append([appid[i], names[i], year[i], reviews[i], list(dict.fromkeys(own))[:3]])
    rows.sort(key=lambda r: -r[3])
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--galaxy', type=Path, required=True, help='a checkout of steam-galaxy-viz')
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--atlas', type=Path, default=Path(__file__).resolve().parents[1] / 'site/data/tag-atlas')
    ap.add_argument('--covers', type=Path, default=None, help='default: <atlas>/covers')
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    games = json.loads((a.galaxy / 'data/games.json').read_text(encoding='utf8'))
    assert games.get('v') == 1 and games['n'] > 0, 'unexpected games.json'
    for col in ['appid', 'year', 'reviews', 'pos', 'cents', 'disc', 'own', 'nlang', 'play', 'flags', 'pub', 'shots']:
        assert col in games['cols'], 'games.json lacks column ' + col
    shutil.copyfile(a.galaxy / 'data/games.json', a.out / 'games.json')
    with open(a.galaxy / 'tag_families.csv', encoding='utf-8-sig', newline='') as f:
        families = {r['tag']: r['family'] for r in csv.DictReader(f)}
    covers = sorted(int(p.stem) for p in (a.covers or a.atlas / 'covers').glob('*.webp') if p.stem.isdigit())
    meta = {'families': families, 'covers': covers, 'n': games['n'], 'snapshot': games['meta'].get('snapshot')}
    (a.out / 'meta.json').write_text(json.dumps(meta, separators=(',', ':'), ensure_ascii=False), encoding='utf8')
    away = offmap(games, a.atlas)
    (a.out / 'offmap.json').write_text(json.dumps(away, separators=(',', ':'), ensure_ascii=False), encoding='utf8')
    size = (a.out / 'games.json').stat().st_size / 1e6
    print(f"{games['n']} games ({size:.1f} MB), {len(families)} tag families, {len(covers)} local covers, "
          f"{len(away)} games not on the map -> {a.out}")


if __name__ == '__main__':
    main()

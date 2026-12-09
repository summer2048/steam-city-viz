"""Refill the Game Tag Atlas's pavilions with games, leaving the map itself alone.

Usage (Windows: add -X utf8): python scripts/build_tag_games.py --galaxy ../steam-galaxy-viz [--out site/data/tag-atlas]

Every tagged game goes into the pavilion of each of its tags, whatever its release year (build_tag_atlas.game_data).
The pavilions keep their places, counts and related tags from atlas.json, which this script does not touch: those
are measured on 2018-2024 releases. Writes games.json, groups/*.json and the covers the panels show first.
Run scripts/build_studio.py afterwards: its list of local covers and of games off the map follow from these files.
"""
import argparse
import json
from pathlib import Path

from build_tag_atlas import game_data


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--galaxy', type=Path, required=True, help='a checkout of steam-galaxy-viz (data/games.json, data/assets.json, covers/)')
    ap.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[1] / 'site/data/tag-atlas')
    a = ap.parse_args()
    tags = json.loads((a.out / 'atlas.json').read_text(encoding='utf8'))['tags']
    before = json.dumps([t['links'] for t in tags])
    (a.out / 'covers').mkdir(exist_ok=True)
    game_data(a.galaxy, tags, a.out, links=False)
    assert json.dumps([t['links'] for t in tags]) == before
    rows = json.loads((a.out / 'games.json').read_text(encoding='utf8'))
    years = [r[2] for r in rows['rows']]
    print(f"{len(years)} games in {len(tags)} pavilions, released {min(years)}-{max(years)}; {len(rows['cached'])} local covers")


if __name__ == '__main__':
    main()

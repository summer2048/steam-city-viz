"""Build the small map timeline from exported games and full tag memberships."""
from collections import Counter
import json
from pathlib import Path

WINDOW = (2018, 2024)


def write_years(folder, tags, games, members):
    years = list(range(WINDOW[0], WINDOW[1] + 1))

    def series(indices):
        counts = Counter(games[i][2] for i in indices)
        return [counts[y] for y in years]

    # A game counts once in the city and once in each of its pavilions.
    totals = series(range(len(games)))
    releases = {}
    for tag in tags:
        sid = tag['id']
        values = series(members[sid])
        assert sum(values) == tag['count'] and sum(values[-3:]) == tag['newCount'], sid
        releases[sid] = values
    data = dict(years=years, totals=totals, releases=releases)
    (folder / 'annual.json').write_text(json.dumps(data, separators=(',', ':')), encoding='utf8')


if __name__ == '__main__':
    folder = Path(__file__).resolve().parents[1] / 'site/data/tag-atlas'

    def read(path):
        return json.loads((folder / path).read_text(encoding='utf8'))

    tags = read('atlas.json')['tags']
    members = {t['id']: set(read('groups/' + t['id'] + '.json')) for t in tags}
    write_years(folder, tags, read('games.json')['rows'], members)

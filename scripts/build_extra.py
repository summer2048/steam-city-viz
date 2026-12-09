# Builds the columns the map's filters, lenses and comparisons read, plus per-game details:
#   site/data/ext.bin + ext.json   one value per game, in the same order as cols.bin
#   site/data/detail/NNN.json      description, developers, publishers; 512 games per file, loaded on demand
#
#   python scripts/build_extra.py data_raw/games.parquet data_raw/games.csv site/data
#
# The parquet's `tags` column is empty for every game, so tags come from the dataset's games.csv, joined on appID.
import sys, os, csv, json, collections, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snapshot import STORE_CUTOFF, REVIEW_CUTOFF

pq, csv_path, out = sys.argv[1:4]
df = pd.read_parquet(pq, columns=['appID', 'name', 'release_date', 'positive', 'negative', 'genres', 'categories', 'supported_languages',
                                  'windows', 'mac', 'linux', 'estimated_owners', 'peak_ccu', 'median_playtime_forever', 'dlc_count',
                                  'developers', 'publishers', 'short_description', 'required_age'])
df['d'] = pd.to_datetime(df.release_date)
df = df.sort_values(['d', 'appID'], kind='stable').reset_index(drop=True)      # same order as cols.bin
N = len(df)

# the order must match the columns already on the site
meta = json.load(open(os.path.join(out, 'meta.json'), encoding='utf-8'))
c = next(x for x in meta['columns'] if x['name'] == 'appid')
have = np.frombuffer(open(os.path.join(out, 'cols.bin'), 'rb').read(), dtype=np.uint32, count=c['length'], offset=c['offset'])
appid = df.appID.astype(np.int64).to_numpy()
assert len(have) == N and (have == appid).all(), 'cols.bin was built from a different snapshot; rebuild it first'

# --- snapshot dates: check the constants against the data rather than trusting them
rev = (df.positive + df.negative).to_numpy()
late = float((df.d > STORE_CUTOFF).mean())
assert late < 0.002, f'{late:.2%} of games are dated after STORE_CUTOFF; update scripts/snapshot.py'
month = lambda a, b: float((rev[((df.d >= a) & (df.d <= b)).to_numpy()] >= 10).mean())
rc = pd.Timestamp(REVIEW_CUTOFF)
before, after = month(rc - pd.offsets.MonthBegin(1), rc), month(rc + pd.Timedelta(days=1), rc + pd.offsets.MonthEnd(1))
assert after < before / 3, f'review coverage does not drop after REVIEW_CUTOFF ({before:.2f} -> {after:.2f}); update scripts/snapshot.py'
fresh = (df.d <= REVIEW_CUTOFF).to_numpy()           # games whose review counts were actually collected

# --- tags from the csv: appID is the first field, Tags the third from the end (the header is one name short)
csv.field_size_limit(1 << 30)
tags_of = {}
with open(csv_path, encoding='utf-8-sig', newline='') as f:
    rd = csv.reader(f); next(rd)
    for r in rd:
        if len(r) > 10 and r[0].isdigit() and r[-3]: tags_of[int(r[0])] = r[-3].split(',')
tag_lists = [tags_of.get(int(a), []) for a in appid]                      # each list is in vote order, most-voted first
count = collections.Counter(t for l in tag_lists for t in l)
vocab = [t for t, _ in count.most_common()]
assert len(vocab) < 65535
tid = {t: k for k, t in enumerate(vocab)}
NT = 8
tags = np.full((N, NT), 65535, np.uint16)
for i, l in enumerate(tag_lists):
    for k, t in enumerate(l[:NT]): tags[i, k] = tid[t]
tagged = np.array([len(l) > 0 for l in tag_lists])

# --- genres, all of them (the map still places a game by one primary genre; filters and stats use these)
GENRES = ['Action', 'Adventure', 'RPG', 'Strategy', 'Simulation', 'Casual', 'Sports', 'Racing', 'Indie', 'Free To Play', 'Early Access', 'Massively Multiplayer']
gmask = np.zeros(N, np.uint16)
for i, l in enumerate(df.genres):
    for g in l:
        if g in GENRES: gmask[i] |= 1 << GENRES.index(g)

# --- features: platforms, ways to play, and an adult flag that discovery modes hide by default
FEATS = ['windows', 'mac', 'linux', 'single', 'multi', 'coop', 'onlineCoop', 'local', 'pvp', 'controller', 'vr', 'workshop', 'cloud', 'achievements', 'iap', 'adult']
CAT = {'Single-player': 'single', 'Multi-player': 'multi', 'Co-op': 'coop', 'Online Co-op': 'onlineCoop', 'LAN Co-op': 'coop', 'Shared/Split Screen Co-op': 'coop',
       'Shared/Split Screen': 'local', 'Shared/Split Screen PvP': 'local', 'PvP': 'pvp', 'Online PvP': 'pvp', 'Full controller support': 'controller',
       'VR Only': 'vr', 'VR Supported': 'vr', 'Steam Workshop': 'workshop', 'Steam Cloud': 'cloud', 'Steam Achievements': 'achievements', 'In-App Purchases': 'iap'}
ADULT_TAGS = {'Sexual Content', 'Nudity', 'Hentai', 'NSFW', 'Mature'}
ADULT_GENRES = {'Sexual Content', 'Nudity'}
bit = {f: 1 << k for k, f in enumerate(FEATS)}
feat = np.zeros(N, np.uint16)
for f in ('windows', 'mac', 'linux'): feat[df[f].to_numpy()] |= bit[f]
for i, (cats, gs, age) in enumerate(zip(df.categories, df.genres, df.required_age)):
    for x in cats:
        if x in CAT: feat[i] |= bit[CAT[x]]
    if 'Shared/Split Screen Co-op' in cats: feat[i] |= bit['local']
    if 'Online Co-op' in cats: feat[i] |= bit['coop']
    if age >= 18 or ADULT_GENRES & set(gs) or ADULT_TAGS & set(tag_lists[i]): feat[i] |= bit['adult']

# --- languages: a bit for each of the 30 most common, and the full count
lc = collections.Counter(x for l in df.supported_languages for x in l)
LANGS = [x for x, _ in lc.most_common(30)]
lbit = {x: 1 << k for k, x in enumerate(LANGS)}
lang = np.zeros(N, np.uint32); nlang = np.zeros(N, np.uint8)
for i, l in enumerate(df.supported_languages):
    nlang[i] = min(255, len(l))
    for x in l:
        if x in lbit: lang[i] |= lbit[x]

# --- owners (a range, kept as a bucket), peak players, playtime, dlc, how many games the developer has here
OWN = sorted(df.estimated_owners.unique(), key=lambda s: (int(s.split(' - ')[1]), int(s.split(' - ')[0])))
own = df.estimated_owners.map({s: k for k, s in enumerate(OWN)}).to_numpy().astype(np.uint8)
ccu = df.peak_ccu.to_numpy().astype(np.uint32)
ptime = np.clip(df.median_playtime_forever.to_numpy(), 0, 65535).astype(np.uint16)      # minutes
dlc = np.clip(df.dlc_count.to_numpy(), 0, 65535).astype(np.uint16)
dev0 = df.developers.apply(lambda l: l[0] if len(l) else '')
devn = np.clip(dev0.map(dev0[dev0 != ''].value_counts()).fillna(0).to_numpy(), 0, 65535).astype(np.uint16)

C = [('tags', tags.reshape(-1)), ('gmask', gmask), ('feat', feat), ('lang', lang), ('nlang', nlang), ('own', own), ('ccu', ccu), ('ptime', ptime), ('dlc', dlc), ('devn', devn)]
buf = bytearray(); cols = []
for n, a in C:
    while len(buf) % 4: buf.append(0)
    cols.append({'name': n, 'type': str(a.dtype), 'offset': len(buf), 'length': int(a.size)}); buf += a.tobytes()
open(os.path.join(out, 'ext.bin'), 'wb').write(buf)

json.dump(dict(
    n=N, columns=cols, tagsPerGame=NT,
    tags=vocab, tagCounts=[count[t] for t in vocab], genres=GENRES, feats=FEATS, langs=LANGS, owners=OWN,
    snapshot=dict(storeCutoff=STORE_CUTOFF, reviewCutoff=REVIEW_CUTOFF,
                  reviewCutoffYearf=float(rc.year + rc.day_of_year / 366.0),
                  afterStoreCutoff=int((df.d > STORE_CUTOFF).sum()), afterReviewCutoff=int((~fresh).sum()),
                  litBefore=round(before, 3), litAfter=round(after, 3)),
    coverage=dict(tagged=int(tagged.sum()), adult=int((feat & bit['adult'] > 0).sum()), owners=int((own > 0).sum()),
                  ccu=int((ccu > 0).sum()), playtime=int((ptime > 0).sum()), described=int((df.short_description.fillna('') != '').sum())),
), open(os.path.join(out, 'ext.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# --- details, 512 games per file: [description, developers, publishers or null when the same as developers]
dd = os.path.join(out, 'detail'); os.makedirs(dd, exist_ok=True)
SH = 512; total = 0
for s in range(0, N, SH):
    rows = []
    for desc, devs, pubs in zip(df.short_description[s:s + SH], df.developers[s:s + SH], df.publishers[s:s + SH]):
        devs, pubs = [x for x in devs if x], [x for x in pubs if x]
        rows.append([desc or '', devs, None if pubs == devs else pubs])
    p = os.path.join(dd, f'{s // SH:03d}.json')
    json.dump(rows, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); total += os.path.getsize(p)

print(f'{N} games; tagged {tagged.sum()} ({tagged.mean():.1%}); {len(vocab)} tags; adult-flagged {(feat & bit["adult"] > 0).sum()}')
print('top tags', vocab[:25])
print(f'review coverage {before:.2f} -> {after:.2f} across {REVIEW_CUTOFF}; {(~fresh).sum()} games after it; {(df.d > STORE_CUTOFF).sum()} after {STORE_CUTOFF}')
print(f'ext.bin {len(buf) // 1024} KB, ext.json {os.path.getsize(os.path.join(out, "ext.json")) // 1024} KB, detail {total // 1024} KB in {(N + SH - 1) // SH} files')

# List prices. The dataset's `price` is what the store charged on the day of the crawl, and a sale was on:
# a third of all games were discounted (Hades is listed at $7.49, 70% off). The discount percentage is only
# in games.csv, so the list price is rebuilt from the two: price / (1 - discount). Every script uses this.
import csv, os, numpy as np

def list_prices(pq_path, appids, prices):
    """appids, prices: arrays from the parquet. Returns list prices in dollars, in the same order."""
    path = os.path.join(os.path.dirname(os.path.abspath(pq_path)), 'games.csv')
    assert os.path.exists(path), f'{path} is needed for discounts; download games.csv next to the parquet (see README)'
    csv.field_size_limit(1 << 30)
    disc = {}
    with open(path, encoding='utf-8-sig', newline='') as f:
        rd = csv.reader(f); next(rd)
        for r in rd:                      # AppID is field 0, Discount field 7 (the header runs "Discount" and "DLC count" together)
            if len(r) > 10 and r[0].isdigit() and r[7].isdigit(): disc[int(r[0])] = int(r[7])
    out = np.array(prices, dtype=float)
    for k, (a, p) in enumerate(zip(appids, prices)):
        d = disc.get(int(a), 0)
        if 0 < d < 100 and p > 0:
            c = int(round(p / (1 - d / 100) * 100))
            if c % 10 in (6, 7, 8): c += 9 - c % 10     # undo the rounding of the sale price: 2497 -> 2499
            out[k] = c / 100
    return out

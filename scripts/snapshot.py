# When the data was collected. The dataset does not state this, so both dates are read off the data
# itself (see the checks in build_extra.py) and written down here once, for every script to share.
#
# STORE_CUTOFF   last day with a normal number of releases. Later release dates exist (about 50 games)
#                but they are store pages announced ahead of time, not a sign the crawl ran later.
# REVIEW_CUTOFF  last day whose releases have review counts. Of the games released in May 2025, 26% have
#                10+ reviews; of those released in June 2025, 3%. Reviews, owners, playtime and peak
#                players were collected around then and not refreshed for the games added afterwards.
STORE_CUTOFF = '2026-01-31'
REVIEW_CUTOFF = '2025-05-31'

# Place listings

Real places to play that aren't on Catch Your Table yet. They appear below bookable venues with a phone number and directions, and never with slots or prices.

## Where the data comes from

| Source | Updated | Licence |
| --- | --- | --- |
| [Overture Maps places](https://docs.overturemaps.org/guides/places) | Monthly | CDLA-Permissive-2.0, Apache-2.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | All the time, read once a day | ODbL-1.0 |

Google Maps data isn't used: [its terms](https://developers.google.com/maps/documentation/places/web-service/policies) don't allow storing listings, so they couldn't be shown offline. Each place links to Google Maps for reviews instead.

## How it stays fresh

1. `.github/workflows/listings.yml` runs `build.py` every day and publishes the files as the `listings-latest` release.
2. The API checks that release every 30 minutes and serves the newest copy. If it can't be reached, it serves `listings/data`.
3. The website and app refresh every 15 minutes while open, and as soon as internet returns.

If a source is down or the number of places falls sharply, the last good copy stays.

## Add a city

1. Add it to `cities.json` (bounding box as west, south, east, north, and the first digits of its PIN codes).
2. Run:
   ```bash
   pip install -r listings/requirements.txt
   python listings/build.py --out listings/data
   node listings/sync-mobile.mjs
   ```
3. Read through the new file. Words that let wrong places in go in `EXCLUDE` in `build.py`.

## Remove a place

Add its `id` to `removed.json` with the reason. It disappears on the next daily run.

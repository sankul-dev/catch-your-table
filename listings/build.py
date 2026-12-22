"""Builds the "places to play" listings from open data.

Sources
  Overture Maps places   monthly release, CDLA-Permissive-2.0 / Apache-2.0
  OpenStreetMap          read through Overpass, ODbL-1.0

Usage
  python listings/build.py --out listings/data [--city pune] [--no-osm] [--previous DIR]

Writes one JSON file per city plus index.json. The daily workflow publishes them as the
"listings-latest" release; the API reads that and falls back to the copy in listings/data.
"""

from __future__ import annotations

import argparse
import functools
import json
import math
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).parent
BUCKET = "overturemaps-us-west-2"
REGION = "us-west-2"
OVERPASS_URLS = ["https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
USER_AGENT = "venue-listings-updater/1.0"
OSM_BUDGET = 20 * 60  # seconds for all cities together
MIN_CONFIDENCE = 0.5
MIN_CONFIDENCE_VAGUE = 0.75  # when only the category says it's a sports place, not the name

# ---------- Classification ----------

SPORT_WORDS = {
    "badminton": r"badminton|shuttl(?:e|er|ers)\b|shuttle ?masters?",
    "football": r"football|futsal|soccer|\bfc\b|\bturfs?\b|astro ?turf",
    "cricket": r"cricket|\bnets\b",
    "tennis": r"(?<!table )(?<!table)tennis",
    "table-tennis": r"table ?tennis|ping ?pong",
    "basketball": r"basket ?ball",
    "pickleball": r"pickle ?ball|\bpickle(?:den|rs)?\b(?! ?s? and)",
    "swimming": r"swim|aquatic|\bpool\b(?! table)",
}
CATEGORY_SPORT = {
    "badminton_court": "badminton",
    "soccer_field": "football",
    "football_stadium": "football",
    "cricket_ground": "cricket",
    "tennis_court": "tennis",
    "basketball_court": "basketball",
    "swimming_pool": "swimming",
}
OSM_SPORT = {
    "badminton": "badminton", "soccer": "football", "football": "football", "futsal": "football", "cricket": "cricket",
    "cricket_nets": "cricket", "tennis": "tennis", "table_tennis": "table-tennis", "basketball": "basketball",
    "pickleball": "pickleball", "swimming": "swimming",
}
# Categories where a sports word in the name is enough to trust the listing.
SPORT_CATEGORIES = set(CATEGORY_SPORT) | {
    "stadium_arena", "sports_and_recreation", "sport_or_fitness_facility", "sport_or_recreation_club", "sport_league", "sport_field",
    "sport_court", "amateur_sport_league", "soccer_club", "swimming_instructor", "fitness_trainer", "gym", "park", "playground",
    "sports_club_and_league", "squash_court", "specialty_school", "country_club", "recreation_center",
}
MULTI_SPORT = re.compile(r"sports? ?(?:complex|arena|club|hub|cent(?:re|er)|zone|village|city|kingdom|park|ground|universe)|sportsplex|sportscape|kr(?:i|ee)da ?(?:sankul|sankool|mandal|mandir)|gymkhana|stadium", re.I)
CITY_WORDS = {
    "pune": "pune|balewadi", "mumbai": "mumbai|bombay|wankhede", "bengaluru": "bengaluru|bangalore|chinnaswamy", "hyderabad": "hyderabad",
    "delhi": "new delhi|gurgaon|gurugram|noida", "chennai": "chennai|chepauk", "ahmedabad": "ahmedabad|motera", "kolkata": "kolkata|eden gardens?",
}
ACADEMY = re.compile(r"academy|acadamy|coaching|classes|institute|training", re.I)
EXCLUDE = re.compile(
    r"chess|carrom|skat(?:e|ing)|archery|shooting|rifle|box(?:ing|er)|martial|karate|judo|taekwondo|kung ?fu|\bmma\b|wrestl|gymnast|yoga|dance|zumba|"
    r"snooker|billiard|pool table|e-?sports|gaming|horse|equestrian|race ?course|racing|trek|adventure|mountain|cycling|rowing|boat|dam\b|"
    r"association|federation|foundation|\bleagues?\b|events?\b|rotary|toastmaster|lions? club|"
    r"construct|manufactur|supplier|services?\b|equipment|floorings?|infra\b|goods|\bstores?\b|\bshop\b|jersey|wear\b|pvt|private limited|ltd\b|\bllp\b|"
    r"\bbank\b|branch|hotel|resort|lodg|flats?\b|bhk|apartment|housing|society|parking|metro station|bus stop|cafe|café|restaurant|bakery|"
    r"school(?! ground)|college(?! ground)|vidyalaya|preschool|kids|"
    r"toddler|wading|diving|therapy|private|\bresidenc(?:y|es?)\b|\btowers?\b|homes\b|condo|villas?\b|\bmess\b|\bcdc\b|infosys|wipro|symbiosis|\bsiib\b|\bscit\b|lakshadweep|water sports|hockey|handball|ritz|corinthians|sobha|godrej|campus|hilton|sheraton|marriott|hyatt|taj\b|oberoi|poolside|infinity pool|hostel|club ?house|water ?park|trampoline|dog\b|\bspa\b|caterers|office|studio|\bvr\b|police|army|naval|air force|afmc|airsoft|tents?\b|restro|pets?|vip exit|"
    r"race track|turf club(?!.*(?:football|cricket))|table tennis lover|knocking|tips\b",
    re.I,
)


GENERIC_WORDS = (
    "a an the and big small main mini new old city central public private community play playing playground indoor outdoor concrete synthetic open box "
    "swimming swiming swim cricket crickrt tennis lawn table badminton shuttle squash basketball basket football foot soccer volleyball volley pickleball sports sport "
    "ball pool pools court courts ground grounds field fields pitch pitches net nets turf maidan arena stadium club complex centre center tank academy coaching practice area surface"
).split()
GENERIC = re.compile(r"^(?:the )?(?:(?:swimming|cricket|tennis|badminton|basket ?ball|foot ?ball|sports?|table|turf|public|community|play|society|indoor|outdoor|mini|new|central|city) ?)*(?:pool|court|courts|ground|field|turf|stadium|club|complex|cent(?:re|er)|tank)?$", re.I)
# OpenStreetMap maps every court and pool, many labelled only "Tennis Court 1" or "Big Pool". Initials such as "L.B. Stadium" are real names.
UNNAMED = re.compile(rf"^(?!.*\b[a-z]\b[\W_]*\b[a-z]\b)[\W_]*(?:(?:{'|'.join(GENERIC_WORDS)}|[a-z]|\d)(?:[\W_]+|$))+$", re.I)
# Campus and staff grounds that OpenStreetMap maps by name but visitors can't use.
CAMPUS = re.compile(r"honeywell|microsoft|\bbhel\b|\bccmb\b|\bdpsn?\b|vnrvjiet|\bmrec\b|\bbvc\b|colony (?:badminton|tennis|basket)|\b(?:wo)?mens\b|playing surface|^bas\w* ?ball? court$|college|universit|school|\bi+ts?\b|\bii[a-z]+\b|i2it|\biim\b|\bvit\b|\bmit\b|jiit|\bjnu\b|\bjmi\b|\bdtu\b|\bipu\b|hkbk|institute|quarters|\bestates?\b|raheja|community|ammunition|camping|children|\bphase ?\d*$|\bh\d+\b|\bblock\b", re.I)
# Pools inside housing societies are mapped by name too. Keep only the ones the public can use.
PUBLIC_POOL = re.compile(r"public|municipal|corporation|pcmc|\bpmc\b|\bbmc\b|\bmcd\b|\bndmc\b|ghmc|bbmp|\bamc\b|\bkmc\b|academy|coaching|training|aquatic|sports", re.I)


@functools.lru_cache(maxsize=None)
def norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def slugify(text: str) -> str:
    return norm(text).replace(" ", "-")[:60].strip("-") or "place"


def sports_in(name: str) -> list[str]:
    low = name.lower()
    return [slug for slug, rx in SPORT_WORDS.items() if re.search(rx, low)]


def classify(name: str, category: str | None) -> tuple[list[str], str] | None:
    """Returns (sports, kind) or None when the place isn't somewhere you can go and play."""
    if EXCLUDE.search(name) or GENERIC.match(name):
        return None
    if category not in SPORT_CATEGORIES:
        return None
    sports = sports_in(name)
    by_category = CATEGORY_SPORT.get(category or "")
    # A mismatched category (a tennis academy filed under badminton courts) loses to the name.
    if by_category and by_category not in sports and (not sports or sports == ["football"]):
        sports.append(by_category)
    if not sports and not MULTI_SPORT.search(name):
        return None
    return sorted(set(sports)), "academy" if ACADEMY.search(name) else "venue"


# ---------- Cleaning ----------

def clean_name(name: str) -> str:
    name = re.sub(r"[\U0001F000-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF]", "", name)
    name = re.sub(r"\s+", " ", name).strip(" -|,.")
    if name.isupper() and len(name) > 12:
        name = name.title()
    return name


def clean_address(raw: str | None, city: str, state: str) -> str:
    text = re.sub(r"\s+", " ", (raw or "").replace("\\t", " ")).strip()
    text = re.sub(r"\b[2-9CFGHJMPQRVWX]{4,8}\+[2-9CFGHJMPQRVWX]{2,3}\b,?", "", text)  # map plus codes
    text = re.sub(rf"\b(?:{re.escape(city)}|{re.escape(state)}|india|mh|in)\b[\s,.-]*(?:\d{{3}} ?\d{{3}})?[\s,.]*$", "", text, flags=re.I)
    text = re.sub(rf",?\s*{re.escape(city)}\s*[,-]*\s*(?:{re.escape(state)})?\s*,?\s*\d{{0,6}}\s*$", "", text, flags=re.I)
    text = re.sub(r"\s*,(?:\s*,)*\s*", ", ", text).strip(" ,.-")
    return text[:160] if len(text) >= 4 else ""


def clean_phone(raw: str | None) -> str | None:
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("0"):
        digits = digits.lstrip("0")
    if len(digits) == 10:
        digits = "91" + digits
    return f"+{digits}" if len(digits) == 12 and digits.startswith("91") else None


def clean_url(raw: str | None) -> str | None:
    if not raw:
        return None
    url = raw.strip()
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    parts = urllib.parse.urlsplit(url)
    return url if "." in parts.netloc and " " not in url and len(url) <= 300 else None


def metres(a: dict, b: dict) -> float:
    dy = (a["lat"] - b["lat"]) * 111_320
    dx = (a["lng"] - b["lng"]) * 111_320 * math.cos(math.radians(a["lat"]))
    return math.hypot(dx, dy)


FILLER = {"the", "and", "pune", "sports", "sport", "academy", "club", "court", "courts", "ground", "turf", "arena", "centre", "center", "complex", "hall", "of", "at"}


def same_place(a: dict, b: dict) -> bool:
    if abs(a["lat"] - b["lat"]) > 0.06 or abs(a["lng"] - b["lng"]) > 0.07:
        return False
    d = metres(a, b)
    na, nb = norm(a["name"]), norm(b["name"])
    if na == nb and d < (1500 if a["phone"] and b["phone"] and a["phone"] != b["phone"] else 6000):
        return True
    ta, tb = set(na.split()) - FILLER, set(nb.split()) - FILLER
    overlap = len(ta & tb) / max(1, min(len(ta), len(tb)))
    if a["phone"] and a["phone"] == b["phone"] and overlap >= 0.5 and d < 5000:
        return True
    return d < 150 and overlap >= 0.6


def dedupe(items: list[dict]) -> list[dict]:
    kept: list[dict] = []
    for it in sorted(items, key=lambda i: (i["source"] != "overture", -i["_score"], i["id"])):
        twin = next((k for k in kept if same_place(k, it)), None)
        if twin is None:
            kept.append(it)
        else:
            twin["sports"] = sorted(set(twin["sports"]) | set(it["sports"]))
            for field in ("phone", "website", "address", "pincode", "hours"):
                twin[field] = twin[field] or it[field]
    return kept


# ---------- Overture ----------

def s3():
    import pyarrow.fs as fs

    proxy = urllib.parse.urlsplit(os.environ.get("HTTPS_PROXY", ""))
    options = {"scheme": proxy.scheme or "http", "host": proxy.hostname, "port": proxy.port} if proxy.hostname else None
    return fs.S3FileSystem(anonymous=True, region=REGION, proxy_options=options)


def read_overture(cities: list[dict]) -> tuple[str, dict[str, list[dict]]]:
    import pyarrow as pa
    import pyarrow.compute as pc
    import pyarrow.fs as fs
    import pyarrow.parquet as pq

    store = s3()
    releases = sorted(f.base_name for f in store.get_file_info(fs.FileSelector(f"{BUCKET}/release")) if f.type == fs.FileType.Directory)
    release = releases[-1]
    folder = f"{BUCKET}/release/{release}/theme=places/type=place"
    files = [f.path for f in store.get_file_info(fs.FileSelector(folder)) if f.size]

    def groups(path: str):
        meta = pq.ParquetFile(store.open_input_file(path)).metadata
        col = {meta.schema.column(i).path: i for i in range(meta.num_columns)}
        for g in range(meta.num_row_groups):
            st = {k: meta.row_group(g).column(col[f"bbox.{k}"]).statistics for k in ("xmin", "xmax", "ymin", "ymax")}
            hit = [c for c in cities if st["xmin"].min <= c["bbox"][2] and st["xmax"].max >= c["bbox"][0] and st["ymin"].min <= c["bbox"][3] and st["ymax"].max >= c["bbox"][1]]
            if hit:
                yield path, g, hit

    columns = ["id", "confidence", "websites", "phones", "addresses", "names", "sources", "operating_status", "taxonomy", "bbox"]

    def read(job):
        path, g, hit = job
        table = pq.ParquetFile(store.open_input_file(path)).read_row_group(g, columns=columns)
        x, y = pc.struct_field(table["bbox"], "xmin"), pc.struct_field(table["bbox"], "ymin")
        sporty = pc.fill_null(pc.is_in(pc.struct_field(table["taxonomy"], "primary"), pa.array(sorted(SPORT_CATEGORIES))), False)
        out = []
        for c in hit:
            w, s, e, n = c["bbox"]
            mask = pc.and_(sporty, pc.and_(pc.and_(pc.greater_equal(x, w), pc.less(x, e)), pc.and_(pc.greater_equal(y, s), pc.less(y, n))))
            out.append((c["slug"], table.filter(mask).to_pylist()))
        return out

    rows: dict[str, list[dict]] = {c["slug"]: [] for c in cities}
    with ThreadPoolExecutor(8) as pool:
        jobs = [j for found in pool.map(lambda p: list(groups(p)), files) for j in found]
    with ThreadPoolExecutor(4) as pool:
        for part in pool.map(read, jobs):
            for slug, found in part:
                rows[slug].extend(found)
    return release, rows


def names_another_city(name: str, city: dict) -> bool:
    """People tag places with the wrong pin, e.g. a Bengaluru stadium placed in Delhi."""
    return any(re.search(rf"\b(?:{rx})\b", name, re.I) for slug, rx in CITY_WORDS.items() if slug != city["slug"])


def from_overture(row: dict, city: dict) -> dict | None:
    name = clean_name((row["names"] or {}).get("primary") or "")
    if len(name) < 3 or (row["confidence"] or 0) < MIN_CONFIDENCE or row["operating_status"] in ("permanently_closed", "temporarily_closed"):
        return None
    found = classify(name, (row["taxonomy"] or {}).get("primary"))
    if not found or names_another_city(name, city):
        return None
    if not sports_in(name) and not MULTI_SPORT.search(name) and row["confidence"] < MIN_CONFIDENCE_VAGUE:
        return None
    addr = (row["addresses"] or [{}])[0]
    pincode = re.sub(r"\D", "", addr.get("postcode") or "")
    provider = next((s["dataset"] for s in row["sources"] or [] if s["dataset"] != "Overture"), "Overture")
    return {
        "id": row["id"],
        "name": name,
        "kind": found[1],
        "sports": found[0],
        "address": clean_address(addr.get("freeform"), city["name"], city["state"]),
        "area": (addr.get("locality") or "").strip() or city["name"],
        "pincode": pincode if len(pincode) == 6 and pincode.startswith(tuple(city["pincodes"])) else None,
        "lat": round(row["bbox"]["ymin"], 6),
        "lng": round(row["bbox"]["xmin"], 6),
        "phone": clean_phone((row["phones"] or [None])[0]),
        "website": clean_url((row["websites"] or [None])[0]),
        "hours": None,
        "source": "overture",
        "provider": {"meta": "Meta", "msft": "Microsoft"}.get(provider, provider),
        "_score": row["confidence"],
    }


# ---------- OpenStreetMap ----------

def read_osm(city: dict, deadline: float) -> list[dict]:
    w, s, e, n = city["bbox"]
    query = f"""[out:json][timeout:90];
nwr["leisure"~"^(pitch|sports_centre|stadium|swimming_pool|sports_hall)$"]["name"]["access"!~"^(private|no)$"]({s},{w},{n},{e});
out tags center;"""
    last: Exception | None = None
    for attempt in range(2):
        for url in OVERPASS_URLS:
            if time.monotonic() > deadline:
                raise RuntimeError(f"OpenStreetMap is too slow today: {last}")
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": query}).encode(), headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=100) as res:
                    body = json.load(res)
                if "elements" in body and not body.get("remark", "").startswith("runtime error"):
                    return body["elements"]
                last = RuntimeError(body.get("remark", "unexpected reply"))
            except Exception as err:  # try the next server
                last = err
        time.sleep(20 * (attempt + 1))
    raise RuntimeError(f"OpenStreetMap is unavailable: {last}")


def good_osm_name(name: str, city: dict) -> bool:
    return len(name) >= 3 and not (EXCLUDE.search(name) or GENERIC.match(name) or UNNAMED.match(name) or CAMPUS.search(name) or names_another_city(name, city))


def from_osm(el: dict, city: dict) -> dict | None:
    tags = el.get("tags", {})
    name = clean_name(tags.get("name:en") or tags.get("name") or "")
    if not good_osm_name(name, city) or any(k.startswith("disused:") for k in tags):
        return None
    if tags.get("leisure") == "swimming_pool" and tags.get("access") not in ("yes", "public", "customers", "permissive") and not PUBLIC_POOL.search(name):
        return None
    tagged = {OSM_SPORT[s.strip()] for s in tags.get("sport", "").split(";") if s.strip() in OSM_SPORT}
    if tags.get("leisure") == "swimming_pool":
        tagged.add("swimming")
    sports = sorted(tagged or set(sports_in(name)))
    if not sports and (tags.get("sport") or not MULTI_SPORT.search(name)):
        return None
    point = el.get("center") or el
    street = ", ".join(x for x in (" ".join(y for y in (tags.get("addr:housenumber"), tags.get("addr:street")) if y), tags.get("addr:suburb")) if x)
    pincode = re.sub(r"\D", "", tags.get("addr:postcode", ""))
    return {
        "id": f"osm-{el['type'][0]}{el['id']}",
        "name": name,
        "kind": "academy" if ACADEMY.search(name) else "venue",
        "sports": sports,
        "address": clean_address(street, city["name"], city["state"]),
        "area": tags.get("addr:city") or city["name"],
        "pincode": pincode if len(pincode) == 6 and pincode.startswith(tuple(city["pincodes"])) else None,
        "lat": round(point["lat"], 6),
        "lng": round(point["lon"], 6),
        "phone": clean_phone((tags.get("phone") or tags.get("contact:phone") or "").split(";")[0]),
        "website": clean_url(tags.get("website") or tags.get("contact:website")),
        "hours": tags.get("opening_hours", "")[:200] or None,
        "source": "osm",
        "provider": "OpenStreetMap",
        "_score": 0.0,
    }


# ---------- Output ----------

def finish(items: list[dict], removed: set[str] = frozenset()) -> list[dict]:
    items = [i for i in items if i["id"] not in removed]
    used: set[str] = set()
    out = []
    for it in sorted(dedupe(items), key=lambda i: (norm(i["name"]), i["id"])):
        # The id suffix keeps a listing's link stable when other listings come and go.
        slug = f"{slugify(it['name'])}-{re.sub(r'[^a-z0-9]', '', it['id'].lower())[-6:]}"
        while slug in used:
            slug += "x"
        used.add(slug)
        out.append({"slug": slug, **{k: v for k, v in it.items() if k != "_score"}})
    return out


def dump(data: dict) -> str:
    """Compact JSON with one listing per line, so changes are easy to read."""
    to_json = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    head = to_json({k: v for k, v in data.items() if k != "listings"})
    return f'{head[:-1]},"listings":[\n' + ",\n".join(to_json(i) for i in data["listings"]) + "\n]}\n"


def load(path: Path) -> dict | None:
    return json.loads(path.read_text("utf-8")) if path.is_file() else None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--city", action="append")
    ap.add_argument("--no-osm", action="store_true")
    ap.add_argument("--previous", type=Path, help="folder with the last published files, used when a source is down")
    args = ap.parse_args()

    cities = [c for c in json.loads((HERE / "cities.json").read_text("utf-8")) if not args.city or c["slug"] in args.city]
    args.out.mkdir(parents=True, exist_ok=True)
    release, rows = read_overture(cities)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    index, failed = [], False
    deadline = time.monotonic() + OSM_BUDGET
    removed = set(json.loads((HERE / "removed.json").read_text("utf-8")))

    for city in cities:
        previous = load(args.previous / f"{city['slug']}.json") if args.previous else None
        items = [i for i in (from_overture(r, city) for r in rows[city["slug"]]) if i]
        osm_at = None
        if not args.no_osm:
            try:
                items += [i for i in (from_osm(e, city) for e in read_osm(city, deadline)) if i]
                osm_at = stamp
            except RuntimeError as err:
                print(f"{city['name']}: {err}; keeping the last OpenStreetMap listings", file=sys.stderr)
                items += [{**{k: v for k, v in i.items() if k != "slug"}, "_score": 0.0} for i in (previous or {}).get("listings", []) if i["source"] == "osm" and good_osm_name(i["name"], city)]
                osm_at = (previous or {}).get("osmUpdatedAt")
        listings = finish(items, removed)
        if previous and len(listings) < 0.6 * len(previous["listings"]):
            print(f"{city['name']}: only {len(listings)} listings, was {len(previous['listings'])}. Not publishing.", file=sys.stderr)
            failed = True
            continue
        data = {
            "city": city["name"],
            "slug": city["slug"],
            "state": city["state"],
            "updatedAt": stamp,
            "overtureRelease": release,
            "osmUpdatedAt": osm_at,
            "license": "ODbL-1.0. Contains data from OpenStreetMap contributors (ODbL-1.0) and Overture Maps Foundation (Meta, Microsoft: CDLA-Permissive-2.0; Foursquare: Apache-2.0). Cleaned, merged and filtered.",
            "listings": listings,
        }
        (args.out / f"{city['slug']}.json").write_text(dump(data), "utf-8")
        index.append({"slug": city["slug"], "name": city["name"], "count": len(listings), "updatedAt": stamp})
        by = lambda s: sum(i["source"] == s for i in listings)
        print(f"{city['name']}: {len(listings)} listings ({by('overture')} Overture {release}, {by('osm')} OpenStreetMap)")

    if failed:
        return 1
    if not args.city:
        (args.out / "index.json").write_text(json.dumps({"cities": index}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())

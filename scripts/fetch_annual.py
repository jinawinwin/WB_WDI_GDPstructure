"""Download the five WDI Table 4.2 series and validate the country-year panel."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from math import isfinite
from pathlib import Path
import argparse
import json
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
API = "https://api.worldbank.org/v2/country/all/indicator/"


def fetch_page(indicator, start, end, page):
    query = urlencode({
        "source": 2, "date": f"{start}:{end}", "format": "json", "per_page": 16000, "page": page,
    })
    request = Request(API + indicator + "?" + query, headers={"Accept": "application/json"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=75) as response:
                return json.load(response)
        except HTTPError as exc:
            if exc.code not in (408, 429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (URLError, TimeoutError, json.JSONDecodeError):
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def fetch_indicator(indicator, start, end):
    received = fetch_page(indicator, start, end, 1)
    if (not isinstance(received, list) or len(received) != 2 or not
            isinstance(received[1], list) or not received[1]):
        raise ValueError(f"{indicator} returned no observations")
    meta, rows = received
    pages = int(meta["pages"])
    if not 1 <= pages <= 25:
        raise ValueError(f"{indicator} has an invalid number of pages")
    for page in range(2, pages + 1):
        next_meta, more = fetch_page(indicator, start, end, page)
        if int(next_meta["page"]) != page or next_meta["lastupdated"] != meta["lastupdated"]:
            raise ValueError(f"{indicator} changed during pagination")
        rows.extend(more)
    if len(rows) != int(meta["total"]) or str(meta["sourceid"]) != "2":
        raise ValueError(f"{indicator} response is incomplete or outside WDI")
    return str(meta["lastupdated"]), rows


def panel(snapshot):
    first, last = snapshot["from"], snapshot["to"]
    indicators = [row[2] for row in snapshot["indicators"]]
    known = {row[0] for row in snapshot["all"]}
    values = {}
    latest = set()
    with ThreadPoolExecutor(max_workers=3) as pool:
        series = list(pool.map(lambda code: fetch_indicator(code, first, last), indicators))
    for i, (indicator, (updated, observations)) in enumerate(zip(indicators, series)):
        latest.add(updated)
        seen = set()
        present_years = set()
        for row in observations:
            code, year, value = row["countryiso3code"], int(row["date"]), row["value"]
            if code not in known or not first <= year <= last:
                continue
            if (code, year) in seen or row["indicator"]["id"] != indicator:
                raise ValueError(f"{indicator} unexpected or duplicate key {code}/{year}")
            seen.add((code, year))
            if value is None:
                continue
            if type(value) not in (int, float) or not isfinite(value):
                raise ValueError(f"{indicator} invalid numeric value {code}/{year}")
            present_years.add(year)
            values.setdefault(code, {}).setdefault(year, [None] * len(indicators))[i] = value
        if present_years != set(range(first, last + 1)):
            raise ValueError(f"{indicator} does not span {first}–{last}")
        print(f"{indicator} {len(seen):,} matched rows, {len(present_years)} populated years")
    return {
        "from": first, "to": last, "indicators": indicators, "values": values,
        "updated": ", ".join(sorted(latest)), "retrieved": datetime.now(timezone.utc).date().isoformat(),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    snapshot = json.loads((ROOT / "snapshot.json").read_text(encoding="utf8"))
    data = json.dumps(panel(snapshot), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    pending = args.output.with_suffix(".tmp")
    pending.write_text(data + "\n", encoding="utf8")
    pending.replace(args.output)


if __name__ == "__main__":
    main()

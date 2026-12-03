"""Download the five WDI Table 4.2 series and validate the country-year panel."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from math import isfinite
from pathlib import Path
import argparse
import csv
import io
import json
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
API = "https://api.worldbank.org/v2/country/all/indicator/"
BULK = "https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip"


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


def panel(snapshot, series=None, source="World Bank Indicators API"):
    first, last = snapshot["from"], snapshot["to"]
    indicators = [row[2] for row in snapshot["indicators"]]
    known = {row[0] for row in snapshot["all"]}
    values = {}
    latest = set()
    if series is None:
        with ThreadPoolExecutor(max_workers=3) as pool:
            series = list(pool.map(lambda code: fetch_indicator(code, first, last), indicators))
    for i, (indicator, (updated, observations)) in enumerate(zip(indicators, series)):
        if updated:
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
        "source": source,
    }


def read_archive(archive, snapshot):
    indicators = [item[2] for item in snapshot["indicators"]]
    rows = {code: [] for code in indicators}
    known = {item[0] for item in snapshot["all"]}
    years = [str(year) for year in range(snapshot["from"], snapshot["to"] + 1)]
    with ZipFile(archive) as bundle:
        filename = next(
            (name for name in bundle.namelist() if Path(name).name.lower() in {"wdicsv.csv", "wdidata.csv"}),
            None,
        )
        if filename is None:
            raise ValueError(f"The bulk archive has no WDI observations CSV: {bundle.namelist()}")
        with bundle.open(filename) as stream, io.TextIOWrapper(stream, encoding="utf-8-sig", newline="") as source:
            required = {"Country Code", "Indicator Code", *years}
            updated = ""
            for header in csv.reader(source):
                if len(header) > 1 and header[0].strip().lower() == "last updated date":
                    updated = header[1].strip()
                if required.issubset(header):
                    break
            else:
                raise ValueError("The bulk archive is missing country, indicator or year columns")
            for row in csv.DictReader(source, fieldnames=header):
                code, indicator = row["Country Code"], row["Indicator Code"]
                if code not in known or indicator not in rows:
                    continue
                for year in years:
                    value = row[year]
                    rows[indicator].append({
                        "countryiso3code": code, "date": year, "indicator": {"id": indicator},
                        "value": float(value) if value else None,
                    })
    return panel(snapshot, [(updated, rows[indicator]) for indicator in indicators], BULK)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--archive", type=Path, help="World Bank WDI_CSV.zip bulk export")
    args = parser.parse_args()
    snapshot = json.loads((ROOT / "snapshot.json").read_text(encoding="utf8"))
    result = read_archive(args.archive, snapshot) if args.archive else panel(snapshot)
    data = json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    pending = args.output.with_suffix(".tmp")
    pending.write_text(data + "\n", encoding="utf8")
    pending.replace(args.output)


if __name__ == "__main__":
    main()

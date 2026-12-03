"""Export the World Bank WDI Table 4.2 indicators as a country-year workbook."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from time import sleep
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


ROOT = Path(__file__).resolve().parents[1]
API = "https://api.worldbank.org/v2/country/all/indicator/"


def read_page(endpoint, params):
    url = endpoint + "?" + urlencode(params)
    for attempt in range(3):
        try:
            with urlopen(url, timeout=35) as response:
                payload = json.load(response)
            if not isinstance(payload, list) or len(payload) != 2 or not isinstance(payload[1], list):
                raise ValueError(f"Unexpected WDI response for {url}")
            return payload
        except (URLError, TimeoutError, ValueError):
            if attempt == 2:
                raise
            sleep(2 ** attempt)


def fetch_series(code, years, economies):
    endpoint = API + code
    params = {"source": 2, "format": "json", "date": f"{years.start}:{years.stop - 1}", "per_page": 5000}
    meta, observations = read_page(endpoint, params)
    for page in range(2, int(meta["pages"]) + 1):
        _, more = read_page(endpoint, dict(params, page=page))
        observations.extend(more)
    if len(observations) != int(meta["total"]):
        raise ValueError(f"Incomplete WDI response for {code}")

    values = {}
    for observation in observations:
        economy = observation["countryiso3code"]
        year = int(observation["date"])
        if economy not in economies or year not in years:
            continue
        key = economy, year
        if observation["indicator"]["id"] != code or key in values:
            raise ValueError(f"Unexpected or repeated observation for {code}: {key}")
        values[key] = observation["value"]
    count = sum(value is not None for value in values.values())
    count_latest = sum(value is not None and year == years.stop - 1 for (_, year), value in values.items())
    if not count:
        raise ValueError(f"No observations for {code}")
    print(f"{code}: {count:,} observations, {count_latest:,} in {years.stop - 1}")
    return values, meta.get("lastupdated")


def format_sheet(sheet, widths, percent_columns=(), numeric_columns=(), filter_rows=False):
    sheet.sheet_view.showGridLines = False
    for cell in sheet[1]:
        cell.fill = PatternFill("solid", fgColor="234867")
        cell.font = Font(bold=True, color="FFFFFF")
    for column, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(column)].width = width
    for row in sheet.iter_rows(min_row=2):
        for column in percent_columns:
            row[column - 1].number_format = "0.0%"
        for column in numeric_columns:
            row[column - 1].number_format = "#,##0.0"
    if filter_rows:
        sheet.freeze_panes = "C2"
        sheet.auto_filter.ref = sheet.dimensions


def as_percent(value):
    return None if value is None else value / 100


def export(output):
    settings = json.loads((ROOT / "snapshot.json").read_text(encoding="utf-8"))
    years = range(settings["from"], settings["to"] + 1)
    economies = {row[0] for row in settings["all"]}
    indicators = settings["indicators"]
    with ThreadPoolExecutor(max_workers=len(indicators)) as pool:
        series = list(pool.map(lambda field: fetch_series(field[2], years, economies), indicators))

    workbook = Workbook()
    original = workbook.active
    original.title = "Table 4.2"
    original.append(["WDI code", "Economy or aggregate"] + [
        f"{label} {year} ({'USD billions' if index == 0 else '% of GDP'})"
        for index, (label, *_rest) in enumerate(indicators) for year in settings["tableYears"]
    ])
    for code, name, _region, _income, values in settings["rows"]:
        original.append([code, name, *values[:2], *map(as_percent, values[2:])])
    format_sheet(original, [14, 46] + [30] * 10, range(5, 13), (3, 4), True)

    annual = workbook.create_sheet("Annual Panel")
    annual.append(["WDI code", "Economy or aggregate", "Region", "Income group", "Year", "GDP (current USD)"] +
                  [f"{label} (% of GDP)" for label, *_rest in indicators[1:]])
    for code, name, region, income in settings["all"]:
        for year in years:
            gdp, *shares = [values.get((code, year)) for values, _updated in series]
            annual.append([code, name, region, income, year, gdp, *map(as_percent, shares)])
    format_sheet(annual, [14, 46, 60, 26, 12, 25, 28, 28, 31, 28], range(7, 11), (6,), True)

    sources = workbook.create_sheet("Sources")
    sources.append(["Item", "Value", "WDI release date", "Source URL"])
    sources.append(["Original table", "2015 and 2024 as displayed", None, "https://wdi.worldbank.org/table/4.2"])
    sources.append(["Original table checked", settings["asOf"]])
    sources.append(["Annual panel", f"{years.start}–{years.stop - 1}. Missing observations are blank."])
    sources.append(["Retrieved at (UTC)", datetime.now(timezone.utc).isoformat(timespec="seconds")])
    sources.append(["Manufacturing", "Manufacturing is included in Industry."])
    for (label, _korean, code, _unit), (_values, updated) in zip(indicators, series):
        sources.append([label, code, updated, "https://data.worldbank.org/indicator/" + code])
    format_sheet(sources, [27, 72, 24, 64])

    output.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(output)
    print(f"Saved {annual.max_row - 1:,} country-year rows to {output}")


if __name__ == "__main__":
    export(Path(sys.argv[1]))

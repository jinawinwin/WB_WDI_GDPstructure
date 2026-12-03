"""Extract the annual indicators corresponding to WDI tables 4.2 through 4.8."""

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip"


def extract(archive, settings, series):
    start, end = settings["from"], settings["to"]
    years = list(map(str, range(start, end + 1)))
    economies = {row[0] for row in settings["all"]}
    codes = {metric[0] for table in series for metric in table["metrics"]}
    observed = {}
    present = set()
    with ZipFile(archive) as bundle:
        names = {Path(name).name.lower(): name for name in bundle.namelist()}
        member = names.get("wdicsv.csv") or names.get("wdidata.csv")
        if not member:
            raise ValueError("WDI value file not found in the archive")
        with bundle.open(member) as raw, io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            if not {"Country Code", "Indicator Code", *years}.issubset(reader.fieldnames or []):
                raise ValueError("Missing series, country code or requested year columns")
            for row in reader:
                series_code = row["Indicator Code"]
                economy = row["Country Code"]
                if series_code not in codes:
                    continue
                present.add(series_code)
                if economy not in economies:
                    continue
                key = (economy, series_code)
                if key in observed:
                    raise ValueError(f"Duplicate observation row: {key}")
                values = [float(row[year]) if row[year].strip() else None for year in years]
                if any(value is not None and not math.isfinite(value) for value in values):
                    raise ValueError(f"Nonfinite observation row: {key}")
                observed[key] = values
    return observed, present


def write_tables(destination, archive, settings, series, observed, present):
    start, end = settings["from"], settings["to"]
    horizon = end - start + 1
    retrieved = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
    empty = [None] * horizon
    with archive.open("rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
    for table in series:
        codes = [m[0] for m in table["metrics"]]
        coverage = {code: [0] * horizon for code in codes}
        values = {}
        for economy, *_ in settings["all"]:
            columns = [observed.get((economy, code), empty) for code in codes]
            rows = []
            for offset, row in enumerate(zip(*columns, strict=True)):
                if all(value is None for value in row):
                    continue
                rows.append([start + offset, *row])
                for code, value in zip(codes, row, strict=True):
                    coverage[code][offset] += value is not None
            if rows:
                values[economy] = rows
        metadata = {
            "id": table["id"], "table": table["number"], "title": table["title"],
            "from": start, "to": end, "retrieved": retrieved, "source": SOURCE,
            "sourceSha256": digest, "economiesInScope": len(settings["all"]),
            "indicators": codes,
            "units": ["current US$" if metric[4] != 1 else metric[3] for metric in table["metrics"]],
            "display": [{"unit": metric[3], "divisor": metric[4]} for metric in table["metrics"]],
            "coverage": {
                code: {
                    "sourceStatus": "listed" if code in present else "absent",
                    "observations": sum(totals),
                    "first": next((start + i for i, count in enumerate(totals) if count), None),
                    "latest": next((start + i for i in range(horizon - 1, -1, -1) if totals[i]), None),
                    "observations2025": totals[-1],
                }
                for code, totals in coverage.items()
            },
        }
        folder = destination / table["folder"]
        folder.mkdir(parents=True, exist_ok=True)
        payload = {**metadata, "values": values}
        serial = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
        (folder / "annual.json.gz").write_bytes(gzip.compress(serial, compresslevel=9, mtime=0))
        (folder / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
        print(table["number"], len(values), "entities", metadata["coverage"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    settings = json.loads((ROOT / "snapshot.json").read_text(encoding="utf-8"))
    series = json.loads((ROOT / "series.json").read_text(encoding="utf-8"))
    observed, present = extract(args.archive, settings, series)
    if not observed:
        raise ValueError("No WDI observations matched the table codes")
    write_tables(args.destination, args.archive, settings, series, observed, present)


if __name__ == "__main__":
    main()

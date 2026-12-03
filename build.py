from pathlib import Path
import json

root = Path(__file__).resolve().parent
src = root / "src"


def build():
    html = (src / "dashboard.html").read_text(encoding="utf8")
    snapshot = json.loads((root / "snapshot.json").read_text(encoding="utf8"))
    manifest = json.loads((root / "series.json").read_text(encoding="utf8"))
    data = {key: snapshot[key] for key in ("from", "to", "all")}
    data["series"] = manifest
    embedded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    replacements = {
        "DASHBOARD_CSS": (src / "dashboard.css").read_text(encoding="utf8"),
        "DASHBOARD_DATA": embedded,
        "WORKBOOK_JS": (src / "workbook.js").read_text(encoding="utf8"),
        "CHARTS_JS": (src / "charts.js").read_text(encoding="utf8"),
        "EXPORT_JS": (src / "economy-exports.js").read_text(encoding="utf8"),
        "DASHBOARD_JS": (src / "dashboard.js").read_text(encoding="utf8"),
    }
    for name, content in replacements.items():
        token = f"/* {name} */"
        if html.count(token) != 1:
            raise ValueError(f"Expected one {token} placeholder")
        html = html.replace(token, content)
    (root / "index.html").write_text(html, encoding="utf8")


if __name__ == "__main__":
    build()

from pathlib import Path
import json

root = Path(__file__).resolve().parent
src = root / "src"


def build():
    html = (src / "dashboard.html").read_text(encoding="utf8")
    data = json.loads((root / "snapshot.json").read_text(encoding="utf8"))
    embedded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    replacements = {
        "DASHBOARD_CSS": (src / "dashboard.css").read_text(encoding="utf8"),
        "DASHBOARD_DATA": embedded,
        "WORKBOOK_JS": (src / "workbook.js").read_text(encoding="utf8"),
        "DASHBOARD_JS": (src / "dashboard.js").read_text(encoding="utf8"),
    }
    for key, value in replacements.items():
        html = html.replace(f"/* {key} */", value)
    (root / "index.html").write_text(html, encoding="utf8")


if __name__ == "__main__":
    build()

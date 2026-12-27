"""Puts the reader and the chapters in a single HTML file that opens without a server. Run: python -m mnle.preview [ch01 ch02]"""
import base64
import json
import re
import sys

from .build import ROOT


def main(cids):
    site = ROOT / "site"
    read = lambda name: json.loads((site / "chapters" / name).read_text(encoding="utf-8"))
    index = read("index.json")
    index["chapters"] = [c for c in index["chapters"] if not cids or c["id"] in cids]
    chapters = {c["id"]: read(f"{c['id']}.json") for c in index["chapters"]}
    pictures = {s["picture"]["file"]: "data:image/svg+xml;base64," + base64.b64encode((site / s["picture"]["file"]).read_bytes()).decode()
                for c in chapters.values() for s in c["scenes"] if s.get("picture")}
    data = json.dumps({"library": index, "chapters": chapters, "pictures": pictures}, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = (site / "index.html").read_text(encoding="utf-8")
    css, js = (site / "app.css").read_text(encoding="utf-8"), (site / "app.js").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="stylesheet" href="app\.css">', lambda _: f"<style>\n{css}</style>", html)
    html = re.sub(r'<script src="app\.js"></script>', lambda _: f"<script>globalThis.PREVIEW={data}</script>\n<script>\n{js}</script>", html)
    out = ROOT / "build" / "preview.html"
    out.write_text(html, encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main(sys.argv[1:])

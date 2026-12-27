"""Puts the reader and one chapter in a single HTML file that opens without a server. Run: python -m mnle.preview ch01"""
import base64
import json
import re
import sys

from .build import ROOT


def main(cid):
    site = ROOT / "site"
    chapter = json.loads((site / "chapters" / f"{cid}.json").read_text(encoding="utf-8"))
    pictures = {s["picture"]["file"]: "data:image/svg+xml;base64," + base64.b64encode((site / s["picture"]["file"]).read_bytes()).decode()
                for s in chapter["scenes"] if s.get("picture")}
    data = json.dumps({"id": cid, "chapter": chapter, "pictures": pictures}, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = (site / "index.html").read_text(encoding="utf-8")
    css, js = (site / "app.css").read_text(encoding="utf-8"), (site / "app.js").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="stylesheet" href="app\.css">', lambda _: f"<style>\n{css}</style>", html)
    html = re.sub(r'<script src="app\.js"></script>', lambda _: f"<script>globalThis.PREVIEW={data}</script>\n<script>\n{js}</script>", html)
    out = ROOT / "build" / f"preview-{cid}.html"
    out.write_text(html, encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "ch01")

"""Puts the reader and the chapters in a single HTML file that opens without a server. Run: python -m mnle.preview [ch01 ch02]"""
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
    nxt = read("next.json")
    index["chapters"] = [{**c, "approved": False, "version": chapters[c["id"]]["version"]} for c in index["chapters"]]
    # the teacher's page works here too, but it can only be looked at
    answers = {"/api/library": index, "/api/provider": {"provider": None}, "/api/me": {"teacher": True, "claude": False},
               "/api/class": {"pupils": 0, "active": 0, "skills": {"r": [0, 0], "l": [0, 0], "p": [0, 0]}, "words": []},
               "/api/next": {"chapter": nxt["chapter"], "rules": nxt["rules"], "new_words_to_choose": nxt["new_words_to_choose"], "syllabus": nxt["syllabus"], "write_prompt": nxt["write_prompt"], "usage": {"requests": 0, "tokens": 0}, "draft": None},
               "/api/words": read("words.json"), "/api/words/mine": {"list": []},
               **{f"/chapters/{k}.json": v for k, v in chapters.items()}, **{f"/chapters/{k}.report.json": read(f"{k}.report.json") for k in chapters}}
    data = json.dumps({"library": index, "chapters": chapters, "answers": answers}, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = (site / "index.html").read_text(encoding="utf-8")
    js = {name: (site / f"{name}.js").read_text(encoding="utf-8") for name in ("studio-art", "comic", "memory", "practice", "wordbank", "app")}
    html = re.sub(r'<link rel="stylesheet" href="([a-z]+\.css)">', lambda m: f"<style>\n{(site / m[1]).read_text(encoding='utf-8')}</style>", html)
    html = re.sub(r'<script src="([a-z-]+)\.js"></script>', lambda m: (f"<script>globalThis.PREVIEW={data}</script>\n" if m[1] == "studio-art" else "") + f"<script>\n{js[m[1]]}</script>", html)
    out = ROOT / "build" / "preview.html"
    out.write_text(html, encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main(sys.argv[1:])

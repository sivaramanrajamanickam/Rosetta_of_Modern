"""Opens the preview in Chrome at phone and laptop size and uses it. Run: python tests/browser_check.py <chrome path> [folder for pictures]"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
chrome, shots = sys.argv[1], Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / "build")
packs = [json.loads(f.read_text(encoding="utf-8")) for f in sorted((ROOT / "site/chapters").glob("ch??.json"))]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome)
    for name, w, h in (("phone", 360, 740), ("laptop", 1366, 768)):
        g = b.new_page(viewport={"width": w, "height": h})
        errors = []
        g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto((ROOT / "build/preview.html").as_uri(), wait_until="domcontentloaded")
        g.wait_for_selector(".line")
        for i, pack in enumerate(packs):
            if i:
                g.click(f"nav.chapters button:has-text('Next, Chapter {pack['no']}') >> nth=-1")
                g.wait_for_selector(f"#{pack['id']}-sc01-010")
            assert g.evaluate("[...document.images].every(n=>n.complete&&n.naturalWidth)"), "a picture is missing"
            assert g.locator(".line").count() == len(pack["lines"])
            assert g.evaluate("document.documentElement.scrollWidth <= innerWidth"), "the page scrolls sideways"
            assert g.evaluate("[...document.querySelectorAll('.line')].every(n=>n.querySelector('.zh').offsetWidth>innerWidth*.35&&n.querySelector('.say').offsetLeft>n.querySelector('.en').offsetLeft+50)"), "a line is squeezed"
            # the text on the page is exactly the text of the chapter, and a tap lights the same group in both languages
            shown = g.evaluate("""[...document.querySelectorAll('.line')].map(n=>{const c=n.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return [c.querySelector('.en').textContent,c.querySelector('.zh').textContent]})""")
            assert shown == [[x["en"], x["zh"]] for x in pack["lines"]]
            bad = g.evaluate("""id=>PREVIEW.chapters[id].lines.flatMap(l=>l.groups.filter(x=>{document.querySelector(`#${l.id} .en [data-g="${x.id}"]`).click();const h=[...document.querySelectorAll('.hit')];return h.length!==x.en.length+x.zh.length||h.some(n=>!n.closest('#'+l.id))}).map(x=>l.id+' '+x.id))""", pack["id"])
            assert bad == [], bad
            if i:
                g.evaluate("scrollTo(0,0)"); g.wait_for_timeout(400)
                g.screenshot(path=str(shots / f"{name}-{pack['id']}.png"))
        while g.locator("nav.chapters button:has-text('Next')").count() == 0 or packs[0]["id"] not in g.evaluate("document.querySelector('.line').id"):
            g.click("nav.chapters button >> nth=0"); g.wait_for_timeout(100)
        g.evaluate("scrollTo(0,0)"); g.wait_for_timeout(700)
        g.screenshot(path=str(shots / f"{name}-1.png"))
        g.evaluate("document.querySelector('#ch01-sc02-200').scrollIntoView({behavior:'instant',block:'start'})")
        g.click("#ch01-sc02-200 .en [data-g='3']"); g.wait_for_timeout(300)
        g.screenshot(path=str(shots / f"{name}-2.png"))
        g.click("#t-test"); assert "blur" in g.evaluate("getComputedStyle(document.querySelector('#ch01-sc02-210 .zh')).filter")
        g.click("#ch01-sc02-210 .zh"); assert g.evaluate("getComputedStyle(document.querySelector('#ch01-sc02-210 .zh')).filter") == "none"
        g.click("#t-test"); g.click("#t-py"); assert not g.locator("rt").first.is_visible()
        g.click("#t-py")
        if name == "laptop":
            g.click("#t-side"); g.wait_for_timeout(200)
            g.screenshot(path=str(shots / "laptop-3.png"))
        assert errors == [], errors
        print(name, "ok")
    b.close()

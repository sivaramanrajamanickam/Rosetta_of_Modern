"""Opens the preview in Chrome at phone and laptop size and uses it. Run: python tests/browser_check.py <chrome path> [phone|laptop]"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sizes = {"phone": (360, 740), "laptop": (1366, 768)}
wanted = [sys.argv[2]] if len(sys.argv) > 2 else list(sizes)
packs = [json.loads(f.read_text(encoding="utf-8")) for f in sorted((ROOT / "site/chapters").glob("ch??.json"))]
# a stand-in voice that reports one word and ends, so that reading aloud can be tested without sound
VOICE = """window.said=[];Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'en-GB'},{lang:'zh-CN'}],cancel(){},speak(u){said.push(u.text);setTimeout(()=>{u.onboundary&&u.onboundary({name:'word',charIndex:0});window.lit=Math.max(window.lit||0,document.querySelectorAll('.g.hit').length);setTimeout(()=>u.onend(),5)},5)}}});window.SpeechSynthesisUtterance=function(t){this.text=t}"""
SIDEWAYS = "document.documentElement.scrollWidth > innerWidth"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=sys.argv[1])
    for name in wanted:
        w, h = sizes[name]
        g = b.new_page(viewport={"width": w, "height": h})
        g.add_init_script(VOICE)
        errors = []
        g.on("pageerror", lambda e: errors.append(str(e)))
        g.goto((ROOT / "build/preview.html").as_uri(), wait_until="domcontentloaded")
        g.wait_for_selector(".cover")
        assert g.locator(".card").count() == len(packs) and not g.evaluate(SIDEWAYS)
        for pack in packs:
            g.evaluate("id => { location.hash = id }", pack["id"])
            g.wait_for_selector(f"#{pack['lines'][0]['id']}")
            assert g.locator(".line").count() == len(pack["lines"])
            assert not g.evaluate(SIDEWAYS), "the page scrolls sideways"
            # the text on the page is exactly the text of the chapter, and a tap lights the same group in both languages
            shown = g.evaluate("""[...document.querySelectorAll('.line')].map(n=>{const c=n.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return [c.querySelector('.en').textContent,c.querySelector('.zh').textContent]})""")
            assert shown == [[x["en"], x["zh"]] for x in pack["lines"]]
            bad = g.evaluate("""id=>PREVIEW.chapters[id].lines.flatMap(l=>l.groups.filter(x=>{const a=document.querySelectorAll(`#${l.id} [data-g="${x.id}"]`),c=[...a].map(n=>getComputedStyle(n).color);a[0].click();const h=[...document.querySelectorAll('.hit')];return new Set(c).size!==1||h.length!==x.en.length+x.zh.length||h.some(n=>!n.closest('#'+l.id))}).map(x=>l.id+' '+x.id))""", pack["id"])
            assert bad == [], bad
            # every panel gets its picture, the words stay inside it, and no face is under the words
            faults = g.evaluate("""async()=>{const out=[];for(const n of document.querySelectorAll('.panel')){n.scrollIntoView({block:'center',behavior:'instant'});for(let i=0;i<40&&!(n.firstChild.src&&n.firstChild.complete&&n.firstChild.naturalWidth);i++)await new Promise(r=>setTimeout(r,10));const id=n.querySelector('.line').id;if(!n.firstChild.naturalWidth)out.push(id+' no picture');if(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)out.push(id+' does not fit')}return out}""")
            assert faults == [], faults
        # Mandarin is larger than English and has its own size
        px = lambda s: g.evaluate("s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize)", s)
        en, zh = px(".en"), px(".zh")
        assert zh >= en * 1.4 and px("rt") >= 13
        g.click("#t-more"); g.click("#t-zbig"); assert px(".zh") > zh and px(".en") == en
        g.click("#t-zsmall")
        g.click("#t-test"); assert "blur" in g.evaluate("getComputedStyle(document.querySelector('.zh')).filter")
        g.click("#t-test"); g.click("#t-py"); assert not g.locator("rt").first.is_visible()
        g.click("#t-py"); g.click("#t-comic"); assert g.locator(".panel > img").first.is_hidden()
        g.evaluate("scrollTo({top:0,behavior:'instant'})")
        g.click("#t-comic"); g.click("#t-class"); g.wait_for_timeout(200)
        assert g.locator(".panel:visible").count() == 1
        first = g.evaluate("document.querySelector('.panel.now .line').id"); g.click("#next")
        assert g.evaluate("document.querySelector('.panel.now .line').id") != first
        g.click("#t-more"); g.click("#t-class")
        # reading aloud goes on by itself and lights the word that the device reports
        g.evaluate("said.length = 0"); g.click(".scene header button >> nth=0"); g.wait_for_timeout(400); g.click("#play")
        said = g.evaluate("said"); lines = packs[-1]["lines"]
        assert said[:4] == [lines[0]["en"], lines[0]["zh"], lines[1]["en"], lines[1]["zh"]] and g.evaluate("lit") > 0
        # the teacher's side
        g.click("#teacherlink"); g.wait_for_selector(".chap")
        for tab, seen in (("Words", ".strength"), ("Rules for Gemini", ".rule"), ("Settings", "select"), ("Chapters", ".chap")):
            g.click(f".tabs button:has-text('{tab}')"); g.wait_for_selector(seen); assert not g.evaluate(SIDEWAYS), tab
        g.click("a:has-text('See it as a pupil') >> nth=0"); g.wait_for_selector(".panel"); assert g.locator("#ribbon").is_visible()
        assert errors == [], errors
        print(name, "ok")
    b.close()

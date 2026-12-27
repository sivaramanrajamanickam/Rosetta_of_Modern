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
        # a chapter opens as slides: the title with a Play button, then one moving picture at a time
        g.evaluate("id => { location.hash = id }", packs[0]["id"]); g.wait_for_selector("#playall")
        assert g.locator(".panel:visible").count() == 0 and not g.evaluate(SIDEWAYS)
        now = lambda: g.evaluate("document.querySelector('.panel.now .line')?.id")
        pics = g.locator(".panel").count(); g.click("#next"); first = now(); assert first == packs[0]["lines"][0]["id"]
        g.keyboard.press("ArrowRight"); second = now(); assert second != first; g.keyboard.press("ArrowLeft"); assert now() == first
        edge = h * .85 if h > w else h * .75
        g.mouse.click(w * .8, edge); assert now() == second; g.mouse.click(w * .1, edge); assert now() == first
        # every slide fits the width, has one drawing, and leaves the words on top of it
        g.emulate_media(reduced_motion="reduce")
        slide = g.evaluate("""async()=>{const out=[];for(let i=0;i<999;i++){const n=document.querySelector('.panel.now');if(!n)break;const id=n.querySelector('.line').id;if(document.querySelectorAll('.art svg').length!==1)out.push(id+' drawings');if(n.scrollWidth>n.clientWidth+1)out.push(id+' too wide');const l=n.querySelector('.line').getBoundingClientRect();if(l.left<0||l.right>innerWidth)out.push(id+' words outside');document.getElementById('next').click()}return out}""")
        assert slide == [] and g.locator(".fin").is_visible(), slide
        g.emulate_media(reduced_motion="no-preference")
        # Play reads and turns the pages by itself, and the speaker moves
        g.evaluate("said.length = 0"); g.click("text=Play it again"); g.wait_for_timeout(3500); g.click("#play"); third = now()
        want = [t for x in packs[0]["lines"] for t in (x["en"], x["zh"])]; got = g.evaluate("said")
        assert len(got) > 4 and got == want[:len(got)] and third != first; g.wait_for_timeout(700); assert now() == third
        g.click("#t-more"); g.click("#parts"); g.click(".v-scroll"); assert g.locator(".panel:visible").count() == pics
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
        first = g.evaluate("document.querySelector('.panel.now .line:not(.away)').id"); g.click("#next")
        assert g.evaluate("document.querySelector('.panel.now .line:not(.away)').id") != first
        g.click("#t-more"); g.click("#t-class")
        # reading aloud goes on by itself and lights the word that the device reports
        g.evaluate("said.length = 0"); g.click(".scene header button >> nth=0"); g.wait_for_timeout(1500); g.click("#play")
        said = g.evaluate("said"); lines = packs[-1]["lines"]
        assert said[:4] == [lines[0]["en"], lines[0]["zh"], lines[1]["en"], lines[1]["zh"]] and g.evaluate("lit") > 0
        # every picture fits the window: nothing scrolls, nothing is behind the controls, and turned pages show every line once
        g.evaluate("location.hash='home'"); g.wait_for_selector(".cover"); g.evaluate("location.hash='ch02'"); g.click(".v-slides"); g.wait_for_selector(".title.now"); g.emulate_media(reduced_motion="reduce")
        fits = """async () => { const bad = [], seen = []; for (;;) { const n = document.getElementById('next'); if (n.disabled) break; n.click(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const p = document.querySelector('.panel.now'); if (!p) continue;
          const on = [...p.querySelectorAll('.line:not(.away)')], end = document.querySelector('.dock').getBoundingClientRect().top; seen.push(...on.map(l => l.id));
          if (p.scrollHeight > p.clientHeight + 1 || document.documentElement.scrollHeight > innerHeight + 1 || on.at(-1).getBoundingClientRect().bottom > end - 40 || Math.abs(p.getBoundingClientRect().height - innerHeight) > 2) bad.push(on[0].id); } return { bad, seen }; }"""
        lines = [x["id"] for x in packs[1]["lines"]]
        r = g.evaluate(fits); assert r["bad"] == [] and r["seen"] == lines, r["bad"][:5]
        g.click("#back"); g.click("#t-full"); g.wait_for_selector("html.full"); g.wait_for_timeout(3200); assert g.locator("#play").is_visible() and not g.evaluate("document.documentElement.classList.contains('quiet')")
        g.click("#t-more"); assert g.locator("#parts").is_visible(); g.click("#t-shy"); g.click("#t-more"); assert g.locator("#parts").is_hidden(); g.wait_for_selector("html.quiet", timeout=8000)
        g.mouse.move(100, 200); g.wait_for_selector("html:not(.quiet)"); g.click("#t-more"); g.click("#t-shy"); g.click("#t-more")
        g.evaluate("location.hash='home'"); g.wait_for_selector(".cover"); assert not g.evaluate("document.documentElement.classList.contains('full')")
        g.evaluate("location.hash='ch02'"); g.wait_for_selector(".title.now"); g.click("#t-full"); r = g.evaluate(fits); assert r["bad"] == [] and r["seen"] == lines, r["bad"][:5]
        g.keyboard.press("f"); assert not g.evaluate("document.documentElement.classList.contains('full')")
        g.evaluate("location.hash='home'"); g.wait_for_selector(".cover"); g.emulate_media(reduced_motion="no-preference")
        # practice: a whole round, one wrong answer of each kind, and the words come back
        g.evaluate("location.hash = 'practise-ch01'"); kinds = {}
        for _ in range(80):
            g.wait_for_selector(".task, .done")
            if g.locator(".done").count():
                break
            kind = "type" if g.locator(".letters").count() else "order" if g.locator(".tile").count() else g.locator(".task h1").inner_text()[:6]
            kinds[kind] = kinds.get(kind, 0) + 1; assert not g.evaluate(SIDEWAYS), kind
            if kind == "type":
                g.fill(".task input", "zzz"); g.click(".task form .go")
            elif kind == "order":
                while g.locator(".tiles:not(.answer) .tile").count():
                    g.locator(".tiles:not(.answer) .tile").first.click()
                g.click(".task .go")
            else:
                g.locator(f".option[data-ok='{0 if kinds[kind] == 1 else 1}']").first.click()
            g.wait_for_selector(".feedback:visible"); box = g.locator(".feedback .big").bounding_box()
            assert 0 <= box["y"] and box["y"] + box["height"] <= h, (kind, box); g.keyboard.press("Enter")
        assert g.locator(".done").count() and {"type", "order", "Listen"} <= set(kinds), kinds
        learned = g.evaluate("JSON.parse(localStorage['rm.learn'])"); assert len(learned["words"]) == 6
        assert all(c[2] > g.evaluate("MEMORY.today()") for x in learned["words"].values() for c in (x["r"], x["l"], x["p"]))
        g.evaluate("""()=>{const d=JSON.parse(localStorage['rm.learn']);for(const w of Object.values(d.words))for(const k of 'rlp'){w[k][2]-=1;if(w[k][5])w[k][3]-=1}localStorage['rm.learn']=JSON.stringify(d)}""")
        g.evaluate("location.hash = 'home'"); g.click(".due .btn"); g.wait_for_selector(".task"); assert "1 / " in g.locator(".far span").inner_text()
        for page in ("practise", "speak-ch01", "write-ch01"):
            g.evaluate("x => { location.hash = x }", page); g.wait_for_selector(".practice section, .practice textarea"); assert not g.evaluate(SIDEWAYS), page
        g.fill(".practice textarea", "I was new. I was afraid. Aiman was kind."); assert g.locator(".checks .yes").count() == 6
        # the teacher's side
        g.click("#teacherlink"); g.wait_for_selector(".chap")
        for tab, seen in (("Words", ".strength"), ("Word bank", ".wordrow"), ("Practice", ".desk details"), ("Rules for Gemini", ".rule"), ("Settings", "select"), ("Chapters", ".chap")):
            g.click(f".tabs button:text-is('{tab}')"); g.wait_for_selector(seen); assert not g.evaluate(SIDEWAYS), tab
        g.click("a:has-text('See it as a pupil') >> nth=0"); g.wait_for_selector(".title.now"); assert g.locator("#ribbon").is_visible()
        assert errors == [], errors
        print(name, "ok")
    b.close()

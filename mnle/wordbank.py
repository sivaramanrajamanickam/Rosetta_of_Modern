"""The file behind the teacher's Word bank: both lists, every partner, and which words the story has taught.

Teacher only. The app adds the teacher's corrections to it, so it changes only when the lists or the chapters change.
en: [word, form, CEFR level, source, [places of its partners in zh]]
zh: [word, pinyin, form, HSK level, source, [places of its partners in en]]
person, teacher, story: the pairs [en, zh] to check, those the teacher settled, and those that only the story uses.
taught: {place in en: [chapter that taught it, times read]}, taught_zh: {place in zh: chapter}, met_en and met_zh: other words that the story has used.
"""
import json

from . import pairs, schedule
from .mandarin import mark, reading

SOURCE = {"syllabus unit": "syllabus", "everyday use": "everyday"}


def make(s):
    en_rows, zh_rows, rows = pairs.load("words-en.csv"), pairs.load("words-zh.csv"), pairs.load("pairs.csv")
    en = [[r["word"], r["form"], r["cefr"], SOURCE.get(r["source"], r["source"]), r["mandarin"].split("/")] for r in en_rows]
    zh = [[r["word"], r["pinyin"], r["form"], r["hsk"], SOURCE.get(r["source"], r["source"]), r["english"].split("/")] for r in zh_rows]
    en_at, zh_at = {r[0]: i for i, r in enumerate(en)}, {r[0]: i for i, r in enumerate(zh)}
    story = []
    # the story teaches some phrases and meanings that the lists do not have
    for t in s.targets:
        w = t["word"]
        if w not in en_at:
            en_at[w] = len(en)
            en.append([w, "", "", "story", []])
        for z in t["mandarin"]:
            if z not in zh_at:
                zh_at[z] = len(zh)
                zh.append([z, " ".join(mark(x) for part in z.split("…") for x in reading(part)[0]), "", "", "story", []])
            if z not in en[en_at[w]][4]:
                en[en_at[w]][4].append(z)
                zh[zh_at[z]][5].append(w)
                story.append([en_at[w], zh_at[z]])
    for r in en:
        r[4] = [zh_at[z] for z in r[4]]
    for r in zh:
        r[5] = [en_at[e] for e in r[5]]
    pick = lambda how: [[en_at[r["english"]], zh_at[r["mandarin"]]] for r in rows if r["checked"] == how]
    times, chapter = {r["word"]: r["times"] for r in s.scores}, {t["word"]: t["chapter"] for t in s.targets if t["chapter"] <= s.no}
    text, taught_zh = [x.zh for x in s.segments], {}
    for t in s.targets:
        for z in t["mandarin"]:
            if t["chapter"] <= s.no and any(all(p in x for p in z.split("…")) for x in text):
                taught_zh[zh_at[z]] = min(t["chapter"], taught_zh.get(zh_at[z], 99))
    met = schedule.list_coverage([{"word": w} for w in en_at], s.segments)
    return {"en": en, "zh": zh, "person": pick("person"), "teacher": pick("teacher"), "story": story,
            "taught": {en_at[w]: [c, times.get(w, 0)] for w, c in chapter.items()}, "taught_zh": taught_zh,
            "met_en": sorted(en_at[w] for w in met - set(chapter)), "met_zh": sorted(zh_at[z] for z in s.zh_words if z in zh_at and zh_at[z] not in taught_zh)}


def write(site, s):
    (site / "chapters" / "words.json").write_text(json.dumps(make(s), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

"""Checks a chapter, stores it in SQLite and writes the package that the reader opens.

Run: python -m mnle.build          (stops with an error when a hard check fails)
"""
import csv
import hashlib
import json
import sqlite3
import sys
from pathlib import Path

from wordfreq import zipf_frequency

from . import comic, coverage, curriculum, practice, schedule, story
from .english import tokenize
from .mandarin import DATA, annotate
from .markup import parse_chapter

ROOT = DATA.parent
COLOURS = 6


def version(*parts):
    return hashlib.sha256("\x1f".join(parts).encode()).hexdigest()[:12]


def analyse(seg):
    """Tokens, spans and warnings of one line."""
    colour = {g: i % COLOURS for i, g in enumerate(seg.groups)}
    cuts = [x for g in seg.groups.values() for span in g["zh"] for x in span]
    zh, warnings = annotate(seg.zh, cuts)
    en = [{"text": t, "start": a, "end": b, "base": base} for t, a, b, base in tokenize(seg.en)]

    def group_at(lang, tok):
        for g, spans in seg.groups.items():
            if any(a <= tok["start"] and tok["end"] <= b for a, b in spans[lang]):
                return g
        return None

    for lang, toks in (("en", en), ("zh", zh)):
        for i, tok in enumerate(toks):
            tok["id"], tok["group"] = f"{seg.id}-{lang}{i + 1}", group_at(lang, tok)
    return {"en": en, "zh": zh, "colour": colour, "warnings": warnings}


def check_alignment(seg, info):
    errors = []
    for lang, text in (("en", seg.en), ("zh", seg.zh)):
        for tok in info[lang]:
            if text[tok["start"]:tok["end"]] != tok["text"]:
                errors.append(f"{seg.id}: token {tok['text']} does not match its place in the text")
        for g, spans in seg.groups.items():
            for a, b in spans[lang]:
                if not any(t["start"] < b and t["end"] > a for t in info[lang]):
                    errors.append(f"{seg.id}: group {g} covers no word in {lang}")
                if any(t["start"] < b < t["end"] or t["start"] < a < t["end"] for t in info[lang]):
                    errors.append(f"{seg.id}: group {g} cuts a word in {lang}")
    # every Mandarin character must have its pinyin syllable
    for tok in info["zh"]:
        if len(tok["citation"].split()) != len(tok["text"]):
            errors.append(f"{seg.id}: {tok['text']} and its pinyin do not match")
    return errors


def process(chapter, bible, characters, targets, state):
    cid = f"ch{chapter['no']:02d}"
    segments = parse_chapter((story.CONTENT / chapter["file"]).read_text(encoding="utf-8"), cid)
    errors, notes, state = story.check_chapter(chapter, segments, bible, characters, state)
    errors += curriculum.errors(chapter, bible["form"])
    pictures, wrong = comic.load(chapter, segments, characters)
    errors += wrong
    quiz, wrong, quiz_text = practice.load(cid, segments, targets)
    errors += wrong
    info = {}
    for s in segments:
        info[s.id] = analyse(s)
        errors += check_alignment(s, info[s.id])
    counts, found = coverage.report(targets, segments, chapter["no"])
    errors += [f"target word '{w}' is not in the story" for w in counts["missing"] if chapter["no"] == next(t["chapter"] for t in targets if t["word"] == w)]
    pinyin = [f"{s.id}: {w}" for s in segments for w in info[s.id]["warnings"]]
    translation = coverage.translation_notes(targets, segments, found)
    return dict(id=cid, quiz=quiz, quiz_text=quiz_text, pictures=pictures, segments=segments, info=info, errors=errors, counts=counts, found=found, state=state,
                flags={"style": notes, "pinyin": pinyin, "translation": translation})


def store(db, chapter, r, characters):
    db.executemany("INSERT OR IGNORE INTO character VALUES (?,?,?,?)",
                   [(k, c["name"], c["zh"], json.dumps(c, ensure_ascii=False)) for k, c in characters.items()])
    ver = version(*(s.en + s.zh for s in r["segments"]), r["quiz_text"])  # new questions need a new approval too
    db.execute("INSERT INTO chapter VALUES (?,?,?,?,?,?)", (r["id"], chapter["no"], chapter["title"]["en"], chapter["title"]["zh"], chapter["status"], ver))
    for sc in chapter["scenes"]:
        db.execute("INSERT INTO scene VALUES (?,?,?,?,?,?,?,?,?,?)", (f"{r['id']}-{sc['id']}", r["id"], sc["title"]["en"], sc["title"]["zh"], sc["day"], sc["time"],
                   sc["place"], sc["purpose"], json.dumps(sc["needs"]), json.dumps(sc["sets"])))
    for i, s in enumerate(r["segments"]):
        db.execute("INSERT INTO segment VALUES (?,?,?,?,?,?,?,NULL,?)", (s.id, f"{s.chapter}-{s.scene}", i, s.who, s.kind, s.en, s.zh, version(s.en, s.zh)))
        inf = r["info"][s.id]
        for lang in ("en", "zh"):
            db.executemany("INSERT INTO token VALUES (?,?,?,?,?,?,?,?,?,?)", [
                (t["id"], s.id, lang, t["start"], t["end"], t["text"], t.get("base", t["text"]), t.get("pinyin"), t.get("citation"),
                 f"{s.id}-g{t['group']}" if t["group"] else None) for t in inf[lang]])
            db.executemany("INSERT INTO alignment VALUES (?,?,?,?,?,?)", [
                (f"{s.id}-g{g}", s.id, lang, a, b, inf["colour"][g]) for g, spans in s.groups.items() for a, b in spans[lang]])
    for word, hits in r["found"].items():
        db.executemany("INSERT INTO exposure VALUES (?,?,?)", [(f"en:{word}", sid, json.dumps(sp)) for sid, sp in hits])
    db.executemany("INSERT INTO flag (segment_id, kind, note) VALUES (?,?,?)", [(n.split(": ")[0], k, n.split(": ", 1)[1]) for k, ns in r["flags"].items() for n in ns])
    return ver


def package(chapter, r, bible, characters, targets, ver):
    word_of = {}
    for t in targets:
        for sid, spans in r["found"].get(t["word"], []):
            word_of.setdefault(sid, []).append({"word": t["word"], "zh": t["mandarin"][0], "spans": spans})
    lines = []
    for s in r["segments"]:
        inf = r["info"][s.id]
        lines.append({"id": s.id, "scene": s.scene, "who": s.who, "kind": s.kind, "en": s.en, "zh": s.zh,
                      "tokens": {lang: [[t["start"], t["end"], t["group"], *([t["pinyin"]] if lang == "zh" else [])] for t in inf[lang]] for lang in ("en", "zh")},
                      "groups": [{"id": g, "colour": inf["colour"][g], **s.groups[g]} for g in s.groups], "words": word_of.get(s.id, [])})
    cast = sorted({s.who for s in r["segments"]})
    return {"format": 1, "id": r["id"], "no": chapter["no"], "version": ver, "status": chapter["status"], "form": bible["form"], "book": bible["title"], "title": chapter["title"],
            "offsets": "Unicode code points, start included, end not included",
            "cast": {c: {"name": characters[c]["name"], "zh": characters[c]["zh"], "colour": characters[c]["look"]["accent"]} for c in cast},
            "scenes": [{"id": x["id"], "title": x["title"], "place": bible["places"][x["place"]], "time": x["time"], "alt": (x.get("picture") or {}).get("alt", ""), "beats": r["pictures"][x["id"]]} for x in chapter["scenes"]],
            "lines": lines, "practice": {**r["quiz"], "words": practice.words(targets, r["found"], r["segments"], r["info"])}}


def load_lexicon(db, targets):
    db.executemany("INSERT INTO source VALUES (:id,:title,:version,:licence,:address,:used_for)", json.loads((DATA / "sources.json").read_text(encoding="utf-8")))
    for lang in curriculum.FILES:
        for form, c in curriculum.load(lang).items():
            db.executemany("INSERT INTO standard VALUES (?,?,?,?,?,?,?)", [(lang, int(form), s["code"], s["text"], s["skill"], s["page"], c["document"]) for s in c["standards"]])
    with open(DATA / "words-en.csv", encoding="utf-8") as f:
        db.executemany("INSERT INTO lexeme VALUES ('en:'||:word,'en',:word,NULL,:pos,:cefr,NULLIF(:form,''),NULLIF(:everyday_rank,''),:zipf,:source)", csv.DictReader(f))
    with open(DATA / "words-zh.csv", encoding="utf-8") as f:
        db.executemany("INSERT INTO lexeme VALUES ('zh:'||:word,'zh',:word,:pinyin,NULL,:hsk,NULLIF(:form,''),NULLIF(:everyday_rank,''),:zipf,:source)", csv.DictReader(f))
    with open(DATA / "pairs.csv", encoding="utf-8") as f:
        db.executemany("INSERT INTO pair VALUES ('en:'||:english,'zh:'||:mandarin,:checked)", csv.DictReader(f))
    for t in targets:
        db.execute("INSERT OR IGNORE INTO lexeme VALUES (?,'en',?,NULL,'',NULL,1,NULL,NULL,'chosen for the story')", (f"en:{t['word']}", t["word"]))
        db.execute("INSERT INTO target VALUES (?,?,?)", (f"en:{t['word']}", t["chapter"], "/".join(t["mandarin"])))


def build(out=ROOT / "build", site=ROOT / "site"):
    bible, characters, targets = story.load_bible(), story.load_characters(), coverage.load_targets()
    out.mkdir(exist_ok=True)
    (site / "chapters").mkdir(parents=True, exist_ok=True)
    path = out / "engine.db"
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.executescript((Path(__file__).parent / "schema.sql").read_text(encoding="utf-8"))
    load_lexicon(db, targets)
    state, results, history, so_far, words = None, [], {}, [], schedule.master()
    for chapter in bible["chapters"]:
        if "file" not in chapter:
            continue
        r = process(chapter, bible, characters, targets, state)
        results.append(r)
        if r["errors"]:
            continue
        state = r["state"]
        history[chapter["no"]] = r["found"]
        so_far += r["segments"]
        r["scores"] = schedule.scores(targets, history, chapter["no"], lambda w: zipf_frequency(w, "en"))
        r["list"] = {"size": len(words), "met": len(schedule.list_coverage(words, so_far))}
        ver = store(db, chapter, r, characters)
        pack = package(chapter, r, bible, characters, targets, ver)
        dump = lambda name, data: (site / "chapters" / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        dump(f"{r['id']}.json", pack)
        dump(f"{r['id']}.report.json", {"id": r["id"], "version": ver, "counts": r["counts"], "flags": r["flags"], "scores": r["scores"], "boost": schedule.boost(r["scores"]), "list": r["list"]})
    db.commit()
    if any(r["errors"] for r in results):
        db.close()
        return results
    index = [{"id": r["id"], "no": c["no"], "title": c["title"]} for r, c in zip(results, (c for c in bible["chapters"] if "file" in c))]
    (site / "chapters" / "index.json").write_text(json.dumps({"book": bible["title"], "chapters": index}, ensure_ascii=False), encoding="utf-8")
    db.close()
    return results


def main():
    from .next_chapter import write_brief  # it builds on this file
    bad = False
    for r in build():
        c = r["counts"]
        print(f"{r['id']}: {len(r['segments'])} lines, {c['running_words']} English words, {c['different_lemmas']} different words")
        print(f"  target words: {c['targets_appearing']} of {c['targets_due']} due now, {len(c['seen_once'])} seen only once")
        if "scores" in r:
            weak = [x["word"] for x in r["scores"][:8]]
            print(f"  words of the big list met so far: {r['list']['met']} of {r['list']['size']}. Weakest: {', '.join(weak)}")
        for kind, notes in r["flags"].items():
            print(f"  {kind}: {len(notes)} for a person to check")
        for e in r["errors"]:
            bad = True
            print("  ERROR", e)
    if not bad:
        write_brief(ROOT / "site")
    sys.exit(bad)


if __name__ == "__main__":
    main()

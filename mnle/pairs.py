"""Joins the two word lists: every English word gets a Mandarin partner that is in the Mandarin list, and the other way round.

Partners come from data/pairs-raw.json (tools/make_pairs.py). A partner that was missing from the other list is added to it.
`checked` is "dictionary" when CC-CEDICT gives the same meaning, "both ways" when the English word led to the Mandarin one
and the Mandarin word led back to the English one in separate questions, otherwise "person": somebody should look at it.
Writes data/pairs.csv, a `mandarin` column in words-en.csv and an `english` column in words-zh.csv. Run: python -m mnle.pairs
"""
import csv
import gzip
import json
import re
from collections import defaultdict
from functools import lru_cache

from wordfreq import zipf_frequency

from . import textbooks
from .english import lemma
from .mandarin import DATA, mark, reading

HAN = re.compile(r"[\u4e00-\u9fff]+")
SMALL = {"to", "a", "an", "the", "be", "sb", "sth", "of", "one", "s"}


@lru_cache(maxsize=1)
def glosses():
    """{simplified word: [each English meaning in CC-CEDICT]}"""
    out = defaultdict(list)
    with gzip.open(DATA / "cedict.txt.gz", "rt", encoding="utf-8") as f:
        for line in f:
            m = re.match(r"\S+ (\S+) \[[^\]]*\] /(.*)/", line)
            if m:
                out[m[1]] += m[2].lower().split("/")
    return out


def words_of(text):
    return {lemma(w) for w in re.findall(r"[a-z]+", text.lower())} - SMALL


def agrees(en, zh):
    """Does the dictionary give this English word for the Mandarin word?"""
    want = words_of(en)
    return bool(want) and any(want <= words_of(g) for g in glosses().get(zh, []))


def bare(zh):
    """政治的 is 政治 with a grammar ending. The list holds the word itself."""
    return zh[:-1] if len(zh) > 2 and zh.endswith("的") and zh[:-1] in glosses() else zh


def load(name):
    with open(DATA / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def save(name, rows):
    with open(DATA / name, "w", encoding="utf-8", newline="") as f:
        out = csv.DictWriter(f, rows[0].keys(), lineterminator="\n")
        out.writeheader()
        out.writerows(rows)


def join(en_rows, zh_rows, raw):
    """Returns both lists with partners, and the pairs. Nothing is dropped from either list."""
    en_rows = [{k: v for k, v in r.items() if k != "mandarin"} for r in en_rows if r["source"] != "partner"]
    zh_rows = [{k: v for k, v in r.items() if k not in ("english", "form")} for r in zh_rows if r.get("source") != "partner"]
    english, mandarin = {r["word"] for r in en_rows}, {r["word"] for r in zh_rows}
    pairs = {}
    for en, options in raw["en"].items():
        for zh in map(bare, options):
            if en in english and HAN.fullmatch(zh):
                pairs[en, zh] = {"en"}
    for zh, options in raw["zh"].items():
        for e in options:
            e, low = e.strip(), e.strip().lower()
            key = low if low in english else lemma(low) if low.isalpha() and lemma(low) in english else e
            if zh in mandarin and key:
                pairs.setdefault((key, zh), set()).add("zh")
    rows = [dict(english=e, mandarin=z, checked="dictionary" if agrees(e, z) else "both ways" if len(asked) == 2 else "person") for (e, z), asked in pairs.items()]
    by_en, by_zh = defaultdict(list), defaultdict(list)
    for r in rows:
        by_en[r["english"]].append(r)
        by_zh[r["mandarin"]].append(r)
    first = lambda group, side: "/".join(dict.fromkeys(r[side] for r in group))
    form_of = {r["word"]: r["form"] for r in en_rows}
    for e in [e for e in by_en if e not in english]:
        en_rows.append(dict(word=e, form="", cefr="", pos="", everyday_rank="", zipf=zipf_frequency(e, "en"), source="partner"))
    zh_rows = [{**{k: v for k, v in r.items() if k != "source"}, "source": r.get("source") or "everyday use"} for r in zh_rows]
    books = textbooks.counts()
    for z in [z for z in by_zh if z not in mandarin]:
        syl, warn = reading(z)
        zh_rows.append(dict(word=z, pinyin=" ".join(mark(s) for s in syl), characters=len(z), hsk="", everyday_rank="", zipf=zipf_frequency(z, "zh"), check="yes" if warn else "", source="partner"))
    for r in en_rows:
        r["mandarin"] = first(by_en[r["word"]], "mandarin")
    for r in zh_rows:
        r["form"] = textbooks.first_form(r["word"], books)  # the first textbook that uses it
        r["english"] = first(by_zh[r["word"]], "english")
    return en_rows, zh_rows, rows


def main():
    raw = json.loads((DATA / "pairs-raw.json").read_text(encoding="utf-8"))
    en, zh = load("words-en.csv"), load("words-zh.csv")
    zh, found = textbooks.add(zh, {r["word"] for r in en if r["source"] != "partner"})
    raw["zh"] = {**found, **raw["zh"]}
    en, zh, pairs = join(en, zh, raw)
    save("words-en.csv", en)
    save("words-zh.csv", zh)
    save("pairs.csv", pairs)
    for name, rows, side in (("English", en, "mandarin"), ("Mandarin", zh, "english")):
        print(f"{name}: {len(rows)} words, {sum(r['source'] == 'partner' for r in rows)} of them added as partners, {sum(not r[side] for r in rows)} without a partner", [r["word"] for r in rows if not r[side]][:20])
    print(f"{len(pairs)} pairs: {sum(p['checked'] == 'dictionary' for p in pairs)} agree with the dictionary, {sum(p['checked'] == 'both ways' for p in pairs)} found both ways, {sum(p['checked'] == 'person' for p in pairs)} for a person to check")


if __name__ == "__main__":
    main()

"""Words of the five Bahasa Cina textbooks, Forms 1 to 5.

data/textbook-zh.csv holds only words and how often each book uses them. No sentence of a book is kept.
The words come from the text layer of the PDFs on the Ministry's page, cut into words by the browser's own word splitter,
so a few cuts are wrong; for that reason only words that are in CC-CEDICT are kept.
Names are left out: the dictionary writes their pinyin with a capital letter.
"""
import csv
import gzip
import re
from functools import lru_cache

from wordfreq import zipf_frequency

from .mandarin import DATA, mark, reading

FORMS = ("1", "2", "3", "4", "5")
USES, BOOKS = 3, 2  # a word joins the list when the books use it 3 times or more, in 2 books or more
SKIP = re.compile(r"^(cl:|see |variant of|old variant|used in|abbr|also written|also pr|surname|\(classical\)|\(archaic\)|\(old\)|classifier|erhua|same as|equivalent |japanese variant|\(dialect\)|\(bound form\))")


KEEP = {"华文": "Chinese language", "端午": "Dragon Boat Festival", "中秋": "Mid-Autumn Festival", "冬至": "winter solstice", "九月": "September", "笔画": "stroke", "苍白": "pale"}  # wanted, though written like names, missing a short meaning, or with a rare one (wan is not want)


@lru_cache(maxsize=1)
def glosses():
    """{simplified word: [each English meaning]}, without the entries that are names."""
    out = {}
    with gzip.open(DATA / "cedict.txt.gz", "rt", encoding="utf-8") as f:
        for line in f:
            m = re.match(r"\S+ (\S+) \[([^\]]*)\] /(.*)/", line)
            if m and not m[2][:1].isupper():
                out.setdefault(m[1], []).extend(m[3].lower().split("/"))
    return out


def counts():
    with open(DATA / "textbook-zh.csv", encoding="utf-8") as f:
        return {r["word"]: {k: int(r[k]) for k in FORMS if r[k]} for r in csv.DictReader(f)}


def meanings(word, english, most=2):
    """Short English partners for a word, taken from the dictionary: those already in the English list first."""
    if word in KEEP:
        return [KEEP[word]]
    out = []
    for gloss in glosses().get(word, []):
        if SKIP.match(gloss):
            continue
        for g in re.split(r"[;,]", re.sub(r"\([^)]*\)|\[[^\]]*\]", "", gloss)):
            g = re.sub(r"^(to be|to|a|an|the) ", "", " ".join(g.split())).strip(" .!?")
            if re.fullmatch(r"[a-z][a-z' -]*", g) and len(g.split()) <= 5 and g not in out and not re.search(r"\b(sb|sth|idiom|fig|lit|esp|etc)\b", g):
                out.append(g)
    short = [g for g in out if len(g.split()) <= 3]
    return sorted(short or out[:1], key=lambda g: g not in english)[:most]


def add(zh_rows, english):
    """The Mandarin list with the form where each word is first used, and with the textbook words that were missing.
    Also returns {word: English partners} for the new ones. A word without a short meaning in the dictionary is not added."""
    books, rows, found = counts(), [{**r, "form": ""} for r in zh_rows if r.get("source") not in ("partner", "textbook")], {}
    have = {r["word"] for r in rows}
    for w, c in books.items():
        if w in have or len(w) < 2 or sum(c.values()) < USES or len(c) < BOOKS:
            continue
        partners = meanings(w, english)
        if partners:
            found[w] = partners
            syl, warn = reading(w)
            rows.append(dict(word=w, pinyin=" ".join(mark(s) for s in syl), characters=len(w), hsk="", everyday_rank="", zipf=zipf_frequency(w, "zh"), check="yes" if warn else "", source="textbook", form=""))
    return rows, found


def first_form(word, books):
    return min(books.get(word, {"": 0}))

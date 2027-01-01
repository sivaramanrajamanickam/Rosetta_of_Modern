"""Mandarin words and pinyin, checked against CC-CEDICT, which is independent of the pinyin library."""
import gzip
import json
import logging
import re
from functools import lru_cache
from pathlib import Path

import jieba
from pypinyin import Style, lazy_pinyin

DATA = Path(__file__).resolve().parent.parent / "data"
HANZI = re.compile(r"[\u4e00-\u9fff]+")
ENTRY = re.compile(r"^(\S+) (\S+) \[([^\]]+)\]")
MARKS = {"a": "āáǎà", "e": "ēéěè", "i": "īíǐì", "o": "ōóǒò", "u": "ūúǔù", "ü": "ǖǘǚǜ"}
jieba.setLogLevel(logging.WARNING)


@lru_cache(maxsize=1)
def cedict():
    """{simplified word: {"lao3 shi1", ...}} in lower case; the neutral tone is 5."""
    out = {}
    with gzip.open(DATA / "cedict.txt.gz", "rt", encoding="utf-8") as f:
        for line in f:
            m = ENTRY.match(line)
            if m:
                out.setdefault(m[2], set()).add(m[3].lower().replace("u:", "v"))
    return out


@lru_cache(maxsize=1)
def reviewed():
    return json.loads((DATA / "readings.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _names():
    for w in reviewed()["words"]:
        jieba.add_word(w, freq=2_000_000)
    return True


def mark(syllable):
    """hao3 -> hǎo"""
    base, tone = syllable[:-1].replace("v", "ü"), int(syllable[-1])
    if tone == 5 or not set(base) & set(MARKS):
        return base
    if "a" in base or "e" in base:
        at = base.index("a") if "a" in base else base.index("e")
    elif "ou" in base:
        at = base.index("o")
    else:
        at = max(i for i, c in enumerate(base) if c in "iouü")
    return base[:at] + MARKS[base[at]][tone - 1] + base[at + 1:]


def segment(text, cuts=()):
    """[(word, start, end)] for Hanzi only. Words never cross a meaning-group border in `cuts`."""
    _names()
    out, edges = [], sorted({0, len(text), *cuts})
    for a, b in zip(edges, edges[1:]):
        for run in HANZI.finditer(text[a:b]):
            pos = a + run.start()
            for w in jieba.lcut(run[0], HMM=False):
                for piece in dictionary_words(w):
                    out.append((piece, pos, pos + len(piece)))
                    pos += len(piece)
    return out


def dictionary_words(chunk):
    """Split a chunk that is no dictionary word, longest word first: 英语老师 -> 英语, 老师."""
    out = []
    while chunk:
        n = next((n for n in range(len(chunk), 1, -1) if chunk[:n] in cedict() or chunk[:n] in reviewed()["words"]), 1)
        out.append(chunk[:n])
        chunk = chunk[n:]
    return out


def reading(word, text="", start=0):
    """Citation reading as numbered syllables, and a warning when a person must look at it."""
    for phrase, part, syl in reviewed()["context"]:
        if part == word and any(m.start() + phrase.index(part) == start for m in re.finditer(phrase, text)):
            return syl.split(), None
    for pattern, syl in reviewed()["pattern"]:
        if any(m["x"] == word and m.start("x") == start for m in re.finditer(pattern, text)):
            return syl.split(), None
    fixed = reviewed()["words"].get(word) or reviewed()["single"].get(word)
    if fixed:
        return fixed.split(), None
    known = sorted(k for k in cedict().get(word, ()) if len(k.split()) == len(word))
    if len(known) == 1:
        return known[0].split(), None
    syl = [s if s[-1].isdigit() else s + "5" for s in
           lazy_pinyin(word, style=Style.TONE3, neutral_tone_with_five=True, v_to_u=False)]
    if not known:
        return syl, f"{word}: not in the dictionary, used {' '.join(syl)}"
    return syl, f"{word}: more than one reading ({' / '.join(known)}), used {' '.join(syl)}"


def spoken(tokens):
    """Tone changes of 不 and 一, as they are said. tokens: [(word, [syllables])] of one unbroken phrase."""
    flat = [(ch, s) for w, syl in tokens for ch, s in zip(w, syl)]
    out = []
    for i, (ch, s) in enumerate(flat):
        nxt = flat[i + 1] if i + 1 < len(flat) else None
        prev = flat[i - 1] if i else None
        if ch == "不" and s == "bu4" and nxt and nxt[1][-1] == "4":
            s = "bu2"
        elif ch == "一" and s == "yi1" and nxt and not (prev and prev[0] in "第十期一二三四五六七八九") \
                and nxt[0] not in "一二三四五六七八九十":
            s = "yi2" if nxt[1][-1] == "4" or nxt[0] == "个" else "yi4" if nxt[1][-1] in "123" else s
        out.append(s)
    result, at = [], 0
    for w, syl in tokens:
        result.append(out[at:at + len(syl)])
        at += len(syl)
    return result


def annotate(text, cuts=()):
    """Tokens with pinyin, and the warnings."""
    toks, warnings, rows = segment(text, cuts), [], []
    for w, a, b in toks:
        syl, warn = reading(w, text, a)
        if len(syl) != len(w):
            warn = f"{w}: {len(w)} characters but {len(syl)} syllables"
        if warn:
            warnings.append(warn)
        rows.append([w, a, b, syl])
    phrase = []
    def flush():
        for row, said in zip(phrase, spoken([(r[0], r[3]) for r in phrase])):
            row.append(said)
        phrase.clear()
    for row in rows:
        if phrase and phrase[-1][2] != row[1]:
            flush()
        phrase.append(row)
    flush()
    return [{"text": w, "start": a, "end": b, "citation": " ".join(s),
             "pinyin": "".join(("'" if i and mark(x)[0] in "aāáǎàeēéěèoōóǒò" else "") + mark(x) for i, x in enumerate(said))}
            for w, a, b, s, said in rows], warnings

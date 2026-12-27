"""Builds the two master word lists: data/words-en.csv and data/words-zh.csv.

English: everyday frequency (wordfreq: films, news, books, web, encyclopedia), CEFR level (CEFR-J) and the
words named in the weekly plan's units. Mandarin: everyday frequency (wordfreq), a dictionary check (CC-CEDICT)
and the HSK 2021 level. The form of each word is our own suggestion. No official SPM word list exists.
Run: python -m mnle.wordlists, then python -m mnle.pairs, which adds the partners.
"""
import csv
import json
import re
from collections import Counter, defaultdict

from wordfreq import get_frequency_dict, zipf_frequency

from .english import lemma, tokenize
from .mandarin import DATA, cedict, mark, reading

LEVELS = {"A1": 1, "A2": 2, "B1": 3, "B2": 4}
SIZE_EN, SIZE_ZH = 3500, 5000
SMALL = {"a", "i"}
NOT_FOR_SCHOOL = {"beer", "wine", "alcohol", "whisky", "cocktail", "casino", "pub", "sexy", "sex", "sexual", "cigarette", "gun", "pistol"}


def cefr():
    """{lemma: (lowest level, {parts of speech})}"""
    out = {}
    with open(DATA / "cefrj-1.5.csv", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            for head in row["headword"].split("/"):
                w = head.strip().lower()
                if not re.fullmatch(r"[a-z]+(-[a-z]+)*", w):
                    continue
                level, pos = out.get(w, (9, set()))
                out[w] = (min(level, LEVELS.get(row["CEFR"], 9)), pos | {row["pos"]})
    return out


def unit_words():
    """Words named after 'Words:' in the units: {word or phrase: first form that uses it}."""
    out = {}
    units = json.loads((DATA / "units.json").read_text(encoding="utf-8"))
    for form in sorted(units):
        for note in units[form].values():
            m = re.search(r"Words: ([^.]+)\.", note)
            for w in re.split(r",\s*", m[1]) if m else []:
                w = re.sub(r"^(and|or) ", "", w.strip().lower())
                if re.fullmatch(r"[a-z]+([ -][a-z]+)*", w) and not w.startswith(("feelings", "opposites")):
                    out.setdefault(w, int(form))
    return out


def english():
    levels, units = cefr(), unit_words()
    mass = Counter()
    for w, f in get_frequency_dict("en", "large").items():
        if re.fullmatch(r"[a-z]+", w):
            mass[lemma(w)] += f
    by_lemma = defaultdict(lambda: [9, set()])
    for w, (level, pos) in levels.items():
        key = by_lemma[lemma(w)]
        key[0] = min(key[0], level)
        key[1] |= pos
    rank = {w: i for i, (w, _) in enumerate(mass.most_common(), 1)}
    rows = {}
    for w, form_no in units.items():
        key = w if " " in w else lemma(w)
        rows[key] = dict(level=by_lemma[key][0] if key in by_lemma else 9, form=form_no, why="syllabus unit")
    # every A1 and A2 word first, then B1 and B2 words from the most to the least common
    for w in sorted(by_lemma, key=lambda w: (max(by_lemma[w][0], 2) if by_lemma[w][0] < 3 else 3, rank.get(w, 10**6), w)):
        if len(rows) >= SIZE_EN:
            break
        level = by_lemma[w][0]
        if level > 4 or w in rows or w not in rank or w in NOT_FOR_SCHOOL or (len(w) == 1 and w not in SMALL):
            continue
        rows[w] = dict(level=level, form=None, why="everyday use")
    # inside one level the more common half comes a form earlier
    for level, (early, late) in {1: (1, 1), 2: (1, 2), 3: (3, 4), 4: (5, 5)}.items():
        group = sorted((w for w, r in rows.items() if r["form"] is None and r["level"] == level), key=lambda w: rank[w])
        for i, w in enumerate(group):
            rows[w]["form"] = early if i < len(group) / 2 else late
    name = {v: k for k, v in LEVELS.items()}
    return [dict(word=w, form=r["form"], cefr=name.get(r["level"], ""), pos="/".join(sorted(by_lemma[w][1] if w in by_lemma else [])),
                 everyday_rank=rank.get(w, ""), zipf=zipf_frequency(w, "en"), source=r["why"]) for w, r in rows.items()], mass


def hsk():
    path = DATA / "hsk-2021.csv"
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as f:
        return {r["word"]: r["level"] for r in csv.DictReader(f)}


def mandarin():
    levels = hsk()
    freq = {w: f for w, f in get_frequency_dict("zh", "large").items() if re.fullmatch(r"[\u4e00-\u9fff]+", w)}
    order = sorted(freq, key=lambda w: (-freq[w], w))
    rank = {w: i for i, w in enumerate(order, 1)}
    # News and web text hide home and classroom words such as 桌子, so all HSK 1 to 4 words come in as well.
    basic = {w for w, lv in levels.items() if lv in "1234" and w in cedict() and not (w.endswith("儿") and w[:-1] in cedict())}
    chosen = set(basic)
    for w in order:
        if len(chosen) >= SIZE_ZH:
            break
        if w in cedict():
            chosen.add(w)
    rows = []
    for w in sorted(chosen, key=lambda w: (rank.get(w, 10**6), w)):
        syl, warn = reading(w)
        rows.append(dict(word=w, pinyin=" ".join(mark(s) for s in syl), characters=len(w), hsk=levels.get(w, ""),
                         everyday_rank=rank.get(w, ""), zipf=zipf_frequency(w, "zh"), check="yes" if warn else ""))
    return rows, freq


def write(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        out = csv.DictWriter(f, rows[0].keys(), lineterminator="\n")
        out.writeheader()
        out.writerows(rows)


def coverage(words, mass):
    total = sum(mass.values())
    return round(100 * sum(mass.get(w, 0) for w in words) / total, 1)


def main():
    en, mass = english()
    zh, freq = mandarin()
    write(DATA / "words-en.csv", en)
    write(DATA / "words-zh.csv", zh)
    print(f"English: {len(en)} words, {coverage([r['word'] for r in en], mass)}% of running text")
    print("  by suggested form:", dict(sorted(Counter(r["form"] for r in en).items())))
    print("  from the syllabus units:", sum(r["source"] == "syllabus unit" for r in en))
    for n in (1000, 3000, 5000):
        print(f"Mandarin first {n}: {coverage([r['word'] for r in zh[:n]], freq)}% of running text")
    print("  Mandarin readings a person should check:", sum(r["check"] == "yes" for r in zh))


if __name__ == "__main__":
    main()

"""Gives every taught word a strength from 0 to 100 and chooses the words for the next chapter.

strength = 50 x how often it was read (goal: 6 times)
         + 30 x in how many chapters (goal: 3)
         + 20 x how fresh it is

A word is fresh until its next meeting is due. The wait grows with each chapter that used it: 1, 2, 4, 8 chapters.
The weakest words are boosted first; when two are equally weak, the more useful one wins.
This is strength in the story, not in a pupil's memory. Quiz results will be added as `recall` in Milestone 4.

Run: python -m mnle.schedule
"""
import csv
import random
from collections import Counter

from . import textbooks
from .english import tokenize
from .mandarin import DATA

GOAL, CHAPTERS = 6, 3
NEW_WORDS, BOOSTED = 15, 50


def strength(counts, now, recall=None):
    """counts: {chapter number: times read}. recall: share of right answers, 0 to 1, when it is known."""
    met = sorted(c for c, n in counts.items() if n and c <= now)
    if not met:
        return 0
    wait, gap = 2 ** (len(met) - 1), now + 1 - met[-1]
    fresh = 1 if gap <= wait else wait / gap
    value = 50 * min(1, sum(counts[c] for c in met) / GOAL) + 30 * min(1, len(met) / CHAPTERS) + 20 * fresh
    return round(value if recall is None else value * (0.4 + 0.6 * recall))


def useful(zipf):
    """0 for a rare word, 1 for one of the most common."""
    return max(0.0, min(1.0, (zipf - 2) / 4))


def scores(targets, history, now, zipf):
    """One row for each word that is due by chapter `now`, weakest first."""
    rows = []
    for t in targets:
        if t["chapter"] > now:
            continue
        counts = {c: len(found.get(t["word"], [])) for c, found in history.items()}
        s = strength(counts, now)
        rows.append(dict(word=t["word"], zh=t["mandarin"][0], strength=s, times=sum(counts.values()), chapters=sum(n > 0 for n in counts.values()),
                         last=max((c for c, n in counts.items() if n), default=None), since=t["chapter"], useful=round(useful(zipf(t["word"])), 2)))
    return sorted(rows, key=lambda r: (r["strength"], -r["useful"], r["word"]))


def boost(rows, size=BOOSTED):
    """The words that must come back in the next chapter."""
    return [r["word"] for r in rows if r["strength"] < 90][:size]


def room(rows):
    """How many new words the next chapter can take. Fewer when many old ones still need practice."""
    return NEW_WORDS if len([r for r in rows if r["strength"] < 90]) <= 2 * BOOSTED else NEW_WORDS // 2


def master():
    """The words to teach. Words that are only there as the partner of a Mandarin word have no form and are left out."""
    with open(DATA / "words-en.csv", encoding="utf-8") as f:
        return [w for w in csv.DictReader(f) if w["source"] != "partner"]


def list_coverage(words, segments):
    """Which words of the 3,500 list have appeared anywhere in the story, chosen or not."""
    text = Counter(t[3] for s in segments for t in tokenize(s.en))
    return {w["word"] for w in words if w["word"] in text}


def fresh_words(words, seen, targets, form, size=NEW_WORDS * 3):
    """New words for the next chapter: not met yet, for this form or earlier. Syllabus words come first, then words whose
    Mandarin partner is in the Bahasa Cina textbook of this form or earlier, then the most common.
    More than needed are given, so that the writer can take the ones that fit the plot."""
    known = {t["word"] for t in targets}
    pool = [w for w in words if w["word"] not in seen | known and int(w["form"]) <= form and w["pos"] not in ("", "determiner", "interjection")]
    taught = {w for w, c in textbooks.counts().items() if int(min(c)) <= form}
    pool.sort(key=lambda w: (w["source"] != "syllabus unit", w["mandarin"].split("/")[0] not in taught, w["cefr"] == "A1", -float(w["zipf"])))
    return [w["word"] for w in pool[:size]]


def simulate(order, chapters=30, new=NEW_WORDS, size=BOOSTED, used=0.85, seed=7):
    """Share of words that reach full practice when the boosted words are chosen by `order` ('weakest' or 'random').
    It starts like this story: 87 words in Chapter 1. `used` is the share of planned words that the writer really uses."""
    rnd, words = random.Random(seed), {}
    for now in range(1, chapters + 1):
        chosen = sorted(words, key=lambda w: strength(words[w], now - 1)) if order == "weakest" else rnd.sample(list(words), len(words))
        for w in chosen[:size]:
            if rnd.random() < used:
                words[w][now] = rnd.choice((1, 2, 2, 3))
        for i in range(87 if now == 1 else new):
            words[now, i] = {now: rnd.choice((1, 1, 2, 3))}
    old = [c for (start, _), c in words.items() if start <= chapters - 8]
    return sum(sum(c.values()) >= GOAL and len(c) >= CHAPTERS for c in old) / len(old)


if __name__ == "__main__":
    print("Share of words fully practised after 30 made-up chapters (6 readings in 3 chapters):")
    for new, size in ((20, 40), (20, 50), (15, 50), (10, 50)):
        print(f"{new} new and {size} boosted words in a chapter: weakest first {simulate('weakest', new=new, size=size):.0%}, chosen at random {simulate('random', new=new, size=size):.0%}")

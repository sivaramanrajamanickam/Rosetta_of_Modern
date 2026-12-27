"""Vocabulary counts. All of them come from code, never from a model."""
import csv
from collections import defaultdict

from .english import find_lexeme, lemma, tokenize
from .story import CONTENT


def load_targets(path=CONTENT / "targets.csv"):
    with open(path, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    keys = [" ".join(lemma(w) for w in r["word"].split()) for r in rows]
    twice = {k for k in keys if keys.count(k) > 1}
    if twice:
        raise ValueError(f"the same target is listed twice: {sorted(twice)}")
    return [dict(word=r["word"], mandarin=r["mandarin"].split("/"), chapter=int(r["chapter"])) for r in rows]


def exposures(targets, segments):
    """{word: [(segment id, spans)]}. A longer target wins: 'look for' is not also counted as 'look'."""
    found = defaultdict(list)
    ordered = sorted(targets, key=lambda t: -len(t["word"].split()))
    for s in segments:
        toks, used = tokenize(s.en), set()
        for t in ordered:
            for hit in find_lexeme(t["word"], toks):
                spans = {tuple(x) for x in hit}
                if spans & used:
                    continue
                used |= spans
                found[t["word"]].append((s.id, sorted(spans)))
    return found


def translation_notes(targets, segments, found):
    """Targets whose Mandarin line has none of the expected words."""
    by_id, notes = {s.id: s for s in segments}, []
    for t in targets:
        for sid, _ in found.get(t["word"], []):
            zh = by_id[sid].zh
            if not any(all(p in zh for p in option.split("…")) for option in t["mandarin"]):
                notes.append(f"{sid}: '{t['word']}' is expected as {' or '.join(t['mandarin'])}: {zh}")
    return notes


def report(targets, segments, chapter_no):
    found = exposures(targets, segments)
    due = [t for t in targets if t["chapter"] <= chapter_no]
    lemmas = {tok[3] for s in segments for tok in tokenize(s.en)}
    return {
        "targets_selected": len(targets),
        "targets_due": len(due),
        "targets_appearing": sum(t["word"] in found for t in due),
        "missing": [t["word"] for t in due if t["word"] not in found],
        "seen_once": [t["word"] for t in due if len(found.get(t["word"], [])) == 1],
        "exposures": {t["word"]: len(found.get(t["word"], [])) for t in due},
        "running_words": sum(len(tokenize(s.en)) for s in segments),
        "different_lemmas": len(lemmas),
        "recalled_by_learners": None,
    }, found

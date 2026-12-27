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


def means(target, zh):
    """Does the Mandarin line hold one of the expected meanings?"""
    return any(all(p in zh for p in option.split("…")) for option in target["mandarin"])


def hits(targets, segments):
    """(target, segment, spans, right meaning?). A longer target wins: 'look for' is not also counted as 'look'."""
    ordered = sorted(targets, key=lambda t: -len(t["word"].split()))
    for s in segments:
        toks, used, wrong = tokenize(s.en), set(), []
        for t in ordered:
            for hit in find_lexeme(t["word"], toks):
                spans = {tuple(x) for x in hit}
                if not means(t, s.zh):
                    wrong.append((t, spans))
                elif not spans & used:
                    used |= spans
                    yield t, s, sorted(spans), True
        for t, spans in wrong:
            if not spans & used:
                yield t, s, sorted(spans), False


def exposures(targets, segments):
    """{word: [(segment id, spans)]}, only where the word has the meaning that is being taught.
    'I lost the money' does not practise 'lost' in the meaning 迷路."""
    found = defaultdict(list)
    for t, s, spans, right in hits(targets, segments):
        if right:
            found[t["word"]].append((s.id, spans))
    return found


def translation_notes(targets, segments, found=None):
    """The same English word with a different Mandarin meaning: not counted, and shown to a person."""
    return [f"{s.id}: '{t['word']}' is not counted here, because the Mandarin does not say {' or '.join(t['mandarin'])}: {s.zh}"
            for t, s, _, right in hits(targets, segments) if not right]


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

"""English words, base forms and phrase matching."""
import re
from functools import lru_cache

import simplemma
from wordfreq import zipf_frequency

WORD = re.compile(r"[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*")
# The general lemmatiser is wrong or unhelpful for these forms in school English.
FIXED = {
    "left": "left", "lost": "lost", "locked": "locked", "found": "find", "saw": "see", "felt": "feel",
    "bigger": "big", "me": "i", "my": "my", "is": "be", "are": "be", "was": "be", "were": "be", "am": "be",
    "has": "have", "had": "have", "did": "do", "does": "do", "better": "good", "best": "good", "worse": "bad", "worst": "bad",
    "news": "news", "goods": "goods", "outing": "outing", "kilogramme": "kilogram", "tiring": "tiring", "his": "his", "her": "her", "us": "we", "them": "they", "him": "he",
}
# Malaysian schools use British spelling. Both spellings count as one word.
BRITISH = {
    "color": "colour", "favorite": "favourite", "neighbor": "neighbour", "behavior": "behaviour", "honor": "honour", "humor": "humour",
    "labor": "labour", "flavor": "flavour", "harbor": "harbour", "rumor": "rumour", "center": "centre", "theater": "theatre",
    "meter": "metre", "liter": "litre", "kilometer": "kilometre", "centimeter": "centimetre", "gray": "grey", "traveler": "traveller", "jewelry": "jewellery",
    "defense": "defence", "program": "programme", "catalog": "catalogue", "dialog": "dialogue", "math": "maths", "mom": "mum",
    "pajamas": "pyjamas", "aluminum": "aluminium", "analyze": "analyse", "paralyze": "paralyse", "skillful": "skilful",
}
KEEP_Z = {"size", "prize", "seize", "capsize", "maize"}


def british(w):
    if w.endswith("ize") and w not in KEEP_Z:
        return w[:-3] + "ise"
    return BRITISH.get(w, w)


CONTRACTIONS = {"n't": "not", "'s": None, "'re": "be", "'m": "be", "'ll": "will", "'ve": "have", "'d": None}


@lru_cache(maxsize=None)
def lemma(word):
    w = word.lower().replace("’", "'")
    for end in CONTRACTIONS:
        if w.endswith(end) and len(w) > len(end):
            w = w[: -len(end)]
            w = {"ca": "can", "wo": "will"}.get(w, w)
            break
    if w in FIXED:
        return FIXED[w]
    if british(w) != w:
        return british(w)
    base = simplemma.lemmatize(w, lang="en").lower()
    # singing -> singe is a known slip: an -ing or -ed word must come from a more common verb.
    if w.endswith(("ing", "ed")) and base.endswith("e") and zipf_frequency(base, "en") < 2.6:
        shorter = base[:-1]
        base = shorter if zipf_frequency(shorter, "en") > zipf_frequency(base, "en") else w
    return british(base)


def tokenize(text):
    """[(surface, start, end, lemma)]; contractions stay one token."""
    return [(m[0], m.start(), m.end(), lemma(m[0])) for m in WORD.finditer(text)]


def find_lexeme(target, tokens, gap=2):
    """Spans of a word or phrase. A phrase may be split: 'turn it off' is found for 'turn off'."""
    want = [lemma(w) if w not in FIXED else FIXED[w] for w in target.split()]
    hits = []
    for i, tok in enumerate(tokens):
        if tok[3] != want[0]:
            continue
        at, used = i, [i]
        for w in want[1:]:
            nxt = next((j for j in range(at + 1, min(at + 2 + gap, len(tokens))) if tokens[j][3] == w), None)
            if nxt is None:
                break
            used.append(nxt)
            at = nxt
        if len(used) == len(want):
            hits.append([tokens[j][1:3] for j in used])
    return hits

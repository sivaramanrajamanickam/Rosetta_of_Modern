"""What the app needs for practice after a chapter: the taught words with their meanings, and the written questions.

The questions are in content/chNN.quiz.txt. The word tasks are made in the browser (site/practice.js) from `words`.
"""
from . import story
from .mandarin import annotate


def option_in(target, zh):
    """Which of the expected meanings does this Mandarin line use?"""
    return next((i for i, o in enumerate(target["mandarin"]) if all(p in zh for p in o.split("…"))), None)


def pinyin(option, lines):
    """The reading in the story when the meaning stands there as whole words, because a person has checked it there."""
    for zh, tokens in lines:
        at = zh.find(option)
        inside = [t for t in tokens if at <= t["start"] and t["end"] <= at + len(option)] if at >= 0 else []
        if inside and "".join(t["text"] for t in inside) == option:
            return " ".join(t["pinyin"] for t in inside)
    return "…".join(" ".join(t["pinyin"] for t in annotate(p)[0]) for p in option.split("…"))


def words(targets, found, segments, info):
    by_id = {s.id: s for s in segments}
    out = []
    for t in targets:
        hits = found.get(t["word"], [])
        if not hits:
            continue
        lines = [(by_id[sid].zh, info[sid]["zh"]) for sid, _ in hits]
        out.append({"word": t["word"], "no": t["chapter"], "zh": t["mandarin"], "py": [pinyin(o, lines) for o in t["mandarin"]],
                    "lines": [[sid, option_in(t, by_id[sid].zh)] for sid, _ in hits]})
    return out


def load(cid, segments, targets):
    """(questions, errors, text). A chapter without a file has word tasks only."""
    path = story.CONTENT / f"{cid}.quiz.txt"
    out, errors = {"ask": [], "say": [], "write": None}, []
    if not path.exists():
        return out, errors, ""
    raw = path.read_text(encoding="utf-8")
    known, taught = {s.id for s in segments}, {t["word"] for t in targets if t["chapter"] <= int(cid[2:])}
    text = [x.strip() for x in raw.splitlines() if x.strip() and not x.startswith("#")]
    for n, row in enumerate(text, 1):
        kind, first, *rest = [x.strip() for x in row.split("|")] + [""]
        rest = rest[:-1] if rest else rest
        where = f"{cid} practice {n}"
        if kind in ("ask", "say"):
            ids = [f"{cid}-{x.strip()}" for x in first.split(",")]
            errors += [f"{where}: there is no line {x}" for x in ids if x not in known]
        if kind == "ask":
            if len(rest) != 5 or len(set(rest)) != 5 or not all(rest):
                errors.append(f"{where}: a question needs one right answer and three different wrong ones")
            else:
                out["ask"].append({"q": rest[0], "a": rest[1:], "lines": ids})
        elif kind == "say":
            out["say"] += ids
        elif kind == "write" and len(rest) == 1 and rest[0]:
            use = [x.strip() for x in first.split(",")]
            errors += [f"{where}: '{w}' is not a word that was taught by then" for w in use if w not in taught]
            out["write"] = {"words": use, "task": rest[0]}
        else:
            errors.append(f"{where}: this line cannot be read")
    return out, errors, "\n".join(text)

"""Contradiction checks. Hard errors stop a chapter; notes go to the teacher.

These checks read the declared story facts and the words on the page. They cannot understand a plot,
so a person still reads every chapter before it is approved.
"""
import json
import re
from pathlib import Path

from .english import tokenize

CONTENT = Path(__file__).resolve().parent.parent / "content"
SENTENCE_END = re.compile(r"(?<=[.!?])[’”'\"]*\s+|(?<=…)\s+|\.\.\.\s*")


def load_bible(path=CONTENT / "bible.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def load_characters(path=CONTENT / "characters.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))["characters"]


def rules(reader):
    """The writing rules for one job: 'plan' or 'write'."""
    items = json.loads((CONTENT / "rules.json").read_text(encoding="utf-8"))["rules"]
    return "\n".join(f"- {r['rule']}" for r in items if r["for"] in (reader, "both"))


def prompt(name, **values):
    """Fills a prompt from content/prompts/. The app's own server fills the same files."""
    text = (CONTENT / "prompts" / f"{name}.txt").read_text(encoding="utf-8").strip()
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(values[m[1]]), text)


def new_state():
    return {"facts": {}, "knows": {}, "objects": set(), "clock": (0, "00:00")}


def check_scene(scene, segments, bible, state):
    """Check one scene against everything before it, then move the state forward."""
    errors, sid = [], scene["id"]
    facts, knows = state["facts"], state["knows"]
    clock = (scene["day"], scene["time"])
    if clock <= state["clock"]:
        errors.append(f"{sid}: starts at {clock}, but the story is already at {state['clock']}")
    for place in filter(None, (scene["place"], scene.get("then"))):
        if place not in bible["places"]:
            errors.append(f"{sid}: unknown place {place}")
    for who in scene["cast"]:
        if who not in bible["characters"]:
            errors.append(f"{sid}: {who} is not in the story bible")
    for fact, value in scene["needs"].items():
        if facts.get(fact) != value:
            errors.append(f"{sid}: needs {fact} = {value}, but it is {facts.get(fact, 'not set')}")
    for who, items in scene["uses"].items():
        for k in items:
            if k not in knows.get(who, set()):
                errors.append(f"{sid}: {who} uses '{bible['knowledge'].get(k, k)}' before learning it")
    seen = state["objects"] | set(scene["introduces"])
    speakers = {s.who for s in segments}
    for who in sorted(speakers - set(scene["cast"])):
        errors.append(f"{sid}: {who} speaks but is not in the scene")
    for s in segments:
        words = {w for t in tokenize(s.en) for w in (t[0].lower(), t[3])}
        for oid, obj in bible["objects"].items():
            if oid not in seen and words & set(obj["en"]):
                errors.append(f"{s.id}: '{obj['en'][0]}' is mentioned before it is introduced")
        for name, zh in bible["fixed_names"].items():
            if name in s.en.replace("’", "'") and zh not in s.zh:
                errors.append(f"{s.id}: {name} must be {zh} in Mandarin")
        for bad in bible["limits"]["forbidden"]:
            if bad in words:
                errors.append(f"{s.id}: '{bad}' is not allowed in a school story")
        if s.kind == "narration" and s.who != bible["narrator"]:
            errors.append(f"{s.id}: only {bible['narrator']} tells the story")
    for who, items in scene["learns"].items():
        for k in items:
            if k not in bible["knowledge"]:
                errors.append(f"{sid}: unknown knowledge {k}")
            if who not in scene["cast"]:
                errors.append(f"{sid}: {who} learns something but is not there")
            knows.setdefault(who, set()).add(k)
    facts.update(scene["sets"])
    state["objects"] = seen
    state["clock"] = clock
    return errors


def check_chapter(chapter, segments, bible, characters, state=None):
    state = state or new_state()
    errors, notes = [], []
    for scene in chapter["scenes"]:
        lines = [s for s in segments if s.scene == scene["id"]]
        if not lines:
            errors.append(f"{scene['id']}: has no text")
        errors += check_scene(scene, lines, bible, state)
    planned = {s["id"] for s in chapter["scenes"]}
    errors += [f"{sc}: is not in the story bible" for sc in sorted({s.scene for s in segments} - planned)]
    limit = bible["limits"]["max_words_per_sentence"]
    for s in segments:
        for part in SENTENCE_END.split(s.en):
            n = len(tokenize(part or ""))
            if n > limit:
                notes.append(f"{s.id}: a sentence has {n} words, the limit is {limit}")
    text = " ".join(s.en for s in segments).lower()
    for who in bible["characters"]:
        catch = characters[who].get("catch", "").lower().rstrip(".!?")
        if catch and text.count(catch) > bible["limits"]["catchphrase_uses_per_chapter"]:
            errors.append(f"{who}: the catchphrase is used too often")
    for word, most in bible["limits"].get("repeats", {}).items():
        n = len(re.findall(rf"\b{word}\b", text))
        if n > most:
            notes.append(f"{segments[0].id}: '{word}' is used {n} times in this chapter, the limit is {most}")
    for t in bible["threads"]:
        if "resolved" not in t and t["resolve_in"] < chapter["no"]:
            errors.append(f"{t['id']}: should be answered by chapter {t['resolve_in']}, but it is still open")
    return errors, notes, state

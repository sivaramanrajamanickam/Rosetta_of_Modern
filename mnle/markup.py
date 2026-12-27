"""Reads the chapter text format.

    number|who|English|Mandarin      with [text]3 marking meaning group 3 in both languages

Offsets are Unicode code points, half open [start, end), counted in the plain text.
"""
import re
from dataclasses import dataclass, field

GROUP = re.compile(r"\[([^\[\]]+)\](\d+)")
KINDS = {"*": "narration", "~": "thought", "": "speech"}


class MarkupError(ValueError):
    pass


@dataclass
class Segment:
    id: str
    chapter: str
    scene: str
    who: str
    kind: str
    en: str
    zh: str
    groups: dict = field(default_factory=dict)  # {1: {"en": [[0, 3]], "zh": [[0, 2]]}}


def strip_groups(marked):
    """Return the plain text and {group: [[start, end], ...]}."""
    out, spans, pos, length = [], {}, 0, 0
    for m in GROUP.finditer(marked):
        before = marked[pos:m.start()]
        out.append(before)
        length += len(before)
        spans.setdefault(int(m[2]), []).append([length, length + len(m[1])])
        out.append(m[1])
        length += len(m[1])
        pos = m.end()
    out.append(marked[pos:])
    text = "".join(out)
    if "[" in text or "]" in text:
        raise MarkupError(f"a bracket has no number or no partner: {marked}")
    return text, spans


def parse_line(line, chapter, scene):
    parts = line.split("|")
    if len(parts) != 4:
        raise MarkupError(f"expected 4 parts, found {len(parts)}: {line}")
    number, who, en, zh = (p.strip() for p in parts)
    if not re.fullmatch(r"\d{3}", number):
        raise MarkupError(f"line number must have 3 digits: {line}")
    m = re.fullmatch(r"([a-z]+)([*~]?)", who)
    if not m:
        raise MarkupError(f"unknown speaker format: {who}")
    en_text, en_spans = strip_groups(en)
    zh_text, zh_spans = strip_groups(zh)
    if set(en_spans) != set(zh_spans):
        odd = sorted(set(en_spans) ^ set(zh_spans))
        raise MarkupError(f"{chapter}-{scene}-{number}: group {odd} is in one language only")
    groups = {g: {"en": en_spans[g], "zh": zh_spans[g]} for g in sorted(en_spans)}
    return Segment(f"{chapter}-{scene}-{number}", chapter, scene, m[1], KINDS[m[2]], en_text, zh_text, groups)


def parse_chapter(text, chapter):
    scene, segments, last = None, [], None
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("=="):
            scene, last = line[2:].strip(), None
            continue
        if scene is None:
            raise MarkupError("a line comes before the first scene")
        seg = parse_line(line, chapter, scene)
        if last and seg.id <= last:
            raise MarkupError(f"{seg.id} is out of order or used twice")
        last = seg.id
        segments.append(seg)
    return segments

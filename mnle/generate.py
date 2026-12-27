"""Writes several versions of one planned scene, rejects the broken ones and ranks the rest.

The result is a draft for a person to read. Nothing is added to the story by itself.
Run: python -m mnle.generate content/plans/<scene>.json --candidates 3
"""
import argparse
import copy
import json
from pathlib import Path

from . import coverage, story
from .build import ROOT, analyse, check_alignment, process
from .english import tokenize
from .markup import MarkupError, parse_line
from .providers import PROVIDERS

WEIGHTS = {"coverage": 20, "repetition": 15, "level": 15}
NOT_SCORED = ["coherence beyond the declared facts", "translation accuracy", "natural language", "curriculum fit"]


def make_prompt(scene, bible, characters, before, must, reuse, state):
    cast = "\n".join(f"- {w}: {characters[w]['name']} = {characters[w]['zh']}. {characters[w]['person']} Speech: {characters[w]['talk']}" for w in scene["cast"])
    return f"""Write one scene of a bilingual school novel for weak Form {bible['form']} pupils in Malaysia (CEFR A2).
Book: {bible['title']['en']}. {bible['premise']}
The narrator is {characters[bible['narrator']]['name']}, first person, past tense.
People in the scene (use only these ids):
{cast}
Scene: day {scene['day']}, {scene['time']}, {bible['places'][scene['place']]}. Purpose: {scene['purpose']}
What happens: {scene['events']}
True now, never contradict it (money.left is in ringgit): {json.dumps({**state['facts'], **scene['needs']}, ensure_ascii=False)}
Changed by this scene: {json.dumps(scene['sets'], ensure_ascii=False)}
What each person knows before the scene. Nobody may speak about anything else: {json.dumps({w: [bible['knowledge'].get(k, k) for k in sorted(state['knows'].get(w, ()))] for w in scene['cast']})}
The last lines before this scene:
{before}
Rules:
- 22 to 30 lines, mostly dialogue and the narrator's thoughts. Each line answers the one before it. Concrete actions, real feelings, some humour.
- At most {bible['limits']['max_words_per_sentence']} words in a sentence. British spelling. Simple everyday words.
- Use each of these naturally, with the Mandarin meaning that is shown: {', '.join(must)}. Reuse where it fits: {', '.join(reuse) or 'any earlier word'}. Leave a word out when it would sound strange.
- Mandarin: natural Simplified Chinese as used in Malaysia, with the same meaning.
- Fixed Mandarin names: {', '.join(f'{k} = {v}' for k, v in bible['fixed_names'].items())}.
- No quotation marks around speech. No "she said": the speaker id says who speaks.
- Mark matching meaning with [text]number in BOTH languages. The same numbers must be in both. Mark phrases, not single particles. 2 to 6 groups in a line. Leave grammar words without a partner unmarked.
Reply with JSON only: {{"lines": ["speaker|English|Mandarin", ...]}}
speaker is an id for speech, {bible['narrator']}* for narration, {bible['narrator']}~ for a silent thought.
Example: "mei|[I looked for]1 [my notebook]2 [everywhere]3.|[我]1[到处]3[找]1[我的笔记本]2。" """


def read_answer(text, scene, chapter):
    data = json.loads(text)
    return [parse_line(f"{(i + 1) * 10:03d}|{line.strip()}", chapter, scene["id"]) for i, line in enumerate(data["lines"])]


def judge(segments, scene, bible, state, must, reuse, targets):
    """Hard checks first. A scene with one error gets no score."""
    errors = story.check_scene(scene, segments, bible, copy.deepcopy(state))
    warnings = []
    for s in segments:
        info = analyse(s)
        errors += check_alignment(s, info)
        warnings += info["warnings"]
    chosen = [t for t in targets if t["word"] in set(must) | set(reuse)]
    found = coverage.exposures(chosen, segments)
    limit = bible["limits"]["max_words_per_sentence"]
    parts = [len(tokenize(p or "")) for s in segments for p in story.SENTENCE_END.split(s.en)]
    parts = [n for n in parts if n]
    metrics = {
        "coverage": sum(w in found for w in must) / max(1, len(must)),
        "repetition": sum(w in found for w in reuse) / max(1, len(reuse)),
        "level": sum(n <= limit for n in parts) / max(1, len(parts)),
    }
    if not reuse:
        del metrics["repetition"]  # nothing was asked for, so nothing is measured
    score = None if errors else round(sum(WEIGHTS[k] * v for k, v in metrics.items()) / sum(WEIGHTS[k] for k in metrics), 3)
    return {"score": score, "errors": errors, "metrics": {k: round(v, 3) for k, v in metrics.items()}, "not_scored": NOT_SCORED,
            "pinyin_to_check": warnings, "translation_to_check": coverage.translation_notes(chosen, segments, found)}


def line_text(s):
    return f"{s.who} ({s.kind}): {s.en}"


def best_of(scene, chapter_no, bible, characters, targets, state, before, must, reuse, model, candidates):
    """Several versions of one scene, best first."""
    meaning = {t["word"]: "/".join(t["mandarin"]) for t in targets}
    prompt = make_prompt(scene, bible, characters, before, [f"{w} ({meaning[w]})" if w in meaning else w for w in must], reuse, state)
    out = []
    for _ in range(candidates):
        ask = prompt
        for attempt in range(2):  # one chance to correct what the checks found
            answer = model.ask(ask)
            try:
                segments = read_answer(answer, scene, f"ch{chapter_no:02d}")
                result = {**judge(segments, scene, bible, state, must, reuse, targets), "segments": segments, "raw": [x.strip() for x in json.loads(answer)["lines"]]}
            except (MarkupError, ValueError, KeyError, TypeError) as e:
                result = {"score": None, "errors": [f"unreadable: {e}"], "segments": [], "raw": []}
            result["attempts"] = attempt + 1
            if not result["errors"]:
                break
            ask = f"{prompt}\n\nYour last answer:\n{answer}\n\nCorrect only these faults and send the whole JSON again:\n" + "\n".join(result["errors"][:20])
        out.append(result)
    out.sort(key=lambda r: (r["score"] is None, -(r["score"] or 0)))
    return out


def generate(scene, chapter_no, model, candidates=3):
    """New versions of a planned scene, for comparison with the one in the story."""
    bible, characters, targets = story.load_bible(), story.load_characters(), coverage.load_targets()
    state, last = None, None
    for chapter in bible["chapters"]:
        if chapter["no"] < chapter_no and "file" in chapter:
            last = process(chapter, bible, characters, targets, state)
            state = last["state"]
    must = scene["words"]
    reuse = [w for w in last["counts"]["seen_once"] if w not in must][:20]
    out = best_of(scene, chapter_no, bible, characters, targets, state, "\n".join(line_text(s) for s in last["segments"][-12:]), must, reuse, model, candidates)
    for r in out:
        r["lines"] = [{"id": s.id, "who": s.who, "kind": s.kind, "en": s.en, "zh": s.zh, "groups": s.groups} for s in r.pop("segments")]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("plan")
    ap.add_argument("--candidates", type=int, default=3)
    ap.add_argument("--provider", default="gemini", choices=PROVIDERS)
    a = ap.parse_args()
    plan = json.loads(Path(a.plan).read_text(encoding="utf-8"))
    model = PROVIDERS[a.provider]()
    results = generate(plan["scene"], plan["chapter"], model, a.candidates)
    path = ROOT / "build" / f"draft-{plan['scene']['id']}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    for i, r in enumerate(results, 1):
        print(f"{i}. score {r['score']}, {len(r['lines'])} lines, {len(r['errors'])} errors", r.get("metrics", ""))
        for e in r["errors"][:5]:
            print("   ", e)
    print(f"{model.name} {model.model}: {model.tokens} tokens. Drafts are in {path}")


if __name__ == "__main__":
    main()

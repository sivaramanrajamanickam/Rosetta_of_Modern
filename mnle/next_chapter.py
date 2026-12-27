"""Adds the next chapter to the story. The editor (Claude or a person) reads the result between the steps:

  python -m mnle.next_chapter words              which words must come back, and which new ones may join
  python -m mnle.next_chapter plan "your idea"   an outline that continues the story, checked against its facts
  python -m mnle.next_chapter write              the scenes that are still missing, each checked before the next one is written
  python -m mnle.next_chapter revise             sends scenes back to the writer with the editor's notes
  python -m mnle.next_chapter accept             puts the draft into the story (still a draft for the teacher)

The editor's notes are in review.json next to the draft: {"sc02": ["Line 030: ...", "..."]}. A mistake that comes back
becomes a rule in content/rules.json. Drafts are kept in build/drafts/. Nothing before `accept` changes the story.
"""
import argparse
import copy
import csv
import json
import re

from wordfreq import zipf_frequency

from . import coverage, curriculum, pairs, schedule, story, wordbank
from .build import ROOT, build, process
from .generate import best_of, line_text
from .markup import parse_line
from .providers import PROVIDERS

SCENES = (4, 6)
HAN = re.compile(r"^[\u4e00-\u9fff…/]+$")


class Story:
    """Everything the next chapter has to agree with."""

    def __init__(self):
        self.bible, self.characters, self.targets = story.load_bible(), story.load_characters(), coverage.load_targets()
        self.state, history, self.segments, self.no, self.last, self.zh_words = None, {}, [], 0, None, set()
        for chapter in self.bible["chapters"]:
            if "file" not in chapter:
                continue
            r = process(chapter, self.bible, self.characters, self.targets, self.state)
            if r["errors"]:
                raise SystemExit(f"Repair {r['id']} first: {r['errors'][:3]}")
            self.state, self.no, self.last = r["state"], chapter["no"], r
            history[chapter["no"]] = r["found"]
            self.segments += r["segments"]
            self.zh_words |= {t["text"] for i in r["info"].values() for t in i["zh"]}
        self.next = self.no + 1
        self.scores = schedule.scores(self.targets, history, self.no, lambda w: zipf_frequency(w, "en"))
        words = schedule.master()
        planned = [t["word"] for t in self.targets if t["chapter"] == self.next]
        self.partner = {w["word"]: w["mandarin"] for w in words}
        self.boosted = schedule.boost(self.scores)
        self.pool = planned + schedule.fresh_words(words, schedule.list_coverage(words, self.segments), self.targets, self.bible["form"])
        self.syllabus = curriculum.summary(self.bible, "".join(x.zh for x in self.segments))
        self.folder = ROOT / "build" / "drafts" / f"ch{self.next:02d}"

    def before(self, lines=12):
        return "\n".join(f"{s.who} ({s.kind}): {s.en}" for s in self.segments[-lines:])


def write_brief(site):
    """Everything that Claude needs to direct the next chapter from inside the app: teacher only, never sent to pupils."""
    s = Story()
    changes = pairs.corrections()
    meaning = {t["word"]: "/".join(pairs.corrected(t["mandarin"], "english", t["word"], changes, replace_only=True)) for t in s.targets}
    state = {"facts": s.state["facts"], "knows": {w: sorted(k) for w, k in s.state["knows"].items()}, "objects": sorted(s.state["objects"]), "clock": list(s.state["clock"])}
    brief = {"chapter": s.next, "plan_prompt": plan_prompt(s, "{{idea}}", rules="{{rules}}", pool="{{new_words}}"), "write_prompt": (story.CONTENT / "prompts" / "write.txt").read_text(encoding="utf-8"),
             "rules": json.loads((story.CONTENT / "rules.json").read_text(encoding="utf-8"))["rules"], "bible": s.bible, "characters": {w: s.characters[w] for w in s.bible["characters"]},
             "state": state, "before": s.before(), "boosted": s.boosted, "new_words": s.pool, "partners": {w: s.partner.get(w, "") for w in s.pool}, "new_words_to_choose": schedule.room(s.scores), "meaning": meaning, "scenes": SCENES, "syllabus": s.syllabus}
    (site / "chapters" / "next.json").write_text(json.dumps(brief, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    wordbank.write(site, s)


def merged(bible, plan):
    """The story bible with the plan's additions. The plan can add, but cannot change what exists."""
    b = copy.deepcopy(bible)
    for part in ("places", "objects", "knowledge"):
        b[part] = {**plan.get(part, {}), **b[part]}
    return b


def sayings_note(s):
    if not s.syllabus["sayings"]:
        return ""
    return ("Famous sayings that the Mandarin syllabus teaches in this form and the story has not used. At most one, and only if a person has a real reason to say it. Then name the saying and the speaker in 'events': "
            + " ".join(f"{x['zh']} ({x['meaning']})" for x in s.syllabus["sayings"]) + "\n")


def plan_prompt(s, idea, rules=None, pool=None):
    b, c = s.bible, s.characters
    aim = next((x.get("aim", "") for x in b["chapters"] if x["no"] == s.next), "")
    told = "\n".join(f"- Chapter {ch['no']} {x['id']} (day {x['day']}, {x['time']}): {x['title']['en']}. {x['purpose']}" for ch in b["chapters"] if "file" in ch for x in ch["scenes"])
    knows = "\n".join(f"- {who}: {', '.join(sorted(k))}" for who, k in s.state["knows"].items())
    open_threads = "\n".join(f"- {t['id']}: {t['question']} (answer it by chapter {t['resolve_in']})" for t in b["threads"] if "resolved" not in t)
    return f"""Plan chapter {s.next} of a school novel that teaches English to weak Form {b['form']} pupils in Malaysia (CEFR A2).
Book: {b['title']['en']}. {b['premise']}
The teacher's idea for this chapter. Follow it: {idea}
{f'Aim of the chapter: {aim}' if aim else ''}
People (use only these ids):
{chr(10).join(f"- {i}: {c[i]['name']}. {c[i]['person']} Wants: {c[i].get('goal', '')}" for i in b['characters'])}
Places (id: name): {json.dumps(b['places'])}
Objects already in the story: {', '.join(sorted(s.state['objects']))}. Declared but not shown yet: {', '.join(sorted(set(b['objects']) - s.state['objects'])) or 'none'}
Told so far:
{told}
The last lines:
{s.before(30)}
Facts that are true now: {json.dumps(s.state['facts'], ensure_ascii=False)}
What can be known: {json.dumps(b['knowledge'])}
Who knows what now:
{knows}
The story clock is at day {s.state['clock'][0]}, {s.state['clock'][1]}. Each scene must start later than the one before it.
Open questions:
{open_threads}
Words that pupils have not met often enough. Give every one of them to the scene where it fits best: {', '.join(s.boosted)}
New words. Choose {schedule.room(s.scores)} that fit the idea, with one of the Mandarin meanings that are shown: {pool or ', '.join(f'{w} ({s.partner[w]})' if s.partner.get(w) else w for w in s.pool)}
Themes of the English syllabus: {'; '.join(s.syllabus['themes']['en'])}. Themes of the Mandarin syllabus: {'; '.join(s.syllabus['themes']['zh'])}. Let the chapter touch one or two of them through what happens. Nobody gives a lesson about a theme.
{sayings_note(s)}{rules or story.rules('plan')}
{SCENES[0]} to {SCENES[1]} scenes. Each scene is caused by an earlier one and changes something. People act on what they want and know. No coincidences, no sudden new people. Real feelings and some humour. End with a question that makes pupils want the next chapter. Fit for school.
Reply with JSON only:
{{"title": {{"en": "", "zh": ""}}, "grammar": ["Past simple"],
"places": {{"new_id": "name, only if needed"}}, "objects": {{"new_id": {{"en": ["singular", "plural"], "owner": ""}}}}, "knowledge": {{"k_new_id": "one fact that somebody learns in this chapter"}},
"threads": {{"answered": ["ids answered in this chapter"], "opened": [{{"id": "t_new", "question": "", "resolve_in": {s.next + 1}}}]}},
"new_words": [{{"word": "", "zh": "short Simplified Chinese meaning"}}],
"scenes": [{{"id": "sc01", "title": {{"en": "", "zh": ""}}, "day": {s.state['clock'][0] + 1}, "time": "07:15", "place": "place id", "cast": ["ids of the people who speak or act"], "purpose": "one sentence", "events": "4 to 6 sentences: what happens, who does what and why",
"needs": {{"fact": "value that must be true before the scene, copied exactly"}}, "introduces": ["object ids shown for the first time"], "sets": {{"fact": "new value after the scene"}}, "learns": {{"person id": ["knowledge ids"]}}, "uses": {{"person id": ["knowledge ids this person already has"]}}, "words": ["10 to 16 words from the two lists"]}}],
"next_ideas": ["three different ideas for the chapter after this one, one sentence each"]}}"""


def check_plan(plan, s):
    """Hard checks of an outline, before any text is written."""
    errors, bible, state = [], merged(s.bible, plan), copy.deepcopy(s.state)
    scenes = plan["scenes"]
    if not SCENES[0] <= len(scenes) <= SCENES[1]:
        errors.append(f"there must be {SCENES[0]} to {SCENES[1]} scenes, not {len(scenes)}")
    if [x["id"] for x in scenes] != [f"sc{i:02d}" for i in range(1, len(scenes) + 1)]:
        errors.append("the scene ids must be sc01, sc02, ...")
    for x in scenes:
        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", x["time"]):
            errors.append(f"{x['id']}: the time must look like 07:15")
        errors += [f"{x['id']}: unknown object {o}" for o in x["introduces"] if o not in bible["objects"]]
        errors += story.check_scene(x, [], bible, state)
    threads = {t["id"]: t for t in s.bible["threads"] if "resolved" not in t}
    answered = plan["threads"]["answered"]
    errors += [f"{t} is not an open question" for t in answered if t not in threads]
    errors += [f"{t} must be answered in this chapter: {x['question']}" for t, x in threads.items() if x["resolve_in"] <= s.next and t not in answered]
    errors += [f"{t['id']}: a new question must be answered in a later chapter" for t in plan["threads"]["opened"] if t["resolve_in"] <= s.next]
    new = {w["word"]: w["zh"] for w in plan["new_words"]}
    errors += [f"'{w}' is not in the list of new words" for w in new if w not in s.pool]
    errors += [f"'{w}' needs a Mandarin meaning" for w, zh in new.items() if not HAN.match(zh)]
    return errors


def place_words(plan, boosted):
    """Every word gets one scene. A word that the plan forgot goes to the scene with the fewest words."""
    known, seen = [*boosted, *(w["word"] for w in plan["new_words"])], set()
    for x in plan["scenes"]:
        x["words"] = [w for w in dict.fromkeys(x["words"]) if w in known and w not in seen]
        seen |= set(x["words"])
    for w in known:
        if w not in seen:
            min(plan["scenes"], key=lambda x: len(x["words"]))["words"].append(w)


def make_plan(s, idea, model, tries=3):
    prompt = ask = plan_prompt(s, idea)
    for _ in range(tries):
        answer = model.ask(ask)
        try:
            plan = json.loads(answer)
            errors = check_plan(plan, s)
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            errors = [f"the JSON has the wrong shape: {e!r}"]
        if not errors:
            place_words(plan, s.boosted)
            return {"chapter": s.next, "idea": idea, **plan}, []
        ask = f"{prompt}\n\nYour last answer:\n{answer}\n\nCorrect these faults and send the whole JSON again:\n" + "\n".join(errors[:20])
    return None, errors


def targets_with(s, plan):
    return s.targets + [{"word": w["word"], "mandarin": w["zh"].split("/"), "chapter": s.next} for w in plan["new_words"] if w["word"] not in {t["word"] for t in s.targets}]


def split_scenes(text):
    """{scene id: its lines} from a draft."""
    parts = re.split(r"^== (sc\d\d)$", text, flags=re.M)
    return {k: [x for x in v.strip().splitlines() if x] for k, v in zip(parts[1::2], parts[2::2])}


def write_scenes(s, plan, model, candidates=2, say=print, old=None, notes=None, save=lambda scenes: None):
    """Scene after scene. Each one starts from the facts and the last lines of the one before it.
    Scenes in `old` are kept, unless `notes` has something to change in them."""
    bible, state, targets = merged(s.bible, plan), copy.deepcopy(s.state), targets_with(s, plan)
    before, done, old, notes = s.before(), {}, old or {}, notes or {}
    for x in plan["scenes"]:
        sid = x["id"]
        if sid in old and sid not in notes:
            lines = old[sid]
            segments = [parse_line(l, f"ch{s.next:02d}", sid) for l in lines]
        else:
            review = ""
            if sid in old:
                review = "\n\nThis is your earlier version:\n" + "\n".join(old[sid]) + "\n\nThe editor read it. Keep what is good and change this:\n" + "\n".join(f"- {n}" for n in notes[sid]) + "\nSend the whole scene again as JSON, without line numbers."
            best = best_of(x, s.next, bible, s.characters, targets, state, before, x["words"], [], model, candidates, review)[0]
            if best["errors"]:
                return {**old, **done}, [f"{sid}: {e}" for e in best["errors"]]
            segments = best["segments"]
            lines = [f"{l.id.split('-')[-1]}|{raw}" for l, raw in zip(segments, best["raw"])]
            say(f"{sid} {x['title']['en']}: {len(lines)} lines, {best['metrics']['coverage']:.0%} of its {len(x['words'])} words used, score {best['score']}")
        story.check_scene(x, segments, bible, state)
        done[sid] = lines
        save({**old, **done})  # a scene that is written is never lost when a later one fails
        before = "\n".join(line_text(l) for l in segments[-12:])
    return done, []


def join_scenes(scenes):
    return "\n".join("\n".join([f"== {k}", *v]) for k, v in scenes.items())


def accept(s, plan, text):
    """Adds the chapter to the story files, builds everything, and takes it all back if a check fails."""
    files = {p: p.read_text(encoding="utf-8") for p in (story.CONTENT / "bible.json", story.CONTENT / "targets.csv")}
    new_file, sid = story.CONTENT / f"ch{s.next:02d}.txt", f"ch{s.next:02d}"
    bible = merged(s.bible, plan)
    for t in bible["threads"]:
        if t["id"] in plan["threads"]["answered"]:
            t["resolved"] = sid
    bible["threads"] += [{**t, "opened": sid} for t in plan["threads"]["opened"]]
    chapter = {"no": s.next, "title": plan["title"], "status": "draft", "grammar": plan["grammar"], "standards": [], "standards_zh": curriculum.STORY, "file": new_file.name, "idea": plan["idea"], "scenes": plan["scenes"]}
    bible["chapters"] = sorted([c for c in bible["chapters"] if c["no"] != s.next] + [chapter], key=lambda c: c["no"])
    new_file.write_text(f"# Chapter {s.next}. Written by the generator from the teacher's idea. The format is explained at the top of ch01.txt.\n{text}\n", encoding="utf-8")
    try:
        # a new word that the scenes did not use goes back to the pool and can be chosen again
        found = coverage.exposures(targets_with(s, plan), process(chapter, bible, s.characters, s.targets, copy.deepcopy(s.state))["segments"])
        rows = [[t["word"], "/".join(t["mandarin"]), t["chapter"]] for t in targets_with(s, plan) if t["chapter"] != s.next or t["word"] in found]
        with open(story.CONTENT / "targets.csv", "w", encoding="utf-8", newline="") as f:
            csv.writer(f, lineterminator="\n").writerows([["word", "mandarin", "chapter"], *rows])
        (story.CONTENT / "bible.json").write_text(json.dumps(bible, ensure_ascii=False, indent=1), encoding="utf-8")
        errors = [e for r in build() for e in r["errors"]]
    except Exception:
        errors = None
        raise
    finally:
        if errors != []:
            for p, old in files.items():
                p.write_text(old, encoding="utf-8")
            new_file.unlink()
    return errors


def show(plan):
    print(f"Chapter {plan['chapter']}: {plan['title']['en']} {plan['title']['zh']}")
    for x in plan["scenes"]:
        print(f"\n{x['id']} {x['title']['en']}. Day {x['day']}, {x['time']}, {x['place']}: {', '.join(x['cast'])}\n  {x['events']}\n  Words: {', '.join(x['words'])}")
    print("\nIdeas for the chapter after this one:", *plan["next_ideas"], sep="\n- ")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["words", "plan", "write", "revise", "accept"])
    ap.add_argument("idea", nargs="?", default="")
    ap.add_argument("--candidates", type=int, default=2)
    ap.add_argument("--provider", default="gemini", choices=PROVIDERS)
    a = ap.parse_args()
    s = Story()
    plan_file, text_file = s.folder / "plan.json", s.folder / "text.txt"
    if a.step == "words":
        rows = {r["word"]: r for r in s.scores}
        print(f"Must come back in chapter {s.next}, weakest first (strength of 100):", ", ".join(f"{w} {rows[w]['strength']}" for w in s.boosted))
        print(f"\nChoose about {schedule.room(s.scores)} new words from:", ", ".join(s.pool))
        return
    if a.step == "plan":
        if not a.idea:
            ap.error('give your idea, for example: plan "The notebook comes back with one new sentence in it"')
        plan, errors = make_plan(s, a.idea, PROVIDERS[a.provider]())
        if errors:
            raise SystemExit("No outline passed the checks:\n" + "\n".join(errors))
        s.folder.mkdir(parents=True, exist_ok=True)
        text_file.unlink(missing_ok=True)  # it belonged to the old plan
        plan_file.write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
        show(plan)
        print(f"\nRead it, change {plan_file} if you like, then run: write")
        return
    plan = json.loads(plan_file.read_text(encoding="utf-8"))
    errors = check_plan(plan, s)
    if errors:
        raise SystemExit("The outline does not fit the story:\n" + "\n".join(errors))
    if a.step in ("write", "revise"):
        model, notes = PROVIDERS[a.provider](), None
        old = split_scenes(text_file.read_text(encoding="utf-8")) if text_file.exists() else {}
        if a.step == "revise":
            notes = json.loads((s.folder / "review.json").read_text(encoding="utf-8"))
        scenes, errors = write_scenes(s, plan, model, a.candidates, old=old, notes=notes, save=lambda x: text_file.write_text(join_scenes(x), encoding="utf-8"))
        print(f"{model.name} {model.model}: {model.tokens} tokens. The draft is in {text_file}")
        if errors:
            raise SystemExit("Stopped, because no version of this scene passed:\n" + "\n".join(errors))
        return
    if text_file.read_text(encoding="utf-8").count("== ") != len(plan["scenes"]):
        raise SystemExit("The draft is not complete. Run: write")
    errors = accept(s, plan, text_file.read_text(encoding="utf-8"))
    if errors:
        raise SystemExit("Not added:\n" + "\n".join(errors))
    print(f"Chapter {s.next} is in the story as a draft. Read it, then approve it on the teacher's page.")


if __name__ == "__main__":
    main()

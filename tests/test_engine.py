import copy
import json
import re
import shutil

import pytest
from wordfreq import zipf_frequency

from mnle import build, comic, coverage, curriculum, generate, next_chapter, pairs, practice, schedule, story, textbooks
from mnle.english import find_lexeme, lemma, tokenize
from mnle.mandarin import annotate, segment
from mnle.markup import MarkupError, parse_chapter, parse_line
from mnle.providers import Replay

BIBLE, CAST = story.load_bible(), story.load_characters()
CH1 = BIBLE["chapters"][0]
TEXT = (story.CONTENT / "ch01.txt").read_text(encoding="utf-8")


def line(text):
    return parse_line(text, "ch01", "sc01")


# ---- alignment ----
def test_split_phrase_and_new_word_order():
    s = line("010|mei|[Turn]1 [it]2 [off]1 now.|现在把[它]2[关掉]1。")
    assert s.en == "Turn it off now." and s.zh == "现在把它关掉。"
    assert s.groups[1] == {"en": [[0, 4], [8, 11]], "zh": [[4, 6]]}
    assert [s.en[a:b] for a, b in s.groups[2]["en"]] == ["it"]


@pytest.mark.parametrize("bad", ["010|mei|[Hello]1.|你好。", "010|mei|[Hello.|[你好]1。", "010|mei|Hello.", "10|mei|Hi.|你好。"])
def test_broken_markup_is_refused(bad):
    with pytest.raises(MarkupError):
        line(bad)


def test_line_numbers_must_go_up():
    with pytest.raises(MarkupError):
        parse_chapter("== sc01\n020|mei|Hi.|你好。\n010|mei|Hi.|你好。", "ch01")


def test_every_token_and_group_of_chapter_1_fits_its_text():
    for s in parse_chapter(TEXT, "ch01"):
        assert build.check_alignment(s, build.analyse(s)) == []


# ---- Mandarin ----
def test_two_characters_are_one_word():
    assert [w for w, _, _ in segment("学校")] == ["学校"]


def test_words_do_not_cross_a_group_border():
    assert [w for w, _, _ in segment("学校", cuts=[1])] == ["学", "校"]


@pytest.mark.parametrize("text,word,pinyin", [
    ("走廊很长。", "长", "cháng"), ("校长来了。", "校长", "xiàozhǎng"), ("我的心跳得很快。", "得", "de"),
    ("一个短发女生。", "发", "fà"), ("照片", "照片", "zhàopiàn"), ("那不是计划。", "不是", "búshì"), ("一场展览", "场", "chǎng")])
def test_readings_in_context(text, word, pinyin):
    toks, warnings = annotate(text)
    assert {t["text"]: t["pinyin"] for t in toks}[word] == pinyin
    assert not [w for w in warnings if w.startswith(word)]


def test_an_unknown_reading_is_flagged():
    assert annotate("银行行长")[1] or annotate("他长高了")[1]


def test_tone_changes():
    assert [t["pinyin"] for t in annotate("一次")[0]] == ["yícì"]
    assert [t["pinyin"] for t in annotate("一九八七")[0]] == ["yījiǔbāqī"]


# ---- vocabulary ----
def test_forms_of_run_are_one_word():
    assert {lemma(w) for w in ("run", "runs", "running", "ran")} == {"run"}
    assert lemma("organize") == lemma("organised") == "organise"
    assert lemma("singing") == "sing"


def test_split_phrasal_verb_is_found():
    assert find_lexeme("turn off", tokenize("Turn it off and wait."))
    assert not find_lexeme("turn off", tokenize("Turn left. The fan is off."))


def test_long_target_wins():
    segs = [line("010|jun|I look for a map.|我在找地图。")]
    found = coverage.exposures([dict(word="look", mandarin=["看"], chapter=1), dict(word="look for", mandarin=["找"], chapter=1)], segs)
    assert set(found) == {"look for"}


def test_counts_are_the_same_every_time_and_not_called_mastery():
    segs, targets = parse_chapter(TEXT, "ch01"), coverage.load_targets()
    a, _ = coverage.report(targets, segs, 1)
    b, _ = coverage.report(targets, segs, 1)
    assert a == b and a["missing"] == [] and a["recalled_by_learners"] is None


def test_missing_target_is_reported():
    segs = parse_chapter(TEXT, "ch01")
    r, _ = coverage.report([dict(word="elephant", mandarin=["大象"], chapter=1)], segs, 1)
    assert r["missing"] == ["elephant"]


def test_wrong_translation_of_a_target_is_reported():
    segs, targets = [line("010|jun|A map.|一本书。")], [dict(word="map", mandarin=["地图"], chapter=1)]
    assert coverage.translation_notes(targets, segs, coverage.exposures(targets, segs))


# ---- story ----
def check(change=None, text=TEXT):
    ch = copy.deepcopy(CH1)
    if change:
        change(ch)
    return story.check_chapter(ch, parse_chapter(text, "ch01"), BIBLE, CAST)[0]


def test_chapter_1_has_no_contradictions():
    assert check() == []


def test_object_that_moves_by_itself():
    assert any("blue_notebook.holder" in e for e in check(lambda c: c["scenes"][4]["needs"].update({"blue_notebook.holder": "kavi"})))


def test_character_knows_too_early():
    assert any("before learning it" in e for e in check(lambda c: c["scenes"][3]["uses"].update({"mei": ["k_key_1987"]})))


def test_time_runs_backwards():
    assert any("already at" in e for e in check(lambda c: c["scenes"][2].update(time="06:00")))


def test_absent_character_speaks():
    assert any("kavi speaks" in e for e in check(lambda c: c["scenes"][2]["cast"].remove("kavi")))


def test_object_mentioned_too_early():
    text = TEXT.replace("[Look out]1!|[小心]1！", "[Look out]1, the box!|[小心]1箱子！")
    assert any("'box' is mentioned before" in e for e in check(text=text))


def test_name_translated_differently():
    assert any("Pak Din must be" in e for e in check(text=TEXT.replace("[丁伯伯]1！", "[巴丁叔]1！")))


def test_curriculum_codes_must_be_real():
    ch = dict(CH1, standards=["3.3.1", "9.9.9"])
    assert curriculum.errors(ch, 1) == ["standard 9.9.9 is not in the Form 1 document"]
    # 5.3.1 exists in Form 2, but the new Form 1 document has no part 5
    zh = dict(CH1, standards_zh=["3.1.1", "5.3.1"])
    assert curriculum.errors(zh, 1) == ["Mandarin standard 5.3.1 is not in the Form 1 document"] and not curriculum.errors(dict(zh, standards=[]), 2)


def test_plan_offers_only_unused_sayings():
    every = curriculum.sayings(1, "")
    assert len(every) == 20 and curriculum.sayings(2, "") == []
    left = curriculum.sayings(1, "爸爸说：“己所不欲，勿施于人。”")
    assert len(left) == 19 and all("己所不欲" not in s["zh"] for s in left)
    s = next_chapter.Story()
    prompt = next_chapter.plan_prompt(s, "an idea")
    assert "Tourism" in prompt and s.syllabus["sayings"][0]["zh"] in prompt


# ---- generator ----
PLAN = json.loads((story.CONTENT / "plans" / "example-ch02-sc01.json").read_text(encoding="utf-8"))
GOOD = json.dumps({"lines": ["jun|[I promise]1 to [return]2 [your notebook]3.|[我答应]1[还给]2你[你的笔记本]3。", "mei|[The budget]1 is [not enough]2.|[预算]1[不够]2。"]})
LEAK = json.dumps({"lines": ["kavi|[Hello]1.|[你好]1。"]})


def test_generator_ranks_and_rejects():
    out = generate.generate(PLAN["scene"], 2, Replay([LEAK, LEAK, GOOD]), candidates=2)
    assert out[0]["score"] > 0 and out[0]["errors"] == []
    assert out[1]["score"] is None and "kavi speaks" in out[1]["errors"][0]


def test_generator_corrects_once():
    out = generate.generate(PLAN["scene"], 2, Replay(["not json", GOOD]), candidates=1)
    assert out[0]["attempts"] == 2 and out[0]["score"] > 0


def test_the_writer_is_told_the_facts():
    text = generate.make_prompt(PLAN["scene"], BIBLE, CAST, "", ["budget"], [], STORY.state)
    assert '"money.left": "50"' in text and "That small key has 1987 on it" in text


# ---- package ----
def test_build_writes_a_complete_package(tmp_path):
    build.build(tmp_path / "out", tmp_path / "site")
    pack = json.loads((tmp_path / "site/chapters/ch01.json").read_text(encoding="utf-8"))
    assert pack["status"] == "draft" and len(pack["lines"]) > 120
    ids = [x["id"] for x in pack["lines"]]
    assert len(ids) == len(set(ids))
    for ln in pack["lines"]:
        for g in ln["groups"]:
            assert g["en"] and g["zh"] and 0 <= g["colour"] < build.COLOURS
        assert "".join(ln["zh"][a:b] for a, b, *_ in ln["tokens"]["zh"]) == "".join(c for c in ln["zh"] if "\u4e00" <= c <= "\u9fff")


# ---- word strength ----
def test_strength_grows_with_use_and_fades_with_time():
    assert schedule.strength({}, 1) == 0
    once, again = schedule.strength({1: 1}, 2), schedule.strength({1: 1, 2: 2}, 2)
    assert once < again < schedule.strength({1: 2, 2: 2, 3: 2}, 3) == 100
    assert schedule.strength({1: 2, 2: 2, 3: 2}, 20) < 90  # forgotten words come back
    assert schedule.strength({1: 6}, 1) < 90  # six times in one chapter is not enough
    assert schedule.strength({1: 2, 2: 2, 3: 2}, 3, recall=0.2) < 90  # quiz results can lower it later


def test_the_weakest_word_is_boosted_first():
    targets = [dict(word=w, mandarin=["x"], chapter=1) for w in ("map", "key", "lid")]
    history = {1: {"map": [1] * 4, "key": [1]}, 2: {"map": [1] * 4}, 3: {"map": [1]}}
    rows = schedule.scores(targets, history, 3, lambda w: 4)
    assert schedule.boost(rows) == ["lid", "key"] and schedule.boost(rows, 1) == ["lid"]


def test_a_word_with_another_meaning_is_not_counted():
    segs = [line("010|jun|I am lost.|我迷路了。"), line("020|jun|I lost the money.|我弄丢了钱。")]
    targets = [dict(word="lost", mandarin=["迷路"], chapter=1)]
    assert [sid for sid, _ in coverage.exposures(targets, segs)["lost"]] == ["ch01-sc01-010"]
    assert len(coverage.translation_notes(targets, segs)) == 1


def test_chapter_2_brings_back_most_words_of_chapter_1():
    old = [t for t in STORY.targets if t["chapter"] == 1]
    found = coverage.exposures(old, [s for s in STORY.segments if s.chapter == "ch02"])
    assert len(found) / len(old) > 0.9


def test_money_in_chapter_2_adds_up():
    assert 200 - 3 * 25 - 40 == 85 and 85 - 50 - 30 == 5
    text = {s.id: s.en for s in STORY.segments}
    assert "Seventy-five ringgit" in text["ch02-sc03-110"] and "forty-five" in text["ch02-sc03-230"] and "eighty-five ringgit" in text["ch02-sc04-230"]


# ---- the next chapter ----
STORY = next_chapter.Story()


def outline(**change):
    scenes = [dict(id=f"sc0{i}", title={"en": "A", "zh": "甲"}, day=STORY.state["clock"][0] + 1, time=f"1{i}:00", place="room_9", cast=["jun", "mei"], purpose="p", events="e",
                   needs={}, introduces=[], sets={}, learns={}, uses={}, words=[]) for i in range(1, 5)]
    due = [t["id"] for t in BIBLE["threads"] if "resolved" not in t and t["resolve_in"] <= STORY.next]
    return {**dict(title={"en": "T", "zh": "题"}, grammar=[], threads={"answered": due, "opened": []}, new_words=[{"word": STORY.pool[0], "zh": "新词"}], next_ideas=[], scenes=scenes), **change}


def test_a_plan_that_fits_the_story_passes_and_gets_every_weak_word():
    plan, errors = next_chapter.make_plan(STORY, "idea", Replay([json.dumps(outline())]))
    assert errors == [] and {w for x in plan["scenes"] for w in x["words"]} == {*STORY.boosted, STORY.pool[0]}
    sizes = [len(x["words"]) for x in plan["scenes"]]
    assert max(sizes) - min(sizes) <= 1


def test_a_plan_that_breaks_the_story_is_refused():
    p = outline()
    p["scenes"][0]["needs"] = {"box_1987.state": "lost"}
    p["scenes"][1]["uses"] = {"goh": ["k_key_1987"]}
    p["scenes"][2]["day"] = 1
    p["threads"]["answered"] = []
    p["new_words"] = [{"word": "zebra", "zh": "zebra"}]
    text = "\n".join(next_chapter.check_plan(p, STORY))
    for part in ("needs box_1987.state = lost", "before learning it", "already at", "must be answered in this chapter", "'zebra' is not in the list", "needs a Mandarin meaning"):
        assert part in text


def test_a_plan_cannot_change_an_old_fact():
    b = next_chapter.merged(BIBLE, {"knowledge": {"k_box": "changed", "k_x": "new"}})
    assert b["knowledge"]["k_box"] == BIBLE["knowledge"]["k_box"] and b["knowledge"]["k_x"] == "new"


def test_a_chapter_is_accepted_or_taken_back_completely(tmp_path, monkeypatch):
    work = tmp_path / "content"
    shutil.copytree(story.CONTENT, work)
    monkeypatch.setattr(story, "CONTENT", work)
    monkeypatch.setattr(next_chapter, "build", lambda: build.build(tmp_path / "out", tmp_path / "site"))
    monkeypatch.setattr(story, "load_bible", lambda: json.loads((work / "bible.json").read_text(encoding="utf-8")))
    monkeypatch.setattr(coverage, "load_targets", lambda f=coverage.load_targets: f(work / "targets.csv"))
    before = {p.name: p.read_bytes() for p in work.glob("*.*")}
    plan = {"chapter": STORY.next, "idea": "i", **outline()}
    bad = "\n".join(f"== {x['id']}\n010|kavi|[Hello]1.|[你好]1。" for x in plan["scenes"])
    assert any("kavi speaks" in e for e in next_chapter.accept(STORY, plan, bad))
    assert {p.name: p.read_bytes() for p in work.glob("*.*")} == before
    assert next_chapter.accept(STORY, plan, bad.replace("kavi", "mei")) == []
    after = json.loads((work / "bible.json").read_text(encoding="utf-8"))
    assert after["chapters"][STORY.next - 1]["file"] == f"ch{STORY.next:02d}.txt" and all("resolved" in t for t in after["threads"] if t["id"] in plan["threads"]["answered"])
    assert "新词" not in (work / "targets.csv").read_text(encoding="utf-8")  # the scenes did not use the new word


def test_scenes_are_written_one_after_the_other():
    plan, _ = next_chapter.make_plan(STORY, "idea", Replay([json.dumps(outline())]))
    ok = json.dumps({"lines": ["mei|[Hello]1.|[你好]1。"]})
    quiet = lambda *_: None
    scenes, errors = next_chapter.write_scenes(STORY, plan, Replay([ok] * 4), 1, say=quiet)
    assert errors == [] and scenes["sc01"] == ["010|mei|[Hello]1.|[你好]1。"] and len(scenes) == 4
    assert next_chapter.split_scenes(next_chapter.join_scenes(scenes)) == scenes
    kept = []
    part, errors = next_chapter.write_scenes(STORY, plan, Replay([ok, LEAK, LEAK]), 1, say=quiet, save=lambda x: kept.append(dict(x)))
    assert kept == [part]  # the first scene was saved before the second one failed
    assert "kavi speaks" in errors[0] and len(part) == 1
    # only the scene with a note is written again, and the writer sees the note
    asked = []
    model = Replay([json.dumps({"lines": ["mei|[Good morning]1.|[早上好]1。"]})])
    ask, model.ask = model.ask, lambda p: asked.append(p) or ask(p)
    new, errors = next_chapter.write_scenes(STORY, plan, model, 1, say=quiet, old=scenes, notes={"sc02": ["Too short."]})
    assert errors == [] and "早上好" in new["sc02"][0] and new["sc01"] == scenes["sc01"] and new["sc03"] == scenes["sc03"]
    assert len(asked) == 1 and "Too short." in asked[0]


def test_the_writer_and_the_planner_get_their_rules():
    assert "Nobody guesses" in story.rules("write") and "Nobody guesses" in story.rules("plan")
    assert "somebody wants something" in story.rules("plan") and "somebody wants something" not in story.rules("write")


# ---- pairs ----
def test_every_word_has_a_partner_in_the_other_list():
    en, zh, rows = pairs.load("words-en.csv"), pairs.load("words-zh.csv"), pairs.load("pairs.csv")
    english, mandarin = {r["word"] for r in en}, {r["word"] for r in zh}
    assert [r["word"] for r in en if not r["mandarin"]] == [] and [r["word"] for r in zh if not r["english"]] == []
    assert all(r["english"] in english and r["mandarin"] in mandarin for r in rows)
    assert len(english) == len(en) and len(mandarin) == len(zh)


def test_a_missing_partner_is_added_to_the_other_list():
    en = [dict(word="key", form="1", cefr="A1", pos="noun", everyday_rank="1", zipf="5", source="everyday use")]
    zh = [dict(word="门", pinyin="mén", characters="1", hsk="1", everyday_rank="1", zipf="5", check="")]
    a, b, rows = pairs.join(en, zh, {"en": {"key": ["钥匙"]}, "zh": {"门": ["door"]}})
    assert [(r["word"], r["mandarin"]) for r in a] == [("key", "钥匙"), ("door", "门")]
    assert [(r["word"], r["english"]) for r in b][1] == ("钥匙", "key") and {r["checked"] for r in rows} == {"dictionary"}
    again = pairs.join(a, b, {"en": {"key": ["钥匙"]}, "zh": {"门": ["door"]}})
    assert len(again[0]) == 2 and len(again[1]) == 2  # a second run does not add them twice


def change(say, en, zh, old=("", "")):
    return dict(say=say, english=en, mandarin=zh, instead_english=old[0], instead_mandarin=old[1])


def test_the_teachers_corrections_reach_the_lists():
    word = lambda w: dict(word=w, form="1", cefr="A1", pos="noun", everyday_rank="1", zipf="5", source="everyday use")
    zh = [dict(word=w, pinyin="", characters="1", hsk="1", everyday_rank="1", zipf="5", check="") for w in ("门", "破")]
    raw = {"en": {"door": ["门", "口"], "break": ["违反", "破"]}, "zh": {}}
    changes = [change("add", "break", "打破", ("break", "违反")), change("wrong", "break", "违反"), change("right", "door", "门"),
               change("wrong", "break", "破"), change("wrong", "door", "没有")]
    a, b, rows = pairs.join([word("door"), word("break")], zh, raw, changes)
    # the new partner stands where the wrong one stood; 破 is a word to teach, so it keeps its only partner
    assert {r["word"]: r["mandarin"] for r in a} == {"door": "门/口", "break": "打破/破"}
    assert {r["word"]: r["english"] for r in b} == {"门": "door", "破": "break", "口": "door", "打破": "break"}
    assert {(r["english"], r["mandarin"]) for r in rows if r["checked"] == "teacher"} == {("break", "打破"), ("door", "门")}
    assert next(r for r in b if r["word"] == "打破")["pinyin"] == "dǎ pò"


def test_a_corrected_meaning_of_a_taught_word_counts_and_old_chapters_stay(tmp_path):
    path = tmp_path / "targets.csv"
    path.write_text("word,mandarin,chapter\nlost,迷路,1\nmap,地图,1\n", encoding="utf-8")
    changes = [change("add", "lost", "走失", ("lost", "迷路")), change("wrong", "lost", "迷路"), change("add", "map", "图")]
    pairs.teach(changes, path)
    pairs.teach(changes, path)
    assert path.read_text(encoding="utf-8") == "word,mandarin,chapter\nlost,迷路/走失,1\nmap,地图,1\n"
    assert pairs.corrected(["迷路"], "english", "lost", changes, replace_only=True) == ["走失"]


# ---- textbooks ----
def test_textbook_words_have_a_form_and_a_partner_and_hold_no_passages():
    books, zh = textbooks.counts(), {r["word"]: r for r in pairs.load("words-zh.csv")}
    assert all(pairs.HAN.fullmatch(w) and len(w) <= 8 for w in books)
    added = [r for r in zh.values() if r["source"] == "textbook"]
    assert len(added) > 3000 and all(r["english"] and r["form"] for r in added)
    assert all(r["form"] == min(books[w]) for w, r in zh.items() if w in books)
    assert "孔子" not in zh and textbooks.meanings("朝阳", set()) != ["jilin", "liaoning"]


def test_new_words_prefer_what_the_mandarin_textbook_already_teaches():
    word = lambda w, zh: dict(word=w, form="1", cefr="A2", pos="noun", zipf="5", source="everyday use", mandarin=zh)
    seen = [w for w, c in textbooks.counts().items() if "1" in c][0]
    assert schedule.fresh_words([word("far", "没有这个词"), word("near", seen)], set(), [], 1) == ["near", "far"]


# ---- pictures ----
def test_picture_script_is_checked_and_a_chapter_without_one_still_gets_pictures():
    scenes = [{"id": "sc01", "place": "room_9", "time": "17:30", "cast": ["jun", "mei"]}]
    lines = {"sc01": ["010", "020"]}
    beats, errors = comic.read("== sc01 room9 day\n010|wide|jun 400 idle sad|box\n020|close|jun . . happy", scenes, lines, CAST)
    assert errors == [] and beats["sc01"][1]["cast"] == [{"id": "jun", "x": 400, "flip": False, "pose": "idle", "expr": "happy"}] and beats["sc01"][1]["things"] == ["box"]
    _, errors = comic.read("== sc01 moon day\n010|wide|jun 400 dance sad|rocket\n030|show ghost|mei . idle sad", scenes, lines, CAST)
    assert len(errors) == 6
    plain, errors = comic.read("", scenes, lines, CAST)
    assert errors == [] and plain["sc01"][0]["place"] == "room9" and [c["id"] for c in plain["sc01"][0]["cast"]] == ["jun", "mei"]


def test_every_name_the_checks_allow_has_a_drawing():
    js = (story.CONTENT.parent / "site" / "comic.js").read_text(encoding="utf-8")
    things, shown = js[js.index("const THINGS"):js.index("const BEHIND")], js[js.index("const SHOWN"):js.index("/* ---------- faces")]
    assert not [x for x in comic.THINGS if not re.search(rf"\b{x}\b", things)] and not [x for x in comic.SHOWN if not re.search(rf"\b{x}\b", shown)]


def test_practice_words_carry_the_meaning_and_pinyin_of_their_line():
    pack = json.loads((build.ROOT / "site/chapters/ch02.json").read_text(encoding="utf-8"))
    lines = {x["id"]: x for x in pack["lines"]}
    assert len(pack["practice"]["ask"]) >= 3 and pack["practice"]["write"]
    for w in pack["practice"]["words"]:
        assert len(w["zh"]) == len(w["py"]) and all(w["py"])
        for sid, i in w["lines"]:
            assert all(p in lines[sid]["zh"] for p in w["zh"][i].split("…")), (w["word"], sid)


def test_a_broken_question_stops_the_build(tmp_path, monkeypatch):
    segments = parse_chapter((story.CONTENT / "ch01.txt").read_text(encoding="utf-8"), "ch01")
    (tmp_path / "ch01.quiz.txt").write_text("ask|sc09-999|Who?|A|B|C|D\nask|sc01-010|Who?|A|A|B|C\nwrite|budget|Write.\nsing|x|y\n", encoding="utf-8")
    monkeypatch.setattr(story, "CONTENT", tmp_path)
    errors = practice.load("ch01", segments, [{"word": "budget", "chapter": 2}])[1]
    assert len(errors) == 4 and "no line ch01-sc09-999" in errors[0]
    assert practice.load("ch07", segments, [])[1] == []  # a chapter without questions still has word tasks


# ---- what the writing of Chapters 4 to 6 taught ----
def written_chapters():
    targets, state, out = coverage.load_targets(), None, {}
    for ch in BIBLE["chapters"]:
        if "file" in ch:
            out[ch["no"]] = r = build.process(ch, BIBLE, CAST, targets, state)
            state = r["state"]
    return targets, out


TARGETS, WRITTEN = written_chapters()
FOUND = {no: r["found"] for no, r in WRITTEN.items()}


def test_people_in_a_picture_keep_their_distance_and_furniture_stays_behind():
    scenes, lines = [{"id": "sc01", "cast": ["jun"], "place": "room_9", "time": "07:15"}], {"sc01": ["010", "020"]}
    cast = story.load_characters()
    _, errors = comic.read("== sc01 room9 day\n010|wide|jun 400 idle sad; mei 500 idle sad", scenes, lines, cast)
    assert any("on top of each other" in e for e in errors)
    beats, errors = comic.read("== sc01 keyshop day\n010|wide|jun 400 idle sad|counter\n-- street day\n020|wide|jun . walk sad", scenes, lines, cast)
    assert errors == [] and beats["sc01"][0]["things"] == ["counter"] and beats["sc01"][1]["things"] == []


def test_particles_and_verbs_get_their_spoken_reading():
    read = lambda text: "".join(t["pinyin"] for t in annotate(text)[0])
    for text, sound in {"他很慢很慢地坐下": "mànde", "你做得到": "zuòdedào", "我在数": "shǔ", "他在还我": "huán", "他还在": "hái", "球弹了回来": "tán", "一行字": "háng", "我看得见": "kàndejiàn", "那只手": "zhī"}.items():
        assert sound in read(text), (text, read(text))


def test_every_chapter_gives_all_its_weak_words_back():
    for no in (4, 5, 6):
        before = {n: FOUND[n] for n in FOUND if n < no}
        weak = schedule.boost(schedule.scores([t for t in TARGETS if t["chapter"] < no], before, no - 1, lambda w: zipf_frequency(w, "en")))
        assert [w for w in weak if w not in FOUND[no]] == []


def test_no_chapter_repeats_a_favourite_word():
    assert [n for r in WRITTEN.values() for n in r["flags"]["style"]] == []


def test_no_drawing_has_the_same_attribute_twice():
    js = (story.CONTENT.parent / "site" / "comic.js").read_text(encoding="utf-8")
    for tag in re.findall(r"<\w+[^<>]*>", js):  # a browser refuses such a drawing and shows nothing
        names = re.findall(r"\s([a-z-]+)=", tag)
        assert len(names) == len(set(names)), tag

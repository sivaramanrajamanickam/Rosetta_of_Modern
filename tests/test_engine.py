import copy
import json

import pytest

from mnle import build, coverage, generate, story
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
    assert build.curriculum_errors(ch, 1) == ["standard 9.9.9 is not in the Form 1 document"]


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

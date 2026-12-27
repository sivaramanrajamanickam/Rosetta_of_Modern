"""What the Ministry's documents ask, for both languages: standards, themes and famous sayings."""
import json
import re

from .story import CONTENT

DATA = CONTENT.parent / "data"
FILES = {"en": "curriculum.json", "zh": "curriculum-zh.json"}
CHAPTER_KEY = {"en": "standards", "zh": "standards_zh"}
STORY = ["1.1.1", "3.1.1", "3.1.2"]  # what every Form 1 chapter practises when it is read and heard: main information, plot, feelings
HAN = re.compile(r"[^\u4e00-\u9fff]")


def load(lang):
    return json.loads((DATA / FILES[lang]).read_text(encoding="utf-8"))


def errors(chapter, form):
    """A chapter may only name standards that are in the document of its form."""
    out = []
    for lang, name in (("en", ""), ("zh", "Mandarin ")):
        known = {s["code"] for s in load(lang)[str(form)]["standards"]}
        out += [f"{name}standard {c} is not in the Form {form} document" for c in chapter.get(CHAPTER_KEY[lang], []) if c not in known]
    return out


def sayings(form, mandarin):
    """The sayings of this form that the story has not used yet. mandarin: the story so far."""
    told = HAN.sub("", mandarin)
    return [s for s in load("zh")[str(form)].get("sayings", []) if HAN.sub("", s["zh"]) not in told]


def summary(bible, mandarin):
    """For the teacher's page and the plan: themes, unused sayings, and which chapter practises which Mandarin standard."""
    form, en, zh = bible["form"], load("en")[str(bible["form"])], load("zh")[str(bible["form"])]
    where = {}
    for ch in bible["chapters"]:
        for code in ch.get("standards_zh", []) if "file" in ch else []:
            where.setdefault(code, []).append(ch["no"])
    return {"form": form, "themes": {"en": en["themes"], "zh": zh["themes"]}, "sayings": sayings(form, mandarin), "document_zh": zh["document"],
            "standards_zh": [{**s, "chapters": where.get(s["code"], [])} for s in zh["standards"]]}

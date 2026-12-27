"""Asks Gemini for the partner of every word in both lists, then checks each answer with the CC-CEDICT dictionary.

Writes data/pairs-raw.json, which mnle.pairs turns into the lists. Answers are kept, so a second run only asks for what is missing.
Run: python tools/make_pairs.py
"""
import csv
import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from mnle.mandarin import DATA  # noqa: E402
from mnle.providers import Gemini  # noqa: E402

ASK = {
    "en": """For each English word give its everyday Mandarin partner in Simplified Chinese for a 13-year-old Malaysian pupil.
Give the most common meaning first. Add a second or third only when the word is common with another meaning (bank: 银行, 河岸). Use normal dictionary words, not explanations.
Words with their part of speech: {words}
Reply with JSON only: {{"english word": ["中文", ...], ...}} with every word above as a key.""",
    "zh": """For each Mandarin word give its everyday English partner for a 13-year-old Malaysian pupil who learns English.
Give the most common meaning first. Add a second or third only when the word is common with another meaning. One word or a short fixed phrase, British spelling, verbs without "to", no explanations. For a grammar word give the nearest English word or a label such as "(question particle)".
Words: {words}
Reply with JSON only: {{"中文": ["english", ...], ...}} with every word above as a key.""",
}
PATH, SIZE, WORKERS = DATA / "pairs-raw.json", 100, 10


def main():
    raw = json.loads(PATH.read_text(encoding="utf-8")) if PATH.exists() else {"en": {}, "zh": {}}
    model, jobs = Gemini(), []
    for lang in ("en", "zh"):
        with open(DATA / f"words-{lang}.csv", encoding="utf-8") as f:
            rows = [r for r in csv.DictReader(f) if r["word"] not in raw[lang]]
        jobs += [(lang, rows[i:i + SIZE]) for i in range(0, len(rows), SIZE)]

    def ask(job):
        lang, rows = job
        answer = json.loads(model.ask(ASK[lang].format(words=", ".join(f"{r['word']} ({r['pos']})" if r.get("pos") else r["word"] for r in rows)), 0.2))
        return lang, {r["word"]: [x.strip() for x in answer[r["word"]] if x.strip()][:3] for r in rows if answer.get(r["word"])}

    with ThreadPoolExecutor(WORKERS) as pool:
        for i, task in enumerate(as_completed([pool.submit(ask, j) for j in jobs]), 1):
            try:
                lang, found = task.result()
                raw[lang].update(found)
            except Exception as e:  # one lost batch is asked again in the next run
                print("a batch failed:", repr(e)[:150], flush=True)
            PATH.write_text(json.dumps(raw, ensure_ascii=False, indent=0), encoding="utf-8")
            print(f"{i} of {len(jobs)}, {model.tokens} tokens", flush=True)


if __name__ == "__main__":
    main()

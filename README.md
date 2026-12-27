# Rosetta of Modern

One continuous school story that teaches English with Mandarin and pinyin support, for Malaysian Forms 1 to 5. The product is the engine that plans, checks and teaches the story, not only the story.

It is separate from English Quest Studio. It shares no code at run time, no database and no password with it. It borrows three things: the characters, the look of the pictures, and the way the AI key is locked.

## What works now (Milestone 1)

- **Chapter 1, "A New Team"**: 5 scenes, 131 lines, in English, Mandarin and pinyin. It is a draft until the teacher approves it.
- **Matching by meaning**: tap a phrase and the same meaning lights up in both languages, also when the word order changes or a phrase is split ("turn it off").
- **Word lists**: 3,500 English and 5,000 Mandarin words with level, everyday rank and a suggested form.
- **Checks written in code**: vocabulary counts, sentence length, pinyin against a dictionary, fixed Mandarin names, and story facts (who holds what, who knows what, time, who is present).
- **Scene generator**: asks Gemini for several versions of a planned scene, rejects broken ones, asks once for corrections and ranks the rest. Its drafts never enter the story by themselves.
- **App**: reader for phone, laptop and class screen; teacher sign-in, approval and AI key page.

## Not built yet

- Recorded audio with highlighted words. **The Listen buttons use the device's own voice for now**, so nothing is highlighted word by word.
- Editing a chapter in the browser, starting the generator from the browser, pupil quizzes and spaced repetition, offline use, Malay.
- The comparison of a genetic algorithm with simpler search (Milestone 3).

## Use it on a computer

```
python -m venv venv && venv/bin/pip install -r requirements.txt
venv/bin/python -m mnle.build            # check the chapters and write the reader's files
venv/bin/python -m mnle.preview ch01     # one HTML file that opens without a server
venv/bin/python -m pytest                # engine tests
npm install && npm test                  # server tests
cp .dev.vars.example .dev.vars && npm run dev
```

Write new versions of a scene (this uses your Gemini credit):

```
GEMINI_API_KEY=... venv/bin/python -m mnle.generate content/plans/example-ch02-sc01.json --candidates 3
```

## Put it online (Cloudflare, free plan)

1. In **Workers & Pages**, choose **Create application**, connect GitHub, pick this repository and press **Deploy**.
2. In the Worker's **Settings**, **Variables and Secrets**, add a **Secret** named `TEACHER_PASSWORD` with at least 10 characters. Do not reuse the studio's password.
3. Open the Worker's address, press **Teacher** and sign in. Read Chapter 1, then approve it for pupils.
4. Paste your AI key on the same page. Never put a key in this repository.

## Where things are

| Folder | Holds |
|---|---|
| `content/` | The story: `bible.json`, `characters.json`, `ch01.txt`, `targets.csv` |
| `data/` | Word lists, standards, dictionary, reviewed readings, `sources.json` |
| `mnle/` | The engine (Python) |
| `site/`, `worker/` | The app and its server |
| `docs/DESIGN.md` | Design, database, decisions and plan |

## Sources

Listed with version and licence in `data/sources.json`. Frequency data: wordfreq by Robyn Speer (CC BY-SA 4.0). Dictionary: CC-CEDICT by MDBG (CC BY-SA 4.0). English levels: *The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html*. The two word lists in `data/` are built from these and are shared under CC BY-SA 4.0.

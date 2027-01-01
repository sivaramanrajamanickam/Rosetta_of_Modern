# Rosetta of Modern

One continuous school story that teaches English with Mandarin and pinyin support, for Malaysian Forms 1 to 5. The product is the engine that plans, checks and teaches the story, not only the story.

It is separate from English Quest Studio. It shares nothing at run time, no database and no password with it. It borrows three things: the characters, the look of the pictures, and the way the AI key is locked.

## What works now

- **Chapter 1, "A New Team"** (131 lines), **Chapter 2, "The Budget"** (176 lines), **Chapter 3, "The Missing Notebook"** (176 lines), **Chapter 4, "A Misunderstanding"** (187 lines), **Chapter 5, "The Exhibition"** (179 lines) and **Chapter 6, "Behind the Water"** (183 lines), in English, Mandarin and pinyin. They are drafts until the teacher approves them.
- **Word strength**: every taught word has a score from 0 to 100. The weakest words go into the plan of the next chapter first.
- **Next chapter**: from the teacher's idea, the engine plans and writes a chapter that agrees with the story so far.
- **Matching by meaning**: tap a phrase and the same meaning lights up in both languages, also when the word order changes or a phrase is split ("turn it off").
- **Word lists**: 3,500 English and 5,000 Mandarin everyday words, and 4,417 more from the five Bahasa Cina textbooks, with level, everyday rank and a suggested form. Every word has a partner in the other list. Missing partners were added, so the files are longer. `data/pairs.csv` says which pairs the dictionary confirms and which ones a person should check.
- **Word bank**: on the teacher's page, search every word in English, Chinese characters or pinyin, see its level and whether the story has taught it, and confirm, change, remove or add a match. Corrections go into the plan of the next chapter at once.
- **Syllabus**: learning standards of both languages with page numbers. The themes and the famous sayings of the Bahasa Cina document go into the plan of every next chapter.
- **Claude directs, Gemini writes**: `content/rules.json` holds the rules that Gemini gets with every job. Claude chooses the plot, reads each scene, sends notes back and adds a rule when a mistake returns.
- **Connector**: on the teacher's page, **Connect Claude** makes a private address. With it Claude can do all of this inside the app. It cannot approve a chapter for pupils.
- **Checks written in code**: vocabulary counts, sentence length, pinyin against a dictionary, fixed Mandarin names, and story facts (who holds what, who knows what, time, who is present).
- **Scene generator**: asks Gemini for several versions of a planned scene, rejects broken ones, asks once for corrections and ranks the rest. Its drafts never enter the story by themselves.
- **Comic**: every line is a comic panel in the studio's style, drawn by the app itself from `chNN.comic.txt` (who, where, which face, how close). No picture files and no AI cost. A chapter without a picture script still gets panels.
- **App**: home page, comic or text view, matched words in one colour across English, Mandarin and pinyin, separate text sizes for English and Chinese, reading aloud line by line, and self-test. A chapter opens as slides: Play reads each line, moves the people and turns the pages by itself; arrows, taps and swipes turn them by hand. Each picture fits the window without scrolling: the words shrink a little, and if they still do not fit, the lines come one after the other over the same picture. Only the buttons float over the picture; "Hide buttons" in the menu makes them go away until the mouse moves or the middle is tapped. Scroll view and a larger class screen are one tap away.
- **Practice and review**: after a chapter, questions about the story and tasks for six new words at a time (meaning, listening, writing the word, sentence order), a speaking task and a writing task. Each word then returns on its own day for each pupil (FSRS-6). No names and no accounts: progress stays on the device, or moves to another one with a practice code. The teacher sees the class together. No AI cost.
- **Teacher's desk**: see a chapter exactly as a pupil does, approve it, the word plan with every strength, the Word bank, the rules for Gemini, the AI key and the Claude connection.

## Not built yet

- Recorded voices. **The app reads with the device's own voice for now.** A word lights up while it is read only if that voice reports its position.
- Editing a chapter in the browser, starting the next chapter from the browser (it runs on a computer for now), marks or advice for speaking and writing, lower word strength from pupils' wrong answers, offline use, Malay.
- The comparison of a genetic algorithm with simpler search (Milestone 3).

## Use it on a computer

```
python -m venv venv && venv/bin/pip install -r requirements.txt
venv/bin/python -m mnle.build            # check the chapters and write the reader's files
venv/bin/python -m mnle.preview          # one HTML file that opens without a server
venv/bin/python -m pytest                # engine tests
npm install && npm test                  # server tests
cp .dev.vars.example .dev.vars && npm run dev
```

## Add a chapter

First bring in the teacher's corrections from the Word bank: save the text of Claude's tool `word_corrections` as `data/corrections.csv`, then run `python -m mnle.pairs` and `python -m mnle.build`.

```
export GEMINI_API_KEY=...
venv/bin/python -m mnle.next_chapter words              # weak words that must return, and new words to choose from
venv/bin/python -m mnle.next_chapter plan "your idea"   # an outline, checked against the story so far
venv/bin/python -m mnle.next_chapter write              # the scenes, one after the other
venv/bin/python -m mnle.next_chapter revise             # writes scenes again with the notes in review.json
venv/bin/python -m mnle.next_chapter accept             # adds the draft to the story
```

Read the outline before `write`, and the scenes before `accept`. `accept` checks everything again and takes the chapter back out if one check fails. A person still has to read the plot and the Mandarin. The new chapter gets simple panels at once. For better ones, write `content/chNN.comic.txt` (the format is at the top of `ch01.comic.txt`). Write the questions in `content/chNN.quiz.txt` (the format is at the top of `ch01.quiz.txt`); without this file the chapter has word tasks only. New places and objects are drawn in `site/comic.js`. `node tools/take_art.cjs <studio folder>` copies the characters again after a change in the studio.

Write new versions of one scene (this uses your Gemini credit):

```
GEMINI_API_KEY=... venv/bin/python -m mnle.generate content/plans/example-ch02-sc01.json --candidates 3
```

## Put it online (Cloudflare, free plan)

1. In **Workers & Pages**, choose **Create application**, connect GitHub, pick this repository, keep the name `rosetta-of-modern` and press **Save and Deploy**. The database already exists. Later pushes to `main` go online by themselves.
2. In the Worker's **Settings**, **Variables and Secrets**, add a **Secret** named `TEACHER_PASSWORD` with at least 10 characters. Do not reuse the studio's password.
3. Open the Worker's address, press **Teacher** and sign in. Read Chapter 1, then approve it for pupils.
4. Paste your AI key on the same page. Never put a key in this repository.
5. Press **Connect Claude**, copy the address, and add it in Claude under **Settings**, **Connectors**, **Add custom connector**.

## Where things are

| Folder | Holds |
|---|---|
| `content/` | The story: `bible.json`, `characters.json`, the chapters `chNN.txt`, their pictures `chNN.comic.txt`, their questions `chNN.quiz.txt`, `targets.csv`, the writing rules and the prompts |
| `data/` | Word lists, standards, dictionary, reviewed readings, `sources.json` |
| `mnle/` | The engine (Python) |
| `site/`, `worker/` | The app and its server |
| `docs/DESIGN.md` | Design, database, decisions and plan |

## Sources

Listed with version and licence in `data/sources.json`. Frequency data: wordfreq by Robyn Speer (CC BY-SA 4.0). Dictionary: CC-CEDICT by MDBG (CC BY-SA 4.0). English levels: *The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html*. The two word lists in `data/` are built from these and are shared under CC BY-SA 4.0.

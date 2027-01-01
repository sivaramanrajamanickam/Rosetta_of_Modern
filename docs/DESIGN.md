# Design

## Parts

```
content/ + data/  ->  mnle (Python): parse, check, count, annotate  ->  build/engine.db + site/chapters/*.json
                       ^                                                       |
                       mnle.generate (drafts for a person)                     v
                                                          worker (Cloudflare): approval, key, pupils' access
                                                                               |
                                                                               v
                                                                         site (reader)
```

Content is made, checked, approved and delivered in separate steps. Each one can change without the others.

## Main decisions

| Decision | Reason |
|---|---|
| Python makes and checks content, a small Cloudflare Worker delivers it | The Mandarin tools are in Python. The Worker is free, updates from GitHub and is already familiar from the studio. |
| Plain JavaScript in place of Next.js | The reader is one page. There is no build step to maintain. |
| Chapters are text files with marked phrases | A teacher or an AI can edit one line, and GitHub keeps every version. |
| SQLite is rebuilt on every build | The files are the original. The database is for questions and reports, so the two cannot disagree. |
| Approval belongs to one exact version | When any word changes, the chapter closes for pupils until it is approved again. |
| No genetic algorithm yet | With one chapter there is nothing to combine. Milestone 3 compares it with greedy choice and local search. |

## The chapter format

`010|mei|[Turn]1 [it]2 [off]1 now.|现在把[它]2[关掉]1。`

- `mei` speaks, `jun*` tells the story, `jun~` thinks.
- `[text]1` in both languages is one meaning group. A number used twice is a split phrase. Text without a number has no partner, such as 了.
- A line keeps its id (`ch01-sc02-010`) when other lines are added. Offsets are Unicode code points, start included, end not included.

## Database

`mnle/schema.sql`: source, standard, lexeme, target, character, chapter, scene, segment, token, alignment, exposure, flag. `segment.ms` is ready for Malay.

Later tables: `audio` (segment version, voice, file, word timings) in Milestone 2; `candidate` and `score` in Milestone 3; practice progress is one record for each practice code in the Worker's table.

The Worker has its own small table for approvals and the locked key.

## What the checks can and cannot do

| Check | Kind |
|---|---|
| Groups in both languages, text and offsets, a syllable for each character | Stops the build |
| Facts needed by a scene, knowledge, time, who is present, objects before they are introduced, fixed names, catchphrase, unsuitable words, standard codes | Stops the build |
| Target word missing from its chapter | Stops the build |
| Pinyin that the dictionary cannot settle, unexpected translation of a target word, long sentence | Listed for a person |
| Natural Mandarin, true feelings, a contradiction in plain words | **Only a person finds these** |

An example of the last row: in a trial, Gemini put the 1987 box in the storeroom, although it is in Room 9. Every automatic check passed.

## Word lists

- **English, 3,500**: every CEFR A1 and A2 word, then B1 and B2 words by everyday frequency, and the words named in the units of the weekly plan. British spelling.
- **Mandarin, 5,000**: the most frequent words of film subtitles, news, books and the web that are in the dictionary, and all HSK 1 to 4 words, because news hides home words such as 桌子.
- The form of a word is our suggestion: A1 and the common half of A2 are Form 1, the rest of A2 is Form 2, B1 is Forms 3 and 4, B2 is Form 5. Syllabus words take the form that teaches them.
- **There is no official SPM word list**, and nothing here claims to be one.
- **From the textbooks**: `data/textbook-zh.csv` counts the dictionary words of the five Bahasa Cina books (words only, no passages). A word joins the list when the books use it 3 times or more, in 2 books or more; its English partner comes from CC-CEDICT. `form` is the first book that uses the word. New English words whose Mandarin partner is already taught by that form are chosen first.

Is 3,000 enough? Nation (2006) found that the first 3,000 word families and proper names cover about 96% of conversation, and 4,000 cover about 95% of newspapers. A family is wider than a word: *use, useful, user* are one family. So 3,000 is right for daily talk, and reading for Form 5 needs more.

## Word bank

`mnle/wordbank.py` writes both lists, the partners and what the story has taught into `site/chapters/words.json`, which only the teacher can open. The browser searches it. Each correction is one row in the app's database (`worker/words.js`): a pair is right, wrong or added, and an added pair can stand in the place of another.

| Where a correction works | How |
|---|---|
| The plan and the scenes made in the app | At once. `next_chapter`, `write_scene` and `read_draft` put the corrections on top of the lists |
| The files in `data/` | `word_corrections` gives them as `data/corrections.csv`, and `python -m mnle.pairs` applies them on every run |
| Finished chapters | Never. A corrected meaning of a taught word is added to `targets.csv`, and the old one stays, because the chapters use it |

A word to teach cannot lose its last partner. A word that was only there as the partner of a removed pair leaves the list.

## Curriculum

Form 1 follows the Kurikulum Persekolahan 2027, not KSSM: its themes are health and well-being, peace and justice, financial literacy and road safety. Forms 2 to 5 follow KSSM. The standards and their page numbers were copied from the studio, which read them from the official PDFs.

**Bahasa Cina** (`data/curriculum-zh.json`): 17 standards for Form 1 and 19 for each of Forms 2 to 5, with page numbers and our own short English wording. These documents contain **no vocabulary list** and no number of words, so the word list still comes from the textbooks and everyday use. What the engine takes from them: the themes go into the plan of every next chapter, and so do the 20 famous sayings of Form 1 that the story has not used yet. Each chapter names the Mandarin standards it practises (`standards_zh`), and a code that is not in the document stops the build. Writing with a brush, writing texts, speaking and classical reading are not practised by the app.

## Scoring drafts

Hard checks come first. A scene with one error gets no score. Coverage (20), repetition (15) and sentence level (15) are counted by code and scaled to 0 to 1. Coherence, translation, natural language and curriculum fit are named as **not scored** until there is a tested way to judge them.

## Word strength and the next chapter

Each taught word gets 0 to 100: 50 points for how often it was read (goal 6), 30 for the number of chapters (goal 3), 20 for how recently. A word stays fresh for 1, 2, 4, then 8 chapters after it was last used. A word counts only when the Mandarin line shows the meaning that is being taught, so "I lost the money" does not practise "lost" (迷路).

The 50 weakest words below 90 go into the next chapter, weakest first, more useful words first when two are equal. They are shared out between the scenes. About 15 new words join them, or 7 when more than 100 old words are still weak. `python -m mnle.schedule` tests this on made-up stories of 30 chapters:

| New and boosted words in a chapter | Weakest first | Chosen at random |
|---|---|---|
| 20 and 40 | 23% fully practised | 40% |
| 20 and 50 | 56% | 50% |
| **15 and 50 (used)** | **95%** | 61% |

So the rule works only while the number of new words stays small enough. These are simulated numbers, not results from pupils. Strength measures the text, not memory. Quiz results can lower it later (`recall`).

The next chapter is planned from the facts, the knowledge of each person and the open questions at the end of the last chapter. Code refuses a plan that needs a false fact, uses unknown knowledge, goes back in time, leaves a due question open or lacks a Mandarin meaning. Each scene is checked before the next is written.

## Claude and Gemini

Claude is the editor and Gemini is the writer. Code counts words, chooses the weak ones and checks facts, because a model is not reliable at that. Claude chooses the plot, reads for sense, voice and natural Mandarin, and keeps the rules. The prompts are in `content/prompts/` and are filled by Python (`mnle/generate.py`) and by the app (`worker/mcp.js`), so there is one text for both.

Writing Chapters 4 to 6 added rules on links, days, counting, word meaning, repeated openings, Mandarin word division and pictures. What code can check, code checks: people stand 200 apart, furniture stays behind when the story moves, `limits.repeats` in `bible.json` counts favourite words, and `patterns` in `data/readings.json` choose the reading of characters such as 得, 还 and 数.

The connector speaks the Model Context Protocol at a secret address. Only a fingerprint of the address is stored. Drafts made there stay in the database until `accept` has run all checks (pinyin, word counts, groups) on a computer. The teacher approves chapters; no tool can do that.

## Practice and review

The word tasks are made in the browser from the chapter (`site/practice.js`), so they cost nothing. The questions about the story are written by hand and belong to the approved version: a changed question closes the chapter until it is approved again.

`site/memory.js` plans the reviews with FSRS-6 and its published starting values, aiming at 90% remembered. Each word has three cards: reading, listening, and writing the word. The first answer of a day decides; repeats on the same day are practice and move nothing, except that missing a known word counts. Tapping and listening in the story never count. **Weak**: the last answer was wrong in a skill. **Strong**: written from memory on two different days, with nothing weak. Two answers never stand together when one Mandarin meaning contains the other (借 and 借给); such words are asked in a sentence.

Speaking is recorded on the device, never sent and never marked. For writing, code checks words, sentences, capitals and end marks, and says that it cannot judge more.

**Privacy**: progress stays on the device. A pupil who makes a practice code also saves it in the database (`worker/progress.js`): words, chapters and numbers only, rebuilt field by field so that no name or text can get in. Only a fingerprint of the code is stored, and a copy unused for 400 days is removed when somebody makes a new code. The teacher sees sums for the class, never one pupil.

## Plan

1. **Done**: data model, word lists, story bible, checks, generator, Chapter 1, reader, teacher page.
2. Recorded audio by sentence with real word timings; highlighting while it plays.
3. More chapters, repetition across chapters, search comparison.
4. Quizzes and spaced repetition (**done**), editing in the browser, offline chapters.
5. 300, 1,000, then 3,000 target words. Then Malay.

## Tests

Engine: `tests/test_engine.py`. Server: `tests/worker.test.mjs`. Review schedule: `tests/memory.test.mjs`. Browser at 360 and 1366 pixels: `tests/browser_check.py` (needs `playwright` and Chrome).

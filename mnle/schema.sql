PRAGMA foreign_keys = ON;
CREATE TABLE source (id TEXT PRIMARY KEY, title TEXT NOT NULL, version TEXT, licence TEXT NOT NULL, address TEXT, used_for TEXT NOT NULL);
CREATE TABLE standard (language TEXT NOT NULL, form INTEGER, code TEXT, text TEXT NOT NULL, skill TEXT NOT NULL, page INTEGER, document TEXT NOT NULL, PRIMARY KEY (language, form, code));
CREATE TABLE lexeme (id TEXT PRIMARY KEY, lang TEXT NOT NULL CHECK (lang IN ('en','zh','ms')), base TEXT NOT NULL, pinyin TEXT, pos TEXT,
  level TEXT, form INTEGER, everyday_rank INTEGER, zipf REAL, origin TEXT, UNIQUE (lang, base));
-- which word means which, in both directions; a word can have several partners
CREATE TABLE pair (en TEXT NOT NULL REFERENCES lexeme(id), zh TEXT NOT NULL REFERENCES lexeme(id), checked TEXT NOT NULL CHECK (checked IN ('dictionary','both ways','teacher','person')), PRIMARY KEY (en, zh));
CREATE TABLE target (lexeme_id TEXT PRIMARY KEY REFERENCES lexeme(id), chapter INTEGER NOT NULL, mandarin TEXT NOT NULL);
CREATE TABLE character (id TEXT PRIMARY KEY, name TEXT NOT NULL, zh TEXT NOT NULL, details TEXT NOT NULL);
CREATE TABLE chapter (id TEXT PRIMARY KEY, no INTEGER UNIQUE NOT NULL, title_en TEXT NOT NULL, title_zh TEXT NOT NULL, status TEXT NOT NULL, version TEXT);
CREATE TABLE scene (id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL REFERENCES chapter(id), title_en TEXT, title_zh TEXT, day INTEGER, time TEXT, place TEXT,
  purpose TEXT, needs TEXT, sets TEXT);
CREATE TABLE segment (id TEXT PRIMARY KEY, scene_id TEXT NOT NULL REFERENCES scene(id), position INTEGER NOT NULL, speaker TEXT NOT NULL REFERENCES character(id),
  kind TEXT NOT NULL CHECK (kind IN ('speech','thought','narration')), en TEXT NOT NULL, zh TEXT NOT NULL, ms TEXT, version TEXT NOT NULL);
CREATE TABLE token (id TEXT PRIMARY KEY, segment_id TEXT NOT NULL REFERENCES segment(id), lang TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL,
  text TEXT NOT NULL, base TEXT NOT NULL, pinyin TEXT, citation TEXT, group_id TEXT, CHECK (start < end));
CREATE TABLE alignment (group_id TEXT NOT NULL, segment_id TEXT NOT NULL REFERENCES segment(id), lang TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL,
  colour INTEGER NOT NULL, PRIMARY KEY (group_id, lang, start));
CREATE TABLE exposure (lexeme_id TEXT NOT NULL REFERENCES lexeme(id), segment_id TEXT NOT NULL REFERENCES segment(id), spans TEXT NOT NULL,
  PRIMARY KEY (lexeme_id, segment_id, spans));
CREATE TABLE flag (id INTEGER PRIMARY KEY, segment_id TEXT, kind TEXT NOT NULL, note TEXT NOT NULL);

# word-counter

## Job
Report word, character, sentence, paragraph and byte counts for pasted text, with reading time, Flesch reading ease and the most frequent words.

## Demand
Writers, editors, students and marketers need to hit limits (tweets, meta descriptions, abstracts, subtitles) and estimate read time; "word counter" and "character counter" are among the most searched text utilities.

## Overlap
case-convert, slugify, sort-lines and dedupe-lines transform text but report nothing about its size or readability. diff-text compares two versions. None counts words, sentences, bytes or reading time.

## Test
src/tools/text/word-counter.test.ts — exact counts for a known sentence, empty input, invalid topN, and the topN option branch.

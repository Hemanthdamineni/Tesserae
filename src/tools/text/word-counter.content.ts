/**
 * Editorial content for the word-counter tool page.
 *
 * Kept out of ``word-counter.meta.ts`` so the eager client registry never ships
 * this prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What gets counted',
      body: 'Words are runs of letters and numbers, so "don\'t" counts once and a hyphenated compound counts twice. Characters are Unicode code points, not UTF-16 units, which keeps an emoji or an accented letter from inflating the total. Characters without spaces strips every whitespace character, while UTF-8 bytes shows what the text will actually weigh in a file, an email or a database column — the two diverge as soon as the text leaves plain ASCII.',
    },
    {
      heading: 'Sentences, paragraphs and lines',
      body: 'Sentences are counted at runs ending in a full stop, question mark, exclamation mark or ellipsis, with any trailing fragment counted as one more. Paragraphs are blocks separated by a blank line, and lines are counted on newlines, so a wrapped paragraph still reads as one paragraph but several lines. These are structural counts, not grammar: an abbreviation with a full stop will add a sentence.',
    },
    {
      heading: 'Reading time and Flesch reading ease',
      body: 'Reading time assumes 225 words per minute and speaking time 135, the usual presentation and narration paces; both are rounded for display. Flesch reading ease uses the standard formula of 206.835 minus 1.015 words per sentence minus 84.6 syllables per word. Syllables are approximated by counting vowel groups and dropping a silent trailing "e", which is accurate for ordinary English prose but not for names or technical vocabulary. Scores above 100 mean very short sentences and words; 60 to 70 is plain English.',
    },
    {
      heading: 'Frequent words and privacy',
      body: 'The top-words table lowercases every word, counts occurrences and breaks ties alphabetically, so the same text always produces the same table. Raise or lower the row count with the option. Everything runs as plain string arithmetic in this tab: no request leaves the browser, and the text is not stored after the page closes.',
    },
  ],
  faq: [
    {
      q: 'Why does the character count differ from another editor?',
      a: 'Editors disagree about line breaks and about counting UTF-16 units instead of code points. Here characters are Unicode code points including line breaks, and the byte count shows the UTF-8 size when those differences matter.',
    },
    {
      q: 'Why is the Flesch score above 100?',
      a: 'The formula is not capped. Very short words and sentences, or a text with one sentence, can push the score past 100, which simply means "very easy".',
    },
    {
      q: 'Are hyphenated words counted as one or two?',
      a: 'Two. The hyphen is a word boundary, so "well-known" adds two words. Apostrophes inside a word are kept, so "don\'t" stays one word.',
    },
    {
      q: 'Does the reading time include code or tables?',
      a: 'It is a plain words-per-minute estimate over everything pasted, so code, tables and URLs are counted as words at the same pace.',
    },
  ],
} as const;

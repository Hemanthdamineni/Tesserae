export const content = {
  article: [
    {
      heading: 'What this generator produces',
      body: 'Choose a unit and a count, and the tool builds placeholder text from a fixed Latin vocabulary. Paragraphs contain three to six sentences; sentences run five to twelve words; bullets are shorter one-line sentences; words are returned as a flat list. The four output formats wrap the same generated units differently: plain text separates paragraphs with blank lines, HTML wraps them in paragraph or list tags, Markdown uses blank lines and dashes, and JSON returns the units as a string array.',
    },
    {
      heading: 'Deterministic by design',
      body: 'Generation uses a seeded mulberry32 pseudo-random number generator rather than Math.random. The seed is part of the output contract: the same seed, unit, count and options always produce byte-identical text. That makes the generator safe for snapshot tests, design fixtures and documentation examples, where changing filler text on every reload would be noise. Change the seed to get a different sequence.',
    },
    {
      heading: 'The classic opening',
      body: 'With “Start with Lorem ipsum dolor sit amet…” enabled, the first paragraph, sentence, bullet or word run begins with the canonical Cicero passage before any seeded words are drawn. Turn it off when you need text that looks generated rather than copied, or when the first line will be visible in a mockup and you want something less familiar.',
    },
    {
      heading: 'Runs entirely in your browser',
      body: 'The word list is bundled with the page and the generator is a pure function, so nothing is fetched and no text leaves the tab. The tool works offline once cached and keeps no history of the seeds you have used.',
    },
  ],
  faq: [
    {
      q: 'Will the same seed always give the same text?',
      a: 'Yes. Generation is driven by a seeded mulberry32 PRNG, so identical options and seed produce identical output every time, on any machine.',
    },
    {
      q: 'What does the seed actually control?',
      a: 'It seeds the pseudo-random sequence that picks words and sentence lengths. Seed 0 is the default deterministic sequence; any other integer gives a different but equally repeatable one.',
    },
    {
      q: 'Why is the JSON output an array?',
      a: 'Each selected unit — paragraph, sentence, word or bullet — becomes one string in the array, which is the shape most fixtures and mock APIs expect.',
    },
    {
      q: 'Is the text real Latin?',
      a: 'It is the traditional lorem ipsum vocabulary drawn from Cicero, shuffled by the generator. It is intentionally meaningless and should never be shown as final copy.',
    },
  ],
} as const;

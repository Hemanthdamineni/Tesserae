/**
 * Editorial content for the cron-parser tool page.
 *
 * Kept out of ``cron-parser.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What the five fields mean',
      body: 'A standard cron expression has five space-separated fields, in this order: minute (0-59), hour (0-23), day of the month (1-31), month (1-12) and day of the week (0-7, where both 0 and 7 are Sunday). Each field accepts a single number, a range such as 1-5, a step such as */15 or 0-30/5, a comma list such as 9,17, or the month and weekday names jan-dec and sun-sat. The table lists the values each field actually resolved to, which is the quickest way to spot a typo like a range that silently wraps.',
    },
    {
      heading: 'Day-of-month versus day-of-week',
      body: 'These two fields are the part most people get wrong. When both are restricted, classic Vixie cron treats them as an OR: "0 0 1 * 1" runs on the first of the month and on every Monday. When either field is a bare asterisk, the other one alone decides, so "0 0 1 * *" runs only on the first. The plain-English sentence on the page spells out which rule was applied instead of leaving you to infer it.',
    },
    {
      heading: 'Why the next runs are in local time',
      body: 'Schedules are computed on this browser’s wall clock, because that is what a local cron daemon or a laptop scheduler would do. Timestamps are printed with their UTC offset so a run near a daylight-saving change is unambiguous. Around a spring-forward gap a 02:30 job has no matching wall-clock minute and is skipped; around a fall-back the repeated hour is matched twice. Leave the start date blank to measure from now, or pin it to preview an upcoming schedule.',
    },
    {
      heading: 'When a run cannot be found',
      body: 'Impossible combinations such as 30 February are legal syntax, so the parser accepts them but the search finds nothing. The scan is bounded to five years, enough to reach the next 29 February, and the report says when no further run exists in that window rather than inventing one. Everything is calculated in the page; the expression is never sent anywhere.',
    },
  ],
  faq: [
    {
      q: 'Does it support six-field cron with seconds or a year field?',
      a: 'No. This is the classic five-field form used by crontab, so seconds and years are not accepted. Expressions with the wrong number of fields are rejected with the expected order spelled out.',
    },
    {
      q: 'What does 7 mean in the day-of-week field?',
      a: '7 is Sunday, the same as 0. Both are accepted, and a range like 5-7 resolves to Friday, Saturday and Sunday.',
    },
    {
      q: 'Are the next run times adjusted for daylight saving?',
      a: 'They follow the local wall clock, so a run inside a spring-forward gap is skipped and a run inside the repeated autumn hour can appear twice. Each timestamp carries its UTC offset so the shift is visible.',
    },
    {
      q: 'Is my expression sent to a server?',
      a: 'No. Parsing and the next-run search are plain JavaScript in this tab, and the page works offline once loaded.',
    },
  ],
} as const;

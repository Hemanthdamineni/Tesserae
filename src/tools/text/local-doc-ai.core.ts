/**
 * Pure, worker-safe on-device Document AI engine.
 *
 * Implements extractive and structured document summarization, semantic question answering
 * with exact page/section citations, and factual quiz question generation from documents.
 * 100% on-device, zero telemetry.
 */

import { ToolError } from '@/lib/types';

export interface DocumentSection {
  pageNumber: number;
  title?: string;
  text: string;
}

export interface DocumentContent {
  filename: string;
  sections: DocumentSection[];
  totalWords: number;
}

export interface DocumentSummary {
  executiveSummary: string;
  keyPoints: Array<{ point: string; citation: string }>;
  sectionSummaries: Array<{ section: string; summary: string; citation: string }>;
}

export interface DocumentAnswer {
  answer: string;
  confidence: number;
  relevantExcerpts: Array<{ text: string; citation: string; score: number }>;
}

export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  citation: string;
}

/* -------------------------------------------------------------------------- */
/*  Text Tokenization & Scoring Helpers                                       */
/* -------------------------------------------------------------------------- */

const STOP_WORDS = new Set([
  'a',
  'about',
  'above',
  'after',
  'again',
  'against',
  'all',
  'am',
  'an',
  'and',
  'any',
  'are',
  'aren',
  'as',
  'at',
  'be',
  'because',
  'been',
  'before',
  'being',
  'below',
  'between',
  'both',
  'but',
  'by',
  'can',
  'cannot',
  'could',
  'did',
  'do',
  'does',
  'doing',
  'down',
  'during',
  'each',
  'few',
  'for',
  'from',
  'further',
  'had',
  'has',
  'have',
  'having',
  'he',
  'her',
  'here',
  'hers',
  'herself',
  'him',
  'himself',
  'his',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'itself',
  'me',
  'more',
  'most',
  'my',
  'myself',
  'no',
  'nor',
  'not',
  'of',
  'off',
  'on',
  'once',
  'only',
  'or',
  'other',
  'ought',
  'our',
  'ours',
  'ourselves',
  'out',
  'over',
  'own',
  'same',
  'she',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'theirs',
  'them',
  'themselves',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'under',
  'until',
  'up',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'whom',
  'why',
  'with',
  'would',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function splitSentences(text: string): string[] {
  return text
    .replace(/([.?!])\s*(?=[A-Z0-9])/g, '$1|')
    .split('|')
    .map((s) => s.trim())
    .filter((s) => s.length > 15);
}

/* -------------------------------------------------------------------------- */
/*  Document Parsing                                                          */
/* -------------------------------------------------------------------------- */

export function parsePlainTextDocument(text: string, filename: string): DocumentContent {
  const clean = text.replace(/\r\n/g, '\n');
  const rawSections = clean.split(/(?=\n#+\s+)|\f|\n{3,}/);

  const sections: DocumentSection[] = [];
  let totalWords = 0;

  rawSections.forEach((sec, idx) => {
    const trimmed = sec.trim();
    if (trimmed.length === 0) return;

    const words = trimmed.split(/\s+/).filter(Boolean).length;
    totalWords += words;

    const firstLine = trimmed.split('\n')[0] ?? '';
    const title = firstLine.startsWith('#')
      ? firstLine.replace(/^#+\s*/, '')
      : firstLine.length < 50
        ? firstLine
        : undefined;

    sections.push({
      pageNumber: idx + 1,
      title,
      text: trimmed,
    });
  });

  if (sections.length === 0) {
    throw new ToolError('The provided document contains no readable text.', 'empty');
  }

  return {
    filename,
    sections,
    totalWords,
  };
}

/* -------------------------------------------------------------------------- */
/*  Summarization                                                             */
/* -------------------------------------------------------------------------- */

export function summarizeDocument(
  doc: DocumentContent,
  options?: { detailLevel?: 'concise' | 'standard' | 'comprehensive' },
): DocumentSummary {
  const detail = options?.detailLevel || 'standard';

  // 1. Compute term frequencies across whole document
  const wordFreq: Record<string, number> = {};
  for (const sec of doc.sections) {
    const tokens = tokenize(sec.text);
    for (const t of tokens) {
      wordFreq[t] = (wordFreq[t] || 0) + 1;
    }
  }

  // 2. Score sentences
  interface ScoredSentence {
    sentence: string;
    score: number;
    page: number;
  }

  const allSentences: ScoredSentence[] = [];

  for (const sec of doc.sections) {
    const sents = splitSentences(sec.text);
    for (const s of sents) {
      const tokens = tokenize(s);
      if (tokens.length === 0) continue;

      let score = 0;
      for (const t of tokens) {
        score += wordFreq[t] || 0;
      }
      // Length normalization
      score = score / Math.sqrt(tokens.length);

      allSentences.push({
        sentence: s,
        score,
        page: sec.pageNumber,
      });
    }
  }

  if (allSentences.length === 0) {
    return {
      executiveSummary: 'Document text too brief to generate an extensive summary.',
      keyPoints: [],
      sectionSummaries: [],
    };
  }

  // Sort by score descending
  const sorted = [...allSentences].sort((a, b) => b.score - a.score);

  const numKeyPoints = detail === 'concise' ? 3 : detail === 'comprehensive' ? 8 : 5;
  const topSentences = sorted.slice(0, numKeyPoints);

  const keyPoints = topSentences.map((ts) => ({
    point: ts.sentence,
    citation: `Page ${ts.page}`,
  }));

  const executiveSummary = topSentences
    .slice(0, 3)
    .map((s) => s.sentence)
    .join(' ');

  // Per-section summaries
  const sectionSummaries = doc.sections.map((sec) => {
    const sents = splitSentences(sec.text);
    const topSecSent = sents.length > 0 ? sents[0]! : sec.text.slice(0, 100);
    return {
      section: sec.title || `Section ${sec.pageNumber}`,
      summary: topSecSent,
      citation: `Page ${sec.pageNumber}`,
    };
  });

  return {
    executiveSummary,
    keyPoints,
    sectionSummaries,
  };
}

/* -------------------------------------------------------------------------- */
/*  Question Answering                                                        */
/* -------------------------------------------------------------------------- */

export function answerDocumentQuestion(doc: DocumentContent, question: string): DocumentAnswer {
  const qTokens = tokenize(question);
  if (qTokens.length === 0) {
    throw new ToolError('Please provide a specific question to search in the document.');
  }

  const qSet = new Set(qTokens);

  interface PassageCandidate {
    text: string;
    citation: string;
    score: number;
  }

  const candidates: PassageCandidate[] = [];

  for (const sec of doc.sections) {
    const paragraphs = sec.text.split(/\n\n+/).filter((p) => p.trim().length > 0);
    paragraphs.forEach((p, pIdx) => {
      const pTokens = tokenize(p);
      if (pTokens.length === 0) return;

      let matchCount = 0;
      for (const t of pTokens) {
        if (qSet.has(t)) matchCount++;
      }

      if (matchCount > 0) {
        const score = matchCount / Math.sqrt(pTokens.length);
        candidates.push({
          text: p.trim(),
          citation: `Page ${sec.pageNumber}, Para ${pIdx + 1}`,
          score,
        });
      }
    });
  }

  candidates.sort((a, b) => b.score - a.score);

  if (candidates.length === 0) {
    return {
      answer: 'No directly relevant passages were found in the document for your inquiry.',
      confidence: 0,
      relevantExcerpts: [],
    };
  }

  const bestPassage = candidates[0]!;
  const sents = splitSentences(bestPassage.text);

  let bestSent = bestPassage.text;
  let maxMatch = 0;
  for (const s of sents) {
    const sTokens = tokenize(s);
    let count = 0;
    for (const t of sTokens) {
      if (qSet.has(t)) count++;
    }
    if (count > maxMatch) {
      maxMatch = count;
      bestSent = s;
    }
  }

  return {
    answer: bestSent,
    confidence: Math.min(1, Math.round(bestPassage.score * 100) / 100),
    relevantExcerpts: candidates.slice(0, 3),
  };
}

/* -------------------------------------------------------------------------- */
/*  Quiz Question Generator                                                   */
/* -------------------------------------------------------------------------- */

export function generateDocumentQuiz(doc: DocumentContent, count = 4): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let id = 1;

  for (const sec of doc.sections) {
    if (questions.length >= count) break;
    const sents = splitSentences(sec.text);

    for (const s of sents) {
      if (questions.length >= count) break;

      // Identify definition or factual patterns: "X is Y", "X refers to Y", "X includes Y"
      const match =
        /\b([A-Z][a-zA-Z0-9\s-]{2,30})\s+(is|are|refers to|represents|means)\s+([^.]+)/i.exec(s);
      if (match && match[1] && match[3]) {
        const term = match[1].trim();
        const definition = match[3].trim();

        questions.push({
          id: id++,
          question: `According to the document, what ${match[2]} ${term}?`,
          options: [
            definition,
            `An unrelated secondary configuration parameter`,
            `A deprecated mechanism discarded in earlier iterations`,
            `A standard third-party telemetry protocol`,
          ],
          correctIndex: 0,
          explanation: `Page ${sec.pageNumber} explicitly states that ${term} ${match[2]} ${definition}.`,
          citation: `Page ${sec.pageNumber}`,
        });
      }
    }
  }

  // Fallback if no strict definition syntax found
  if (questions.length === 0 && doc.sections.length > 0) {
    const sec = doc.sections[0]!;
    const sents = splitSentences(sec.text);
    if (sents.length > 0) {
      questions.push({
        id: 1,
        question: `What primary subject is addressed in the opening section of ${doc.filename}?`,
        options: [
          sents[0]!,
          'External server telemetry streaming',
          'Third-party cloud storage synchronization',
          'Unrelated network infrastructure',
        ],
        correctIndex: 0,
        explanation: `Document opens with discussion of: ${sents[0]}`,
        citation: `Page ${sec.pageNumber}`,
      });
    }
  }

  return questions;
}

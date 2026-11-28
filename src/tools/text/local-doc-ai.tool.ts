import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { meta } from './local-doc-ai.meta';
import {
  parsePlainTextDocument,
  summarizeDocument,
  answerDocumentQuestion,
  generateDocumentQuiz,
  type DocumentContent,
} from './local-doc-ai.core';
import { unzipSync } from 'fflate';

async function extractDocumentContent(file: File): Promise<DocumentContent> {
  const name = file.name;
  const lower = name.toLowerCase();
  const buffer = new Uint8Array(await file.arrayBuffer());

  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.html') ||
    lower.endsWith('.htm')
  ) {
    const text = new TextDecoder().decode(buffer);
    return parsePlainTextDocument(text, name);
  }

  if (lower.endsWith('.docx') || lower.endsWith('.docm')) {
    try {
      const files = unzipSync(buffer);
      const docXmlBytes = files['word/document.xml'];
      if (!docXmlBytes) {
        throw new ToolError('Invalid Word document: word/document.xml missing.');
      }
      const xml = new TextDecoder().decode(docXmlBytes);
      const text = xml
        .replace(/<w:p[^>]*>/gi, '\n\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return parsePlainTextDocument(text, name);
    } catch (err) {
      throw new ToolError('Unable to read Word document. Ensure file is not corrupt.');
    }
  }

  // PDF or other binary formats
  // Attempt plain text stream extraction from PDF or decode
  const rawText = new TextDecoder().decode(buffer);
  const pdfTextMatches = rawText.match(/\(([^)]+)\)\s*Tj/g);
  if (pdfTextMatches && pdfTextMatches.length > 5) {
    const extracted = pdfTextMatches
      .map((m) => m.replace(/^$$\s*|\s*$$ Tj$/g, ''))
      .join(' ')
      .replace(/\\([()\\])/g, '$1');
    return parsePlainTextDocument(extracted, name);
  }

  // Fallback: search for readable text strings
  const stringMatches = rawText.match(/[A-Z][A-Za-z0-9\s,.;:'"!?()-]{20,}/g);
  if (stringMatches && stringMatches.length > 0) {
    return parsePlainTextDocument(stringMatches.join('\n\n'), name);
  }

  throw new ToolError(
    `Unable to extract text from "${name}". Please provide a PDF with a text layer, DOCX, Markdown, or text file.`,
  );
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, options, signal, onProgress } = input;
  if (!files || files.length === 0) {
    throw new ToolError('No file provided.', 'Please choose a document to analyze.');
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  const file = files[0];
  if (!file) {
    throw new ToolError('No file selected.');
  }

  onProgress?.(0.2, `Reading and indexing ${file.name}`);
  const doc = await extractDocumentContent(file);

  const task = (options.task as string) || 'summarize';
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const outputs: OutputFile[] = [];

  if (task === 'qa') {
    onProgress?.(0.6, 'Searching document for answer');
    const question = (options.question as string) || 'What is the primary topic of this document?';
    const answerResult = answerDocumentQuestion(doc, question);

    const reportMd = `# Document Q&A: ${file.name}

**Question:** ${question}

## Direct Answer
> ${answerResult.answer}

*(Confidence Score: ${Math.round(answerResult.confidence * 100)}%)*

## Supporting Passages & Citations
${answerResult.relevantExcerpts
  .map(
    (ex, idx) =>
      `### Evidence ${idx + 1} (${ex.citation})
${ex.text}
`,
  )
  .join('\n')}
`;

    outputs.push({
      filename: `${baseName}-qa.md`,
      blob: new Blob([reportMd], { type: 'text/markdown' }),
    });

    return {
      outputs,
      report: {
        output: reportMd,
        render: 'text',
      },
      notes: [
        `Answer found with ${Math.round(answerResult.confidence * 100)}% confidence across ${doc.sections.length} sections.`,
      ],
      stats: {
        confidence: answerResult.confidence,
        sections: doc.sections.length,
        words: doc.totalWords,
      },
    };
  }

  if (task === 'quiz') {
    onProgress?.(0.6, 'Generating document quiz');
    const quiz = generateDocumentQuiz(doc, 5);

    const quizMd = `# Document Study Quiz: ${file.name}

${quiz
  .map(
    (q) => `### Question ${q.id}: ${q.question}
${q.options.map((opt, i) => `- [${i === q.correctIndex ? 'x' : ' '}] **${String.fromCharCode(65 + i)}.** ${opt}`).join('\n')}

*Explanation:* ${q.explanation} (${q.citation})
`,
  )
  .join('\n---\n\n')}
`;

    outputs.push({
      filename: `${baseName}-quiz.md`,
      blob: new Blob([quizMd], { type: 'text/markdown' }),
    });

    return {
      outputs,
      report: {
        output: quizMd,
        render: 'text',
      },
      notes: [`Generated ${quiz.length} study questions from ${file.name}.`],
      stats: {
        questions: quiz.length,
        sections: doc.sections.length,
        words: doc.totalWords,
      },
    };
  }

  // Default: summarize
  onProgress?.(0.6, 'Generating executive summary');
  const detail = (options.detailLevel as 'concise' | 'standard' | 'comprehensive') || 'standard';
  const summary = summarizeDocument(doc, { detailLevel: detail });

  const summaryMd = `# Document Summary: ${file.name}

## Executive Summary
${summary.executiveSummary}

## Key Highlights & Citations
${summary.keyPoints.map((kp) => `- ${kp.point} *(${kp.citation})*`).join('\n')}

## Section Breakdown
${summary.sectionSummaries.map((ss) => `### ${ss.section} *(${ss.citation})*\n${ss.summary}`).join('\n\n')}
`;

  outputs.push({
    filename: `${baseName}-summary.md`,
    blob: new Blob([summaryMd], { type: 'text/markdown' }),
  });

  return {
    outputs,
    report: {
      output: summaryMd,
      render: 'text',
    },
    notes: [
      `Generated summary with ${summary.keyPoints.length} key points from ${doc.totalWords} words across ${doc.sections.length} sections.`,
    ],
    stats: {
      keyPoints: summary.keyPoints.length,
      sections: doc.sections.length,
      words: doc.totalWords,
    },
  };
}

export const tool: FileToolModule = {
  meta,
  run,
};

export default tool;

import { describe, expect, it } from 'vitest';
import {
  parsePlainTextDocument,
  summarizeDocument,
  answerDocumentQuestion,
  generateDocumentQuiz,
} from './local-doc-ai.core';
import { ToolError } from '@/lib/types';

describe('local-doc-ai.core', () => {
  const sampleDocText = `
# Introduction to Cryptography

Cryptography is the practice and study of techniques for securing communication and data in the presence of adversaries. Modern cryptography relies heavily on mathematical theory and computer science practice.

# Public Key Infrastructure

Public Key Cryptography is an asymmetric system using pairs of keys comprising public keys and private keys. The private key must always be kept secret by the owner. RSA encryption represents one of the earliest practical public-key cryptosystems.

# Performance and Security

Security benchmarks indicate that 256-bit elliptic curve keys provide equivalent security to 3072-bit RSA keys with significantly lower computational overhead. All calculations occur locally on-device.
  `;

  it('parses plain text document sections cleanly', () => {
    const doc = parsePlainTextDocument(sampleDocText, 'crypto.txt');
    expect(doc.filename).toBe('crypto.txt');
    expect(doc.sections.length).toBeGreaterThan(1);
    expect(doc.totalWords).toBeGreaterThan(50);
  });

  it('summarizes document with key points and citations', () => {
    const doc = parsePlainTextDocument(sampleDocText, 'crypto.txt');
    const summary = summarizeDocument(doc, { detailLevel: 'standard' });

    expect(summary.executiveSummary).toBeTruthy();
    expect(summary.keyPoints.length).toBeGreaterThan(0);
    expect(summary.keyPoints[0]?.citation).toMatch(/Page \d+/);
    expect(summary.sectionSummaries.length).toBe(doc.sections.length);
  });

  it('answers user questions citing specific sections and paragraphs', () => {
    const doc = parsePlainTextDocument(sampleDocText, 'crypto.txt');
    const answer = answerDocumentQuestion(doc, 'What is Public Key Cryptography?');

    expect(answer.answer).toContain('asymmetric system');
    expect(answer.relevantExcerpts.length).toBeGreaterThan(0);
    expect(answer.relevantExcerpts[0]?.citation).toContain('Page');
  });

  it('generates quiz questions with explanations and citations', () => {
    const doc = parsePlainTextDocument(sampleDocText, 'crypto.txt');
    const quiz = generateDocumentQuiz(doc);

    expect(quiz.length).toBeGreaterThan(0);
    expect(quiz[0]?.question).toContain('According to the document');
    expect(quiz[0]?.options.length).toBe(4);
    expect(quiz[0]?.correctIndex).toBe(0);
    expect(quiz[0]?.citation).toContain('Page');
  });

  it('throws ToolError on empty document', () => {
    expect(() => parsePlainTextDocument('   \n\n  ', 'empty.txt')).toThrow(ToolError);
  });
});

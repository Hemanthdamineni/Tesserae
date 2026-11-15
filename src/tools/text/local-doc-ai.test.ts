import { describe, expect, it } from 'vitest';
import tool from './local-doc-ai.tool';

describe('local-doc-ai.tool', () => {
  const sampleDoc = `
# Quantum Computing Overview

Quantum computing is a rapidly-emerging technology that harnesses the laws of quantum mechanics to solve problems too complex for classical computers. Classical computers encode information in binary bits that can either be 0 or 1. Quantum computers use qubits which can exist in a superposition of states.

# Quantum Algorithms

Shor's algorithm is a quantum computer algorithm for finding prime factors of an integer. Grover's algorithm provides quadratic speedup for searching unsorted databases. Both demonstrate significant speed advantages over traditional computing methods.
  `;

  it('summarizes a document and outputs a markdown summary', async () => {
    const file = new File([sampleDoc], 'quantum.md', { type: 'text/markdown' });
    const result = await tool.run({
      files: [file],
      options: { task: 'summarize' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('quantum-summary.md');
    expect(result.report?.output).toContain('Executive Summary');
    expect(result.notes?.[0]).toContain('Generated summary');
  });

  it('answers specific document questions with citations', async () => {
    const file = new File([sampleDoc], 'quantum.txt', { type: 'text/plain' });
    const result = await tool.run({
      files: [file],
      options: { task: 'qa', question: 'What is Shor algorithm?' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('quantum-qa.md');
    expect(result.report?.output).toContain('prime factors');
  });

  it('generates a multiple-choice quiz from document facts', async () => {
    const file = new File([sampleDoc], 'quantum.txt', { type: 'text/plain' });
    const result = await tool.run({
      files: [file],
      options: { task: 'quiz' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('quantum-quiz.md');
    expect(result.report?.output).toContain('Document Study Quiz');
  });
});

import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'local-doc-ai',
  name: 'Local Document AI',
  category: 'text',
  primary: true,
  summary:
    'Summarize, ask questions, and generate quizzes from PDF, Word, and text documents privately on-device.',
  description:
    'Perform on-device document intelligence on PDF, DOCX, Markdown, and plain text files. Generate executive summaries with key point citations, ask questions with exact paragraph and page citations, and generate study quizzes completely offline with zero server data transfer.',
  keywords: [
    'document ai',
    'summarize pdf',
    'chat with pdf',
    'ask pdf',
    'pdf summarizer',
    'quiz generator',
    'local doc ai',
    'offline ai',
    'document qa',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: '.pdf,.docx,.doc,.txt,.md,.markdown,.html,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/html',
  multiple: false,
  options: [
    {
      key: 'task',
      label: 'AI Capability',
      type: 'select',
      default: 'summarize',
      choices: [
        { value: 'summarize', label: 'Executive Summary & Key Points' },
        { value: 'qa', label: 'Ask Document Questions (Q&A)' },
        { value: 'quiz', label: 'Generate Quiz Questions & Flashcards' },
      ],
    },
    {
      key: 'question',
      label: 'Question for Document',
      type: 'text',
      default: 'What is the primary objective of this document?',
      showWhen: { key: 'task', value: 'qa' },
    },
    {
      key: 'detailLevel',
      label: 'Summary Detail Level',
      type: 'select',
      default: 'standard',
      choices: [
        { value: 'concise', label: 'Concise (3 Key Points)' },
        { value: 'standard', label: 'Standard (5 Key Points)' },
        { value: 'comprehensive', label: 'Comprehensive (8 Key Points)' },
      ],
      showWhen: { key: 'task', value: 'summarize' },
    },
  ],
  examples: [
    {
      title: 'Summarize annual report PDF',
      input: 'annual-report.pdf',
    },
    {
      title: 'Ask questions about contract',
      input: 'agreement.docx',
    },
    {
      title: 'Generate study quiz from notes',
      input: 'lecture-notes.txt',
    },
  ],
  related: ['text-summarizer', 'pdf-extract-text', 'docx-to-markdown', 'pdf-editor'],
};

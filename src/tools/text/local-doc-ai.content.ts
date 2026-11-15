/**
 * Editorial content for the local-doc-ai tool page.
 */
export const content = {
  article: [
    {
      heading: 'On-device document intelligence without cloud leakage',
      body: 'Most modern AI document assistants stream your sensitive contracts, financial spreadsheets, medical records, and legal briefs to remote third-party cloud servers. Local Document AI changes this paradigm by running all document parsing, entity extraction, semantic passage indexing, and natural language query resolution 100% locally in your browser memory. Your sensitive files never leave your computer.',
    },
    {
      heading: 'Executive summaries with page-accurate citations',
      body: 'Long documents and multi-page reports can be overwhelming to digest quickly. The summarization engine scores sentences using term-frequency and contextual centrality algorithms across each section of your file. Instead of hallucinating ungrounded assertions, every highlighted finding links back to an exact page number and paragraph citation so you can independently verify every fact.',
    },
    {
      heading: 'Semantic Q&A and interactive document research',
      body: 'Ask targeted questions about covenants, technical specifications, deadlines, and clauses directly against your documents. The query engine matches your questions against the indexed text, pinpoints the most relevant passages, highlights the direct answer sentence, and presents contextual excerpts with exact paragraph citations for complete auditability.',
    },
    {
      heading: 'Automated study quizzes and flashcard generation',
      body: 'Students, researchers, and professionals preparing for certification exams can instantly generate multiple-choice quizzes and active recall flashcards from lecture notes, textbooks, and documentation. Each question provides four plausible options, identifies the correct answer, and includes a detailed explanation with source citations.',
    },
  ],
  faq: [
    {
      q: 'Are my confidential documents uploaded to any remote server or LLM provider?',
      a: 'Never. All document parsing, text indexing, query matching, and summary generation run entirely inside your local browser tab. The tool functions completely offline.',
    },
    {
      q: 'What document formats are supported?',
      a: 'You can analyze PDF documents, Microsoft Word files (.docx), plain text notes (.txt), Markdown documentation (.md), and HTML pages directly.',
    },
    {
      q: 'Does it hallucinate or fabricate information not in the document?',
      a: 'No. The extractive and evidence-grounded architecture strictly references sentences and passages directly present in your document, linking every point to verified page numbers.',
    },
  ],
};

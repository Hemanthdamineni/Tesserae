import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { applyEditorPlan, parseHexColor, type EditorPlan } from './pdf-editor.core';
import tool from './pdf-editor.tool';
import { makePdf } from './pdf-test-helpers';

describe('pdf-editor core: color parser', () => {
  it('parses 3-digit and 6-digit hex colors into RGB components', () => {
    const red = parseHexColor('#ff0000');
    expect(red.red).toBeCloseTo(1);
    expect(red.green).toBeCloseTo(0);
    expect(red.blue).toBeCloseTo(0);

    const greenShort = parseHexColor('#0f0');
    expect(greenShort.green).toBeCloseTo(1);

    const fallback = parseHexColor('invalid');
    expect(fallback.red).toBe(0);
  });
});

describe('pdf-editor core: applyEditorPlan', () => {
  it('applies text, whiteout with replacement, and highlight actions', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);

    const plan: EditorPlan = {
      actions: [
        { type: 'text', page: 1, x: 50, y: 100, text: 'Hello World', fontSize: 16 },
        {
          type: 'whiteout',
          page: 1,
          x: 50,
          y: 200,
          width: 150,
          height: 25,
          replacementText: 'Replacement',
        },
        { type: 'highlight', page: 1, x: 50, y: 300, width: 200, height: 20 },
      ],
    };

    const resultDoc = await applyEditorPlan(doc, plan);
    expect(resultDoc.getPageCount()).toBe(1);
    const bytes = await resultDoc.save();
    expect(bytes.length).toBeGreaterThan(0);
  });

  it('creates radio groups and dropdowns with their option lists', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);

    const plan: EditorPlan = {
      actions: [
        {
          type: 'field',
          fieldType: 'radio',
          name: 'contact_method',
          page: 1,
          x: 100,
          y: 300,
          width: 240,
          height: 24,
          options: ['Email', 'Phone', 'SMS'],
          defaultValue: 'Phone',
        },
        {
          type: 'field',
          fieldType: 'dropdown',
          name: 'state',
          page: 1,
          x: 100,
          y: 350,
          width: 200,
          height: 28,
          // Duplicates and blanks are normalized away.
          options: ['NSW', 'VIC', 'QLD', 'VIC', ' '],
          defaultValue: 'VIC',
        },
      ],
      flatten: false,
    };

    await applyEditorPlan(doc, plan);
    const form = doc.getForm();
    expect(form.getFields().length).toBe(2);

    const radio = form.getRadioGroup('contact_method');
    expect(radio.getOptions()).toEqual(['Email', 'Phone', 'SMS']);
    expect(radio.getSelected()).toBe('Phone');

    const dropdown = form.getDropdown('state');
    expect(dropdown.getOptions()).toEqual(['NSW', 'VIC', 'QLD']);
    expect(dropdown.getSelected()).toEqual(['VIC']);
  });

  it('rejects radio and dropdown fields that have no choices', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);

    const plan: EditorPlan = {
      actions: [
        {
          type: 'field',
          fieldType: 'radio',
          name: 'orphan_radio',
          page: 1,
          x: 100,
          y: 300,
          width: 120,
          height: 20,
        },
      ],
    };

    await expect(applyEditorPlan(doc, plan)).rejects.toThrow(/needs at least one choice/);
  });

  it('adds fillable form text fields and flattens on demand', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);

    const plan: EditorPlan = {
      actions: [
        {
          type: 'field',
          fieldType: 'text',
          name: 'student_name',
          page: 1,
          x: 100,
          y: 150,
          width: 200,
          height: 30,
          defaultValue: 'Ada Lovelace',
        },
        {
          type: 'field',
          fieldType: 'checkbox',
          name: 'agree_terms',
          page: 1,
          x: 100,
          y: 200,
          width: 20,
          height: 20,
          defaultValue: true,
        },
      ],
      flatten: false,
    };

    await applyEditorPlan(doc, plan);
    const form = doc.getForm();
    const fields = form.getFields();
    expect(fields.length).toBe(2);

    // Now test with flatten: true
    const planFlatten: EditorPlan = {
      actions: [],
      flatten: true,
    };
    await applyEditorPlan(doc, planFlatten);
    expect(doc.getForm().getFields().length).toBe(0);
  });
});

describe('pdf-editor tool: run', () => {
  it('runs editor tool with JSON plan and reports metrics', async () => {
    const file = await makePdf(1);
    const plan = JSON.stringify([
      { type: 'text', page: 1, x: 72, y: 72, text: 'Stamped via Editor' },
      { type: 'date', page: 1, x: 72, y: 120 },
    ]);

    const result = await tool.run({
      files: [file],
      options: { plan, flatten: false },
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.stats?.actionsApplied).toBe(2);
    expect(result.report).toBeDefined();
  });
});

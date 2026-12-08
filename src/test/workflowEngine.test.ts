import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  createDefaultStep,
  getPipelineOutputType,
  runWorkflowPipeline,
  validateWorkflowPipeline,
} from '../engines/workflowEngine';
import { getPdfPageCount } from '../engines/pdfEngine';

async function makePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([300, 400]);
  }
  return doc.save();
}

describe('workflowEngine', () => {
  it('validates compatible image -> pdf -> pdf-step pipelines', () => {
    const steps = [
      createDefaultStep('resize-image'),
      createDefaultStep('images-to-pdf'),
      createDefaultStep('add-page-numbers'),
      createDefaultStep('watermark-pdf'),
    ];
    const result = validateWorkflowPipeline('image', steps);
    expect(result.valid).toBe(true);
    expect(result.finalOutputType).toBe('pdf');
    expect(getPipelineOutputType('image', steps)).toBe('pdf');
  });

  it('rejects incompatible step sequences', () => {
    const steps = [
      createDefaultStep('resize-image'),
      createDefaultStep('merge-pdf'), // invalid without images-to-pdf bridge
    ];
    const result = validateWorkflowPipeline('image', steps);
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/requires PDF input/);
  });

  it('executes a chained multi-step PDF workflow end-to-end', async () => {
    const pdf1 = await makePdf(2);
    const pdf2 = await makePdf(3);

    const steps = [
      createDefaultStep('merge-pdf'),
      createDefaultStep('rotate-pdf'),
      createDefaultStep('add-page-numbers'),
      createDefaultStep('watermark-pdf'),
    ];

    const progressEvents: string[] = [];
    const artifacts = await runWorkflowPipeline(
      'pdf',
      steps,
      [
        { id: '1', filename: 'first.pdf', mimeType: 'application/pdf', data: pdf1, originalSize: pdf1.byteLength },
        { id: '2', filename: 'second.pdf', mimeType: 'application/pdf', data: pdf2, originalSize: pdf2.byteLength },
      ],
      (_idx, label) => progressEvents.push(label)
    );

    expect(progressEvents).toHaveLength(4);
    expect(artifacts).toHaveLength(1);
    expect(await getPdfPageCount(artifacts[0].data)).toBe(5);
  });
});

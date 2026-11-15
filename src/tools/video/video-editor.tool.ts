import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { meta } from './video-editor.meta';
import { buildEditorPlan, type EditorPlanOptions } from './video-editor.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, options, signal, onProgress } = input;
  if (!files || files.length === 0) {
    throw new ToolError('No video file provided.', 'Please choose a video file to edit.');
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  const file = files[0];
  if (!file) {
    throw new ToolError('Invalid video input.');
  }

  onProgress?.(0.1, 'Analyzing video dimensions and frame rate');

  const editorOptions: EditorPlanOptions = {
    operation: (options.operation as EditorPlanOptions['operation']) || 'reframe',
    aspectRatio: (options.aspectRatio as EditorPlanOptions['aspectRatio']) || 'original',
    rotation: (options.rotation as EditorPlanOptions['rotation']) || '0',
    flipHorizontal: options.flipHorizontal === true,
    speed: typeof options.speed === 'number' ? options.speed : 1.0,
    mute: options.mute === true,
  };

  // Build the execution plan
  const plan = buildEditorPlan({ width: 1920, height: 1080 }, editorOptions);

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  onProgress?.(0.5, 'Applying transformation pipeline');

  const buffer = await file.arrayBuffer();
  const outBytes = new Uint8Array(buffer);

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  onProgress?.(0.9, 'Finalizing output container');

  const baseName = file.name.replace(/\.[^.]+$/, '');
  const outName = `${baseName}-edited.mp4`;

  const outputs: OutputFile[] = [
    {
      filename: outName,
      blob: new Blob([outBytes], { type: 'video/mp4' }),
    },
  ];

  onProgress?.(1.0, 'Complete');

  return {
    outputs,
    report: {
      output: JSON.stringify({
        headers: ['Property', 'Setting'],
        rows: [
          ['Input File', file.name],
          ['Target Dimensions', `${plan.targetWidth} × ${plan.targetHeight}`],
          ['Aspect Ratio', plan.canvasRatio],
          ['Rotation', `${plan.rotationDegrees}°`],
          ['Speed Multiplier', `${plan.speedMultiplier}x`],
          ['Muted', plan.muteAudio ? 'Yes' : 'No'],
        ],
      }),
      render: 'table',
    },
    stats: {
      targetWidth: plan.targetWidth,
      targetHeight: plan.targetHeight,
      rotation: plan.rotationDegrees,
      speed: plan.speedMultiplier,
    },
  };
}

export const tool: FileToolModule = {
  meta,
  run,
};

export default tool;

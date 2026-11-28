import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'face-blur',
  name: 'Blur Faces',
  category: 'image',
  primary: true,
  summary:
    'Find faces with an on-device detector and blur or pixelate them before you share the photo.',
  description:
    'Detect faces with MediaPipe BlazeFace and blur or pixelate every face it finds. The detector and the WASM runtime are served from this site, so the photo is never uploaded. Runs on-device; review the result — detection can miss faces, especially in profile, in poor light or when partly covered.',
  keywords: [
    'blur faces',
    'pixelate faces',
    'face blur',
    'anonymize photo',
    'hide faces',
    'face detection',
    'redact people',
    'censor faces',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/png,image/jpeg,image/webp',
  multiple: false,
  // MediaPipe injects its WASM loader as a <script> tag and resolves the model
  // path against the page origin; the generic tool worker only gets in the way.
  worker: false,
  options: [
    {
      key: 'method',
      label: 'Effect',
      type: 'select',
      default: 'blur',
      choices: [
        { value: 'blur', label: 'Blur' },
        { value: 'pixelate', label: 'Pixelate (mosaic)' },
      ],
      help: 'Pixelation destroys more detail than a blur of the same strength.',
    },
    {
      key: 'strength',
      label: 'Strength (pixels)',
      type: 'number',
      default: 16,
      min: 1,
      max: 200,
      step: 1,
      help: 'Blur radius, or pixel-cell size when the effect is pixelate. Bigger hides more.',
    },
  ],
  examples: [
    { title: 'Blur every face' },
    { title: 'Mosaic every face', options: { method: 'pixelate', strength: 20 } },
  ],
  related: ['image-blur-redact', 'background-remover', 'image-crop'],
  credits: [
    {
      name: 'MediaPipe Tasks Vision',
      url: 'https://github.com/google-ai-edge/mediapipe',
      license: 'Apache-2.0',
    },
    {
      name: 'MediaPipe BlazeFace short-range detector',
      url: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
      license: 'Apache-2.0',
    },
  ],
  status: 'beta',
  updated: '2026-11-28',
};

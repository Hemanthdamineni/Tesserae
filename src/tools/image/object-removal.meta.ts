import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'object-removal',
  name: 'Object Removal',
  category: 'image',
  summary:
    'Fill a selected area from surrounding pixels — approximate classical inpainting, not AI.',
  description:
    'Mark rectangles over an unwanted object and fill them from the pixels around them with a classical diffusion or exemplar-patch fill. Results are approximate, not AI inpainting: a busy or textured background may show a smudge, while plain backgrounds usually disappear cleanly.',
  keywords: [
    'remove object from photo',
    'object removal',
    'content aware fill',
    'inpainting',
    'erase object',
    'remove person from photo',
    'clean up photo',
    'photo retouch',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/png,image/jpeg,image/webp',
  multiple: false,
  options: [
    {
      key: 'regions',
      label: 'Regions to fill (x,y,w,h in %)',
      type: 'textarea',
      default: '30,30,40,40',
      help: 'One or more rectangles in percent of the image, separated by semicolons — for example 30,30,40,40 covers the middle 40% of both axes.',
    },
    {
      key: 'method',
      label: 'Fill method',
      type: 'select',
      default: 'diffusion',
      choices: [
        { value: 'diffusion', label: 'Diffusion (smooth, fast)' },
        { value: 'patch', label: 'Patch (borrows texture)' },
      ],
      help: 'Diffusion blends the surroundings inward — best for plain backgrounds. Patch copies the best-matching patch from elsewhere in the image — better on texture, slower.',
    },
    {
      key: 'feather',
      label: 'Feather (pixels)',
      type: 'number',
      default: 2,
      min: 0,
      max: 64,
      step: 1,
      help: 'Softens the seam inside the region edge. 0 replaces every selected pixel outright.',
    },
  ],
  examples: [
    { title: 'Fill the centre of the photo', options: { regions: '30,30,40,40' } },
    {
      title: 'Patch-fill a textured background',
      options: { regions: '35,35,30,30', method: 'patch', feather: 6 },
    },
    {
      title: 'Two regions, hard edges',
      options: { regions: '10,10,20,20; 60,60,25,25', feather: 0 },
    },
  ],
  related: ['image-blur-redact', 'image-crop', 'image-convert'],
  status: 'beta',
  updated: '2026-11-28',
};

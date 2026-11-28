# object-removal

## Job
Remove an object from a photo by region

## Demand
Redaction and cleanup requests need a local fill; image-blur-redact blurs instead of removing. Results are approximate, not generative inpainting.

## Overlap
image-blur-redact covers hiding, not removal.

## Test
src/tools/image/object-removal.test.ts — 32 tests

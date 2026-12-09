# screenshot-mockup
## Job
Frame a screenshot, a pasted text block or a code snippet in a device or browser chrome on a padded background with a shadow, and export PNG or WebP.
## Demand
App store listings, landing pages and social cards need a framed screenshot at an exact size (1200×630, 1:1, 16:9); doing it by hand in a design app is a slow round trip per image.
## Overlap
image-add-text and image-collage place images on a canvas but offer no frame, background gradient, corner radius or platform aspect presets, and neither renders text or code as the subject.
## Test
src/tools/image/screenshot-mockup.test.ts — layout geometry for each aspect preset, frame geometry, and validation of empty input.

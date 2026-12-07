# favicon-generator
## Job
Turn one image, emoji or monogram into a complete favicon set (PNG sizes, a real multi-size ICO, an SVG and a web manifest) in one ZIP.
## Demand
Every new site needs favicons, and hand-building the ICO container or the manifest is fiddly; upload-based favicon services keep the source image.
## Overlap
image-convert and image-resize change format and size one image at a time; svg-to-png rasterises a vector. None writes the ICO container, the manifest or the size ladder a site needs.
## Test
src/tools/image/favicon-generator.test.ts — ICO directory layout, SVG output, manifest JSON, validation of the emoji/monogram input.

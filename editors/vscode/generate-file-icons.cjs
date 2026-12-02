const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

// Keep the adaptive SVG as the geometry source; the IDE selects these variants.
// The mark fills its 128-unit square, so the 16px slot needs no optical nudge.
const images = join(__dirname, 'images');
const source = readFileSync(join(images, 'logo.svg'), 'utf8');
const inner = 'class="inner" fill="#F5F5F5"';
if (source.split(inner).length !== 2 || !source.includes('<style>')) {
  throw new Error('Expected the adaptive logo style and one inner-mark path');
}

const fixed = source
  .replace(/\s*<style>[\s\S]*?<\/style>/, '')
  .replace('viewBox="0 0 128 128"', 'width="16" height="16" viewBox="0 0 128 128"');
for (const [theme, color] of [['dark', '#F5F5F5'], ['light', '#101010']]) {
  const svg = fixed
    .replace(inner, `class="inner" fill="${color}"`)
    .replace('<svg ', '<!-- Generated from logo.svg by generate-file-icons.cjs. -->\n<svg ');
  writeFileSync(join(images, `file-icon-${theme}.svg`), svg);
}

// PWA icon generator from public/favicon.svg (v263 PWA ICONS).
// Renders 4 PNGs into public/icons: pwa-192.png and pwa-512.png (purpose any)
// plus pwa-maskable-192.png and pwa-maskable-512.png (purpose maskable).
// The @resvg/resvg-js binding is an optionalDependency; the dynamic importer
// uses a non-literal specifier following the src/lib/share/og-raster.ts pattern.
// Run: node scripts/generate-pwa-icons.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RESVG_SPECIFIER = '@resvg/resvg-js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const faviconPath = join(repoRoot, 'public', 'favicon.svg');
const iconsDir = join(repoRoot, 'public', 'icons');

const SIZES = [192, 512];
const MASKABLE_COLOR = '#16a34a';
// Scale 0.8 centered at 16,16: the tree content stays inside the maskable
// safe zone (center circle at 80 percent of the canvas shortest side).
const MASKABLE_SCALE = 0.8;
const MASKABLE_INSET = Number((16 * (1 - MASKABLE_SCALE)).toFixed(2));

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Non-literal specifier mirrors og-raster.ts: tooling does not require
// the module when the optional binding is not installed.
async function loadResvg() {
  const mod = await import(/* @vite-ignore */ RESVG_SPECIFIER);
  if (!mod || typeof mod.Resvg !== 'function') {
    throw new Error('binding @resvg/resvg-js could not be loaded');
  }
  return mod.Resvg;
}

// Take the actual tree content: what is inside the favicon <svg> without the
// full-canvas background rect, because the maskable variant provides its own
// background as a square rect (no rx) covering the whole canvas.
function extractTreeContent(faviconSource) {
  const inner = faviconSource
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
  const withoutBackground = inner
    .replace(/<rect\s+width="32"\s+height="32"[^>]*\/>\s*/, '')
    .trim();
  if (withoutBackground.length === 0) {
    throw new Error('favicon.svg tree content is empty after the background was split off');
  }
  return withoutBackground;
}

// The maskable SVG is built in layers: a full 32x32 square background rect,
// then the tree content as a nested svg with translate+scale 0.8 centered
// at 16,16 so no transparent area remains at the canvas edges.
function buildMaskableSvg(treeContent) {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">',
    `  <rect width="32" height="32" fill="${MASKABLE_COLOR}"/>`,
    `  <svg viewBox="0 0 32 32" transform="translate(${MASKABLE_INSET} ${MASKABLE_INSET}) scale(${MASKABLE_SCALE})">`,
    `    ${treeContent}`,
    '  </svg>',
    '</svg>',
    '',
  ].join('\n');
}

function renderPng(Resvg, svg, size) {
  const instance = new Resvg(svg, { fitTo: { mode: 'width', value: size } });
  return Buffer.from(instance.render().asPng());
}

// Production-time verification: exact PNG signature and IHDR dimensions.
function assertPng(bytes, label, expectedSize) {
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`${label}: invalid PNG signature`);
  }
  if (bytes.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw new Error(`${label}: IHDR chunk not found`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width !== expectedSize || height !== expectedSize) {
    throw new Error(`${label}: dims ${width}x${height}, expected ${expectedSize}x${expectedSize}`);
  }
}

async function main() {
  const Resvg = await loadResvg();
  const favicon = readFileSync(faviconPath, 'utf8');
  const maskableSvg = buildMaskableSvg(extractTreeContent(favicon));

  const outputs = [];
  for (const size of SIZES) {
    outputs.push({ file: `pwa-${size}.png`, svg: favicon, size });
    outputs.push({ file: `pwa-maskable-${size}.png`, svg: maskableSvg, size });
  }

  mkdirSync(iconsDir, { recursive: true });
  const written = new Map();
  for (const out of outputs) {
    const png = renderPng(Resvg, out.svg, out.size);
    assertPng(png, out.file, out.size);
    writeFileSync(join(iconsDir, out.file), png);
    written.set(out.file, png);
  }

  // Every maskable icon must differ in bytes from its any counterpart.
  for (const size of SIZES) {
    if (written.get(`pwa-${size}.png`).equals(written.get(`pwa-maskable-${size}.png`))) {
      throw new Error(`pwa-maskable-${size}.png is identical to the any variant`);
    }
  }

  for (const [file, png] of written) {
    console.log(`${file}: ${png.length} bytes`);
  }
}

main().catch((error) => {
  console.error(`failed: ${error.message}`);
  process.exit(1);
});

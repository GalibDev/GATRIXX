// One-time extraction of user-supplied reference imagery; never ships screenshot UI.
// Usage: node scripts/prepare-reference-images.mjs <path-to-reference.png>
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
const source = process.argv[2];
if (!source) throw new Error('Supply the original 1024 × 1536 design screenshot.');
const regions = {
  'team-memory': [355, 60, 669, 293],
  'robot-lab': [35, 431, 367, 184],
  rover: [295, 727, 215, 99],
  iot: [529, 727, 215, 99],
  'robot-arm': [765, 727, 228, 98],
  arafat: [272, 941, 110, 91],
  tanvir: [398, 941, 109, 91],
  mehedi: [525, 941, 109, 91],
  rafiul: [652, 941, 109, 91],
  sadia: [778, 941, 109, 91],
  workshop: [306, 1173, 204, 51],
  competition: [529, 1173, 216, 51],
  techfest: [765, 1173, 215, 51],
};
await mkdir('public/images', { recursive: true });
for (const [name, [left, top, width, height]] of Object.entries(regions)) {
  await sharp(source).extract({ left, top, width, height }).webp({ quality: 88 }).toFile(`public/images/${name}.webp`);
}
console.log(`Prepared ${Object.keys(regions).length} optimized reference images.`);

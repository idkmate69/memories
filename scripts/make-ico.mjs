// Build build/icon.ico (PNG-compressed 256x256) from public/icons/icon-256.png
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pngPath = resolve(root, 'public/icons/icon-256.png');
const outPath = resolve(root, 'build/icon.ico');
if (!existsSync(pngPath)) {
  console.error('Missing', pngPath);
  process.exit(1);
}
const png = readFileSync(pngPath);
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // count
const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // 256px
entry.writeUInt8(0, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(22, 12);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, Buffer.concat([header, entry, png]));
console.log('Wrote', outPath, png.length + 22, 'bytes');

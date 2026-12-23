import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const icon = (size: number) => sharp('public/icon.svg', { density: 720 }).resize(size).png();
for (const size of [180, 192, 512]) {
  await icon(size).toFile(size === 180 ? 'public/apple-touch-icon.png' : `public/icon-${size}.png`);
}
// 원형으로 잘라도 해와 두 봉우리가 가운데에 남도록 여백을 둬요.
const svg = await readFile('public/icon.svg', 'utf8');
const maskable = svg.replace('0 0 64 64', '-14 -14 92 92');
await sharp(Buffer.from(maskable), { density: 720 }).resize(512).png().toFile('public/icon-maskable-512.png');

const sizes = [16, 32, 48];
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
const frames: Buffer[] = [];
let offset = header.length;
for (const [i, size] of sizes.entries()) {
  const png = await icon(size).toBuffer();
  const entry = 6 + i * 16;
  header.set([size, size, 0, 0, 1, 0, 32, 0], entry);
  header.writeUInt32LE(png.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  frames.push(png);
  offset += png.length;
}
await writeFile('public/favicon.ico', Buffer.concat([header, ...frames]));

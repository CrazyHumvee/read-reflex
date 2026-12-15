import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

type Rgb = [number, number, number];

interface Capsule {
  kind: 'capsule';
  x1: number;
  x2: number;
  y: number;
  radius: number;
  color: Rgb;
}

interface Triangle {
  kind: 'triangle';
  points: [number, number][];
  color: Rgb;
}

type Shape = Capsule | Triangle;

const BACKGROUND: Rgb = [16, 20, 24];
const ACCENT: Rgb = [57, 198, 168];
const LINE: Rgb = [92, 104, 116];

const SHAPES: Shape[] = [
  { kind: 'capsule', x1: 0.28, x2: 0.6, y: 0.36, radius: 0.036, color: LINE },
  { kind: 'capsule', x1: 0.28, x2: 0.6, y: 0.5, radius: 0.046, color: ACCENT },
  {
    kind: 'triangle',
    points: [
      [0.58, 0.4],
      [0.75, 0.5],
      [0.58, 0.6]
    ],
    color: ACCENT
  },
  { kind: 'capsule', x1: 0.28, x2: 0.52, y: 0.64, radius: 0.036, color: LINE }
];

function insideCapsule(shape: Capsule, x: number, y: number): boolean {
  const clampedX = Math.min(shape.x2, Math.max(shape.x1, x));
  return (x - clampedX) ** 2 + (y - shape.y) ** 2 <= shape.radius ** 2;
}

function insideTriangle(shape: Triangle, x: number, y: number): boolean {
  const [a, b, c] = shape.points;
  const sign = (p: [number, number], q: [number, number]) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]);
  const d1 = sign(a, b);
  const d2 = sign(b, c);
  const d3 = sign(c, a);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
}

function colorAt(x: number, y: number): Rgb {
  for (const shape of SHAPES) {
    if (shape.kind === 'capsule' ? insideCapsule(shape, x, y) : insideTriangle(shape, x, y)) return shape.color;
  }
  return BACKGROUND;
}

function render(size: number): Buffer {
  const samples = 4;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let row = 0; row < size; row += 1) {
    raw[row * (size * 3 + 1)] = 0;
    for (let column = 0; column < size; column += 1) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const color = colorAt((column + (sx + 0.5) / samples) / size, (row + (sy + 0.5) / samples) / size);
          sum[0] += color[0];
          sum[1] += color[1];
          sum[2] += color[2];
        }
      }
      const offset = row * (size * 3 + 1) + 1 + column * 3;
      for (let channel = 0; channel < 3; channel += 1) raw[offset + channel] = Math.round(sum[channel] / (samples * samples));
    }
  }
  return raw;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(render(size), { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function hex(color: Rgb): string {
  return `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function svg(): string {
  const parts = SHAPES.map((shape) =>
    shape.kind === 'capsule'
      ? `<line x1="${shape.x1 * 512}" y1="${shape.y * 512}" x2="${shape.x2 * 512}" y2="${shape.y * 512}" stroke="${hex(shape.color)}" stroke-width="${shape.radius * 1024}" stroke-linecap="round"/>`
      : `<polygon points="${shape.points.map(([x, y]) => `${x * 512},${y * 512}`).join(' ')}" fill="${hex(shape.color)}"/>`
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${hex(BACKGROUND)}"/>${parts.join('')}</svg>\n`;
}

const outDir = join(process.cwd(), 'public');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'icon-192.png'), png(192));
writeFileSync(join(outDir, 'icon-512.png'), png(512));
writeFileSync(join(outDir, 'apple-touch-icon.png'), png(180));
writeFileSync(join(outDir, 'icon.svg'), svg());
console.log(`icons written to ${outDir}`);

// Geometric roof + rising MP2 bars icon for PH Pag-IBIG Loan & MP2.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function drawPixel(x, y, n) {
  const nx = x / n;
  const ny = y / n;
  // Clean rounded-square frame padding, navy-teal #1d4e6b background
  const bg = 0x1d4e6b;
  const cream = 0xf5f3ec;
  const gold = 0xe8c368;

  // Roof triangle outline (peaks at 0.50, 0.20; eaves at 0.20..0.80, 0.45)
  const roofDx = Math.abs(nx - 0.5);
  const roofY = 0.21 + roofDx * 0.82;
  if (nx >= 0.18 && nx <= 0.82 && Math.abs(ny - roofY) < 0.042) return cream;

  // House base / floor line
  if (nx >= 0.24 && nx <= 0.76 && ny >= 0.74 && ny <= 0.80) return cream;

  // Three rising dividend bars inside house
  if (nx >= 0.30 && nx <= 0.38 && ny >= 0.58 && ny <= 0.71) return cream;
  if (nx >= 0.46 && nx <= 0.54 && ny >= 0.50 && ny <= 0.71) return cream;
  if (nx >= 0.62 && nx <= 0.70 && ny >= 0.42 && ny <= 0.71) return gold;

  return bg;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      data.writeUIntBE(drawPixel(x + 0.5, y + 0.5, n), y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}

// Gera ícones PNG reais (16, 48, 128) sem dependências externas.
// Visual: quadrado arredondado escuro (#1c1c1e) com moldura de seleção branca (#f4f4f6).
import { mkdirSync, writeFileSync } from 'fs';
import { deflateSync } from 'zlib';
import { resolve } from 'path';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = size * 0.22;
  const pad = Math.max(2, Math.round(size * 0.24));
  const stroke = Math.max(1, Math.round(size * 0.08));
  const corner = Math.max(2, Math.round(size * 0.14));

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;

      // Distância para borda arredondada do ícone
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
      const dist = Math.hypot(dx, dy);
      if (dist > radius + 0.5) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Fundo #1c1c1e com borda sutil #3e3e44
      let r = 0x1c;
      let g = 0x1c;
      let b = 0x1e;
      if (dist > radius - Math.max(1, size * 0.04)) {
        r = 0x3e;
        g = 0x3e;
        b = 0x44;
      }

      // Frame de seleção interno branco (#f4f4f6) com cantos destacados
      const inBoxX = x >= pad && x <= size - 1 - pad;
      const inBoxY = y >= pad && y <= size - 1 - pad;
      const onBorderX =
        inBoxY &&
        ((x >= pad && x < pad + stroke) ||
          (x <= size - 1 - pad && x > size - 1 - pad - stroke));
      const onBorderY =
        inBoxX &&
        ((y >= pad && y < pad + stroke) ||
          (y <= size - 1 - pad && y > size - 1 - pad - stroke));

      // Handles nos 4 cantos (estilo Figma)
      const isCornerHandle =
        ((x >= pad - 1 && x <= pad + corner) ||
          (x >= size - 1 - pad - corner && x <= size - 1 - pad + 1)) &&
        ((y >= pad - 1 && y <= pad + corner) ||
          (y >= size - 1 - pad - corner && y <= size - 1 - pad + 1));

      if (onBorderX || onBorderY || (size >= 32 && isCornerHandle)) {
        r = 0xf4;
        g = 0xf4;
        b = 0xf6;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = resolve(process.cwd(), 'public/icons');
mkdirSync(outDir, { recursive: true });

for (const size of [16, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), createPng(size));
}

console.log('Generated icons: 16, 48, 128');

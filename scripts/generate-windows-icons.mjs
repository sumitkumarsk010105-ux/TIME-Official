import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const publicDir = new URL('../public/', import.meta.url);
const source = await readFile(new URL('favicon.svg', publicDir), 'utf8');
const iconSizes = [16, 20, 24, 30, 32, 36, 40, 48, 64, 96, 128, 256];
const pngFiles = new Map([
  [32, 'favicon-32.png'],
  [64, 'favicon-tab.png'],
  [192, 'icon-192.png'],
  [512, 'icon-512.png'],
]);

function svgAtSize(size) {
  const detail = size <= 24
    ? '.ring{stroke-width:10.5}.check{stroke-width:10}.hands{stroke-width:8}.ticks{stroke-width:5}.side-tick{display:none}'
    : '';
  return source
    .replace('<svg ', `<svg width="${size}" height="${size}" `)
    .replace('</svg>', `<style>${detail}</style></svg>`);
}

async function renderIcon(page, size) {
  return page.evaluate(async ({ svg, size }) => {
    const artwork = new Image();
    artwork.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await artwork.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    context.drawImage(artwork, 0, 0);
    return {
      png: canvas.toDataURL('image/png').split(',')[1],
      rgba: Array.from(context.getImageData(0, 0, size, size).data),
    };
  }, { svg: svgAtSize(size), size });
}

// Windows shell sizes use 32-bit DIB frames with an AND mask. The 256px frame uses PNG.
function encodeDib(size, rgba) {
  const maskStride = Math.ceil(size / 32) * 4;
  const colorBytes = size * size * 4;
  const dib = Buffer.alloc(40 + colorBytes + size * maskStride);
  dib.writeUInt32LE(40, 0);
  dib.writeInt32LE(size, 4);
  dib.writeInt32LE(size * 2, 8);
  dib.writeUInt16LE(1, 12);
  dib.writeUInt16LE(32, 14);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const input = ((size - 1 - y) * size + x) * 4;
      const output = 40 + (y * size + x) * 4;
      dib[output] = rgba[input + 2];
      dib[output + 1] = rgba[input + 1];
      dib[output + 2] = rgba[input];
      dib[output + 3] = rgba[input + 3];
      if (rgba[input + 3] === 0) {
        dib[40 + colorBytes + y * maskStride + (x >> 3)] |= 0x80 >> (x % 8);
      }
    }
  }
  return dib;
}

function encodeIcon(frames) {
  const directory = Buffer.alloc(6 + frames.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(frames.length, 4);
  let offset = directory.length;
  frames.forEach(({ size, bytes }, index) => {
    const entry = 6 + index * 16;
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(bytes.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += bytes.length;
  });
  return Buffer.concat([directory, ...frames.map(({ bytes }) => bytes)]);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const frames = [];
  for (const size of new Set([...iconSizes, ...pngFiles.keys()])) {
    const { png, rgba } = await renderIcon(page, size);
    const image = Buffer.from(png, 'base64');
    if (iconSizes.includes(size)) {
      frames.push({ size, bytes: size === 256 ? image : encodeDib(size, rgba) });
    }
    if (pngFiles.has(size)) {
      await writeFile(new URL(pngFiles.get(size), publicDir), image);
    }
  }
  const ico = encodeIcon(frames);
  await writeFile(new URL('desktop_icon.ico', publicDir), ico);
  await writeFile(new URL('favicon.ico', publicDir), ico);
} finally {
  await browser.close();
}

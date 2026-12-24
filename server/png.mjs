// Reads PNG pictures into their pixels, with no dependency (the service has none).
// The placeholder behind the 3D route carves its stand-in model out of the silhouettes of the views it
// is given, so it has to see their alpha channel itself.
//
// What is read: 8-bit pixels, not interlaced, in grey, grey + alpha, RGB, palette (with or without a
// transparency table) or RGBA. Anything else is refused by name. A JPEG or a WebP is not a PNG.
import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SIGNATURE_ERROR = 'not a PNG';
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const NAMES = { 0: 'grey', 2: 'RGB', 3: 'palette', 4: 'grey + alpha', 6: 'RGBA' };

// Whether bytes begin like a PNG, whatever they are called.
export const looksLikePng = (bytes) => {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return buffer.length >= SIGNATURE.length && buffer.subarray(0, SIGNATURE.length).equals(SIGNATURE);
};

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

// decodePng(bytes) → { width, height, data, hasAlpha }
//   data: width × height × 4 bytes, RGBA, one row after the other from the top.
//   hasAlpha: whether the picture has a transparency table or channel at all. Whether anything is
//             actually transparent is for the caller to see in the pixels.
// Throws an Error whose message says what is wrong.
export function decodePng(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (!looksLikePng(buffer)) throw new Error(SIGNATURE_ERROR);

  let header = null;
  let palette = null;
  let transparency = null;
  const idat = [];
  let offset = SIGNATURE.length;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > buffer.length) throw new Error('PNG is cut short');
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset = end;
    if (type === 'IHDR') header = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], compression: data[10], filter: data[11], interlace: data[12] };
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') transparency = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!header || idat.length === 0) throw new Error('PNG has no picture data');
  if (header.width === 0 || header.height === 0) throw new Error('PNG is empty');
  if (header.compression !== 0 || header.filter !== 0) throw new Error('unsupported PNG: compression method');
  if (header.interlace !== 0) throw new Error('unsupported PNG: interlaced');
  if (header.depth !== 8) throw new Error(`unsupported PNG: ${header.depth}-bit pixels (8-bit only)`);
  if (!CHANNELS[header.color]) throw new Error(`unsupported PNG: colour type ${header.color}`);
  if (header.color === 3 && !palette) throw new Error('PNG has no palette');

  const { width, height, color } = header;
  const bpp = CHANNELS[color];
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  if (raw.length < (stride + 1) * height) throw new Error('PNG is cut short');

  const out = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride);
  let current = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new Error(`unsupported PNG: filter ${filter}`);
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const value = line[x];
      if (filter === 0) current[x] = value;
      else {
        const a = x >= bpp ? current[x - bpp] : 0;
        const b = previous[x];
        if (filter === 1) current[x] = (value + a) & 255;
        else if (filter === 2) current[x] = (value + b) & 255;
        else if (filter === 3) current[x] = (value + ((a + b) >> 1)) & 255;
        else current[x] = (value + paeth(a, b, x >= bpp ? previous[x - bpp] : 0)) & 255;
      }
    }
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const at = row + x * 4;
      const from = x * bpp;
      if (color === 6) {
        out[at] = current[from];
        out[at + 1] = current[from + 1];
        out[at + 2] = current[from + 2];
        out[at + 3] = current[from + 3];
      } else if (color === 2) {
        out[at] = current[from];
        out[at + 1] = current[from + 1];
        out[at + 2] = current[from + 2];
        out[at + 3] = 255;
      } else if (color === 4) {
        out[at] = out[at + 1] = out[at + 2] = current[from];
        out[at + 3] = current[from + 1];
      } else if (color === 0) {
        out[at] = out[at + 1] = out[at + 2] = current[from];
        out[at + 3] = 255;
      } else {
        const index = current[from];
        out[at] = palette[index * 3];
        out[at + 1] = palette[index * 3 + 1];
        out[at + 2] = palette[index * 3 + 2];
        out[at + 3] = transparency && index < transparency.length ? transparency[index] : 255;
      }
    }
    [previous, current] = [current, previous];
  }
  return { width, height, data: out, hasAlpha: color === 4 || color === 6 || (color === 3 && transparency !== null) };
}

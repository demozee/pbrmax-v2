// CRC-32, as the PNG and the ZIP file formats want it. No dependency.
const TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  TABLE[n] = c;
}

// crc32(bytes, crc) → the checksum as an unsigned 32-bit number. `crc` continues an earlier one.
export function crc32(bytes, crc = 0xffffffff) {
  let c = crc | 0;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

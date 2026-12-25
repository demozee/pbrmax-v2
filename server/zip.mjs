// Writes and reads a ZIP file, with no dependency (the service has none). Used by the export step of
// modelsteps.mjs for the package an engine is given.
//
// What is written: every entry stored as it is, not compressed — a model and its pictures are compressed
// already, and every unzipper reads what is stored. Names are UTF-8, paths use "/" as ZIP wants them.
import { crc32 } from './crc32.mjs';

const LOCAL = 0x04034b50;
const DIRECTORY = 0x02014b50;
const END = 0x06054b50;
const STORED = 0;

// zip(entries) → Buffer. entries: [{ name, bytes: Buffer | string }]
export function zip(entries) {
  const body = [];
  const directory = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(String(entry.name), 'utf8');
    const data = Buffer.isBuffer(entry.bytes) ? entry.bytes : Buffer.from(String(entry.bytes), 'utf8');
    if (/[\\]/.test(entry.name) || /^[/]/.test(entry.name) || entry.name.split('/').includes('..')) throw new Error(`a ZIP entry is named by a plain relative path: "${entry.name}"`);
    const checksum = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(LOCAL, 0);
    head.writeUInt16LE(20, 4); // made for ZIP 2.0
    head.writeUInt16LE(0x0800, 6); // the name is UTF-8
    head.writeUInt16LE(STORED, 8);
    head.writeUInt16LE(0, 10); // 00:00:00
    head.writeUInt16LE(0x21, 12); // 1980-01-01, the earliest date a ZIP has
    head.writeUInt32LE(checksum, 14);
    head.writeUInt32LE(data.length, 18); // compressed
    head.writeUInt32LE(data.length, 22); // and as it is
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28); // no extra field
    const central = Buffer.alloc(46);
    central.writeUInt32LE(DIRECTORY, 0);
    central.writeUInt16LE(20, 4); // made by ZIP 2.0, on any system
    central.writeUInt16LE(20, 6); // and needs ZIP 2.0 to be read
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(STORED, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30); // no extra field
    central.writeUInt16LE(0, 32); // no comment
    central.writeUInt16LE(0, 34); // on the first disk
    central.writeUInt16LE(0, 36); // no internal attributes
    central.writeUInt32LE(0, 38); // and no external ones
    central.writeUInt32LE(offset, 42);
    body.push(head, name, data);
    directory.push(central, name);
    offset += head.length + name.length + data.length;
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(0, 4); // the first disk
  end.writeUInt16LE(0, 6); // where the directory is
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20); // no comment
  return Buffer.concat([...body, index, end]);
}

// unzip(bytes) → [{ name, bytes }], in the order the directory lists them. For tests, and for looking
// into a package. Reads what zip() writes; anything else is refused by name.
export function unzip(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  let end = -1;
  for (let at = buffer.length - 22; at >= Math.max(0, buffer.length - 22 - 65535); at--) {
    if (buffer.readUInt32LE(at) === END) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error('not a ZIP file: no end of the directory');
  const count = buffer.readUInt16LE(end + 10);
  let at = buffer.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(at) !== DIRECTORY) throw new Error('ZIP: the directory is cut short');
    const stored = buffer.readUInt16LE(at + 10) === STORED;
    const checksum = buffer.readUInt32LE(at + 16);
    const size = buffer.readUInt32LE(at + 24);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extra = buffer.readUInt16LE(at + 30);
    const comment = buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extra + comment;
    if (!stored) throw new Error(`ZIP: "${name}" is compressed, which is not read here`);
    if (buffer.readUInt32LE(local) !== LOCAL) throw new Error(`ZIP: "${name}" has no data where the directory says`);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    if (crc32(data) !== checksum) throw new Error(`ZIP: "${name}" does not match its checksum`);
    out.push({ name, bytes: data });
  }
  return out;
}

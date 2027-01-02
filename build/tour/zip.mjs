/** A file that Cutup made, as what is in it, and back: a ZIP in which nothing is made smaller. */
import { crc32 } from 'node:zlib';

const [LOCAL, CENTRAL, END] = [0x04034b50, 0x02014b50, 0x06054b50];

/** What is in it, by its path, in its order. */
export function unpacked(file) {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const all = new Map();
  let at = file.readUInt32LE(end + 16);
  for (let left = file.readUInt16LE(end + 10); left; left--) {
    const [size, name, from] = [file.readUInt32LE(at + 24), file.readUInt16LE(at + 28), file.readUInt32LE(at + 42)];
    const start = from + 30 + file.readUInt16LE(from + 26) + file.readUInt16LE(from + 28);
    all.set(file.toString('utf8', at + 46, at + 46 + name), file.subarray(start, start + size));
    at += 46 + name + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }
  return all;
}

const record = (length, ...parts) => {
  const bytes = Buffer.alloc(length);
  for (const [at, size, value] of parts) bytes.writeUIntLE(value, at, size);
  return bytes;
};
export function packed(all) {
  const [body, central] = [[], []];
  let at = 0;
  for (const [path, bytes] of all) {
    const name = Buffer.from(path);
    // That names are in UTF-8, the first day there is, the sum, and how long it is, twice.
    const both = (from) => [[from, 2, 0x800], [from + 6, 2, 0x21], [from + 8, 4, crc32(bytes)], [from + 12, 4, bytes.length], [from + 16, 4, bytes.length], [from + 20, 2, name.length]]; // prettier-ignore
    body.push(record(30, [0, 4, LOCAL], [4, 2, 20], ...both(6)), name, bytes);
    central.push(record(46, [0, 4, CENTRAL], [4, 2, 20], [6, 2, 20], ...both(8), [42, 4, at]), name);
    at += 30 + name.length + bytes.length;
  }
  const long = central.reduce((sum, { length }) => sum + length, 0);
  return Buffer.concat([...body, ...central, record(22, [0, 4, END], [8, 2, all.size], [10, 2, all.size], [12, 4, long], [16, 4, at])]); // prettier-ignore
}

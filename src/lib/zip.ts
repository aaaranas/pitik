/**
 * A zip file, written by hand.
 *
 * Photographs are already compressed, so nothing here compresses: a zip is then
 * just the files end to end with a list at the back, which is less code than
 * a library's options. Each file is read once, for its checksum, and let go. The
 * finished blob points at the originals, so a roll never sits in memory twice.
 */
export interface ZipEntry {
  name: string;
  blob: Blob;
  modified: Date;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let c = index;
  for (let bit = 0; bit < 8; bit++)
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++)
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Fields of the given widths in bytes, little-endian. */
function record(
  fields: [value: number, bytes: 2 | 4][],
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(fields.reduce((sum, [, bytes]) => sum + bytes, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [value, bytes] of fields) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  return out;
}

export async function makeZip(entries: ZipEntry[]): Promise<Blob> {
  const body: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const { name, blob, modified } of entries) {
    const label = new TextEncoder().encode(name);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const time =
      (modified.getHours() << 11) |
      (modified.getMinutes() << 5) |
      (modified.getSeconds() >> 1);
    const date =
      (Math.max(0, modified.getFullYear() - 1980) << 9) |
      ((modified.getMonth() + 1) << 5) |
      modified.getDate();
    const shared: [number, 2 | 4][] = [
      [20, 2],
      [0x0800, 2], // names are UTF-8
      [0, 2], // stored, not compressed
      [time, 2],
      [date, 2],
      [crc, 4],
      [blob.size, 4],
      [blob.size, 4],
      [label.length, 2],
      [0, 2],
    ];
    const header = record([[0x04034b50, 4], ...shared]);
    const listing = record([
      [0x02014b50, 4],
      [20, 2],
      ...shared,
      [0, 2],
      [0, 2],
      [0, 2],
      [0, 4],
      [offset, 4],
    ]);
    body.push(header, label, blob);
    directory.push(listing, label);
    offset += header.length + label.length + blob.size;
    directorySize += listing.length + label.length;
  }
  if (offset + directorySize > 0xffffffff || entries.length > 0xffff) {
    throw new Error("That is too much for one file.");
  }

  const end = record([
    [0x06054b50, 4],
    [0, 2],
    [0, 2],
    [entries.length, 2],
    [entries.length, 2],
    [directorySize, 4],
    [offset, 4],
    [0, 2],
  ]);
  return new Blob([...body, ...directory, end], { type: "application/zip" });
}

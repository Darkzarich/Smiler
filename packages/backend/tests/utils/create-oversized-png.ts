import { crc32, deflateSync } from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function pngChunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4);

  length.writeUInt32BE(data.length);

  const typeBytes = Buffer.from(type, 'ascii');
  const checksum = Buffer.alloc(4);

  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));

  return Buffer.concat([length, typeBytes, data, checksum]);
}

/** A tiny PNG whose header declares more pixels than an upload may decode. The
 * scanline data is deliberately incomplete, so a decoder that gets past the
 * header fails instead of allocating the bitmap the header claims.
 */
export function createOversizedPng(width = 8000, height = 8000) {
  const header = Buffer.alloc(13);

  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.from([0]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

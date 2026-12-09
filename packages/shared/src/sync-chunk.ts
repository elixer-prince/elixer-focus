export const SYNC_CHUNK_MAX_BYTES = 100 * 1024;

export const utf8ByteLength = (value: string): number => {
  let bytes = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
};

const utf8Bytes = (value: string): number[] => {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(++i);
      const codePoint = 0x10000 + ((code & 0x3ff) << 10) + (next & 0x3ff);
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
};

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (value: number, bits: number): number =>
  ((value >>> bits) | (value << (32 - bits))) >>> 0;

export const sha256Hex = (value: string): string => {
  const bytes = utf8Bytes(value);
  const bitLength = bytes.length * 8;

  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);

  const high = Math.floor(bitLength / 0x100000000);
  const low = bitLength >>> 0;
  bytes.push(
    (high >>> 24) & 0xff,
    (high >>> 16) & 0xff,
    (high >>> 8) & 0xff,
    high & 0xff,
    (low >>> 24) & 0xff,
    (low >>> 16) & 0xff,
    (low >>> 8) & 0xff,
    low & 0xff,
  );

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const words = new Uint32Array(64);

  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let t = 0; t < 16; t++) {
      const base = offset + t * 4;
      words[t] =
        ((bytes[base] << 24) |
          (bytes[base + 1] << 16) |
          (bytes[base + 2] << 8) |
          bytes[base + 3]) >>>
        0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 =
        rotr(words[t - 15], 7) ^
        rotr(words[t - 15], 18) ^
        (words[t - 15] >>> 3);
      const s1 =
        rotr(words[t - 2], 17) ^ rotr(words[t - 2], 19) ^ (words[t - 2] >>> 10);
      words[t] = (words[t - 16] + s0 + words[t - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let t = 0; t < 64; t++) {
      const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + SHA256_K[t] + words[t]) >>> 0;
      const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, "0"))
    .join("");
};

export const splitSyncPayload = (
  features: Record<string, unknown>,
  maxBytes: number,
): Array<Record<string, unknown>> => {
  const chunks: Array<Record<string, unknown>> = [];
  let current: Record<string, unknown> = {};

  const pushCurrent = () => {
    if (Object.keys(current).length > 0) {
      chunks.push(current);
      current = {};
    }
  };

  Object.entries(features).forEach(([key, value]) => {
    if (!Array.isArray(value)) {
      const candidate = { ...current, [key]: value };
      const tooBig =
        Object.keys(current).length > 0 &&
        utf8ByteLength(JSON.stringify(candidate)) > maxBytes;

      if (tooBig) {
        pushCurrent();
        current = { [key]: value };
      } else {
        current = candidate;
      }
      return;
    }

    // Split array valued features across chunks when needed.
    value.forEach((item) => {
      const existing = Array.isArray(current[key])
        ? (current[key] as unknown[])
        : [];
      const candidate = { ...current, [key]: [...existing, item] };
      const tooBig =
        (Object.keys(current).length > 0 || existing.length > 0) &&
        utf8ByteLength(JSON.stringify(candidate)) > maxBytes;

      if (tooBig) {
        pushCurrent();
        current = { [key]: [item] };
      } else {
        current = candidate;
      }
    });
  });

  if (Object.keys(current).length > 0) chunks.push(current);

  return chunks;
};

export type SyncChunkMeta = {
  lastSyncVersion: number;
  chunkIndex: number;
  totalChunks: number;
  payloadSha256: string;
};

export type SyncChunkBody = SyncChunkMeta & {
  chunkJson: string;
  chunkSha256: string;
};

// The chunk travels as one raw JSON string plus a hash of that exact string, so
// the server can verify the bytes it received without re serializing (PHP and JS
// disagree on empty objects, slashes, and unicode, which a re hash would reject).
export const buildSyncChunkBody = (
  subset: Record<string, unknown>,
  meta: SyncChunkMeta,
): SyncChunkBody => {
  const chunkJson = JSON.stringify(subset);

  return {
    lastSyncVersion: meta.lastSyncVersion,
    chunkIndex: meta.chunkIndex,
    totalChunks: meta.totalChunks,
    payloadSha256: meta.payloadSha256,
    chunkJson,
    chunkSha256: sha256Hex(chunkJson),
  };
};

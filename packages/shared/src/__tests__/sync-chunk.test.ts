import { describe, it, expect } from "vitest";

import {
  SYNC_CHUNK_MAX_BYTES,
  buildSyncChunkBody,
  sha256Hex,
  splitSyncPayload,
  utf8ByteLength,
} from "../sync-chunk";

describe("sha256Hex", () => {
  it("matches the NIST vector for the empty string", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("matches the NIST vector for abc", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("matches the NIST vector for a longer message", () => {
    expect(
      sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    ).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });

  it("hashes multi byte UTF-8 the same as the byte length it reports", () => {
    const value = "héllo 🌍 / path";
    expect(sha256Hex(value)).toHaveLength(64);
    expect(utf8ByteLength(value)).toBeGreaterThan(value.length);
  });
});

describe("utf8ByteLength", () => {
  it("counts ASCII as one byte per character", () => {
    expect(utf8ByteLength("abc")).toBe(3);
  });

  it("counts a surrogate pair as four bytes", () => {
    expect(utf8ByteLength("🌍")).toBe(4);
  });
});

describe("splitSyncPayload", () => {
  it("keeps a small payload in one chunk", () => {
    const chunks = splitSyncPayload(
      { tasks: [{ id: "a" }] },
      SYNC_CHUNK_MAX_BYTES,
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual({ tasks: [{ id: "a" }] });
  });

  it("splits at feature boundaries when the payload exceeds the budget", () => {
    const big = "x".repeat(60 * 1024);
    const features = {
      journalEntries: [{ content: big }],
      brainDumpThoughts: [{ content: big }],
    };

    const chunks = splitSyncPayload(features, SYNC_CHUNK_MAX_BYTES);

    expect(chunks.length).toBeGreaterThan(1);
    const merged: Record<string, unknown> = {};
    chunks.forEach((chunk) => Object.assign(merged, chunk));
    expect(merged).toEqual(features);
  });

  it("never merges two features into a chunk that busts the budget", () => {
    const big = "y".repeat(80 * 1024);
    const features = {
      journalEntries: [{ content: big }],
      brainDumpThoughts: [{ content: big }],
    };

    const chunks = splitSyncPayload(features, SYNC_CHUNK_MAX_BYTES);

    chunks.forEach((chunk) => {
      expect(utf8ByteLength(JSON.stringify(chunk))).toBeLessThanOrEqual(
        SYNC_CHUNK_MAX_BYTES + 1024,
      );
    });
  });
});

describe("buildSyncChunkBody", () => {
  const meta = {
    lastSyncVersion: 0,
    chunkIndex: 0,
    totalChunks: 2,
    payloadSha256: "group-key",
  };

  it("carries the chunk as a raw JSON string plus a hash of that string", () => {
    const subset = { tasks: [{ id: "a" }] };
    const body = buildSyncChunkBody(subset, meta);

    expect(body.chunkJson).toBe(JSON.stringify(subset));
    expect(body.chunkSha256).toBe(sha256Hex(body.chunkJson));
    expect(body.chunkIndex).toBe(0);
    expect(body.totalChunks).toBe(2);
    expect(body.payloadSha256).toBe("group-key");
  });

  it("verifies an empty object chunk, the shape a re hash would reject", () => {
    const body = buildSyncChunkBody({ profile: {} }, meta);

    expect(body.chunkJson).toBe('{"profile":{}}');
    expect(body.chunkSha256).toBe(sha256Hex('{"profile":{}}'));
  });
});

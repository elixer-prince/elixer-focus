# 0007. Verify chunked sync upload integrity on the server

**Date**: 2026-12-06
**Status**: Accepted

## Summary

Today the server accepts a chunked sync upload (a large sync split into pieces) without ever checking that the pieces are the ones the client meant to send. The client sends a hash (a fingerprint of the full payload) but the server only uses it as a label to group pieces, never as proof. This decision makes the server verify each piece against a hash of the exact bytes the client sent, and reject a piece that does not match. It changes the chunk wire shape (the format of a chunk request) on web, mobile, and the backend together, with no database change.

## Context

Account data sync (spec 0006) splits a large sync into chunks when the payload is bigger than the size limit. The client hashes the full serialized payload and sends that hash (payloadSha256) with every chunk. On the server, `SyncController::handleChunk` stores each chunk under the group key (user, payload_sha256, chunk_index) and, once every chunk for that key has arrived, merges them and processes the result.

The server never recomputes or verifies the hash. The code comment at `SyncController.php:136-138` explains why: PHP `json_encode` and JavaScript `JSON.stringify` disagree on slashes, non ASCII characters, and floats, so a naive re hash in PHP would reject a real client. That reasoning is correct, and a `/debug` run confirmed it with evidence: PHP `json_decode(..., true)` turns an empty object `{}` into `[]`, so re encoding yields `[]` and the hash never matches for any payload that contains an empty object.

The gap that remains is integrity. A buggy client (or a malicious one, though chunks are scoped to one user so the blast radius is that user's own data) can send chunks that do not belong together, and the server merges and processes them with no rejection. The hash is the only link between chunks, and right now it proves nothing.

The force that shapes the fix is serialization disagreement. The only way the server can verify integrity without re serializing is to hash the exact bytes it received, which means the client must send those bytes as a string the server can hash directly.

## Requirements

**User stories**:
- As a signed in user, I want my chunked sync data verified on the server so a buggy client cannot silently merge mismatched pieces into my data.
- As a developer, I want one shared chunk builder so the web and mobile clients cannot drift apart.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):
- **AC-1**: A chunk whose chunkSha256 equals `hash('sha256', chunkJson)` is accepted, stored, and merged exactly as the old chunk path did.
- **AC-2**: A chunk whose chunkSha256 does not equal `hash('sha256', chunkJson)` is rejected with HTTP 422, and nothing is stored for that chunk.
- **AC-3**: A chunk whose payload contains an empty object (for example a profile value of `{}`) verifies and is accepted, which is the case the old recompute idea would have wrongly rejected.
- **AC-4**: A retried chunk (same user, payload_sha256, chunk_index) replaces its row and never duplicates, so reassembly stays correct.
- **AC-5**: The small request path (a payload under the chunk size limit) is unchanged: top level feature fields, no chunkJson, no chunkSha256.
- **AC-6**: Web and mobile build the identical chunk shape through one shared builder in the shared package, so the two clients cannot drift.
- **AC-7**: A hash mismatch is recorded as a structured sync audit event.
- **AC-8**: The full payload hash (payloadSha256) still groups a set of chunks and keys idempotency, and the server does not recompute it.

## Options considered

### Option 1: Raw string plus hash

The client sends each chunk as one raw JSON string field (chunkJson) plus chunkSha256, the hash of that string. The server runs `hash('sha256', chunkJson)` on the literal received string and compares before decoding. No PHP re serialization happens, so empty objects, slashes, and unicode all verify.

**Pros**:
- Verifies the exact bytes the client sent, so it is correct for every payload shape.
- No schema change; the existing payload column stores the verbatim string.

**Cons**:
- Changes the chunk wire shape on both clients and the server, so they must ship together.

### Option 2: Keep fields plus a separate canonical string

Keep today's top level feature fields and add a separate canonical string field the server hashes.

**Pros**:
- Smaller change to the request shape.

**Cons**:
- The server still cannot tie that string to the fields without re serializing, so it does not actually prove the fields arrived intact. Weaker than it looks.

### Option 3: Recompute in PHP with json_encode flags

Recompute the hash in PHP from the reassembled payload using `JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE`.

**Pros**:
- No wire change at all.

**Cons**:
- Proven in `/debug` to reject valid clients whose payload contains an empty object, because the decode step loses the object versus array distinction. Not safe.

## Decision

**Chosen option**: Option 1: Raw string plus hash

Each chunk carries its features as one raw JSON string (chunkJson) plus a hash of that string (chunkSha256), and the server verifies the hash on the literal received bytes before storing or merging.

**Implementation skills**: `laravel-best-practices` (`laravel/boost`, `.agents/skills/laravel-best-practices/`)

## Rationale

The decision rests on the serialization disagreement force from Context. Options 2 and 3 both try to verify the data after it has been parsed and re encoded, which is exactly where PHP and JavaScript disagree and where empty objects are lost. Option 1 sidesteps that by hashing the bytes the client actually sent, so verification is exact for every payload the app can produce. The cutover cost (both clients and the server ship together) is acceptable for a pre launch single user base, and the small request path stays untouched, so the change is contained to large uploads.

## Feature design

**Data model sketch**:
No schema change. The `sync_chunks` table keeps its columns (`user_id`, `payload_sha256`, `chunk_index`, `total_chunks`, `payload`, `expires_at`, timestamps) and its unique key on (`user_id`, `payload_sha256`, `chunk_index`). The `payload` column now stores the verbatim `chunkJson` string the client sent, instead of a PHP re encoded copy. `chunkSha256` is verified on arrival and then discarded, not stored.

**State transitions**:
None new. A chunk is received, the group completes, the merged payload is processed, and the rows are deleted, exactly as today.

**API surface**:
| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| /api/sync (chunked) | POST | lastSyncVersion:int (req), chunkIndex:int (req), totalChunks:int (req), payloadSha256:string64 (req, group key), chunkJson:string (req, raw chunk), chunkSha256:string64 (req) | while incomplete: receivedChunks, totalChunks, complete=false; when complete: serverVersion, serverTime, conflicts, state | bearer | 422 chunkIndex out of range, 422 hash mismatch, 422 validation |
| /api/sync (small) | POST | lastSyncVersion:int (req), top level feature fields | serverVersion, serverTime, conflicts, state | bearer | unchanged |

**Value sourcing** (every value each action produces, computes, or displays names where it comes from):
| Action | Value produced / displayed | Source |
|---|---|---|
| verify chunk | expected hash | chunkSha256 input |
| verify chunk | actual hash | `hash('sha256', chunkJson)` computed from the chunkJson input |
| store chunk | stored payload | the verbatim chunkJson input |
| group chunks | group key | payload_sha256 input (not recomputed) |
| merge | merged payload | `json_decode` of each stored chunkJson |
| reject | error status | 422 when actual hash differs from chunkSha256 |

**Key invariants**:
- `hash('sha256', chunkJson)` must equal `chunkSha256` before a chunk is stored.
- A stored chunk's payload is the verbatim chunkJson string.
- The group key is the full payload hash and is never recomputed on the server.

**Security model**:
Requests are scoped to the authenticated bearer user, so a client can only affect its own data. A hash mismatch returns 422 and writes no chunk row. The existing rate limit is unchanged. No compliance scope beyond the existing account data rules applies.

**Configuration required**:
None.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):
- Happy path: a valid chunk whose payload has an empty object is accepted and merged, verifies **AC-1**, **AC-3**.
- Failure case: a chunk whose chunkJson was tampered so chunkSha256 no longer matches returns 422, stores nothing, and writes an audit event, verifies **AC-2**, **AC-7**.
- Idempotency: a retried chunk with the same key replaces its row and does not duplicate, verifies **AC-4**.
- Small path: an under limit payload sends top level fields with no chunkJson and succeeds, verifies **AC-5**.
- Client parity: the web and mobile builders produce the same chunk shape, verifies **AC-6**.

## Build plan

Ordered for the Skateboard approach (thinnest usable whole first, then grow). The thinnest whole is the shared builder plus the backend verify plus the web client, proven by one backend test; mobile and the wider test coverage grow from there.

1. [x] Add one chunk request builder to `packages/shared/src/sync-chunk.ts` that produces `chunkJson` plus `chunkSha256` from a subset, satisfies **AC-6**.
2. [x] Backend `SyncController`: extend validation so `chunkJson` and `chunkSha256` are required with `chunkIndex`; before storing, reject with 422 when `hash('sha256', chunkJson)` differs from `chunkSha256`; store the verbatim `chunkJson` in `payload`; audit log the mismatch, satisfies **AC-2**, **AC-3**, **AC-7**, **AC-8**.
3. [x] Web `sync-api.ts`: build the chunked path through the shared builder and send `chunkJson` plus `chunkSha256`; leave the small path exactly as is, satisfies **AC-1**, **AC-5**, **AC-6**.
4. [x] Backend feature test: tampered chunk returns 422 and stores nothing, empty object chunk is accepted, retried chunk is idempotent, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-7**.
5. [x] Mobile `app/services/sync/sync-api.ts`: build the chunked path through the same shared builder, satisfies **AC-1**, **AC-6**.
6. [x] Update web and mobile unit tests for the new chunk shape and the shared builder, satisfies **AC-6**.

## Consequences

**Positive**:
- The server no longer trusts client bytes blindly; a mismatched or buggy chunk is rejected instead of merged.
- Empty objects, slashes, and unicode verify correctly, which the recompute approach could not do.
- One shared builder keeps web and mobile in step.

**Negative / tradeoffs**:
- Web, mobile, and the backend must ship together; an old client cannot use chunked upload against the new server.
- A chunk body is slightly larger, because the chunk is nested as an escaped string.

**Neutral**:
- No database change and no change to the small request path.
- Spec 0006 stays as is; this is a follow on hardening of its chunk step.

## Follow-up

- [ ] Reconcile spec 0006 chunk wire description with this shape during `/sync`, so the two specs do not disagree on the chunk format.
- [ ] Consider, out of scope here, whether the full payload hash group key should later become a client generated attempt id.

## Migration plan

**Strategy**: no migration needed (cutover, no schema change).
**Phases**:
1. Ship the backend verify, the shared builder, and the web client together.
2. Ship the mobile client on the same shape.
**Rollback**: revert the commit; chunk rows are transient (one hour time to live) so no persistent data is affected.
**Risks**: a client that is not updated cannot perform chunked upload; mitigated by shipping all three together.
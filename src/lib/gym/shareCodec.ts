import { parseGymSpec, type GymSpec } from './schema';

export const MAX_DECOMPRESSED_BYTES = 256 * 1024; // 256 KiB decompression cap
export const GYM_SHARE_PARAM = 'gym';

const COMPRESSED_PREFIX = 'g1z.';
const PLAIN_PREFIX = 'g1u.';

export type GymShareEncoding = 'deflate-raw' | 'plain';

export type DecodeGymSpecResult =
  | { ok: true; gym: GymSpec; encoding: GymShareEncoding; byteLength: number }
  | { ok: false; error: string };

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(b64url)) {
    throw new Error('Token contains invalid base64url characters.');
  }
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatChunks(chunks: readonly Uint8Array[], totalLength: number): Uint8Array {
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

async function compressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const payload = new Uint8Array(bytes.byteLength);
  payload.set(bytes);
  const writePromise = writer.write(payload).then(() => writer.close());

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;
  return concatChunks(chunks, total);
}

async function decompressDeflateRawWithCap(
  bytes: Uint8Array,
  maxBytes: number,
): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const payload = new Uint8Array(bytes.byteLength);
  payload.set(bytes);

  const writePromise = writer
    .write(payload)
    .then(() => writer.close())
    .catch(() => {
      // Surface stream errors via reader rather than unhandled rejection.
    });

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel('Decompressed payload exceeds safety limit.');
          throw new Error(`Decompressed payload exceeds ${maxBytes} byte safety limit.`);
        }
        chunks.push(value);
      }
    }
  } finally {
    await writePromise;
  }

  return concatChunks(chunks, total);
}

function parseDecodedBytes(bytes: Uint8Array, encoding: GymShareEncoding): DecodeGymSpecResult {
  if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
    return {
      ok: false,
      error: `Decoded payload exceeds ${MAX_DECOMPRESSED_BYTES} byte safety limit.`,
    };
  }
  try {
    const jsonText = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(jsonText);
    const result = parseGymSpec(parsed);
    if (!result.ok) {
      return { ok: false, error: result.errors.join('; ') };
    }
    return { ok: true, gym: result.gym, encoding, byteLength: bytes.byteLength };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid payload';
    return { ok: false, error: message };
  }
}

export function encodeGymSpecSync(gym: GymSpec): string {
  const validated = parseGymSpec(gym);
  if (!validated.ok) {
    throw new Error(`Cannot encode invalid GymSpec: ${validated.errors.join('; ')}`);
  }
  const bytes = new TextEncoder().encode(JSON.stringify(validated.gym));
  if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error(`GymSpec payload exceeds ${MAX_DECOMPRESSED_BYTES} byte safety limit.`);
  }
  return `${PLAIN_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function decodeGymSpecSync(token: string): DecodeGymSpecResult {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, error: 'Share token is empty.' };
  }
  if (trimmed.startsWith(COMPRESSED_PREFIX)) {
    return {
      ok: false,
      error: 'Compressed token (g1z.) requires async decodeGymSpecFromToken().',
    };
  }
  if (!trimmed.startsWith(PLAIN_PREFIX)) {
    return {
      ok: false,
      error: `Unsupported gym share token prefix; expected "${COMPRESSED_PREFIX}" or "${PLAIN_PREFIX}".`,
    };
  }
  try {
    const raw = base64UrlToBytes(trimmed.slice(PLAIN_PREFIX.length));
    return parseDecodedBytes(raw, 'plain');
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to decode token.' };
  }
}

export async function encodeGymSpecToToken(gym: GymSpec): Promise<string> {
  const validated = parseGymSpec(gym);
  if (!validated.ok) {
    throw new Error(`Cannot encode invalid GymSpec: ${validated.errors.join('; ')}`);
  }
  const utf8Bytes = new TextEncoder().encode(JSON.stringify(validated.gym));
  if (utf8Bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error(`GymSpec payload exceeds ${MAX_DECOMPRESSED_BYTES} byte safety limit.`);
  }
  if (typeof CompressionStream === 'undefined') {
    return `${PLAIN_PREFIX}${bytesToBase64Url(utf8Bytes)}`;
  }
  const compressed = await compressDeflateRaw(utf8Bytes);
  return `${COMPRESSED_PREFIX}${bytesToBase64Url(compressed)}`;
}

export async function decodeGymSpecFromToken(token: string): Promise<DecodeGymSpecResult> {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, error: 'Share token is empty.' };
  }

  if (trimmed.startsWith(PLAIN_PREFIX)) {
    return decodeGymSpecSync(trimmed);
  }

  if (!trimmed.startsWith(COMPRESSED_PREFIX)) {
    return {
      ok: false,
      error: `Unsupported gym share token prefix; expected "${COMPRESSED_PREFIX}" or "${PLAIN_PREFIX}".`,
    };
  }

  if (typeof DecompressionStream === 'undefined') {
    return {
      ok: false,
      error: 'DecompressionStream is unavailable in this runtime.',
    };
  }

  try {
    const compressedBytes = base64UrlToBytes(trimmed.slice(COMPRESSED_PREFIX.length));
    const decompressed = await decompressDeflateRawWithCap(compressedBytes, MAX_DECOMPRESSED_BYTES);
    return parseDecodedBytes(decompressed, 'deflate-raw');
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to decompress gym token.',
    };
  }
}

export function buildGymShareUrl(params: {
  baseUrl: string;
  token: string;
  paramName?: string;
}): string {
  const { baseUrl, token, paramName = GYM_SHARE_PARAM } = params;
  try {
    const url = new URL(baseUrl);
    url.searchParams.set(paramName, token);
    return url.toString();
  } catch {
    const [withoutHash, hash] = baseUrl.split('#', 2);
    const [pathname, query = ''] = withoutHash.split('?', 2);
    const search = new URLSearchParams(query);
    search.set(paramName, token);
    const rebuilt = `${pathname}?${search.toString()}`;
    return hash !== undefined ? `${rebuilt}#${hash}` : rebuilt;
  }
}

export function extractGymTokenFromSearchParams(
  searchParams:
    | URLSearchParams
    | string
    | Record<string, string | string[] | undefined>,
  paramName = GYM_SHARE_PARAM,
): string | null {
  let raw: string | null = null;

  if (typeof searchParams === 'string') {
    const query = searchParams.includes('?')
      ? searchParams.slice(searchParams.indexOf('?') + 1).split('#', 1)[0]
      : searchParams.replace(/^\?/, '');
    raw = new URLSearchParams(query).get(paramName);
  } else if (searchParams instanceof URLSearchParams) {
    raw = searchParams.get(paramName);
  } else {
    const value = searchParams[paramName];
    raw = Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
  }

  const trimmed = raw?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

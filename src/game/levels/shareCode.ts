import type { LevelDefinition } from '@/game/core/types';
import { parseAndValidateLevelJson, type ValidationResult } from './schema';

const PREFIX_DEFLATE = 'AI1_';
const PREFIX_RAW = 'AI0_';
const MAX_CODE_CHARS = 180_000;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const binary = atob(norm + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function compressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    if (buf.byteLength > 512_000) return null;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Encodes a custom LevelDefinition into a compact base64url share code
 * using deflate-raw when supported (AI1_) with clean raw fallback (AI0_).
 */
export async function encodeLevelShareCode(level: LevelDefinition): Promise<string> {
  const json = JSON.stringify(level);
  const rawBytes = new TextEncoder().encode(json);
  const compressed = await compressDeflateRaw(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return PREFIX_DEFLATE + bytesToBase64Url(compressed);
  }
  return PREFIX_RAW + bytesToBase64Url(rawBytes);
}

/**
 * Decodes a share code (or full #level=... URL) and strictly validates it via
 * parseAndValidateLevelJson (zero code execution).
 */
export async function decodeLevelShareCode(rawInput: string): Promise<ValidationResult> {
  const trimmed = rawInput.trim();
  const code = extractLevelCodeFromInput(trimmed);
  if (!code) {
    return { valid: false, errors: ['Empty or unrecognized AFTERIMAGE level code.'] };
  }
  if (code.length > MAX_CODE_CHARS) {
    return { valid: false, errors: ['Level share code exceeds maximum safe size.'] };
  }

  try {
    if (code.startsWith(PREFIX_DEFLATE)) {
      const payload = base64UrlToBytes(code.slice(PREFIX_DEFLATE.length));
      const inflated = await decompressDeflateRaw(payload);
      if (!inflated) {
        return {
          valid: false,
          errors: ['Failed to decompress level code (corrupted or unsupported browser stream).'],
        };
      }
      const jsonText = new TextDecoder().decode(inflated);
      return parseAndValidateLevelJson(jsonText);
    }

    if (code.startsWith(PREFIX_RAW)) {
      const payload = base64UrlToBytes(code.slice(PREFIX_RAW.length));
      if (payload.byteLength > 512_000) {
        return { valid: false, errors: ['Decoded level exceeds 512 KB limit.'] };
      }
      const jsonText = new TextDecoder().decode(payload);
      return parseAndValidateLevelJson(jsonText);
    }

    return { valid: false, errors: ['Level code must start with AI1_ or AI0_.'] };
  } catch {
    return { valid: false, errors: ['Malformed or corrupted level share code.'] };
  }
}

export function extractLevelCodeFromInput(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const hashIdx = s.indexOf('#level=');
  if (hashIdx >= 0) {
    return decodeURIComponent(s.slice(hashIdx + '#level='.length).split('&')[0]);
  }
  if (s.startsWith('level=')) {
    return decodeURIComponent(s.slice('level='.length).split('&')[0]);
  }
  if (s.startsWith(PREFIX_DEFLATE) || s.startsWith(PREFIX_RAW)) {
    return s;
  }
  return null;
}

export function buildShareableLevelUrl(code: string): string {
  if (typeof window === 'undefined') return `#level=${encodeURIComponent(code)}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#level=${encodeURIComponent(code)}`;
}

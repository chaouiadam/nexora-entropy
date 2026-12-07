import { hex } from './entropy.js';

const encoder = new TextEncoder();
const INFO = encoder.encode('Nexora Entropy / HKDF-SHA-256 / AES-256-GCM / v1');
export const MAX_MESSAGE_BYTES = 65536;

export function assertCrypto() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error('Web Crypto requires HTTPS or localhost in a supported browser.');
  }
}

export async function sha256(data) {
  assertCrypto();
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data));
}

export function concat(...arrays) {
  const result = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let offset = 0;
  for (const array of arrays) { result.set(array, offset); offset += array.length; }
  return result;
}

export async function deriveMaterial(seed, videoPool, salt) {
  assertCrypto();
  if (seed.length !== 32 || videoPool.length !== 32 || salt.length !== 32) {
    throw new Error('Seed, video digest and salt must each contain 32 bytes.');
  }
  const ikm = concat(seed, videoPool);
  try {
    const base = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt, info: INFO }, base, 256));
  } finally { ikm.fill(0); }
}

function toBase64(bytes) {
  let text = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    text += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(text);
}

function fromBase64(value) {
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Malformed Base64 in encrypted package.');
  }
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

// One session owns one key and one IV counter. No import/persistence of keys.
export class CryptoSession {
  #key = null;
  #raw = null;
  #prefix = null;
  #counter = 0n;
  #id = null;
  #generation = 0;

  get ready() { return this.#key !== null; }
  get id() { return this.#id; }
  reveal() { return this.#raw ? hex(this.#raw) : null; }

  clear() {
    this.#generation++;
    this.#raw?.fill(0); this.#prefix?.fill(0);
    this.#key = null; this.#raw = null; this.#prefix = null;
    this.#counter = 0n; this.#id = null;
  }

  async generate(videoPool) {
    assertCrypto();
    this.clear();
    const generation = this.#generation;
    const seed = crypto.getRandomValues(new Uint8Array(32));
    const salt = crypto.getRandomValues(new Uint8Array(32));
    let raw;
    try {
      raw = await deriveMaterial(seed, videoPool, salt);
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
      const id = hex((await sha256(raw)).slice(0, 16));
      if (generation !== this.#generation) throw new Error('Key generation cancelled.');
      this.#key = key; this.#raw = raw; this.#id = id;
      this.#prefix = crypto.getRandomValues(new Uint8Array(4));
      return id;
    } catch (error) { raw?.fill(0); throw error; }
    finally { seed.fill(0); salt.fill(0); }
  }

  async encrypt(message) {
    if (!this.#key) throw new Error('Derive a session key first.');
    const bytes = encoder.encode(message);
    if (bytes.length > MAX_MESSAGE_BYTES) throw new Error('Message exceeds 65,536 UTF-8 bytes.');
    if (this.#counter >= 10000n) throw new Error('Session limit reached. Reset and derive a new key.');
    const key = this.#key, id = this.#id, generation = this.#generation;
    const iv = new Uint8Array(12);
    iv.set(this.#prefix);
    new DataView(iv.buffer).setBigUint64(4, this.#counter++, false);
    try {
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
        additionalData: encoder.encode('nexora:v1:' + id), tagLength: 128 }, key, bytes);
      if (generation !== this.#generation) throw new Error('Encryption cancelled by reset.');
      return JSON.stringify({ v: 1, alg: 'AES-256-GCM', keyId: id,
        iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) }, null, 2);
    } finally { bytes.fill(0); }
  }

  async decrypt(serialized) {
    if (!this.#key) throw new Error('Derive a session key first.');
    if (typeof serialized !== 'string' || serialized.length > 100000) throw new Error('Encrypted package is too large.');
    let data;
    try { data = JSON.parse(serialized); } catch { throw new Error('Enter a valid JSON encrypted package.'); }
    if (!data || data.v !== 1 || data.alg !== 'AES-256-GCM' || data.keyId !== this.#id) {
      throw new Error('Package version, algorithm or session key does not match.');
    }
    const iv = fromBase64(data.iv), ciphertext = fromBase64(data.ciphertext);
    if (iv.length !== 12 || ciphertext.length < 16 || ciphertext.length > MAX_MESSAGE_BYTES + 16) {
      throw new Error('Invalid IV or ciphertext length.');
    }
    const generation = this.#generation;
    let plaintext;
    try {
      plaintext = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv,
        additionalData: encoder.encode('nexora:v1:' + this.#id), tagLength: 128 }, this.#key, ciphertext));
    } catch { throw new Error('Authentication failed. The package was changed or uses another key.'); }
    try {
      if (generation !== this.#generation) throw new Error('Decryption cancelled by reset.');
      return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    } finally { plaintext.fill(0); }
  }
}

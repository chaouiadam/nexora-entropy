import test from 'node:test';
import assert from 'node:assert/strict';
import { hkdfSync } from 'node:crypto';
import { histogram, shannon, measureFrame, rgbBytes, hex } from '../js/entropy.js';
import { sha256, CryptoSession, deriveMaterial, MAX_MESSAGE_BYTES } from '../js/crypto.js';

test('Shannon: empty, constant, balanced binary and uniform 256-symbol sources', () => {
  assert.equal(shannon(histogram(new Uint8Array())), 0);
  assert.equal(shannon(histogram(new Uint8Array(6912).fill(42))), 0);
  assert.equal(shannon(histogram(Uint8Array.of(0, 1, 0, 1))), 1);
  assert.equal(shannon(histogram(Uint8Array.from({length:256}, (_,i) => i))), 8);
});
test('RGB strips alpha and preserves channel order; XOR statistics use actual differences', () => {
  assert.deepEqual([...rgbBytes(Uint8Array.of(10,20,30,255,40,50,60,128))], [10,20,30,40,50,60]);
  assert.throws(() => rgbBytes(Uint8Array.of(1)), /RGBA/);
  const bytes = Uint8Array.of(0,1,2,3);
  assert.equal(measureFrame(bytes, null).changed, null);
  assert.equal(measureFrame(bytes, bytes).changed, 0);
  assert.equal(measureFrame(bytes, bytes).deltaEntropy, 0);
  assert.equal(measureFrame(bytes, Uint8Array.of(0,0,0,0)).changed, 75);
  assert.equal(measureFrame(bytes, Uint8Array.of(0,0,0,0)).deltaEntropy, 2);
});
test('SHA-256 matches the published abc known-answer vector', async () => {
  assert.equal(hex(await sha256(new TextEncoder().encode('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('HKDF Web Crypto agrees with independent Node HKDF implementation', async () => {
  const seed = new Uint8Array(32).fill(7), video = new Uint8Array(32).fill(42), salt = new Uint8Array(32).fill(19);
  const expected = hkdfSync('sha256', Buffer.concat([seed, video]), salt, 'Nexora Entropy / HKDF-SHA-256 / AES-256-GCM / v1', 32);
  assert.equal(hex(await deriveMaterial(seed, video, salt)), Buffer.from(expected).toString('hex'));
  assert.notEqual(hex(await deriveMaterial(seed, video, salt)), hex(await deriveMaterial(seed, new Uint8Array(32), salt)));
  await assert.rejects(deriveMaterial(new Uint8Array(1), video, salt), /32 bytes/);
});
test('AES-GCM round trips Unicode, empty text, multiline text, and a 64 KiB boundary', async () => {
  const session = new CryptoSession(); await session.generate(new Uint8Array(32));
  for (const text of ['', 'Nexora\nEntropy\n<not HTML>', '🔐 café 日本語', 'a'.repeat(MAX_MESSAGE_BYTES)]) {
    assert.equal(await session.decrypt(await session.encrypt(text)), text);
  }
  await assert.rejects(session.encrypt('a'.repeat(MAX_MESSAGE_BYTES + 1)), /exceeds/);
});
test('Fresh keys despite identical video; IVs unique even for concurrent encryption', async () => {
  const a = new CryptoSession(), b = new CryptoSession();
  await a.generate(new Uint8Array(32)); await b.generate(new Uint8Array(32));
  assert.notEqual(a.reveal(), b.reveal());
  const packages = await Promise.all(Array.from({length:100}, () => a.encrypt('same message')));
  assert.equal(new Set(packages.map(p => JSON.parse(p).iv)).size, 100);
  assert.equal(new Set(packages.map(p => JSON.parse(p).ciphertext)).size, 100);
});
test('Tampered ciphertext, IV, metadata, wrong keys and malformed input are rejected', async () => {
  const a = new CryptoSession(), b = new CryptoSession();
  await a.generate(new Uint8Array(32)); await b.generate(new Uint8Array(32));
  const serialized = await a.encrypt('authenticated');
  await assert.rejects(b.decrypt(serialized), /does not match/);
  for (const field of ['iv','ciphertext']) {
    const data = JSON.parse(serialized);
    const decoded = Buffer.from(data[field], 'base64'); decoded[0] ^= 1;
    data[field] = decoded.toString('base64');
    await assert.rejects(a.decrypt(JSON.stringify(data)), /Authentication failed/);
  }
  for (const change of [{v:2}, {alg:'AES-CBC'}, {keyId:'bad'}, {iv:'$$'}, {iv:'AA=='}, {ciphertext:''}]) {
    await assert.rejects(a.decrypt(JSON.stringify({...JSON.parse(serialized), ...change})));
  }
  for (const malformed of ['null', '[]', 'invalid', 'x'.repeat(100001)]) await assert.rejects(a.decrypt(malformed));
});
test('Reset clears keys and cancels asynchronous key creation', async () => {
  const s = new CryptoSession();
  const pending = s.generate(new Uint8Array(32)); s.clear();
  await assert.rejects(pending, /cancelled/);
  assert.equal(s.ready, false); assert.equal(s.reveal(), null);
  await s.generate(new Uint8Array(32)); const packet = await s.encrypt('old'); s.clear();
  await assert.rejects(s.decrypt(packet), /Derive/);
  await s.generate(new Uint8Array(32)); await assert.rejects(s.decrypt(packet), /does not match/);
});

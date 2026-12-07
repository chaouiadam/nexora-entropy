// These describe byte frequencies. They do not estimate cryptographic security.
export function rgbBytes(rgba) {
  if (rgba.length % 4) throw new Error('Expected RGBA pixels.');
  const rgb = new Uint8Array(rgba.length / 4 * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2];
  }
  return rgb;
}

export function histogram(bytes) {
  const counts = new Uint32Array(256);
  for (const byte of bytes) counts[byte]++;
  return counts;
}

export function shannon(counts) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (!total) return 0;
  let entropy = 0;
  for (const count of counts) {
    if (count) { const p = count / total; entropy -= p * Math.log2(p); }
  }
  return entropy;
}

export function measureFrame(bytes, previous) {
  const counts = histogram(bytes);
  let delta = null;
  let changed = null;
  if (previous && previous.length === bytes.length) {
    delta = new Uint8Array(bytes.length);
    let differences = 0;
    for (let i = 0; i < bytes.length; i++) {
      delta[i] = bytes[i] ^ previous[i];
      if (delta[i]) differences++;
    }
    changed = differences / bytes.length * 100;
  }
  return { counts, entropy: shannon(counts), changed,
    deltaEntropy: delta ? shannon(histogram(delta)) : null };
}

export function hex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

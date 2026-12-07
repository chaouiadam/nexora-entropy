import { rgbBytes, measureFrame, hex } from './entropy.js';
import { CryptoSession, assertCrypto, sha256, concat } from './crypto.js';
import { drawEntropy, drawDistribution } from './charts.js';

const $ = id => document.getElementById(id);
const video = $('video');
const samplingCanvas = document.createElement('canvas');
samplingCanvas.width = 64; samplingCanvas.height = 36;
const context = samplingCanvas.getContext('2d', { willReadFrequently: true });
const session = new CryptoSession();
let previous = null, pool = new Uint8Array(32), counts = null;
let history = [], frames = 0, totalBytes = 0, epoch = 0;
let running = false, loaded = false, cryptoBusy = false, processing = false;
let sampleAt = -Infinity, lastMediaTime = -1, frameCallback = null, objectURL = null;
let sourceName = 'lava.mp4', sourceSerial = 0, keyVisible = false, usableCrypto = true, cryptoOp = 0;

function log(message, level = 'INFO') {
  const li = document.createElement('li');
  const time = document.createElement('time');
  time.dateTime = new Date().toISOString(); time.textContent = new Date().toLocaleTimeString();
  const tag = document.createElement('span'); tag.className = 'log-level'; tag.textContent = level;
  const text = document.createElement('span'); text.textContent = message;
  li.append(time, tag, text); $('logs').prepend(li);
  while ($('logs').children.length > 60) $('logs').lastChild.remove();
}

function error(message) {
  $('error').textContent = message; $('error').hidden = false;
  log(message, 'WARN');
}

function clearError() { $('error').hidden = true; $('error').textContent = ''; }
function status(text) { $('status').textContent = text; $('status').classList.toggle('live', running); }

function controls() {
  $('pause').disabled = !running;
  $('resume').disabled = !loaded || running;
  $('derive').disabled = !frames || !usableCrypto || cryptoBusy || session.ready;
  $('encrypt').disabled = !session.ready || cryptoBusy;
  $('decrypt').disabled = !session.ready || cryptoBusy;
  $('reveal').disabled = !session.ready || cryptoBusy;
}

function charts() {
  drawEntropy($('entropy-chart'), history);
  drawDistribution($('distribution-chart'), counts);
}

function cancelFrame() {
  if (frameCallback !== null) {
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameCallback);
    else cancelAnimationFrame(frameCallback);
    frameCallback = null;
  }
}

function pause(announce = true) {
  running = false; epoch++; processing = false;
  video.pause(); cancelFrame();
  status(loaded ? 'Paused' : 'Waiting for video'); controls();
  if (announce && loaded) log('Video playback and pixel sampling paused.');
}

function reset(announce = true) {
  pause(false); session.clear(); cryptoOp++;
  previous?.fill(0); pool.fill(0);
  previous = null; pool = new Uint8Array(32); counts = null;
  history = []; frames = 0; totalBytes = 0; sampleAt = -Infinity; lastMediaTime = -1;
  cryptoBusy = false; keyVisible = false;
  if (loaded) video.currentTime = 0;
  for (const id of ['message', 'encrypted', 'decrypted']) $(id).value = '';
  $('message-count').textContent = '0 bytes';
  $('entropy').textContent = '—'; $('change').textContent = '—'; $('delta').textContent = '—';
  $('bytes').textContent = '0'; $('frames').textContent = '0'; $('mode').textContent = '—';
  $('hex').textContent = 'Waiting for decoded video pixels…'; $('decimal').textContent = 'No data yet.';
  $('hash').textContent = 'No frame hashed yet.';
  $('key').textContent = 'No key derived'; $('reveal').textContent = 'Show key';
  $('reveal').setAttribute('aria-pressed', 'false');
  $('key-state').textContent = 'Waiting for a frame';
  $('crypto-status').textContent = 'Derive a key to begin';
  $('logs').replaceChildren(); clearError(); controls(); charts();
  if (announce) log('Session reset. Key, messages and measured data cleared. Resume to sample again.');
}

async function resume() {
  if (!loaded || running) return;
  clearError();
  const version = epoch;
  try {
    await video.play();
    if (version !== epoch) return;
    running = true; status('Sampling video'); controls(); schedule();
    log('Playback active. Sampling decoded frames at up to 8 Hz.');
  } catch {
    running = false; status('Ready · press Resume'); controls();
    log('Playback needs a user gesture. Select Resume to start.');
  }
}

function schedule() {
  if (!running || frameCallback !== null) return;
  if (video.requestVideoFrameCallback) frameCallback = video.requestVideoFrameCallback(onFrame);
  else frameCallback = requestAnimationFrame(time => onFrame(time, { mediaTime: video.currentTime }));
}

async function onFrame(now, metadata) {
  frameCallback = null;
  if (!running) return;
  if (processing || video.readyState < 2 || video.paused || now - sampleAt < 125 || metadata.mediaTime === lastMediaTime) {
    schedule(); return;
  }
  sampleAt = now; lastMediaTime = metadata.mediaTime;
  const version = epoch;
  processing = true;
  try {
    context.drawImage(video, 0, 0, 64, 36);
    const bytes = rgbBytes(context.getImageData(0, 0, 64, 36).data);
    const measured = measureFrame(bytes, previous);
    let digest = null, nextPool = null;
    if (usableCrypto) {
      digest = await sha256(bytes);
      nextPool = await sha256(concat(pool, digest));
    }
    if (version !== epoch || !running) { bytes.fill(0); return; }
    previous?.fill(0); previous = bytes;
    if (nextPool) { pool.fill(0); pool = nextPool; }
    counts = measured.counts; frames++; totalBytes += bytes.length;
    history.push(measured.entropy); if (history.length > 120) history.shift();
    $('entropy').textContent = measured.entropy.toFixed(3);
    $('bytes').textContent = totalBytes.toLocaleString(); $('frames').textContent = frames.toLocaleString();
    $('change').textContent = measured.changed === null ? '—' : measured.changed.toFixed(2);
    $('delta').textContent = measured.deltaEntropy === null ? '—' : measured.deltaEntropy.toFixed(3) + ' bits/byte';
    const top = Math.max(...counts), mode = counts.indexOf(top);
    $('mode').textContent = '0x' + mode.toString(16).padStart(2, '0') + ' · ' + (top / bytes.length * 100).toFixed(1) + '%';
    const preview = Array.from(bytes.slice(0, 48), b => b.toString(16).padStart(2, '0'));
    $('hex').textContent = [0, 16, 32].map(i => preview.slice(i, i + 16).join(' ')).join('\n');
    $('decimal').textContent = Array.from(bytes.slice(0, 48)).join(', ');
    $('hash').textContent = digest ? hex(digest) : 'Unavailable: secure context required.';
    if (frames === 1) {
      log('First frame measured: 6,912 RGB bytes. Alpha channel excluded.');
      if (!session.ready) $('key-state').textContent = usableCrypto ? 'Ready to derive' : 'Secure context required';
    }
    if (frames % 80 === 0) log(`${frames} frames measured; ${totalBytes.toLocaleString()} RGB bytes sampled.`);
    charts(); controls();
  } catch (cause) {
    if (version === epoch) { pause(false); error('Frame processing stopped: ' + cause.message); }
  } finally {
    if (version === epoch) processing = false;
    schedule();
  }
}

function chooseSource(src, label) {
  sourceSerial++; reset(false); loaded = false; sourceName = label;
  $('video-empty').hidden = false; $('video-caption').hidden = true;
  $('source-info').textContent = 'Loading local video…';
  status('Loading video'); controls();
  video.src = src; video.load();
}

video.addEventListener('loadeddata', () => {
  loaded = true; $('video-empty').hidden = true; $('video-caption').hidden = false;
  $('source-info').textContent = `${sourceName} · ${video.videoWidth} × ${video.videoHeight} · sampled at 64 × 36 RGB`;
  log('Local video decoded. No file data is uploaded.'); controls(); resume();
});
video.addEventListener('error', () => {
  pause(false); loaded = false;
  $('video-empty').hidden = false; $('video-caption').hidden = true;
  status('Waiting for video'); controls();
  const message = sourceName === 'lava.mp4' && !objectURL
    ? 'No playable lava.mp4 found. Select a local MP4 to begin.'
    : 'This file could not be decoded. Select a playable MP4, such as H.264 video.';
  $('source-info').textContent = message; log(message, 'WARN');
});
video.addEventListener('waiting', () => { if (running) status('Buffering · sampling waits'); });
video.addEventListener('playing', () => { if (running) status('Sampling video'); });

$('video-file').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  if (!/\.mp4$/i.test(file.name) && file.type !== 'video/mp4') {
    error('Select an MP4 file. No source was changed.'); event.target.value = ''; return;
  }
  const oldURL = objectURL;
  objectURL = URL.createObjectURL(file); chooseSource(objectURL, file.name);
  if (oldURL) URL.revokeObjectURL(oldURL);
});
$('pause').addEventListener('click', () => pause());
$('resume').addEventListener('click', resume);
$('reset').addEventListener('click', () => reset());

$('derive').addEventListener('click', async () => {
  if (!frames || session.ready || cryptoBusy) return;
  clearError(); cryptoBusy = true; controls();
  const operation = ++cryptoOp;
  const version = epoch, source = sourceSerial;
  const snapshot = pool.slice();
  try {
    await session.generate(snapshot);
    // Pause does not invalidate a valid key; reset and source changes clear it internally.
    if (!session.ready || source !== sourceSerial) return;
    $('key-state').textContent = '256-bit session key ready';
    $('key').textContent = '•••• •••• •••• •••• •••• •••• •••• ••••';
    $('crypto-status').textContent = 'Ready';
    log('Session key derived using a fresh CSPRNG seed and salt plus the video digest pool.');
  } catch (cause) { if (version === epoch) error(cause.message); }
  finally { snapshot.fill(0); if (operation === cryptoOp) { cryptoBusy = false; controls(); } }
});

$('reveal').addEventListener('click', () => {
  if (!session.ready) return;
  keyVisible = !keyVisible;
  $('key').textContent = keyVisible ? session.reveal() : '•••• •••• •••• •••• •••• •••• •••• ••••';
  $('reveal').textContent = keyVisible ? 'Hide key' : 'Show key';
  $('reveal').setAttribute('aria-pressed', String(keyVisible));
});
$('message').addEventListener('input', () => {
  $('message-count').textContent = new TextEncoder().encode($('message').value).length.toLocaleString() + ' bytes';
});

async function crypt(operation) {
  if (cryptoBusy || !session.ready) return;
  cryptoBusy = true; clearError(); controls();
  const operationId = ++cryptoOp;
  $('decrypted').value = '';
  $('crypto-status').textContent = 'Working…';
  const keyId = session.id;
  try {
    const result = operation === 'encrypt' ? await session.encrypt($('message').value) : await session.decrypt($('encrypted').value);
    if (keyId !== session.id) return;
    $(operation === 'encrypt' ? 'encrypted' : 'decrypted').value = result;
    $('crypto-status').textContent = operation === 'encrypt' ? 'Encrypted with a unique IV' : 'Authentication verified';
    log(operation === 'encrypt' ? 'Message encrypted. Fresh per-key IV allocated; authentication tag included.' : 'Ciphertext authenticated and decrypted.');
  } catch (cause) {
    if (keyId === session.id) { $('crypto-status').textContent = 'Operation failed'; error(cause.message); }
  } finally { if (operationId === cryptoOp) { cryptoBusy = false; controls(); } }
}
$('encrypt').addEventListener('click', () => crypt('encrypt'));
$('decrypt').addEventListener('click', () => crypt('decrypt'));
new ResizeObserver(charts).observe($('entropy-chart').parentElement);
window.addEventListener('pagehide', () => {
  reset(false);
  if (objectURL) { URL.revokeObjectURL(objectURL); objectURL = null; }
});
try { assertCrypto(); } catch (cause) { usableCrypto = false; error(cause.message); }
charts(); controls();
chooseSource('lava.mp4', 'lava.mp4');
if (!usableCrypto) error('Web Crypto unavailable. Use HTTPS or localhost; encryption is disabled.');

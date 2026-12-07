import { rgbBytes, measureFrame, hex } from '../js/entropy.js';
import { sha256 } from '../js/crypto.js';
const frame = document.getElementById('app');
const results = document.getElementById('results');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, label, timeout = 12000) {
  const start = performance.now();
  while (!predicate()) { if (performance.now() - start > timeout) throw new Error('Timeout: ' + label); await wait(50); }
}
function assert(value, text) { if (!value) throw new Error(text); }
document.getElementById('run').addEventListener('click', async () => {
  document.getElementById('run').disabled = true; results.replaceChildren();
  let passed = 0, failed = 0;
  async function check(name, action) {
    const li = document.createElement('li'); li.className = 'test-result';
    try { await action(); li.textContent = 'PASS — ' + name; li.classList.add('test-pass'); passed++; }
    catch(error) { li.textContent = 'FAIL — ' + name + ': ' + error.message; li.classList.add('test-fail'); failed++; }
    results.append(li);
  }
  frame.src = '../index.html?test=' + Date.now();
  await new Promise(resolve => frame.addEventListener('load', resolve, {once:true}));
  const doc = frame.contentDocument, win = frame.contentWindow, $ = id => doc.getElementById(id);
  const click = id => $(id).click();
  await check('Missing source: no fabricated measurements, encryption disabled', async () => {
    await until(() => $('source-info').textContent.includes('Select a local MP4'), 'missing video');
    assert($('frames').textContent === '0' && $('entropy').textContent === '—', 'Metrics fabricated');
    assert($('derive').disabled && $('encrypt').disabled, 'Crypto unlocked without frames');
  });
  await check('Local MP4 upload yields real RGB frames, hashes, statistics and graph data', async () => {
    const response = await fetch('../test-results/test-pattern.mp4');
    assert(response.ok, 'Generate the test MP4 first');
    const transfer = new win.DataTransfer();
    transfer.items.add(new win.File([await response.blob()], 'explicit-test-fixture.mp4', {type:'video/mp4'}));
    $('video-file').files = transfer.files;
    $('video-file').dispatchEvent(new win.Event('change', {bubbles:true}));
    await until(() => Number($('frames').textContent) >= 4, 'decoded frames');
    assert(Number($('entropy').textContent) > 0, 'Missing entropy');
    assert(/^[0-9a-f]{64}$/.test($('hash').textContent), 'Missing SHA-256');
    assert(Number($('bytes').textContent.replaceAll(',','')) === Number($('frames').textContent) * 6912, 'Incorrect byte count');
    assert($('change').textContent !== '—', 'No consecutive comparison');
  });
  await check('Pause freezes playback and measured counters; resume restarts; loop continues', async () => {
    click('pause'); const n = $('frames').textContent, time = $('video').currentTime;
    await wait(400); assert($('frames').textContent === n && $('video').currentTime === time, 'Pause did not freeze');
    click('resume'); await until(() => Number($('frames').textContent) > Number(n), 'resume');
    await wait(3400); assert(Number($('frames').textContent) > Number(n) + 10, 'Loop stopped');
  });
  await check('Key derivation, show/hide, Unicode round trip and unique IVs', async () => {
    click('derive'); await until(() => !$('encrypt').disabled, 'key');
    click('reveal'); assert(/^[0-9a-f]{64}$/.test($('key').textContent), 'Invalid key display');
    click('reveal'); assert($('reveal').getAttribute('aria-pressed') === 'false', 'Key not hidden');
    const message = 'Nexora 🔐\nUnicode café <script>not executable</script>';
    $('message').value = message; click('encrypt'); await until(() => $('encrypted').value !== '', 'encryption');
    const first = $('encrypted').value; click('decrypt');
    await until(() => $('decrypted').value === message, 'decryption');
    click('encrypt'); await until(() => $('encrypted').value !== first, 'second encryption');
    assert(JSON.parse(first).iv !== JSON.parse($('encrypted').value).iv, 'IV reused');
  });
  await check('Modified ciphertext is rejected and prior plaintext cleared', async () => {
    const packet = JSON.parse($('encrypted').value);
    packet.ciphertext = (packet.ciphertext[0] === 'A' ? 'B' : 'A') + packet.ciphertext.slice(1);
    $('encrypted').value = JSON.stringify(packet); click('decrypt');
    await until(() => $('crypto-status').textContent === 'Operation failed', 'tamper rejection');
    assert($('decrypted').value === '' && $('error').textContent.includes('Authentication failed'), 'Unsafe decryption failure');
  });
  await check('Reset destroys key, clears fields and counters, and stays paused', async () => {
    click('reset'); await wait(400);
    assert($('frames').textContent === '0' && $('bytes').textContent === '0', 'Counters not reset');
    assert($('message').value === '' && $('encrypted').value === '' && $('decrypted').value === '', 'Fields retained');
    assert($('key').textContent === 'No key derived' && $('encrypt').disabled, 'Key retained');
    assert($('video').paused && $('status').textContent === 'Paused', 'Reset not paused');
    click('resume'); await until(() => Number($('frames').textContent) > 0, 'resume after reset');
    assert($('encrypt').disabled && !$('derive').disabled, 'Reset restored old key');
  });
  await check('Independent Canvas read yields RGB sample and SHA-256 of the expected sizes', async () => {
    // Use a single paused frame after reset to avoid comparing different video frames.
    click('pause'); click('reset');
    const video = $('video'); await until(() => !video.seeking && video.readyState >= 2, 'seek to zero');
    const canvas = doc.createElement('canvas'); canvas.width = 64; canvas.height = 36;
    const ctx = canvas.getContext('2d'); ctx.drawImage(video,0,0,64,36);
    const bytes = rgbBytes(ctx.getImageData(0,0,64,36).data);
    assert(bytes.length === 6912 && measureFrame(bytes,null).entropy > 0, 'Invalid extracted bytes');
    assert((await sha256(bytes)).length === 32 && hex(bytes.slice(0,48)).length === 96, 'Hash/preview size invalid');
  });
  await check('Responsive layout fits a 390px-wide viewport without horizontal scrolling', async () => {
    frame.width = '390'; frame.style.width = '390px'; await wait(200);
    assert(doc.documentElement.scrollWidth <= 392, 'Horizontal overflow: ' + doc.documentElement.scrollWidth);
  });
  document.getElementById('summary').textContent = `${passed} passed · ${failed} failed`;
  document.getElementById('run').disabled = false;
});

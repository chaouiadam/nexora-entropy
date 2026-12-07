# Testing

## Automated core tests

Run `node --test tests/core.test.mjs` from the project directory (Node 22+). No package installation is needed.

The eight test groups cover known Shannon values (0, 1 and 8 bits/byte), RGB/alpha separation, XOR change metrics, SHA-256's `abc` known-answer vector, HKDF agreement with Node's independent HKDF API, Unicode/empty/64 KiB AES-GCM round trips, rejection above the size limit, fresh keys with identical video, 100 concurrently allocated unique IVs, tampered ciphertext/IV, wrong keys, malformed JSON/Base64/metadata, and reset during key generation.

## Browser integration runner

1. Install FFmpeg separately if unavailable.
2. Run `node tests/make-fixture.mjs /absolute/path/to/ffmpeg` (or omit the path if FFmpeg is on PATH).
3. Run `node server.mjs` and open `http://127.0.0.1:4173/tests/browser.html`.
4. Select **Run tests**. The runner uses the real dashboard in a same-origin iframe.

The runner explicitly selects an internally generated test MP4. It verifies the missing-video state, decoded frame measurements, byte counters, hashing, pause/resume/loop behavior, show/hide, Unicode encryption/decryption, IV uniqueness, tamper rejection, reset and 390px layout width. Test-only code can fetch its local fixture; the application's stricter CSP disallows fetch/network connections.

## Manual acceptance checks

- Select a real licensed lava lamp MP4. Confirm the displayed source dimensions, looping playback, live byte preview and changing counters.
- Pause: counters, histogram and video freeze. Resume: measurements continue. Reset: counters zero, key and all message fields cleared, video paused at the beginning.
- Derive a key. Show/hide it, encrypt two identical messages and compare their IV/ciphertext fields. Both should differ. Decrypt an unmodified package and verify the original text.
- Change one ciphertext character: authentication should fail and recovered text remain empty. Paste invalid JSON and a different session's package: both should be rejected.
- Replace the video while running or reset immediately after clicking Derive: no old key/results should reappear.
- Select an unsupported or broken MP4: sampling stops and no invented measurements appear. Select a valid MP4 to recover.
- Verify keyboard focus and visible labels, narrow layout, the About page, and empty-state charts.
- Use browser network/storage tools to confirm no message/key uploads or application storage writes. Normal static asset requests and a missing `lava.mp4` 404 are expected.

## Verified during development

On 2026-12-07: eight Node test groups passed using Node 24, and eight browser integration groups passed in the Chromium-based in-app browser. Layout was checked at desktop width and 390px. Browser testing used the synthetic MP4 fixture; an actual lava lamp recording was not supplied. This is functional testing, not a security audit or cross-browser certification.

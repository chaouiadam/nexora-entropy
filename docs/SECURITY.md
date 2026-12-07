# Security considerations

## Scope

An educational demonstrator, not an audited cryptographic product. It demonstrates standard primitives via the browser Web Crypto API. It does not validate a physical entropy source, seed an OS RNG, replace a password manager or reproduce Cloudflare's production design.

## Security assumptions

The browser, operating system CSPRNG, HTTPS origin and local device must be trustworthy. Video is assumed fully known to an attacker. Key unpredictability depends on the fresh system seed; adding video does not reduce that seed to a weak pixel-only construction. A CSPRNG or browser compromise defeats the model.

High empirical Shannon entropy is not a security proof. A fixed byte sequence 0 through 255 has maximal empirical byte entropy while remaining entirely predictable. Pixel correlations, repeated frames, compression and known recordings invalidate any naive conversion of measured bytes into claimed cryptographic entropy.

## Protections

- Web Crypto implements SHA-256, HKDF and AES-GCM; no hand-written cipher.
- Fresh CSPRNG seed and salt per derived key, even with identical video input.
- Counter-based IV allocation guarantees uniqueness within the active key/session; retries consume counters too. Reload/reset discards the key and creates fresh material on the next derivation.
- Authenticated decryption produces no output until tag verification succeeds. Failed attempts clear old recovered plaintext from the display.
- Non-extractable CryptoKey, bounded message/package lengths and strict envelope validation.
- No analytics, fetch requests, form submissions, WebSockets, localStorage, sessionStorage, IndexedDB or service worker in the application.
- No remote scripts, fonts or charts. CSP disables connections and unsafe inline script execution. User text is assigned to textContent/value, never interpreted as HTML.
- Local video file selection uses an object URL. It is not an upload. Same-origin `lava.mp4` loads normally from the host when provided.

## Limits

- The requested Show key feature requires retaining raw key bytes in JS memory. Anyone with access to the page, screen or device may obtain them. Hide key is presentation only, not a security boundary.
- Clearing arrays is best effort. Immutable strings, browser history/back-forward caches, memory snapshots, crash reporting and malicious extensions are outside the application's secure-erasure guarantees. No permanent-storage API is used by the app.
- Public hosting receives ordinary asset requests and may log visitors' IP addresses. Application messages and selected local video are not included in those requests.
- XSS, compromised hosting, a compromised browser or malicious extensions can steal secrets. CSP does not fix a compromised origin. Meta CSP cannot set every HTTP-header policy, including frame-ancestors.
- There is no key recovery/import or durable storage. Reset, source changes or page departure lose access to old ciphertext. This is intentional for the memory-only scope.
- Browser throttling and codec differences affect measurements. Unsupported MP4 codecs fail explicitly. A prerecorded recording is never mislabeled as live fresh physical entropy.
- No claim of NIST entropy-source validation, statistical randomness certification, FIPS validation or a formal audit.

Do not enter production credentials or sensitive personal information. To report a defect, open a repository issue with a minimal reproduction using non-sensitive test data.

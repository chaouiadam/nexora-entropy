# Architecture

Nexora is a static HTML/CSS/JavaScript application. No backend participates in measurements or cryptographic operations. The included server only serves static development files; it is not needed on GitHub Pages.

```mermaid
flowchart TD
    A[Local MP4 or same-origin lava.mp4] --> B[Video decoder and looping playback]
    B --> C[Canvas 64 x 36 at up to 8 samples per second]
    C --> D[6912 RGB bytes; discard alpha]
    D --> E[Histogram and Shannon entropy]
    D --> F[Compare previous sample: XOR and change percentage]
    D --> G[SHA-256 frame digest]
    G --> H[SHA-256 previous pool plus digest]
    I[Browser getRandomValues] --> J[Fresh 32-byte seed]
    I --> K[Fresh 32-byte salt]
    J --> L[HKDF-SHA-256]
    H --> L
    K --> L
    M[Versioned context string] --> L
    L --> N[256-bit AES session key]
    O[UTF-8 message] --> P[AES-GCM encrypt]
    N --> P
    I --> Q[Random 4-byte IV prefix]
    Q --> R[Prefix plus 8-byte monotonic counter]
    R --> P
    P --> S[JSON: version, algorithm, key ID, IV, ciphertext and tag]
    S --> T[AES-GCM authenticate and decrypt]
    N --> T
    T --> U[Recovered plaintext or authentication failure]
```

## Measurements

All display metrics originate from decoded pixels. No cosmetic random numbers are generated. Sampling is throttled to at most 8 Hz and is scheduled with `requestVideoFrameCallback` where available; the fallback uses animation callbacks and a media-time duplicate check. Background tabs may receive fewer samples. Canvas downsampling is performed by the browser; decoding/color management can cause small cross-browser differences.

Each sample contains `64 * 36 * 3 = 6912` bytes. The frequency histogram has 256 bins. Shannon entropy is `-sum(p * log2(p))`. Frame change is the percentage of byte positions that differ from the previous sampled frame. Delta entropy is calculated over the bytewise XOR of those frames. Neither measure estimates min-entropy or adversarial unpredictability.

Only the most recent RGB frame, digest pool, histogram and 120 entropy values are kept. The total bytes counter counts processed data, not unique bytes or newly generated secret bits. Logs are capped at 60 entries. Appending a repeating video continues to increment processed counts honestly.

## Derivation

The pool starts as 32 zero bytes and advances as `SHA256(pool || SHA256(RGB))`.
On explicit key creation, a snapshot of the pool is taken. The application generates fresh 32-byte seed and salt arrays with `getRandomValues`.

`IKM = seed || pool`

`info = UTF8("Nexora Entropy / HKDF-SHA-256 / AES-256-GCM / v1")`

Web Crypto HKDF derives 256 bits, which are imported as a non-extractable AES-GCM key. Raw bytes are retained separately for the educational show/hide feature. Ongoing frames update the pool but never silently rotate the active key.

## Encryption protocol

- Message encoding: UTF-8; maximum 65,536 bytes.
- AES key: 256 bits; GCM authentication tag: 128 bits.
- IV: a 32-bit random prefix selected for the key, followed by a big-endian 64-bit counter.
- Counter starts at zero, is consumed before awaiting encryption, never reused under the same key, and is capped at 10,000 operations per session.
- Key ID: first 16 bytes of SHA-256(raw key), encoded as hex; not a key backup.
- Additional authenticated data: UTF-8 `nexora:v1:<keyId>`.
- JSON fields: `v`, `alg`, `keyId`, Base64 `iv`, Base64 `ciphertext` (includes Web Crypto's trailing GCM tag).
- Version and algorithm are strictly validated; malformed input, wrong key IDs, changed IVs and invalid tags are rejected.

## Lifecycle

Pause stops both playback and scheduling. Reset and source changes clear measurements, fields and key material; a monotonic epoch prevents stale asynchronous frame work from restoring cleared data. CryptoSession maintains its own generation counter so reset cancels in-flight key derivation and encryption/decryption. Reset retains the selected source and stays paused. Source changes revoke the old object URL. Page departure clears session data on a best-effort basis.

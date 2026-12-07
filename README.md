# Nexora Entropy

Experimental Cryptographic Entropy System — a client-side research console for inspecting recorded video pixels and demonstrating Web Crypto operations.

**A recording is predictable.** This project makes no claim that an MP4 supplies fresh cryptographic entropy. Keys depend on `crypto.getRandomValues()`, mixed with video observations using HKDF. Shannon entropy measures byte frequencies, not resistance to prediction.

## Run locally

Requires Node.js 22 or newer for the included development server and tests. The site itself only needs a modern browser with Canvas, MP4 decoding and Web Crypto. No packages, build step or API keys are required.

```sh
cd nexora-entropy
node server.mjs
```

Open **http://127.0.0.1:4173/**. Use HTTPS or localhost, not a `file://` URL. Alternatively serve this directory with `python -m http.server 4173 --bind 127.0.0.1`.

1. Select a local MP4 with **Choose MP4**, or place a licensed video named `lava.mp4` next to `index.html` and reload. A browser-compatible H.264 MP4 is a good choice. No video is bundled.
2. Video playback loops automatically. If autoplay is blocked, press **Resume**.
3. Watch measured RGB statistics, histograms, frame changes and SHA-256 hashes.
4. Select **Derive session key** after at least one frame has been sampled.
5. Enter a message, **Encrypt message**, then **Decrypt & verify**. You may also paste an encrypted package from the same active session.
6. **Pause** freezes playback and sampling. **Reset session** stops playback and clears measurements, key and messages; press Resume and derive a new key to start again.

Reset, changing videos, leaving the page or reloading loses the key. There is no key backup/import or recovery feature. Do not use this educational application to store important messages.

## Features

- Real Canvas extraction: 64 × 36 pixels, RGB only, at most eight decoded samples per second.
- Shannon entropy, XOR-delta entropy, changed-channel percentage, byte histogram, cumulative byte and frame counters.
- Last 120 samples graphed; first 48 bytes shown in hexadecimal and decimal.
- SHA-256 frame fingerprint and rolling digest pool.
- Fresh 256-bit CSPRNG seed + video pool, fresh salt, HKDF-SHA-256, AES-256-GCM.
- Unique per-key 96-bit IVs, 128-bit authentication tag and authenticated session metadata.
- Unicode messages up to 65,536 UTF-8 bytes, tamper detection and editable ciphertext packages.
- Session key show/hide, bounded non-secret activity log, responsive layout and explanatory technology page.
- No analytics, external assets, external dependencies, application network requests or persistent message/key storage. Static hosting still receives ordinary page/asset requests.

## Source layout

```text
index.html             Dashboard
about.html             Technology explanation and architecture diagram
styles.css             Responsive presentation
js/app.js              Video lifecycle, controls and dashboard updates
js/entropy.js          Pure RGB and statistical calculations
js/crypto.js           Web Crypto and session key lifecycle
js/charts.js           Canvas charts
server.mjs             Local-only static development server
tests/                 Node unit tests and browser integration runner
docs/                  Architecture, threat model, tests and video licensing
```

## Tests

```sh
node --test tests/core.test.mjs
```

For browser tests, generate the explicitly synthetic **test-only** MP4 using a local FFmpeg installation:

```sh
node tests/make-fixture.mjs /absolute/path/to/ffmpeg
node server.mjs
```

Visit http://127.0.0.1:4173/tests/browser.html and select **Run tests**. The fixture is never used as the app's default source and is ignored by Git. See [testing instructions](docs/TESTING.md).

## Deploy to GitHub Pages

This directory should be the root of its own repository. All application URLs are relative, so repository subpath hosting works without a build.

1. Commit and push the project files to a GitHub repository.
2. Open the repository's **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose **main** and **/(root)**, then **Save**.
5. Wait for the Pages deployment and open the URL GitHub provides. Enable HTTPS when available.

The `.nojekyll` file preserves the static layout. Free GitHub Pages is available for public repositories. Do not publish private video or other secrets. `lava.mp4` is ignored by default: if you own the redistribution rights and want automatic playback for visitors, complete the attribution document, then explicitly add the clip with `git add -f lava.mp4`. Otherwise visitors select their own local file.

Official reference: [GitHub Pages publishing-source configuration](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Documentation

- [Architecture and data flow](docs/ARCHITECTURE.md)
- [Security considerations](docs/SECURITY.md)
- [Testing and verification](docs/TESTING.md)
- [Video attribution and licensing](docs/VIDEO-LICENSE.md)

Inspired by [Cloudflare's lava lamp randomness system](https://www.cloudflare.com/learning/ssl/lava-lamp-encryption/). Independent project; no affiliation or claim of equivalent security.

# Video attribution and licensing

No lava lamp video is supplied or licensed with this repository. No Cloudflare footage is copied. The default `lava.mp4` request intentionally falls back to local file selection when missing.

For local use, choose an MP4 that you own or are authorized to use. File selection keeps it on your device. Publishing the clip in a GitHub repository or on GitHub Pages distributes it publicly and requires appropriate rights.

Before adding a published `lava.mp4`, record:

| Field | Value to supply |
| --- | --- |
| Title | Recording title |
| Creator | Creator/copyright holder |
| Original source | Original URL, or “self-recorded” with date |
| License | Exact license name/version and link, or explicit permission |
| Attribution | Required credit text |
| Modifications | Trimming, resizing, transcoding, audio removal |

`lava.mp4` is ignored by Git to prevent accidental redistribution. Add it explicitly only after documenting permissions.

## Test fixture

`tests/make-fixture.mjs` uses FFmpeg's `testsrc2` filter to generate a synthetic three-second color-pattern MP4. It is solely for exercising decoding, Canvas sampling and controls. It is labeled as a test fixture, lives under ignored `test-results/`, is not shipped as a lava lamp recording and is never auto-loaded by the application. FFmpeg is an optional external testing tool, not bundled project software or a runtime dependency.

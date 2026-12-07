import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const target = fileURLToPath(new URL('../test-results/', import.meta.url));
mkdirSync(target, {recursive:true});
const result = spawnSync(process.argv[2] || 'ffmpeg', ['-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24','-t','3','-an','-c:v','libx264','-pix_fmt','yuv420p', target + 'test-pattern.mp4'], {stdio:'inherit'});
process.exit(result.status ?? 1);

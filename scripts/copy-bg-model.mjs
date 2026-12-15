// Copies just the pieces of the on-device background-removal model the app uses
// (small ISNet model + the single-threaded WASM runtimes an Android WebView can run)
// into public/bg/, so background removal works fully offline inside the APK.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = 'node_modules/@imgly/background-removal-data/dist';
const out = 'public/bg';
const KEEP = ['/models/small', '/onnxruntime-web/ort-wasm-simd.wasm', '/onnxruntime-web/ort-wasm.wasm'];

const all = JSON.parse(readFileSync(join(src, 'resources.json'), 'utf8'));
const kept = Object.fromEntries(KEEP.map((k) => [k, all[k]]));
mkdirSync(out, { recursive: true });
let n = 0;
for (const res of Object.values(kept)) {
  for (const c of res.chunks) {
    const dest = join(out, c.hash);
    if (!existsSync(dest)) copyFileSync(join(src, c.hash), dest);
    n++;
  }
}
writeFileSync(join(out, 'resources.json'), JSON.stringify(kept));
console.log(`background-removal model: ${n} chunks in ${out}`);

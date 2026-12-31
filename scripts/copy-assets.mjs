// Copies the engine and the cross-origin-isolation service worker out of
// node_modules. They must be served as separate, unbundled files.
import { copyFileSync, mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const engine = new URL('node_modules/fairy-stockfish-nnue.wasm/', root);
const target = new URL('public/engine/', root);
mkdirSync(target, { recursive: true });
for (const file of ['stockfish.js', 'stockfish.wasm', 'stockfish.worker.js', 'Copying.txt', 'AUTHORS']) {
  copyFileSync(new URL(file, engine), new URL(file, target));
}
copyFileSync(
  new URL('node_modules/coi-serviceworker/coi-serviceworker.js', root),
  new URL('public/coi-serviceworker.js', root),
);

// Publish only the built game, stylesheet and public assets.
import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'site');
await mkdir(path.join(output, 'src'), { recursive: true });
for (const name of ['index.html', 'game.js', 'src/style.css']) {
  await cp(path.join(root, name), path.join(output, name));
}
await cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });
console.log('Static game prepared in site/');

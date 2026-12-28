// Single-file build: bundle src/ with esbuild and inline it into dist/index.html.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

const result = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
  legalComments: 'none',
  loader: { '.jpg': 'dataurl', '.png': 'dataurl' },
  logLevel: 'warning',
});

let js = result.outputFiles[0].text;
// never let an inline script close its own <script> tag
js = js.replace(/<\/script/gi, '<\\/script');

const template = await readFile(path.join(root, 'src/index.html'), 'utf8');
if (!template.includes('/*__BUNDLE__*/')) throw new Error('template is missing the /*__BUNDLE__*/ marker');
const html = template.replace('/*__BUNDLE__*/', () => js);

await mkdir(path.join(root, 'dist'), { recursive: true });
await writeFile(path.join(root, 'dist/index.html'), html);
// The published file lives at the repo root (GitHub Pages).
await writeFile(path.join(root, 'index.html'), html);

const bytes = Buffer.byteLength(html);
console.log(`bundle: ${(Buffer.byteLength(js) / 1024).toFixed(1)} KB`);
console.log(`dist/index.html: ${(bytes / 1024).toFixed(1)} KB (${bytes} bytes)`);
if (bytes > 15 * 1024 * 1024) {
  console.error('FAIL: single file exceeds the 15 MB limit');
  process.exit(1);
}

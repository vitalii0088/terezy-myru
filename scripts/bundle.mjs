// Builds site/app.js from src/.
import path from 'node:path';
import { build } from 'esbuild';
import { ROOT } from './lib.mjs';

await build({
  entryPoints: [path.join(ROOT, 'src', 'main.js')],
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2022',
  outfile: path.join(ROOT, 'site', 'app.js'),
  logLevel: 'info',
});

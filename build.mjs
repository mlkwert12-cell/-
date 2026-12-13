import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// يعمل بعد npm install، أو بالحزم المثبتة عامّاً عبر NODE_PATH
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const tailwind = require('tailwindcss');
const nodePaths = (process.env.NODE_PATH ?? '').split(path.delimiter).filter(Boolean);
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const candidates = walk('src').filter(f => /\.tsx?$/.test(f)).flatMap(f => readFileSync(f, 'utf8').split(/[\s"'`{}<>=;,]+/)).filter(Boolean);
const compiled = await tailwind.compile(readFileSync('src/styles.css', 'utf8'), {
  base: process.cwd(),
  loadStylesheet: async () => ({ base: twDir, content: readFileSync(path.join(twDir, 'index.css'), 'utf8') }),
});
const css = compiled.build([...new Set(candidates)]);

async function js(pwa) {
  const r = await esbuild.build({
    entryPoints: ['src/main.tsx'], bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic',
    nodePaths, legalComments: 'none', define: { __PWA__: String(pwa), 'process.env.NODE_ENV': '"production"' },
  });
  return r.outputFiles[0].text;
}

const html = (head, body) => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>سوق الهال الذكي</title>${head}</head><body><div id="root"></div>${body}</body></html>
`;

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/app.css', css);
writeFileSync('dist/app.js', await js(true));
writeFileSync('dist/index.html', html(
  '<meta name="theme-color" content="#0F3D2E"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><link rel="stylesheet" href="app.css">',
  '<script src="app.js"></script>'));
const files = readdirSync('dist').sort();
const hash = createHash('sha256');
for (const f of files) hash.update(readFileSync(`dist/${f}`));
writeFileSync('dist/sw.js', readFileSync('src/sw.template.js', 'utf8')
  .replace('__VERSION__', hash.digest('hex').slice(0, 10))
  .replace('__FILES__', JSON.stringify(files.map(f => `./${f}`))));

mkdirSync('preview', { recursive: true });
const single = (await js(false)).replaceAll('</script', '<\\/script');
writeFileSync('preview/souq-preview.html', html(`<meta name="claude:search" content="معاينة المرحلة الثانية من سوق الهال الذكي، نظام عربي لإدارة محلات سوق الجملة للخضار والفواكه. تعرض القوائم والإعدادات وحالة الاتصال."><style>${css}</style>`, `<script>${single}</script>`));
console.log('built', files.length + 1, 'files');

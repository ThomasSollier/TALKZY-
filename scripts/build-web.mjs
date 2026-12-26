// Construit le dossier « site/ » à mettre en ligne tel quel.
import { execSync } from 'node:child_process';
import { cpSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

rmSync('site', { recursive: true, force: true });
execSync('npx expo export --platform web --output-dir site/app', { stdio: 'inherit', env: { ...process.env, CI: '1' } });
cpSync('web', 'site', { recursive: true });
for (const size of [192, 512]) cpSync(`web/icon-${size}.png`, `site/icon-${size}.png`);

const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
// Chemins relatifs, pour fonctionner à n'importe quelle adresse. « node_modules » est renommé :
// plusieurs hébergeurs ignorent les dossiers de ce nom.
cpSync('site/app/assets/node_modules', 'site/app/assets/lib', { recursive: true });
rmSync('site/app/assets/node_modules', { recursive: true });
for (const file of walk('site/app').filter((f) => /\.(js|html)$/.test(f))) {
  let text = readFileSync(file, 'utf8').replaceAll('/assets/node_modules/', 'assets/lib/');
  if (file.endsWith('index.html'))
    text = text.replaceAll('"/_expo/', '"./_expo/').replace(/<link rel="(shortcut )?icon"[^>]*>/g, '')
      .replace('</head>', '<link rel="manifest" href="../manifest.webmanifest"><link rel="apple-touch-icon" href="../icon-192.png">' +
        '<meta name="theme-color" content="#0B1437"><meta name="apple-mobile-web-app-capable" content="yes">' +
        '<style>body{background:#0B1437}</style><script>if("serviceWorker" in navigator)navigator.serviceWorker.register("../sw.js")</script></head>');
  writeFileSync(file, text);
}
const files = ['./', './app/', ...walk('site').filter((f) => !f.endsWith('sw.js') && !f.endsWith('metadata.json') &&
  (!f.endsWith('.ttf') || f.includes('Ionicons'))).map((f) => './' + relative('site', f))];
writeFileSync('site/sw.js', readFileSync('web/sw.js', 'utf8').replace('__FILES__', JSON.stringify(files)));

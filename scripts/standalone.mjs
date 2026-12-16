// Produce a self-contained build that works from file:// as well as on a web server.
import { readFileSync, writeFileSync } from 'node:fs'
const load = (path) => readFileSync('dist' + path, 'utf8')
const embed = (path, mime) =>
  'data:' + mime + ';base64,' + readFileSync('dist' + path).toString('base64')
const icon = embed('/bot.svg', 'image/svg+xml')
const html = load('/index.html')
  .replace(
    /<script [^>]*src="([^"]+)"[^>]*><\/script>/,
    (_, src) =>
      '<script type="application/octet-stream" id="rl-python">' +
      load('/assets/python.js').replaceAll('</script', '<\\/script') +
      '</script>' +
      '<script type="module">' +
      load(src).replaceAll('/bot.svg', icon).replaceAll('</script', '<\\/script') +
      '</script>',
  )
  .replace(
    /<link rel="stylesheet" [^>]*href="([^"]+)"[^>]*>/,
    (_, src) =>
      '<style>' +
      load(src).replace(
        /url\(["']?(\/assets\/[^"')]*\.woff2)["']?\)/g,
        (_, path) => 'url(' + embed(path, 'font/woff2') + ')',
      ) +
      '</style>',
  )
  .replaceAll('/bot.svg', icon)
  .replaceAll('/mark.svg', embed('/mark.svg', 'image/svg+xml'))
  .replace(/\/(rover|labs)\.webp/g, (path) => embed(path, 'image/webp'))
const licenses =
  [
    'galmuri/ofl.md',
    '@fontsource/press-start-2p/LICENSE',
    '@fontsource-variable/pretendard/LICENSE',
    'react/LICENSE',
    'react-dom/LICENSE',
    'lucide-react/LICENSE',
    'three/LICENSE',
    ...[
      'codemirror',
      '@codemirror/autocomplete',
      '@codemirror/commands',
      '@codemirror/lang-python',
      '@codemirror/language',
      '@codemirror/lint',
      '@codemirror/search',
      '@codemirror/state',
      '@codemirror/view',
      '@lezer/common',
      '@lezer/highlight',
      '@lezer/lr',
      '@lezer/python',
      '@marijn/find-cluster-break',
      'crelt',
      'style-mod',
      'w3c-keyname',
    ].map((name) => name + '/LICENSE'),
  ]
    .map((file) => readFileSync('node_modules/' + file, 'utf8'))
    .join('\n') +
  '\nPyodide 0.29.3 (MPL 2.0) — https://github.com/pyodide/pyodide/tree/0.29.3\n' +
  readFileSync('scripts/licenses/pyodide.txt', 'utf8') +
  '\nCPython 3.13.2 — https://github.com/python/cpython/tree/v3.13.2\n' +
  readFileSync('scripts/licenses/cpython.txt', 'utf8')
writeFileSync('dist/NOTICE.txt', licenses)
writeFileSync('dist/RoboLab.html', html + '\n<!--\n' + licenses.replaceAll('--', '—') + '\n-->')

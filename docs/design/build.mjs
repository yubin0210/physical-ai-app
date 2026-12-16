import { build } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
const result = await build({ root, configFile: false, logLevel: 'error', build: { write: false } })
const out = result.output ?? result[0].output
const html = readFileSync(root + 'index.html', 'utf8')
const code = out.find((v) => v.type === 'chunk').code
const css = out.find((v) => v.fileName.endsWith('.css')).source
const license = readFileSync('node_modules/three/LICENSE', 'utf8')
writeFileSync(
  root + '../RoboLab-Concept.html',
  html
    .replace('</title>', '</title><style>' + css + '</style>')
    .replace(
      /<script.*<\/script>/,
      () => '<script type="module">' + code.replaceAll('</script', '<\\/script') + '</script>',
    ) +
    '<!--' +
    license +
    '-->',
)

import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'

// Ship CPython as a separate, on-demand worker payload. No CDN or package server.
function python() {
  const file = (name: string) => readFileSync('node_modules/pyodide/' + name)
  const files = Object.fromEntries(
    ['pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'].map((name) => [
      name,
      file(name).toString('base64'),
    ]),
  )
  return [
    file('pyodide.asm.js'),
    file('pyodide.js'),
    `
  self.fetch = async input => {
    const files = ${JSON.stringify(files)}
    const name = String(input.url || input).split('/').pop()
    if (!Object.hasOwn(files, name)) throw Error('Offline runtime: '+name)
    const data = atob(files[name]), bytes = new Uint8Array(data.length)
    for (let i=0;i<data.length;i++) bytes[i]=data.charCodeAt(i)
    return new Response(bytes, {headers:{'Content-Type':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'}})
  }
  `,
  ].join('\n;\n')
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'robolab-python',
      configureServer(server) {
        server.middlewares.use('/assets/python.js', (_req, res) => {
          res.setHeader('Content-Type', 'text/javascript')
          res.end(python())
        })
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'assets/python.js', source: python() })
      },
    },
  ],
})

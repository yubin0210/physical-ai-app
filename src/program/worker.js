// This script runs only in the disposable worker, after the bundled interpreter.
;(async function () {
  const send = self.postMessage.bind(self)
  function fail(error) {
    send({ error: String(error).slice(-1600) })
  }
  try {
    const py = await self.loadPyodide({
      indexURL: 'https://runtime.invalid/',
      jsglobals: Object.create(null),
      stdout: () => {},
      stderr: () => {},
    })
    py.runPython(self.robotLibrary)
    const run = py.globals.get('_run')
    self.onmessage = (event) => {
      try {
        send(JSON.parse(run(JSON.stringify(event.data))))
      } catch (e) {
        fail(e)
      }
    }
    send({ ready: true })
  } catch (e) {
    fail(e)
  }
})()

import library from './runtime.py?raw'
import bootstrap from './worker.js?raw'

let cached: Promise<string> | undefined
function runtime() {
  return (cached ??= (async () => {
    const inline = document.getElementById('rl-python')?.textContent
    if (inline) return inline
    const r = await fetch('/assets/python.js')
    if (!r.ok) throw Error('Python 실행 환경을 불러오지 못했습니다.')
    return r.text()
  })().catch((e) => {
    cached = undefined
    throw e
  }))
}

// Only the frame owns the blob URL. Its worker inherits an opaque origin
// and the frame's network restrictions. The parent owns the watchdog.
const frameSource = `<!doctype html><meta http-equiv="Content-Security-Policy"
 content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'">
<script>
addEventListener('message',event=>{
 const port=event.ports[0]
 try{
   const url=URL.createObjectURL(new Blob([event.data],{type:'text/javascript'}))
   const worker=new Worker(url)
   worker.onmessage=e=>port.postMessage(e.data)
   worker.onerror=e=>port.postMessage({error:e.message||'Python worker failed'})
   port.onmessage=e=>{
     if(e.data===null){worker.terminate(); URL.revokeObjectURL(url);port.close()}
     else worker.postMessage(e.data)
   }
 }catch(e){port.postMessage({error:String(e)})}
},{once:true})
</script>`

export type Result = { speed: number; turn: number; finish: boolean; log: string }
export function session(pythonSource = library) {
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.setAttribute('sandbox', 'allow-scripts')
  const { port1, port2 } = new MessageChannel()
  let disposed = false
  let rejectPending: ((e: Error) => void) | undefined
  let timer = 0
  function request(data?: unknown): Promise<Result> {
    return new Promise((resolve, reject) => {
      if (disposed) return reject(Error('종료된 세션'))
      rejectPending = reject
      timer = window.setTimeout(
        () =>
          reject(
            Error(
              data
                ? '실행 시간 초과 · 반복문을 확인하세요. 한 단계는 2초 이내에 끝나야 합니다.'
                : 'Python 준비 시간을 초과했습니다. 다시 실행하세요.',
            ),
          ),
        data ? 2000 : 30000,
      )
      port1.onmessage = ({ data: reply }) => {
        clearTimeout(timer)
        rejectPending = undefined
        if (reply?.error)
          return reject(
            Object.assign(Error(String(reply.error).slice(-2048)), {
              line: reply.line,
              log: reply.log,
            }),
          )
        if (
          data === undefined
            ? reply?.ready !== true
            : !Number.isFinite(reply?.speed) ||
              !Number.isFinite(reply?.turn) ||
              typeof reply?.log !== 'string'
        )
          return reject(Error('잘못된 제어 응답입니다.'))
        resolve(reply)
      }
      if (data !== undefined) port1.postMessage(data)
    })
  }
  const ready = request()
  frame.onload = async () => {
    try {
      const js = await runtime()
      if (!disposed)
        frame.contentWindow!.postMessage(
          js + '\n;self.robotLibrary=' + JSON.stringify(pythonSource) + ';\n' + bootstrap,
          '*',
          [port2],
        )
    } catch (e) {
      rejectPending?.(Error(String(e)))
    }
  }
  frame.srcdoc = frameSource
  document.body.append(frame)
  return {
    ready,
    request,
    dispose() {
      disposed = true
      clearTimeout(timer)
      rejectPending?.(Error('종료'))
      port1.postMessage(null)
      port1.close()
      frame.remove()
    },
  }
}

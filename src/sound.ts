let ctx: AudioContext | undefined
export function beep(notes: number[], duration = 0.08) {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime
    notes.forEach((freq, i) => {
      const start = t + i * duration
      const osc = ctx!.createOscillator()
      const volume = ctx!.createGain()
      osc.type = 'square'
      osc.frequency.value = freq
      volume.gain.setValueAtTime(0.032, start)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + duration * 1.3)
      osc.connect(volume).connect(ctx!.destination)
      osc.start(start)
      osc.stop(start + duration * 1.3)
    })
  } catch {
    /* Audio is optional. */
  }
}

// All ambient layers share the existing effects compressor and mute control.
export function createAir(ctx, bus) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  function band(type, frequency) {
    const filter = ctx.createBiquadFilter(),
      level = ctx.createGain()
    filter.type = type
    filter.frequency.value = frequency
    level.gain.value = 0
    noise.connect(filter).connect(level).connect(bus)
    return { filter, level }
  }
  const wind = band('lowpass', 360),
    rain = band('highpass', 2400)
  noise.start()
  let previous = -1
  return (running, pace, wet, tunnel) => {
    const now = ctx.currentTime
    if (running && now - previous < 0.09) return
    previous = now
    wind.filter.frequency.setTargetAtTime(tunnel ? 240 : 320 + pace * 540, now, 0.13)
    wind.level.gain.setTargetAtTime(running ? 0.042 + pace * 0.052 : 0, now, 0.075)
    rain.level.gain.setTargetAtTime(running ? 0.027 * wet : 0, now, 0.08)
  }
}

// A passing engine drops in pitch. Incoming missiles have a two-part cue.
export function approach(ctx, bus, lane, danger) {
  const t = ctx.currentTime
  const out = ctx.createStereoPanner?.() || ctx.createGain()
  if (out.pan) out.pan.value = Math.max(-1, Math.min(1, lane * 0.7))
  out.connect(bus)
  const tone = (offset, from, to, length, volume) => {
    const osc = ctx.createOscillator(),
      level = ctx.createGain()
    const start = t + offset,
      end = start + length
    osc.type = danger ? 'sine' : 'triangle'
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, end)
    level.gain.setValueAtTime(0.0001, start)
    level.gain.linearRampToValueAtTime(volume, start + length * 0.33)
    level.gain.exponentialRampToValueAtTime(0.0001, end)
    osc.connect(level).connect(out)
    osc.start(start)
    osc.stop(end + 0.01)
  }
  if (danger) {
    tone(0, 740, 554, 0.17, 0.095)
    tone(0.19, 740, 554, 0.17, 0.08)
  } else {
    tone(0, 152, 49, 0.62, 0.11)
    tone(0, 304, 98, 0.49, 0.046)
  }
}

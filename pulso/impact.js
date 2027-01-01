import * as T from 'three'

const sat = (x) => Math.min(1, Math.max(0, x))
const seed = (i) => Math.abs(Math.sin(i * 314.16 + 1.93) * 4357) % 1
const tau = Math.PI * 2
const up = new T.Vector3(0, 1, 0)
export function createImpact(scene) {
  const root = new T.Group()
  scene.add(root)
  const box = new T.BoxGeometry(),
    rock = new T.IcosahedronGeometry(1, 0)
  function mesh(parent, geo, color, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, fog: false }))
    parent.add(m)
    m.position.set(x, y, z)
    return m
  }
  function bar(group, color, x, y, z, w, h, d) {
    const m = mesh(group, box, color, x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  function wire(m, color) {
    const lines = new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color, fog: false }))
    m.add(lines)
  }
  const meteor = new T.Group()
  root.add(meteor)
  const stone = mesh(meteor, new T.IcosahedronGeometry(1, 1), 0x560e22)
  wire(stone, 0xffbe51)
  const shell = mesh(meteor, new T.IcosahedronGeometry(1.09, 1), 0xff530d)
  shell.material.transparent = true
  shell.material.opacity = 0.36
  shell.material.depthWrite = false
  const tail = new T.Group()
  meteor.add(tail)
  tail.rotation.z = -0.46
  const plume = Array.from({ length: 19 }, (_, i) => {
    const a = i * 2.4,
      r = i === 0 ? 0 : 0.89
    const m = mesh(
      tail,
      new T.ConeGeometry(i === 0 ? 0.97 : 0.16, 1, 6),
      [0xff6309, 0xffc744, 0xff3b0b, 0xfff3aa][i % 4],
      Math.cos(a) * r,
      0,
      Math.sin(a) * r
    )
    return m
  })
  const burst = new T.Group()
  root.add(burst)
  const ash = new T.Color(0x481b37)
  const fire = Array.from({ length: 19 }, (_, i) => {
    const m = mesh(burst, rock, [0xffed91, 0xff7d0d, 0xff4512, 0xffbd25][i % 4])
    wire(m, 0xffdc73)
    return m
  })
  const shocks = [0, 1].map((i) => {
    const ring = mesh(burst, new T.TorusGeometry(1, 0.009, 4, 96), i ? 0xff8411 : 0xfff2a1, 0, 2, 0)
    ring.rotation.x = i ? 1.42 : 0
    return ring
  })
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial({ fog: false }), 110)
  sparks.frustumCulled = false
  burst.add(sparks)
  const temp = new T.Object3D(),
    vel = new T.Vector3()
  for (let i = 0; i < sparks.count; i++)
    sparks.setColorAt(i, new T.Color([0xffce55, 0xff501e, 0xfff7b5, 0x4f1837][i % 4]))
  const pit = new T.Group()
  root.add(pit)
  for (let i = 0; i < 34; i++) {
    const ember = mesh(pit, rock, 0xff6418, 8 * seed(i) - 4, -1.4 - seed(i + 7) * 6, seed(i + 27) * 50 - 25)
    ember.scale.set(0.045, 0.14, 0.045)
  }
  bar(pit, 0x0b0417, 0, -9, 0, 10, 1, 54)
  for (const s of [-1, 1]) {
    bar(pit, 0x260e25, 0, -5, s * 26.45, 10, 10, 0.8)
    bar(pit, 0x210b23, s * 4.66, -5, 0, 0.6, 10, 53)
    for (let i = 0; i < 20; i++) {
      const m = mesh(pit, rock, i % 3 ? 0x41132c : 0x702237, s * 4.51, -1.92 - seed(i) * 0.95, i * 2.67 - 25)
      m.scale.set(1.32, 2.12, 2.65)
      wire(m, 0xee572b)
    }
    for (let i = 0; i < 4; i++) bar(pit, 0xfe5b1d, 0, -0.42 - i * 1.15, 25.98 * s, 9, 0.06, 0.07)
  }
  // The mast pivots at the far lip. Its brass rails become the running surface.
  const pole = new T.Group()
  root.add(pole)
  pole.position.set(-2.6, -0.84, -26.5)
  const shaft = mesh(pole, new T.CylinderGeometry(0.84, 1.04, 54, 8, 1, false, Math.PI / 8), 0x384876, 0, 27, 0)
  wire(shaft, 0x97ebff)
  for (const s of [-1, 1]) {
    bar(pole, 0x5ffff5, 0.85 * s, 27, -0.87, 0.115, 54, 0.12)
    bar(pole, 0xffc636, 1.01 * s, 50, 0, 0.18, 6, 0.2)
  }
  bar(pole, 0x29436b, 0, 27, -0.83, 1.67, 54, 0.12)
  for (let i = 1; i <= 12; i++) bar(pole, 0xffbc38, 0, i * 4, -0.92, 1.69, 0.22, 0.06)
  for (const y of [50, 53]) {
    bar(pole, 0x10162d, 0, y, 0.35, 8, 0.65, 0.67)
    bar(pole, 0xffbb38, 0, y, 0.7, 8, 0.18, 0.05)
    for (const x of [-3.6, -2.5, 2.5, 3.6]) bar(pole, 0xfff7ac, x, y + 0.63, 0.54, 0.38, 0.75, 0.52)
  }
  return (distance) => {
    const t = distance - 2658
    root.visible = distance >= 2575 && distance < 2810
    if (!root.visible) return
    root.position.z = distance - 2766
    meteor.visible = t < 0
    if (t < 0) {
      const k = sat(1 + t / 77),
        altitude = 112 * (1 - k ** 1.55)
      meteor.position.set(altitude * 0.48, altitude + 3, -45 * (1 - k))
      meteor.scale.setScalar(3 + 19 * k)
      stone.rotation.set(k * 4, k * 3, 0)
      for (let i = 0; i < plume.length; i++) {
        const len = i === 0 ? 7 : 1.8 + seed(i) * 4 + Math.sin(k * 30 + i) * 0.54
        plume[i].position.y = len * 0.5
        plume[i].scale.y = len
      }
    }
    pit.visible = t >= 0
    const f = sat((t - 14) / 42)
    pole.rotation.set((f * f * Math.PI) / 2, 0, -0.36 * Math.sin(Math.PI * f), 'ZXY')
    burst.visible = t >= 0 && t < 95
    if (!burst.visible) return
    const age = t / 52.5
    for (let i = 0; i < fire.length; i++) {
      const m = fire[i],
        p = sat((t - i * 0.23) / 46),
        a = i * 2.4
      const radius = (i === 0 ? 28 : 10 + seed(i) * 12) * Math.sin(Math.PI * Math.sqrt(p))
      m.visible = radius > 0.01
      m.position.set(Math.cos(a) * p * 60, 2 + p * (12 + seed(i + 6) * 59), Math.sin(a) * p * 30)
      m.scale.setScalar(radius)
      m.rotation.set(a, p * 3, 0)
      m.material.color.setHex([0xfff4ac, 0xff900b, 0xff5016, 0xffb322][i % 4]).lerp(ash, p * p)
    }
    shocks.forEach((m, i) => {
      const p = sat(t / (27 + 9 * i))
      m.visible = p < 1
      m.scale.setScalar(1 + Math.sqrt(p) * (52 + i * 21))
    })
    for (let i = 0; i < sparks.count; i++) {
      const a = i * 2.4,
        speed = 24 + seed(i) * 39,
        vy = 14 + seed(i + 84) * 65
      vel.set(Math.cos(a) * speed, vy - 91 * age, Math.sin(a) * speed)
      temp.position.set(vel.x * age, 1 + age * (vy - 45.5 * age), vel.z * age)
      temp.quaternion.setFromUnitVectors(up, vel.normalize())
      temp.scale.set(0.27, 1 + 6 * seed(i + 27), 0.27).multiplyScalar(1 - sat(age / 1.8))
      temp.updateMatrix()
      sparks.setMatrixAt(i, temp.matrix)
    }
    sparks.instanceMatrix.needsUpdate = true
  }
}

export function impactSound(ctx, bus, buffer, cue) {
  const boom = cue === 'boom',
    now = ctx.currentTime,
    duration = boom ? 1.65 : 1.3
  const noise = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    osc = ctx.createOscillator()
  noise.buffer = buffer
  noise.loop = true
  filter.type = boom ? 'lowpass' : 'bandpass'
  noise.connect(filter)
  for (const [source, frequency, from, to, level] of [
    [filter, filter.frequency, boom ? 3100 : 260, boom ? 112 : 2300, boom ? 0.54 : 0.17],
    [osc, osc.frequency, boom ? 147 : 740, boom ? 37 : 185, boom ? 0.37 : 0.035]
  ]) {
    const gain = ctx.createGain()
    frequency.setValueAtTime(from, now)
    frequency.exponentialRampToValueAtTime(to, now + duration * (boom ? 0.44 : 1))
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(level, now + (boom ? 0.013 : 1.18))
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    source.connect(gain).connect(bus)
  }
  for (const node of [osc, noise]) {
    node.start(now)
    node.stop(now + duration)
  }
}

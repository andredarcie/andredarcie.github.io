import * as THREE from 'three'

// Local coordinates are (right, height, metres along the route). Batch each
// street block into one mesh, including its outlines, windows and lettering.
export const ink = 0x151329,
  steel = 0x534b77,
  glass = 0x233765
export const mint = 0x67eee5,
  pink = 0xff468d,
  gold = 0xffcb78,
  white = 0xfff1df
export const teal = 0x15828c,
  orange = 0xff664a
const { sin, cos, PI } = Math
const v = new THREE.Vector3(),
  side = new THREE.Vector3(),
  normal = new THREE.Vector3()
const up = new THREE.Vector3(0, 1, 0)
const front = new THREE.Vector3(0, 0, 1)
const rock = new THREE.IcosahedronGeometry(1, 0).attributes.position

export class Block {
  positions = []
  colors = []
  contours = []
  indices = []
  motions = []

  // Mark only the vertices of the current object for motion in the city shader.
  animate(id, build) {
    const first = this.positions.length / 3
    build()
    this.motions.push([first, this.positions.length / 3, id])
  }

  face(color, a, b, c, d, light = 1, lettering = false) {
    const i = this.positions.length / 3
    // The first three coordinates measure proximity to the polygon edges.
    // A quad has one continuous UV square, so its internal diagonal is invisible.
    // The last byte selects a pen weight, with 255 reserved for sign strokes.
    const r = color >> 16,
      g = (color >> 8) & 255,
      blue = color & 255
    const peak = Math.max(r, g, blue)
    const pen = lettering ? 255 : Math.min(254, Math.round(peak * light))
    this.positions.push(...a, ...b, ...c)
    this.colors.push(r, g, blue, r, g, blue, r, g, blue)
    this.indices.push(i, i + 1, i + 2)
    if (d) {
      this.positions.push(...d)
      this.colors.push(r, g, blue)
      this.contours.push(0, 0, 1, pen, 1, 0, 1, pen, 1, 1, 1, pen, 0, 1, 1, pen)
      this.indices.push(i, i + 2, i + 3)
    } else {
      this.contours.push(0, 0, 1, pen, 1, 0, 0, pen, 0, 1, 0, pen)
    }
  }
  // Front, back, top, bottom and two differently lit sides of a prism.
  solid(color, a, b, c, d, e, f, g, h) {
    this.face(color, a, b, c, d)
    this.face(color, e, f, g, h, 0.78)
    this.face(color, d, c, g, h, 1.12)
    this.face(color, a, b, f, e, 0.51)
    this.face(color, a, d, h, e, 0.81)
    this.face(color, b, c, g, f, 0.66)
  }
  box(x, y, z, w, h, depth, color) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2
    const f = z - depth / 2,
      k = z + depth / 2
    this.solid(color, [l, b, f], [r, b, f], [r, t, f], [l, t, f], [l, b, k], [r, b, k], [r, t, k], [l, t, k])
  }
  beam(a, b, width, color, thickness = width) {
    v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    side.crossVectors(v, Math.abs(v.y) > 0.98 ? front : up).normalize()
    normal.crossVectors(side, v).multiplyScalar(thickness / 2)
    side.multiplyScalar(width / 2)
    const p = (c, i, j) => [
      c[0] + i * side.x + j * normal.x,
      c[1] + i * side.y + j * normal.y,
      c[2] + i * side.z + j * normal.z
    ]
    this.solid(
      color,
      p(a, -1, -1),
      p(a, 1, -1),
      p(a, 1, 1),
      p(a, -1, 1),
      p(b, -1, -1),
      p(b, 1, -1),
      p(b, 1, 1),
      p(b, -1, 1)
    )
  }
  cone(x, y, z, r, top, h, color, n = 8, alternate = null) {
    const rim = (i, rad, height) => [x + rad * cos((i * 2 * PI) / n), height, z + rad * sin((i * 2 * PI) / n)]
    for (let i = 0; i < n; i++) {
      const a = rim(i, r, y),
        b = rim(i + 1, r, y),
        c = rim(i + 1, top, y + h),
        d = rim(i, top, y + h)
      const col = alternate && i % 2 ? alternate : color
      this.face(col, a, b, c, d, 0.84 + sin((i * 2 * PI) / n) * 0.15)
      if (top) this.face(col, c, d, [x, y + h, z])
    }
  }
  stone(x, y, z, w, h, d, color) {
    const point = (i) => [x + rock.getX(i) * w, y + rock.getY(i) * h, z + rock.getZ(i) * d]
    for (let i = 0; i < rock.count; i += 3)
      this.face(color, point(i), point(i + 1), point(i + 2), null, 0.87 + 0.13 * rock.getY(i) + 0.14 * rock.getX(i))
  }
  text(label, x, y, z, height, color) {
    const s = height / 6
    let left = x - ((label.length * 6 - 2) * s) / 2
    for (const char of label) {
      for (const path of (glyphs[char] || '').split(' ')) {
        for (let i = 2; i < path.length; i += 2) {
          const p = (j) => [left + path[j] * s, y + (3 - path[j + 1]) * s, z]
          const a = p(i - 2),
            b = p(i),
            dx = b[0] - a[0],
            dy = b[1] - a[1]
          const scale = (s * 0.56) / Math.hypot(dx, dy)
          const pt = (p, t, u) => [p[0] + (t * dx - u * dy) * scale, p[1] + (t * dy + u * dx) * scale, z]
          this.face(color, pt(a, -0.55, -1), pt(a, -0.55, 1), pt(b, 0.55, 1), pt(b, 0.55, -1), 1, true)
        }
      }
      left += 6 * s
    }
  }
  geometry(city = false) {
    const geo = new THREE.BufferGeometry()
    if (city) {
      const motion = new Uint8Array(this.positions.length / 3)
      for (const [first, end, id] of this.motions) motion.fill(id, first, end)
      geo.setAttribute('motion', new THREE.BufferAttribute(motion, 1))
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.Uint8BufferAttribute(this.colors, 3, true))
    geo.setAttribute('contour', new THREE.Uint8BufferAttribute(this.contours, 4))
    geo.setIndex(this.indices)
    return geo
  }
}

// Single-stroke road lettering, measured in a 4 × 6 grid.
const glyphs = {
  A: '060110304146 0343',
  B: '06003041423303 3344453606',
  C: '4130100105163645',
  D: '06002041452606',
  E: '40000646 0333',
  F: '400006 0333',
  G: '41301001051636454323',
  H: '0006 0343 4046',
  I: '0040 2026 0646',
  J: '004045361605',
  K: '0006 400346',
  L: '000646',
  M: '0600234046',
  N: '06004640',
  O: '103041453616050110',
  P: '06003041423303',
  Q: '103041453616050110 2446',
  R: '06003041423303 2346',
  S: '40100102133344453606',
  T: '0040 2026',
  U: '000516364540',
  V: '002640',
  W: '0006234640',
  X: '0046 4006',
  Y: '002340 2326',
  Z: '00400646',
  0: '103041453616050110',
  1: '022026 0646',
  2: '01103041420646',
  3: '003041423313 3344453606',
  4: '300444 3036',
  5: '4000033344453606',
  6: '300205163645443303',
  7: '004016',
  8: '103041423313020110 1304051636454433',
  9: '43301001021343453616',
  '-': '0343'
}

export function vehicle(b, model, x, z) {
  const bus = model === 'bus',
    van = model === 'van',
    taxi = model === 'taxi'
  const color = bus ? 0x1cb9b9 : van ? 0x8986b5 : taxi ? 0xffac32 : 0xe33369
  const w = bus ? 2.36 : van ? 2.18 : 1.98
  const h = bus ? 3.08 : van ? 2.54 : 1.66
  const d = bus ? 8.4 : van ? 4.7 : 4.1
  const box = (dx, y, dz, ...args) => b.box(x + dx, y, z + dz, ...args)
  box(0, 0.58, d / 2, w, 0.67, d, color)
  box(0, 0.33, d / 2, w + 0.03, 0.14, d + 0.08, ink)
  if (bus || van) {
    box(0, (h + 0.9) / 2, d / 2, w, h - 0.9, d, color)
    box(0, h, d / 2, w + 0.04, 0.13, d, white)
    box(0, h - 0.54, -0.02, w - 0.21, 0.78, 0.07, ink)
    if (bus) {
      box(0, h - 0.62, -0.07, w - 0.42, 0.46, 0.04, glass)
      b.text('106', x, h - 0.49, z - 0.104, 0.37, gold)
      for (let i = 0; i < 6; i++) box(0, 2.2, 1.05 + i * 1.21, w + 0.02, 1.12, 1.09, glass)
      for (let i = 0; i < 4; i++) box(0, 1 + i * 0.12, -0.02, w * 0.7, 0.045, 0.06, ink)
    } else {
      box(0, 1.38, -0.056, 0.045, 2.1, 0.035, ink)
      box(0, 1.84, d - 0.7, w + 0.04, 0.78, 1.09, glass)
      box(0.23, 1.16, -0.04, 0.26, 0.07, 0.1, ink)
    }
  } else {
    // Sloping rear windscreen and bonnet with a roof rack / taxi light.
    const point = (s, y, dz, k) => [x + s * w * k, y, z + dz]
    b.solid(
      glass,
      point(-1, 0.9, 0.52, 0.49),
      point(1, 0.9, 0.52, 0.49),
      point(1, h, 1.1, 0.4),
      point(-1, h, 1.1, 0.4),
      point(-1, 0.9, 3.55, 0.49),
      point(1, 0.9, 3.55, 0.49),
      point(1, h, 2.68, 0.4),
      point(-1, h, 2.68, 0.4)
    )
    box(0, h, 1.88, w * 0.83, 0.11, 1.68, color)
    for (const s of [-1, 1]) {
      b.beam(point(s, 0.89, 0.51, 0.48), point(s, h, 1.1, 0.4), 0.105, color)
      box(s * 1.04, 1.1, 3, 0.22, 0.14, 0.21, color)
      box(s * 0.9, 1.2, 2, 0.07, 0.68, 0.12, ink)
    }
    if (taxi) {
      box(0, h + 0.19, 1.85, 0.84, 0.29, 0.38, ink)
      b.text('TAXI', x, h + 0.19, z + 1.64, 0.17, gold)
    }
  }
  for (const s of [-1, 1]) {
    for (const dz of [0.75, d - 0.75]) {
      // Low-poly tyres, recessed rims and a hub, visible from cross streets.
      const edge = (i, t, r) => [
        x + s * (w / 2 + t),
        0.36 + Math.sin((i * PI) / 5) * r,
        z + dz + Math.cos((i * PI) / 5) * r
      ]
      for (let i = 0; i < 10; i++) {
        b.face(ink, edge(i, -0.29, 0.36), edge(i, 0.051, 0.36), edge(i + 1, 0.051, 0.36), edge(i + 1, -0.29, 0.36))
        b.face(ink, edge(i, 0.051, 0.36), edge(i + 1, 0.051, 0.36), edge(i + 1, 0.051, 0.21), edge(i, 0.051, 0.21))
        b.face(steel, edge(i, 0.051, 0.21), edge(i + 1, 0.051, 0.21), edge(i, 0.051, 0))
      }
      box(s * (w / 2 + 0.06), 0.36, dz, 0.04, 0.14, 0.14, 0xb4accc)
    }
    box(s*w*.34,.74,d+.06,.56,.21,.12,white)
    box(s*w*.34,.75,d+.14,.41,.08,.048,gold)
    box(s * w * 0.358, 0.75, -0.042, 0.49, 0.23, 0.096, 0xff2345)
    box(s * w * 0.358, 0.77, -0.096, 0.37, 0.078, 0.012, 0xffdfaa)
    if (bus || van) box(s * w * 0.453, 1.21, -0.04, 0.085, 0.86, 0.08, 0xff3669)
  }
  box(0, 0.56, -0.036, 0.48, 0.17, 0.09, white)
  box(0, 0.95, -0.032, w - 0.08, 0.052, 0.08, white)
}

function trafficCone(b, x, z) {
  b.box(x, 0.08, z, 0.56, 0.15, 0.58, ink)
  b.cone(x, 0.14, z, 0.26, 0.055, 0.8, orange)
  b.cone(x, 0.48, z, 0.185, 0.13, 0.18, white)
}

export function obstacleGeometry(model) {
  const b = new Block()
  if (['car', 'taxi', 'van', 'bus'].includes(model)) {
    vehicle(b, model, 0, 0)
  } else if (model === 'trailer') {
    // Small rescue launch on a wheeled slipway trailer.
    b.box(0, 0.45, 2, 2.08, 0.19, 4.13, steel)
    b.box(0, 0.67, 2, 1.27, 0.35, 3.9, orange)
    b.box(0, 1, 2, 1.81, 0.52, 3.94, white)
    for (const s of [-1, 1]) {
      b.box(s * 0.88, 0.32, 0.63, 0.34, 0.65, 0.73, ink)
      b.box(s * 0.88, 0.32, 3.26, 0.34, 0.65, 0.73, ink)
      b.box(s * 0.81, 0.5, -0.09, 0.35, 0.15, 0.08, pink)
      b.box(s * 0.92, 1.26, 1.84, 0.3, 0.37, 3.92, orange)
      b.beam([s * 0.92, 1.26, 3.8], [0, 1.37, 4.55], 0.29, orange)
    }
    b.box(0, 1.48, 2.49, 1.48, 0.47, 0.84, steel)
    b.box(0, 1.93, 2.71, 1.39, 0.54, 0.12, glass)
    b.box(0, 1.2, 0.09, 0.68, 1.23, 0.54, ink)
    b.box(0, 1.47, 0.09, 0.71, 0.16, 0.59, white)
  } else if (model === 'works') {
    for (const x of [-3.4, -1.05, 1.05, 3.4]) {
      b.box(x, 0.48, 0, 0.13, 0.96, 0.21, orange)
      b.box(x, 0.07, 0, 0.44, 0.14, 0.72, ink)
      b.cone(x, 0.98, 0, 0.11, 0.11, 0.17, gold)
    }
    b.box(0, 0.68, 0, 8.1, 0.49, 0.21, orange)
    b.box(0, 0.31, 0, 7.9, 0.11, 0.14, white)
    for (let i = -7; i <= 7; i++) {
      const x = i * 0.51
      b.face(white, [x - 0.23, 0.44, -0.111], [x, 0.44, -0.111], [x + 0.23, 0.92, -0.111], [x, 0.92, -0.111])
    }
    for (const s of [-1, 1]) trafficCone(b, 4.14 * s, -0.48)
  } else if (model === 'logs' || model === 'pipes') {
    const pipe = model === 'pipes'
    for (const [y, z] of [
      [0.25, 0],
      [0.25, 0.53],
      [0.66, 0.26]
    ]) {
      for (let i = 0; i < 10; i++) {
        const point = (x, n) => [x, y + 0.245 * Math.cos((n * Math.PI) / 5), z + 0.245 * Math.sin((n * Math.PI) / 5)]
        b.face(
          pipe ? 0x559cbe : 0x9e5144,
          point(-3.88, i),
          point(3.88, i),
          point(3.88, i + 1),
          point(-3.88, i + 1),
          0.78 + 0.22 * Math.cos((i * Math.PI) / 5)
        )
      }
    }
    for (const s of [-1, 1]) {
      b.box(s * 2.4, 0.47, 0.27, 0.17, 0.95, 1.05, gold)
      trafficCone(b, 4.04 * s, -0.25)
    }
  } else {
    const gate = model === 'gate'
    for (const s of [-1, 1]) {
      b.box(4.42 * s, gate ? 1.07 : 1.96, 0, 0.55, gate ? 2.14 : 3.92, 0.75, gate ? orange : steel)
      b.box(4.42 * s, 1.68, -0.41, 0.32, 0.32, 0.1, pink)
      if (!gate) {
        b.beam([s * 4.39, 3.86, 0], [s * 2.1, 2.03, 0], 0.12, gold)
        b.box(s * 4.42, 3.99, 0, 0.4, 0.29, 0.4, gold)
      }
    }
    b.box(0, 1.83, 0, 8.6, 0.46, 0.24, gate ? 0xe6385c : 0xef842e)
    for (let i = -5; i <= 5; i++) b.box(i * 0.8, 1.83, -0.13, 0.4, 0.45, 0.025, white)
    b.box(0, 1.57, 0, 8.56, 0.075, 0.28, mint)
    if (gate) {
      b.box(0, 2.29, 0, 1.37, 0.88, 0.18, ink)
      for (const s of [-1, 1]) b.beam([s * 0.42, 2.56, -0.13], [0, 2.16, -0.13], 0.115, mint)
    } else {
      b.box(0, 2.73, 0, 8.36, 1.38, 0.48, ink)
      b.box(0, 3.45, 0, 8.5, 0.08, 0.6, gold)
      for (const x of [-2.6, 0, 2.6])
        for (const s of [-1, 1]) b.beam([x + s * 0.58, 3.03, -0.28], [x, 2.5, -0.28], 0.13, mint)
    }
  }
  if(['works','logs','pipes'].includes(model)){
    for(const x of [-2.6,0,2.6]){
      b.box(x,.81,-.76,1.31,.89,.1,ink)
      for(const s of [-1,1])b.beam([x+s*.45,.56,-.84],[x,1.04,-.84],.125,gold)
    }
  }
  const geometry = b.geometry()
  geometry.computeBoundingBox()
  return geometry
}

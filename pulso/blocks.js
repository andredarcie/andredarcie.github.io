import { split, merge, forkShape, forkHeight, gaps, turns, heightAt, roofs, alleys, within } from './route.js'
import { ink, steel, glass, mint, pink, gold, white, teal, orange } from './models.js'

const sides = [-1, 1]
const paint = [pink, gold, mint, 0xa394ff, orange]

// Homes crowd the pavement. Laundry, tiled awnings, windows and balconies
// sit above the runner, never in the playable lanes.
function alley(b, z) {
  for (const side of sides) {
    for (let j = 0; j < 2; j++) {
      const d = z - 5 + j * 10,
        seed = Math.floor(d / 10) + (side + 1) * 2
      const floors = 2 + (seed % 3),
        x = side * (4.67 + (seed % 2) * 0.35),
        c = paint[seed % 5]
      b.box(x + side * 3, floors * 1.6, d, 6, floors * 3.2, 9.95, glass)
      b.box(x + side * 2.8, floors * 3.2, d, 6.9, 0.24, 10, c)
      b.box(x - side * 0.09, 1.48, d, 0.18, 2.95, 2.2, teal)
      for (let n = 1; n < floors; n++) {
        const y = n * 3.2
        for (const dz of [-2.6, 0, 2.6]) {
          b.box(x - side * 0.08, y + 1.52, d + dz, 0.12, 1.86, 1.43, seed % 3 === 1 ? gold : steel)
          b.box(x - side * 0.2, y + 0.55, d + dz, 0.38, 0.15, 1.8, c)
        }
        if (n === 1) {
          b.box(x - side * 0.44, y + 0.23, d, 1.04, 0.17, 6.9, c)
          for (let i = -4; i <= 4; i++) b.box(x - side * 0.9, y + 0.81, d + i * 0.82, 0.06, 1.04, 0.06, white)
          b.box(x - side * 0.9, y + 1.33, d, 0.08, 0.09, 6.85, c)
        }
      }
      for (let i = -3; i <= 3; i++)
        b.beam([x, 3.36, d + i * 0.78], [x - side * 1.38, 2.97, d + i * 0.78], 0.74, i % 2 ? white : c, 0.09)
    }
  }
  if (z % 40 === 30) {
    for (let i = -5; i < 5; i++) {
      const p = (k) => [k, 6.4 + 0.045 * k * k, z + k * 0.34]
      b.beam(p(i), p(i + 1), 0.038, steel)
      b.face(paint[(i + 5) % 5], p(i), p(i + 1), [i + 0.5, p(i)[1] - 0.71, z + i * 0.34])
    }
  }
}

function rooftop(b, z) {
  const y = heightAt(z)
  for (const s of sides) {
    const v = (z / 10 + s * 3) % 7,
      c = paint[Math.floor(v) % 5]
    const h = Math.max(1.5, y - 5 + v)
    b.box(s * 12, h / 2, z, 8, h, 17, glass)
    b.box(s * 12, h, z, 8.4, 0.26, 17.3, c)
    for (let i = 0; i < 3; i++) b.box(s * 12, h - 1.35 - i * 2.7, z - 8.55, 6.5, 1, 0.1, steel)
    b.box(s * 11, h + 0.6, z + 3, 1.9, 1.2, 2.5, steel)
    if (v % 2 === 0) {
      b.box(s * 12, h + 3, z, 0.12, 6, 0.12, white)
      for (let i = 0; i < 4; i++) b.box(s * 12, h + 4 + i * 0.55, z, 2.8 - i * 0.52, 0.07, 0.08, c)
    } else {
      b.cone(s * 12, h, z - 3, 1.25, 1.25, 2.4, teal, 10)
      b.cone(s * 12, h + 2.4, z - 3, 1.42, 0.22, 0.5, c, 10)
    }
    // Exposed street far below the roofline.
    b.box(6.4 * s, -0.21, z, 3.8, 0.18, 20, ink)
    b.box(6.4 * s, -0.1, z, 0.09, 0.04, 9, gold)
  }
  for (let a = z - 10; a < z + 10; a += 2) {
    const h = heightAt(a),
      k = heightAt(a + 2)
    if (heightAt(a) > heightAt(a + 2)) continue
    if (gaps.some((g) => Math.abs(a + 1 - g.at) < g.width / 2)) continue
    for (const s of sides) {
      const x = s * 4.56
      b.face(steel, [x, -0.3, a], [x, h, a], [x, k, a + 2], [x, -0.3, a + 2])
      b.beam([x, h, a], [x, k, a + 2], 0.12, Math.abs(k - h) > 0.01 ? gold : mint)
      if (h > 3 && a % 6 === 0) b.box(x + s * 0.02, h - 1.6, a + 0.95, 0.07, 1, 1.5, white)
    }
  }
}

export function irregularBlock(b, z) {
  if (within(alleys, z)) {
    alley(b, z)
    return true
  }
  if (within(roofs, z)) {
    rooftop(b, z)
    return true
  }
  return false
}

export function roadWarnings(b, z) {
  for (const [at, dir] of turns) {
    if (Math.abs(at - z) >= 10) continue
    const y = heightAt(at)
    // A barricade blocks the two straight lanes. The same sign works at night.
    const x = -dir * 1.3
    b.box(x, y + 1.08, at, 5.05, 2.16, 0.38, ink)
    for (const dy of [0.12, 2.04]) b.box(x, y + dy, at - 0.21, 5, 0.12, 0.08, orange)
    for (let j = -1; j <= 1; j++)
      for (const s of sides)
        b.beam(
          [x + j * 1.5 - dir * 0.4, y + 1.08 + s * 0.67, at - 0.28],
          [x + j * 1.5 + dir * 0.4, y + 1.08, at - 0.28],
          0.19,
          gold
        )
    for (let i = 1; i <= 4; i++) {
      const d = at - i * 6
      for (const s of sides)
        b.beam(
          [dir * 2.55 + s * 0.77, heightAt(d) + 0.06, d],
          [dir * 2.55, heightAt(d + 1.6) + 0.06, d + 1.6],
          0.16,
          mint
        )
    }
  }
  for (const { at, width, bridge } of gaps) {
    if (at === 2766 || Math.abs(at - z) >= 10) continue
    const near = at - width / 2,
      far = at + width / 2
    for (const d of [near, far]) {
      const h = heightAt(d)
      b.box(0, h - 2.7, d, 9, 5.37, 0.15, ink)
      b.box(0, h + 0.035, d, 9, 0.09, 0.2, orange)
      for (let i = -5; i <= 5; i++) b.box(i * 0.8, h - 0.32, d, 0.46, 0.42, 0.18, gold)
    }
    if (bridge != null) {
      const x = bridge * 2.6
      for (const s of sides)
        b.beam([x + s * 0.97, heightAt(near), near], [x + s * 0.97, heightAt(far), far], 0.15, mint)
      for (let d = near; d < far; d += 1.2) b.box(x, heightAt(d) - 0.09, d, 2.05, 0.16, 1.07, gold)
    } else {
      for (const x of [-2.6, 0, 2.6])
        for (let i = 1; i <= 3; i++) {
          const d = near - i * 3
          for (const s of sides)
            b.beam([x + s * 0.81, heightAt(d) + 0.07, d], [x, heightAt(d + 1.65) + 0.07, d + 1.65], 0.2, gold)
        }
    }
  }
}

// Build both roads at once so the unused branch stays visible across the ravine.
export function forkBlock(b, z) {
  if (z < split || z >= merge) return false
  for (let d = z - 10; d < z + 10; d += 2) {
    const f = forkShape(d),
      next = forkShape(d + 2)
    for (const side of sides) {
      const x = side * f * 8,
        y = side < 0 ? forkHeight(d) : 0,
        x2 = side * next * 8,
        y2 = side < 0 ? forkHeight(d+2) : 0
      const c = side < 0 ? gold : mint
      b.face(ink, [x - 4.6, y, d], [x + 4.6, y, d], [x2 + 4.6, y2, d + 2], [x2 - 4.6, y2, d + 2], 0.15)
      for (const edge of sides) {
        if (side !== edge && f < 0.58) continue
        const a = x + edge * 4.49,
          e = x2 + edge * 4.49
        b.beam([a, y, d], [e, y2, d + 2], 0.14, c)
        if (f > 0.7) b.beam([a, y + 0.62, d], [e, y2 + 0.62, d + 2], 0.08, steel)
        if (d % 4 === 0) b.box(a, y + 0.3, d, 0.09, 0.68, 0.09, c)
      }
      if (d % 4 === 0 && f > 0.5)
        for (const offset of [-1.3, 1.3])
          b.beam([x + offset, y + 0.04, d], [x2 + offset, y2 + 0.04, d + 2], 0.06, white)
      if (d % 16 === 0 && side < 0 && f > 0.1) b.box(x, y / 2 - 4.16, d, 3.2, y + 7.68, 1.1, steel)
    }
  }
  if (z === 790) {
    for (const side of sides) {
      b.box(4.7 * side, 3.3, 780, 0.18, 6.6, 0.2, steel)
      b.box(2.39 * side, 5.2, 780, 4.62, 1.34, 0.2, glass)
      b.text(side < 0 ? 'ALTO' : 'RUA', 2.39 * side, 5.2, 779.85, 0.76, side < 0 ? gold : mint)
      for (const j of sides)
        b.beam([2.49 * side + j * 0.66, 0.06, 772], [3 * side, 0.06, 774], 0.16, side < 0 ? gold : mint)
    }
  }
  for (const side of sides) {
    b.stone(31 * side, -2, z, 12, 14 + (z % 60) * 0.19, 14, glass)
    b.box(16 * side, 2, z, 0.15, 13, 0.15, steel)
    b.box(16 * side, 8.5, z, 2.4, 0.14, 0.23, mint)
  }
  return true
}

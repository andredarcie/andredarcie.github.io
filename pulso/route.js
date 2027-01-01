// Metres from the starting line. Road sections, scenery, signs and hazards share this axis.
export const finish = 4000
export const districts = [
  { start: 0, name: 'Vila Aurora', sign: 'VILA AURORA', phase: 0 },
  { start: 160, name: 'Beco dos Arcos', sign: 'ARCOS', phase: 0 },
  { start: 400, name: 'Rodovia RJ-106', sign: 'RJ-106', phase: 0 },
  { start: 920, name: 'Parque dos Lagos', sign: 'PARQUE', phase: 1 },
  { start: 1280, name: 'Ponte da Lagoa', sign: 'PONTE DA LAGOA', phase: 1 },
  { start: 1640, name: 'Centro', sign: 'CENTRO', phase: 1 },
  { start: 2180, name: 'Porto Velho', sign: 'PORTO VELHO', phase: 2 },
  { start: 2520, name: 'Praia do Sol', sign: 'PRAIA DO SOL', phase: 2 },
  { start: 3000, name: 'Morro das Antenas', sign: 'ANTENAS', phase: 2 },
  { start: 3440, name: 'Mercado da Serra', sign: 'MERCADO', phase: 2 },
  { start: 3600, name: 'Avenida Norte', sign: 'NORTE', phase: 2 },
  { start: 3800, name: 'Píer do Farol', sign: 'FAROL', phase: 2 }
]
export const districtAt = (d) => districts.findLast((s) => s.start <= d) || districts[0]

// Blend from the village bends to the mountain cut, level causeway and seafront.
const profile = [
  [0, 3, 0],
  [115, -9, 1],
  [230, 0, 0],
  [355, 13, 2],
  [475, 17, 4],
  [610, -16, -3],
  [695, 0, 0],
  [780, 0, 0],
  [865, 16, -4],
  [970, -9, 0],
  [1090, -17, 1],
  [1210, 9, 3],
  [1300, 0, 1],
  [1420, 0, -1],
  [1560, 0, -2],
  [1640, -10, 0],
  [1750, 0, 0],
  [1850, 0, 0],
  [2000, 13, 1],
  [2170, -12, -2],
  [2280, 0, 0],
  [2420, -15, 1],
  [2550, 9, -1],
  [2590, 0, 0],
  [2800, 0, 0],
  [2920, 13, 0],
  [3000, 0, 0],
  [3100, -19, 1],
  [3220, 13, -2],
  [3380, -22, 1],
  [3500, 8, 2],
  [3680, -18, -3],
  [3810, 0, 0],
  [finish + 50, 0, 0]
]
export function roadAt(d) {
  const end = profile.findIndex((p) => p[0] > d)
  const a = profile[end - 1],
    b = profile[end]
  const t = (d - a[0]) / (b[0] - a[0])
  const blend = t * t * (3 - 2 * t)
  return [a[1] + (b[1] - a[1]) * blend, a[2] + (b[2] - a[2]) * blend]
}

// Each encounter has a clear approach. Three positions read left to right.
// A full-width hurdle or gantry replaces the three separate collision boxes.
const encounters = [
  [86, '.c.'],
  [152, 'works'],
  [212, 'v..'],
  [274, 'gate'],
  [346, '.tc'],
  [432, 't..'],
  [490, 'cv.'],
  [551, 'pipes'],
  [614, '.b.'],
  [678, 'gantry'],
  [756, '.t.'],
  [820, 'works'],
  [875, '.vv'],
  [969, 'gate'],
  [1037, '.b.'],
  [1104, 'c.v'],
  [1165, 'logs'],
  [1230, 'tc.'],
  [1336, '.v.'],
  [1398, 'works'],
  [1464, '.ct'],
  [1532, 'gantry'],
  [1594, 'b.t'],
  [1684, 'tt.'],
  [1748, 'gate'],
  [1815, '.b.'],
  [1876, 'works'],
  [2004, 'v.t'],
  [2078, 'gantry'],
  [2142, 'cb.'],
  [2233, 'pipes'],
  [2300, '.vv'],
  [2364, 'gate'],
  [2426, 'v.c'],
  [2482, 'works'],
  [2575, 'tb.'],
  [2766, 'meteor'],
  [2830, '.tc'],
  [2890, 'gate'],
  [2954, 'vt.'],
  [3054, 'works'],
  [3124, 'gate'],
  [3200, 'logs'],
  [3274, 'works'],
  [3350, 'pipes'],
  [3495, 'gate'],
  [3560, 'c..'],
  [3630, '.cc'],
  [3710, 'v.t'],
  [3780, '.t.'],
  [3860, 'works'],
  [3940, 's.s']
]
const vehicle = { c: 'car', t: 'taxi', v: 'van', b: 'bus', s: 'trailer' }
const course = []
function crystals(start, lanes, spacing, air = false) {
  lanes.forEach((lane, i) => course.push({ at: start + i * spacing, lane, kind: 'gem', air }))
}
crystals(29, [0, 0, 0], 9)
// A turn is taken in the indicated lane. The camera follows the new street.
export const turns = new Map([
  [152, -1],
  [432, 1],
  [969, -1],
  [1684, 1],
  [2300, -1],
  [3054, -1],
  [3495, 1],
  [3780, -1]
])
export const roofs = [
  [240, 400],
  [1780, 1960],
  [3140, 3440]
]
export const alleys = [
  [160, 240],
  [1700, 1780],
  [3060, 3140],
  [3440, 3600]
]
export const within = (ranges, d) => ranges.some(([a, b]) => d >= a && d < b)
const levels = [
  [160, 0],
  [167, 0.42],
  [240, 0.42],
  [264, 5],
  [296, 5],
  [330, 11],
  [368, 11],
  [400, 0],
  [1700, 0],
  [1707, 0.55],
  [1780, 0.55],
  [1808, 7],
  [1836, 7],
  [1865, 14],
  [1908, 14],
  [1960, 0],
  [3060, 0],
  [3068, 0.5],
  [3140, 0.5],
  [3176, 6],
  [3216, 6],
  [3250, 13],
  [3292, 13],
  [3330, 21],
  [3372, 21],
  [3440, 0]
]
export function heightAt(d) {
  const drop = dropAt(d)
  if (drop) return drop[2] * (1 - ((d - drop[0]) / (drop[1] - drop[0])) ** 2)
  const i = levels.findIndex(([at]) => at > d)
  if (i <= 0) return 0
  const [a, h] = levels[i - 1],
    [b, k] = levels[i]
  return h + ((k - h) * (d - a)) / (b - a)
}
export const gaps = [
  [274, 9],
  [346, 10],
  [1037, 25, 0],
  [1398, 13],
  [1815, 12],
  [1876, 13],
  [2233, 28, -1],
  [2766, 52, -1],
  [3200, 13],
  [3274, 15],
  [3350, 16],
  [3560, 31, 1],
  [3860, 16]
].map(([at, width, bridge]) => ({ at, width, bridge }))
export const attacks = new Map([
  [614, 0],
  [1104, -1],
  [2004, 1],
  [2426, 0],
  [2830, 1],
  [3630, 0],
  [3710, -1]
])
const doors = new Map([
  [490, 1],
  [1230, -1],
  [2142, 1],
  [2954, -1]
])
for (const [at, pattern] of encounters) {
  if (at === 820 || at === 875) {
    const earlier = at === 820
    course.push({
      at,
      kind: earlier ? 'jump' : 'slide',
      model: earlier ? 'pipes' : 'gate',
      lane: 0,
      spansRoad: true,
      path: -1
    })
    course.push({ at, kind: 'wall', model: earlier ? 'taxi' : 'van', lane: earlier ? 0 : -1, path: 1, moving: true })
    course.push({ at: at - 6, kind: 'gem', lane: earlier ? 1 : 0, path: 1 })
    course.push({ at: at - 6, kind: 'gem', lane: 0, path: -1, air: earlier })
    continue
  }
  const gap = gaps.find((g) => g.at === at)
  if (gap) {
    const lane = gap.bridge ?? 0
    course.push({ at, lane, kind: gap.bridge == null ? 'gap' : 'bridge', width: gap.width, spansRoad: true })
    if (pattern === 'meteor') {
      crystals(at - 57, [lane, lane, lane, lane, lane], 13)
      continue
    }
    crystals(at - 26, [lane, lane], 9)
    crystals(at, [lane], 0, gap.bridge == null)
    continue
  }
  if (turns.has(at)) {
    const lane = turns.get(at)
    crystals(at - 33, [lane, lane, lane], 11)
    course.push({ at, lane, kind: 'turn', spansRoad: true })
    continue
  }
  if (attacks.has(at)) {
    const lane = attacks.get(at)
    course.push({ at, lane, kind: 'missile', model: 'target' })
    crystals(at - 9, [lane === -1 ? 1 : -1], 0)
    continue
  }
  if (doors.has(at)) {
    const lane = doors.get(at)
    course.push({ at, lane, kind: 'wall', model: 'car' })
    course.push({ at, lane: 0, kind: 'door', model: 'door', side: lane })
    crystals(at - 21, [-lane, -lane], 11)
    continue
  }
  if ([212, 1748, 3124].includes(at)) {
    course.push({ at, lane: 0, kind: 'slide', model: 'gate', spansRoad: true })
    continue
  }
  if (pattern.includes('.')) {
    for (const [i, code] of [...pattern].entries()) {
      if (code === '.') crystals(at - 5, [i - 1, i - 1], 10)
      else course.push({ at, lane: i - 1, kind: 'wall', model: vehicle[code], moving: at !== 86 && code !== 's' })
    }
  } else {
    const jump = ['works', 'logs', 'pipes'].includes(pattern)
    course.push({ at, lane: 0, kind: jump ? 'jump' : 'slide', model: pattern, spansRoad: true })
    if (jump) crystals(at, [0], 0, true)
    else crystals(at + 12, [-1, 0, 1], 0)
  }
}
crystals(375, [0, 0, 0], 9)
crystals(1919, [0, 0, 0], 12)
crystals(3386, [0, 0, 0, 0], 13)
crystals(905, [-1, 0, 1, 1], 10)
crystals(1260, [1, 0, -1, -1, 0], 10)
crystals(1614, [0, -1, 0, 1], 12)
crystals(2190, [0, -1, -1], 10)
crystals(2510, [1, 0, -1, 0], 10)
crystals(2980, [1, 1, 0, -1], 11)
crystals(3146, [0, 0, 0], 10)
crystals(3960, [0, 0, 0], 10)
export const route = course.sort((a, b) => a.at - b.at)
// Round the corner in the runner's frame. The integral of a linear steering
// ramp keeps the road tangent continuous at both ends of the bend.
export function cornerAt(d) {
  for (const [at, dir] of turns) {
    const z = at - d
    if (z > -25 && z < 110) return [z, dir * Math.min(1, (110 - z) / 45)]
  }
  return [0, 0]
}
const elbow = (x) => (x <= 0 ? 0 : x >= 50 ? x - 25 : (x * x) / 100)
export function cornerX(z, t, dir) {
  const lead = 25 - t,
    tangent = Math.min(1, Math.max(0, lead / 50))
  return dir * 0.94 * (elbow(lead + z) - elbow(lead) - z * tangent)
}
export const cornerShader = `
  uniform vec2 uCorner;
  uniform float uHeight;
  float elbow(float x){return x<=0.?0.:x>=50.?x-25.:x*x/100.;}
  float cornerX(float z){
    float lead=25.-uCorner.x;
    return uCorner.y*.94*(elbow(lead+z)-elbow(lead)-z*clamp(lead/50.,0.,1.));
  }
`
export const rainAt = (d) =>
  Math.max(
    0,
    ...[
      [1140, 1560],
      [1890, 2390],
      [3310, 3720]
    ].map(([a, b]) => Math.min(1, (d - a) / 62, (b - d) / 80))
  )

export const split = 780,
  merge = 920
export const forkShape = (d) => {
  if (d <= split || d >= merge) return 0
  const f = Math.min(1, (d - split) / 32, (merge - d) / 32)
  return f * f * (3 - 2 * f)
}
// Separate horizontally before lifting the viaduct away from the street.
export const forkHeight = d => 6 * Math.max(0, Math.min(1, (d-split-18)/18, (merge-d-18)/23))
export const drops = [
  [368, 400, 11],
  [1908, 1960, 14],
  [3372, 3440, 21]
]
export const dropAt = (d) => drops.find(([a, b]) => d >= a && d < b)

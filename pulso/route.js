// Metres from the starting line. Road sections, scenery, signs and hazards share this axis.
export const finish = 3200
export const districts = [
  { start: 0, name: 'Vila Aurora', sign: 'VILA AURORA', phase: 0 },
  { start: 400, name: 'Rodovia RJ-106', sign: 'RJ-106', phase: 0 },
  { start: 920, name: 'Parque dos Lagos', sign: 'PARQUE', phase: 1 },
  { start: 1280, name: 'Ponte da Lagoa', sign: 'PONTE DA LAGOA', phase: 1 },
  { start: 1640, name: 'Centro', sign: 'CENTRO', phase: 1 },
  { start: 2180, name: 'Porto Velho', sign: 'PORTO VELHO', phase: 2 },
  { start: 2520, name: 'Praia do Sol', sign: 'PRAIA DO SOL', phase: 2 },
  { start: 3000, name: 'Píer do Farol', sign: 'FAROL', phase: 2 }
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
  [2670, 9, 0],
  [2820, -8, 0],
  [2920, 13, 0],
  [3000, 0, 0],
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
  [756, 'c.t'],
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
  [1942, '.tc'],
  [2004, 'v.t'],
  [2078, 'gantry'],
  [2142, 'cb.'],
  [2233, 'pipes'],
  [2300, '.vv'],
  [2364, 'gate'],
  [2426, 'v.c'],
  [2482, 'works'],
  [2575, 'tb.'],
  [2640, 'gantry'],
  [2705, 'c.v'],
  [2766, 'logs'],
  [2830, '.tc'],
  [2890, 'gate'],
  [2954, 'vt.'],
  [3054, 'works'],
  [3124, 's.s']
]
const vehicle = { c: 'car', t: 'taxi', v: 'van', b: 'bus', s: 'trailer' }
const course = []
function crystals(start, lanes, spacing, air = false) {
  lanes.forEach((lane, i) => course.push({ at: start + i * spacing, lane, kind: 'gem', air }))
}
crystals(29, [0, 0, 0], 9)
for (const [at, pattern] of encounters) {
  if (pattern.includes('.')) {
    for (const [i, code] of [...pattern].entries()) {
      if (code === '.') crystals(at - 5, [i - 1, i - 1], 10)
      else course.push({ at, lane: i - 1, kind: 'wall', model: vehicle[code] })
    }
  } else {
    const jump = ['works', 'logs', 'pipes'].includes(pattern)
    course.push({ at, lane: 0, kind: jump ? 'jump' : 'slide', model: pattern, spansRoad: true })
    if (jump) crystals(at, [0], 0, true)
    else crystals(at + 12, [-1, 0, 1], 0)
  }
}
crystals(372, [-1, 0, 1], 9)
crystals(905, [-1, 0, 1, 1], 10)
crystals(1260, [1, 0, -1, -1, 0], 10)
crystals(1614, [0, -1, 0, 1], 12)
crystals(2190, [0, -1, -1], 10)
crystals(2510, [1, 0, -1, 0], 10)
crystals(2980, [1, 1, 0, -1], 11)
crystals(3146, [0, 0, 0], 10)
export const route = course.sort((a, b) => a.at - b.at)

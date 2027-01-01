import * as THREE from 'three'
import { Block, pink, mint, white, orange, gold, glass, steel, vehicle } from './models.js'
import { attacks, rainAt } from './route.js'

export function hazardGeometry(model) {
  const b = new Block()
  if (model === 'door') {
    // Origin on the hinge, rotating from parallel with the car to across the lane.
    b.box(0, 0.83, 0.97, 0.13, 0.82, 1.94, pink)
    b.box(0, 1.47, 0.97, 0.09, 0.52, 1.94, glass)
    b.box(0, 1.14, 0.97, 0.16, 0.11, 1.99, gold)
    b.box(0, 1.02, 1.92, 0.17, 1.46, 0.09, orange)
  } else {
    for (let i = 0; i < 24; i++) {
      const point = (k) => [1.09 * Math.sin((k * Math.PI) / 12), 0.078, 1.09 * Math.cos((k * Math.PI) / 12)]
      b.beam(point(i), point(i + 1), 0.085, orange)
    }
    for (const s of [-1, 1]) {
      b.beam([s * 0.67, 0.07, -0.67], [-s * 0.67, 0.07, 0.67], 0.1, pink)
      b.beam([s * 0.76, 0.36, 0], [0, 1.84, 0], 0.085, orange)
      b.beam([s * 0.76, 0.36, 0], [0, 0.36, 0], 0.085, orange)
    }
    b.box(0, 1.11, 0, 0.09, 0.55, 0.09, white)
    b.box(0, 0.62, 0, 0.12, 0.13, 0.12, white)
  }
  const geo = b.geometry()
  geo.computeBoundingBox()
  return geo
}

function aircraft(b) {
  b.stone(0, 0, 0, 1.7, 0.55, 2.9, glass)
  b.stone(0, 0.35, -0.72, 0.81, 0.53, 1.26, mint)
  for (const s of [-1, 1]) {
    b.face(steel, [0, 0, -2.5], [s * 5, 0.54, 1.8], [s * 1.5, 0, 1.3])
    b.beam([0, 0, -2.5], [s * 5, 0.54, 1.8], 0.11, pink)
    b.beam([s * 0.85, 0, 0.87], [s * 1.52, 1.76, 2.2], 0.19, gold)
    b.box(s * 2.22, -0.17, 1, 0.48, 0.49, 2.15, steel)
    b.box(s * 2.22, -0.17, -0.1, 0.3, 0.29, 0.09, orange)
  }
}
function rocket(b) {
  b.cone(0, -0.7, 0, 0.015, 0.2, 0.51, orange, 8)
  b.cone(0, -0.19, 0, 0.2, 0.2, 1.02, white, 8)
  b.cone(0, 0.83, 0, 0.19, 0.02, 1.56, pink, 8)
  for (const s of [-1, 1]) b.face(gold, [0, 0.1, 0], [s * 0.48, 1.12, 0], [0, 0.87, 0])
}

// One reusable set of 3D actors. The warning and impact are anchored to the
// same route event, so slowing down after a collision cannot desync the hit.
export function createStreetLife(scene, material) {
  function model(build) {
    const b = new Block()
    build(b)
    const mesh = new THREE.Mesh(b.geometry(), material)
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  }
  const ship = model(aircraft),
    missile = model(rocket)
  const launcher = model((b) => {
    vehicle(b, 'van', 0, 0)
    b.box(0, 2.9, 2.5, 1.34, 0.66, 2.7, orange)
    for (const s of [-1, 1]) b.box(s * 0.38, 2.91, 1.05, 0.54, 0.54, 0.27, glass)
  })
  const crossCar = model((b) => vehicle(b, 'taxi', 0, 0))
  const intersections = [50, 390, 1670, 2030, 2150, 2310, 2470, 2650, 2870]
  const rain = new THREE.BufferGeometry()
  const drops = new THREE.BufferAttribute(new Float32Array(720 * 6), 3)
  drops.setUsage(THREE.DynamicDrawUsage)
  rain.setAttribute('position', drops)
  const shower = new THREE.LineSegments(
    rain,
    new THREE.LineBasicMaterial({ color: 0xb8e9ff, transparent: true, depthWrite: false })
  )
  shower.frustumCulled = false
  scene.add(shower)
  function update(d, t, x, y) {
    const wet = rainAt(d)
    shower.visible = wet > 0
    if (wet) {
      shower.material.opacity = 0.48 * wet
      for (let i = 0; i < drops.count / 2; i++) {
        const z = ((i * 3.413 + d) % 49) - 44
        const h = 16 - ((i * 1.317 + t * (21 + (i % 7))) % 16)
        const u = ((i * 7.151 + h * 0.23 + Math.sin(i * 53) * 6 + 26) % 26) - 13
        drops.setXYZ(2 * i, u, h, z)
        drops.setXYZ(2 * i + 1, u - 0.115, h - 0.5, z + 0.52)
      }
      drops.needsUpdate = true
    }
    const cross = intersections.find((a) => a > d + 9 && a < d + 69)
    crossCar.visible = !!cross
    if (cross) {
      const z = cross - d,
        side = cross % 40 === 10 ? 1 : -1
      crossCar.rotation.y = (side * Math.PI) / 2
      crossCar.position.set(x(z) + side * (z - 38) * 0.58, y(z), -z)
    }
    ship.visible = launcher.visible = missile.visible = false
    for (const [at, l] of attacks) {
      const z = at - d
      if (z < -23 || z > 99) continue
      const van = at === 2004 || at === 3710
      const progress = 1 - Math.max(0, Math.min(1, z / 86))
      const originZ = van ? z + 23 - progress * 32 : z + 23 - progress * 19
      const originX = van ? -4.95 : Math.sin(z * 0.054) * 5
      const source = van ? launcher : ship
      source.visible = originZ > -10
      source.position.set(x(originZ) + originX, y(originZ) + (van ? 0 : 7.4 + z * 0.066), -originZ)
      source.rotation.z = van ? 0 : Math.cos(z * 0.054) * 0.26
      if (z > 0 && z <= 86) {
        missile.visible = true
        const k = 1 - progress,
          dz = z + 23 * k
        missile.position.set(
          x(dz) + originX * k + l * 2.6 * progress,
          y(dz) + 0.38 + (van ? 2.8 : 12.63) * k + Math.sin(progress * Math.PI) * (van ? 6 : 2),
          -dz
        )
        missile.rotation.x = -0.52
      }
    }
  }
  return update
}

import { wire } from './wire.js'
import * as THREE from 'three'
import { Block, vehicle, ink, steel, glass, mint, pink, gold, white, teal, orange } from './models.js'
import { finish, districts, cornerShader } from './route.js'
import { forkBlock, irregularBlock, roadWarnings } from './blocks.js'

const { sin, cos, PI } = Math
const rand = (n) => {
  const k = sin(n * 43.11 + 3.2) * 951.187
  return k - Math.floor(k)
}
const pick = (n, values) => values[Math.floor(rand(n) * values.length)]
const accents = [mint, pink, gold, 0xa58bff, 0xf68766]
const asphalt = 0x211934,
  pavement = 0x4b4266,
  grass = 0x193d4b,
  sand = 0xcf897e
const both = [-1, 1]
const junctions = new Set([50, 190, 310, 390, 1670, 1770, 1930, 2030, 2150, 2310, 2470, 2650, 2870])
const gateways = new Map(districts.map((s, i) => [s.start + 10, [s.sign, i]]))
gateways.set(finish - 10, ['CHEGADA', districts.length])
const wheel = { x: -23, z: 2750, radius: 14.2, y: 16.41 }

// The same road deformation is applied to the kerb, buildings and water.
// All the city geometry uses fixed map positions. Only the camera origin moves.
const bend = cornerShader + `
  uniform float uBend, uHill, uDist, uShift;
  varying float ahead;
  vec3 onRoad(vec3 p){
    ahead = p.z - uDist;
    float f = clamp(ahead / 110.,0.,1.);
    float g = clamp(ahead / 115.,0.,1.);
    return vec3(p.x - uShift + uBend*f*f + cornerX(ahead),p.y + uHill*g*g - uHeight,-ahead);
  }
`
const streetMotion = `
  attribute float motion;
  uniform float uTime;
  vec3 moveObject(vec3 p){
    if(motion == 0.) return p;
    if(motion == 1.) p.x += (uDist - 1760.)*.32;
    if(motion == 2.) p.y += sin(uTime*1.7 + p.z*.12)*.13;
    if(motion >= 3.){
      // Rotate the rim and spokes. Cabins follow the hub but remain upright.
      float a = (uDist - 2700.)*.005;
      vec2 hub = vec2(${wheel.x}.,${wheel.y});
      float i = (motion - 4.) * 3.14159265 / 12.;
      vec2 r = motion == 3. ? p.xy - hub : ${wheel.radius}*vec2(sin(i),cos(i));
      p.xy += mat2(cos(a),sin(a),-sin(a),cos(a))*r - r;
    }
    return p;
  }
`
function wireMaterial(uniforms, obstacle = false) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexColors: true,
    side: THREE.DoubleSide,
    defines: obstacle ? { OBSTACLE: 1 } : {},
    vertexShader:
      bend +
      (obstacle ? '' : streetMotion) +
      `
      attribute vec4 contour;
      varying vec3 localPoint;
      varying vec3 pigment;
      varying vec3 edges;
      varying float pen;
      void main() {
        // Lift dark paints for narrow strokes without changing their hue.
        pigment = color / max(.04,max(color.r,max(color.g,color.b)));
        localPoint=position;
        edges = contour.xyz;
        pen = contour.w;
        #ifdef OBSTACLE
          vec3 p = vec3(position.xy,-position.z);
          ahead = -(modelMatrix * vec4(p,1.)).z;
        #else
          vec3 p = onRoad(moveObject(position));
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader:
      wire +
      `
      varying float ahead;
      varying vec3 localPoint;
      varying vec3 pigment;
      varying vec3 edges;
      varying float pen;
      uniform float uPulse;
      void main() {
        vec3 scale = max(sqrt(dFdx(edges)*dFdx(edges) + dFdy(edges)*dFdy(edges)),vec3(.000001));
        vec3 d = edges / scale;
        d.xy = min(d.xy,(1.-edges.xy)/scale.xy);
        float px = min(d.x,min(d.y,d.z));
        float weight = pen / 255.;
        float detail = smoothstep(.46,1.,weight);
        float metres = max(ahead,0.);
        #ifdef OBSTACLE
          // Readable silhouettes a full second ahead at peak speed.
          float width = .92 + .34 * detail;
          float value = .92 + .42 * weight;
          float fade = 1. - smoothstep(36.,122.,metres);
        #else
          float width = .95 + .23 * detail;
          float value = .37 + .54 * weight + .035 * uPulse * detail;
          float fade = exp(-.006*metres);
        #endif
        float coverage = 1. - smoothstep(width*uDpr-.58,width*uDpr+.58,px);
        if (pen > 254.5) {
          // Lettering already consists of individual pen strokes.
          coverage = 1.;
          fade = 1. - smoothstep(36.,104.,metres);
          value = 1.;
        }
        if (metres > 190.) discard;
        vec3 base = uRoad*.64 + pigment*(.03 + .07*weight);
        vec3 n=normalize(cross(dFdx(localPoint),dFdy(localPoint)));
        #ifdef OBSTACLE
          base += pigment*(.10 + .17*detail)*(.72+.28*n.y);
        #else
          // Fade the bottom of each facade into the street. Pick up the
          // opposite bank of neon light along the roofline.
          float height=smoothstep(.2,13.,localPoint.y);
          vec3 bounce=mix(uCyan,uNeon,.5+.5*n.x);
          base += bounce*(.03+.105*height)*(.5+.5*abs(n.x));
          base += uSkyMid*.16*max(0.,n.y);
          base *= .76+.24*smoothstep(0.,2.,localPoint.y);
          if(pen<254.5) value*=1.-.34*smoothstep(12.,61.,metres);
        #endif
        vec3 lines = mix(base,pigment*value,coverage*fade);
        gl_FragColor = vec4(haze(lines,metres),1.);
      }`
  })
}

function water(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader:
      bend +
      `
      varying vec2 world;
      void main() {
        world = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(onRoad(position),1.);
      }`,
    fragmentShader:
      wire +
      `
      varying vec2 world;
      varying float ahead;
      uniform float uTime, uPulse;
      void main() {
        if(abs(world.y-2766.)<27. && abs(world.x)<4.7) discard;
        float distanceToEye = length(vec2(world.x,ahead));
        float wave = sin(world.x*.59+world.y*.11+uTime*1.24)
                   + .44*sin(world.x*1.44-world.y*.32-uTime*1.57);
        float row = world.y + .24*wave;
        float ripple = repeatStroke(row*.72,.94);
        float facet = repeatStroke(world.x*.26 + .08*sin(world.y*.53+uTime),.78);
        float broken = smoothstep(-.5,.6,sin(world.x*1.45 + floor(row*2.+.5)*23.5+uTime));
        float reflection = exp(-abs(world.x + wave*1.45)/(4.+distanceToEye*.10));
        vec3 sea = mix(vec3(.04,.30,.41),uSkyMid,.45 + .11*wave);
        vec3 lines = vec3(.19,.85,1.)*(ripple*(.36 + .11*wave) + .10*facet);
        lines += repeatStroke(row*2.,1.05)*broken*(.54*uCyan + .88*reflection*uGold);
        lines += ripple*broken*reflection*uGold;
        float surf = world.x-14.55 + sin(world.y*.34+uTime)*.40;
        float foam = repeatStroke(surf*.61 + uTime*.37,1.2);
        if(world.y>2520. && world.y<3000. && world.x>12.) {
          lines += mix(uCyan,vec3(1.),.58)*foam*(1.-smoothstep(0.,6.,surf));
        }
        lines *= (1.-smoothstep(12.,105.,distanceToEye))*(1.+.09*uPulse);
        gl_FragColor = vec4(haze(sea*.70 + lines,distanceToEye),1.);
      }`
  })
}

function ground(b, side, z, width, color, edge = 4.58, y = -0.04) {
  b.box(side * (edge + width / 2), y - 0.44, z, width, 0.88, 20, color)
}
function pavementStrip(b, s, z, w = 2.5) {
  ground(b, s, z, w, pavement, 4.58, 0.135)
  b.box(s * 4.67, 0.094, z, 0.18, 0.19, 20, 0xafa1bd)
  for (let i = -8; i <= 8; i += 4) b.box(s * (4.58 + w / 2), 0.143, z + i, w, 0.01, 0.036, steel)
}
function railing(b, s, z, light = mint) {
  b.box(s * 4.8, 0.55, z, 0.17, 0.19, 20, steel)
  b.box(s * 4.8, 0.91, z, 0.13, 0.09, 20, light)
  for (let i = -8; i < 10; i += 4) b.box(s * 4.8, 0.46, z + i, 0.15, 0.92, 0.15, steel)
}
function lamp(b, s, z, h = 6.4) {
  const x = s * 5.34
  b.box(x, 0.49, z, 0.34, 0.98, 0.36, steel)
  b.box(x, h / 2, z, 0.115, h, 0.125, ink)
  b.beam([x, h - 0.78, z], [x - s * 0.83, h, z], 0.12, ink)
  b.box(x - s * 1.37, h, z, 1.2, 0.15, 0.29, steel)
  b.box(x - s * 1.37, h - 0.125, z, 1.14, 0.11, 0.24, white)
  b.box(x, 1.27, z, 0.154, 0.14, 0.154, gold)
}
function signal(b, s, z) {
  const x = 5.2 * s
  b.box(x, 2.8, z, 0.16, 5.6, 0.16, steel)
  b.box(x - s * 1.36, 5.5, z, 2.84, 0.14, 0.16, steel)
  b.box(2.6 * s, 5, z, 0.68, 1.66, 0.42, ink)
  for (let i = 0; i < 3; i++)
    b.stone(2.6 * s, 5.51 - i * 0.51, z - 0.24, 0.244, 0.24, 0.085, [0x69325a, 0x664535, 0x69ffd1][i])
  b.box(x, 3.63, z, 0.94, 0.72, 0.24, ink)
  b.box(x, 3.63, z - 0.14, 0.57, 0.18, 0.1, pink)
}
function intersection(b, z, waterfront) {
  for (let i = -4; i <= 4; i++) b.box(i * 0.92, 0.023, z - 6.25, 0.5, 0.024, 2.34, 0xcac1c8)
  b.box(0, 0.019, z - 8.5, 8.4, 0.03, 0.14, white)
  for (const s of both) {
    if (s > 0 && waterfront) continue
    ground(b, s, z, 56, pavement)
    b.box(s * 32, 0, z, 55, 0.025, 9.5, asphalt)
    for (let i = 0; i < 9; i++) b.box(s * (7 + i * 5), 0.02, z, 2.1, 0.027, 0.09, gold)
    signal(b, s, z - 7.9)
    // Park along the far kerb, facing down the cross street.
    for (let i = 0; i < 3; i++) {
      const first = b.positions.length
      vehicle(b, i === 1 ? 'taxi' : 'car', 0, 0)
      for (let k = first; k < b.positions.length; k += 3) {
        const [x, d] = [b.positions[k], b.positions[k + 2]]
        b.positions[k] = s * (8 + i * 6 + d)
        b.positions[k + 2] = z + 5.85 - s * x
      }
    }
  }
}
function sign(b, z, label, index) {
  const end = index === districts.length,
    start = !index
  if (end) z = finish
  const span = 10.65,
    accent = end || start ? gold : index % 2 ? mint : pink
  if (start) {
    // A roadside nameplate keeps the sky open behind the title.
    b.box(5.84, 1.71, z + 5, 0.14, 3.42, 0.14, ink)
    b.box(5.84, 3.58, z + 5, 4.01, 0.9, 0.2, 0x123e51)
    b.text(label, 5.84, 3.58, z + 4.88, 0.344, white)
    b.box(5.84, 3.13, z + 5, 4.01, 0.06, 0.22, mint)
  }
  if (!start) {
    for (const s of both) {
      b.box(s * 5.18, 3.88, z, 0.31, 7.76, 0.35, ink)
      b.box(s * 5.18, 3.76, z - 0.2, 0.085, 7.51, 0.055, accent)
      b.beam([s * 5.18, 4.83, z], [s * 3.55, 6.54, z], 0.17, steel)
      b.box(s * 4.41, 6.18, z, 0.52, 1.52, 0.28, ink)
      for (let j = 0; j < 3; j++) b.box(s * 4.41, 5.74 + j * 0.43, z - 0.15, 0.28, 0.22, 0.04, accent)
    }
    b.box(0, 7.04, z, span, 0.22, 0.38, steel)
    b.box(0, 6.26, z, 8.12, 1.88, 0.4, end ? 0x9d285b : 0x123e51)
    for (const s of both) {
      b.box(0, 6.26 + s * 0.87, z - 0.214, 7.99, 0.053, 0.04, accent)
      b.box(s * 3.98, 6.26, z - 0.214, 0.055, 1.73, 0.04, accent)
    }
    b.text(label, 0, 6.26, z - 0.244, Math.min(1, 7.3 / label.length), white)
  }
  if (end || start) {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 22; i++)
        b.box((i - 10.5) * 0.38, 0.028, z + 0.38 * (j - 1), 0.38, 0.035, 0.38, (i + j) % 2 ? white : ink)
  }
}

function tree(b, x, z, h, kind = 'shade') {
  const lean = sin(z) * 0.51
  const top = x + lean
  b.beam([x, 0, z], [top, h * 0.84, z], 0.18 + h * 0.018, 0x372236)
  if (kind === 'pine') {
    for (let j = 0; j < 3; j++)
      b.cone(x, h * (0.18 + j * 0.21), z, h * (0.31 - j * 0.05), 0, h * 0.55, [0x112d42, 0x174454, 0x216466][j], 6)
  } else if (kind === 'palm') {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + z,
        dx = cos(a) * h * 0.49,
        dz = sin(a) * h * 0.49
      const root = [top, h * 0.82, z],
        end = [top + dx, h * (0.64 + 0.19 * sin(i * 17)), z + dz]
      const mid = [top + dx * 0.46, h * (0.93 + 0.07 * sin(i * 17)), z + dz * 0.46]
      for (const s of both) {
        const p = [mid[0] - s * dz * 0.126, mid[1] - 0.25, mid[2] + s * dx * 0.126]
        const color = s > 0 ? 0x16616a : 0x193951
        b.face(color, root, p, mid)
        b.face(color, end, mid, p)
      }
    }
  } else {
    const bloom = rand(x + z) > 0.79
    b.stone(top, h * 0.75, z, h * 0.39, h * 0.4, h * 0.41, bloom ? 0x952b69 : 0x164251)
    b.stone(top - 0.85, h * 0.92, z - 0.34, h * 0.27, h * 0.28, h * 0.31, bloom ? 0xca4379 : 0x1c7072)
    b.stone(top + 1, h * 0.65, z + 0.24, h * 0.26, h * 0.24, h * 0.28, bloom ? 0x752e72 : 0x17575e)
  }
}

function house(b, s, z, seed) {
  const h = rand(seed) > 0.63 ? 6.1 : 3.42
  const x = s * (12 + rand(seed + 1) * 2)
  const wall = pick(seed + 3, [0x855179, 0x625791, 0x36677e, 0x9d5b75, 0x695077])
  const roof = pick(seed + 4, [0x9c3559, 0x30516b, 0x502962, 0xa74a52])
  const ridge = h + 1.94,
    accent = pick(seed + 5, accents)
  b.box(x, h / 2, z, 7.6, h, 8, wall)
  // Road-facing gable with twin roof planes, fascia, chimney and attic vent.
  for (const i of both) {
    const X = x + i * 3.8
    b.face(wall, [X, h, z - 4], [X, h, z + 4], [X, ridge, z])
    b.face(
      roof,
      [x - 4.22, h - 0.18, z + i * 4.55],
      [x + 4.22, h - 0.18, z + i * 4.55],
      [x + 4.22, ridge, z],
      [x - 4.22, ridge, z],
      i === 1 ? 0.7 : 1
    )
    b.beam([x - s * 4.22, h - 0.18, z + i * 4.55], [x - s * 4.22, ridge, z], 0.092, accent)
    b.box(x, h - 0.18, z + i * 4.55, 8.5, 0.13, 0.09, ink)
  }
  b.box(x + s * 1.9, h + 1.4, z + 1, 0.82, 2.55, 0.85, ink)
  b.box(x - s * 3.82, h + 0.67, z, 0.065, 0.6, 0.66, glass)
  for (let j = 0; j < (h > 4 ? 2 : 1); j++) {
    for (let k = -1; k <= 1; k++) {
      const y = 1.81 + j * 2.74,
        X = x - s * 3.84,
        Z = z + k * 2.62
      const light = rand(seed + k + 9 * j) > 0.41 ? 0xffb971 : 0x517098
      if (!k && !j) {
        b.box(X, 1.31, Z, 0.12, 2.55, 1.45, ink)
        b.box(X - s * 0.075, 1.91, Z, 0.05, 0.62, 0.83, gold)
      } else {
        b.box(X, y, Z, 0.12, 1.55, 1.65, ink)
        b.box(X - s * 0.065, y, Z, 0.035, 1.28, 1.37, light)
        b.box(X - s * 0.096, y, Z, 0.04, 1.39, 0.08, ink)
        b.box(X - s * 0.096, y, Z, 0.04, 0.07, 1.48, ink)
      }
      b.box(x + 2.45 * k, y, z - 4.04, 1.42, 1.41, 0.08, ink)
      b.box(x + 2.45 * k, y, z - 4.09, 1.16, 1.18, 0.05, light)
      b.box(x + 2.45 * k, y, z - 4.125, 0.07, 1.24, 0.03, ink)
    }
  }
  b.box(x - s * 4.32, 2.87, z, 1.9, 0.15, 3.84, roof)
  b.box(x - s * 5.23, 2.79, z, 0.13, 0.16, 3.89, accent)
  for (const i of both) {
    b.box(x - s * 5.08, 1.4, z + i * 1.67, 0.12, 2.8, 0.13, white)
    b.box(s * 7.22, 0.55, z + i * 2.81, 0.17, 1.1, 3.48, wall)
    b.box(s * 7.22, 1.11, z + i * 2.81, 0.24, 0.12, 3.56, accent)
  }
  b.box((x - s * 4) / 2 + s * 3.5, 0.065, z, Math.abs(x) - 10.4, 0.13, 1.79, pavement)
}

function tower(b, s, z, x, h, w, d, seed, shop = false) {
  const accent = pick(seed + 1, accents),
    dark = pick(seed, [0x272347, 0x353059, 0x202a4a, 0x3e294f])
  const face = x - (s * w) / 2
  b.box(x, h / 2, z, w, h, d, dark)
  b.box(x, h + 0.11, z, w + 0.12, 0.25, d + 0.12, accent)
  const bands = rand(seed + 2) > 0.47
  for (let y = 5, floor = 0; y < h - 1; y += 3.05, floor++) {
    const c = floor % 4 === 0 ? 0x49416b : glass
    b.box(face - s * 0.04, y, z, 0.12, 1.54, d - 0.66, c)
    b.box(x, y, z - d / 2 - 0.04, w - 0.64, 1.54, 0.12, c)
    if (bands) b.box(x, y - 1.18, z, w + 0.54, 0.17, d + 0.54, steel)
    for (let j = -2; j <= 2; j++) {
      const lit = rand(seed + floor * 41 + j)
      if (lit > 0.62) {
        const color = lit > 0.87 ? gold : accent
        b.box(face - s * 0.115, y, z + j * d * 0.18, 0.05, bands ? 0.24 : 1.22, d * 0.12, color)
      } else if (lit < 0.25)
        b.box(x + j * w * 0.176, y, z - d / 2 - 0.115, w * 0.119, 1.14, 0.04, lit < 0.12 ? 0x978ab4 : accent)
    }
  }
  b.box(face - s * 0.11, h / 2, z - d / 2, 0.14, h, 0.14, accent)
  if (rand(seed + 8) > 0.47) {
    b.box(x, h + 0.92, z, w * 0.59, 1.8, d * 0.65, steel)
    b.box(x, h + 3.6, z, 0.13, 5.7, 0.12, ink)
    b.box(x, h + 6.5, z, 0.28, 0.38, 0.28, pink)
  }
  if (shop) {
    b.box(face - s * 0.14, 1.6, z, 0.3, 3.1, d - 0.35, 0x41618b)
    for (let i = -2; i <= 2; i++) b.box(face - s * 0.33, 1.58, z + i * d * 0.2, 0.2, 3.12, 0.18, ink)
    b.box(face - s * 0.72, 3.19, z, 1.81, 0.32, d + 0.44, accent)
    b.box(face - s * 1.6, 3.14, z, 0.1, 0.12, d + 0.49, white)
    b.box(face - s * 0.33, 4.25, z - d / 2 - 0.32, 3.42, 1.37, 0.39, ink)
    b.text(
      pick(seed + 2, ['BAR', 'CAFE', 'HOTEL', 'LUA', 'SUL', 'CINE']),
      face - s * 0.33,
      4.25,
      z - d / 2 - 0.53,
      0.59,
      accent
    )
  }
}

function fuelStation(b, z) {
  b.box(-14, 0.02, z, 18, 0.06, 34, pavement)
  b.box(-14, 5.7, z, 14, 0.66, 27, 0xdc425b)
  b.box(-14, 5.4, z, 14.14, 0.14, 27.15, gold)
  for (const i of [-1, 0, 1]) {
    b.box(-14, 2.8, z + i * 9, 0.55, 5.6, 0.56, white)
    b.box(-11, 1.13, z + i * 9, 1.18, 2.26, 1.11, orange)
    b.box(-11, 1.62, z + i * 9, 1.21, 0.65, 1.14, ink)
    b.box(-11, 1.63, z + i * 9, 1.24, 0.34, 1.16, mint)
  }
  b.box(-7.6, 4.51, z - 14, 0.27, 9, 0.31, steel)
  b.box(-7.6, 8, z - 14, 4.4, 1.8, 0.4, 0xb33153)
  b.text('POSTO', -7.6, 8, z - 14.24, 0.7, white)
  vehicle(b, 'van', -9, z - 9)
}

function viaduct(b, z, train) {
  for (const s of both) {
    b.box(s * 7.3, 3.6, z, 1.5, 7.2, 4.5, steel)
    b.beam([s * 7.3, 3.86, z], [s * 4.65, 7.3, z], 0.74, steel)
    b.box(s * 7.3, 3.55, z - 2.3, 0.13, 7, 0.06, mint)
  }
  b.box(0, 7.6, z, 83, 1.42, 6.2, 0x302c52)
  b.box(0, 8.18, z, 83, 0.15, 6.26, pink)
  b.box(0, 6.91, z, 83, 0.13, 6.26, steel)
  if (train) {
    b.animate(1, () => {
      for (let i = -2; i <= 2; i++) {
        b.box(i * 12, 9.92, z, 11.87, 2.97, 3, 0x9091b2)
        b.box(i * 12, 9, z, 11.89, 0.31, 3.07, pink)
        for (let j = -3; j <= 3; j++) b.box(i * 12 + j * 1.56, 10.26, z - 1.55, 1.17, 1.04, 0.15, j % 2 ? glass : gold)
      }
    })
  } else {
    for (let i = -12; i <= 12; i++) b.box(i * 2.6, 8.89, z - 3, 0.14, 1.2, 0.13, steel)
    b.box(0, 9.42, z - 3, 75, 0.11, 0.12, steel)
  }
}
function tunnel(b, z) {
  b.box(0, 13, z, 41, 10, 20, 0x292444)
  for (const s of both) {
    b.box(s * 8.74, 4, z, 5, 8, 20, 0x423559)
    b.box(s * 5.91, 0.53, z, 0.68, 1.06, 20, ink)
    b.box(s * 5.56, 0.99, z, 0.085, 0.12, 20, gold)
    b.beam([s * 6.18, 5.2, z], [s * 3.46, 7.94, z], 20, steel, 0.44)
    for (const i of [-6, 4]) {
      b.box(s * 6.13, 3.64, z + i, 0.11, 0.26, 7.57, pink)
      b.box(s * 2.83, 7.92, z + i, 0.28, 0.16, 6.5, white)
      b.box(s * 5.62, 3.32, z + i, 0.31, 6.61, 0.39, ink)
      b.beam([s * 5.62, 5.2, z + i], [s * 3.1, 7.68, z + i], 0.29, ink)
    }
  }
  if (z === 690) {
    b.box(0, 8.47, z - 10.15, 12.74, 0.14, 0.19, mint)
    b.text('SERRA', 0, 10, z - 10.15, 1.16, gold)
  }
}
function sailboat(b, x, z, scale) {
  b.animate(2, () => sails(b, x, z, scale))
}
function sails(b, x, z, scale) {
  const h = scale * 5.8
  b.box(x, -0.76, z, scale * 3.67, 0.72, scale * 1.36, ink)
  b.box(x, -0.42, z, scale * 3.78, 0.13, scale * 1.39, white)
  b.box(x, h / 2 - 0.41, z, 0.078, h, 0.08, steel)
  b.face(white, [x - 0.08, 0.05, z], [x - 0.08, h - 0.49, z], [x - h * 0.31, 0.08, z])
  b.face(pink, [x + 0.08, 0.04, z], [x + 0.08, h * 0.72, z], [x + h * 0.29, 0.09, z])
  b.face(gold, [x, h - 0.16, z], [x, h + 0.41, z], [x + 0.87, h + 0.05, z])
}
function bridge(b, z) {
  for (const s of both) {
    b.beam([s * 6, 0.02, z], [s * 3.78, 29, z], 1.06, 0x887eb0)
    b.beam([s * 5.45, 1, z - 0.61], [s * 3.25, 29, z - 0.61], 0.12, mint)
    b.box(s * 3.78, 29.36, z, 0.37, 0.77, 0.37, orange)
    for (let i = 1; i <= 7; i++)
      for (const direction of both) {
        const y = 14 + i * 2
        b.beam([s * (6 - y * 0.076), y, z], [s * 5.17, 0.58, z + direction * i * 8], 0.097, i % 2 ? white : mint)
      }
  }
  b.box(0, 12, z, 10.36, 1.25, 1.66, 0x736b9a)
  b.box(0, 11.43, z, 10, 0.14, 1.89, mint)
  b.box(0, 28.5, z, 8.35, 1.14, 1.05, steel)
}
function clockTower(b, x, z) {
  b.box(x, 9, z, 7.6, 18, 7.6, 0x924b66)
  for (const h of [1, 10, 16, 18]) b.box(x, h, z, 8.13, 0.42, 8.13, gold)
  b.cone(x, 18, z, 5.6, 0.2, 9, teal, 4)
  b.box(x, 27.7, z, 0.14, 1.4, 0.14, gold)
  for (let i = 0; i < 12; i++) {
    const p = (a) => [x + 2.12 * sin((a * PI) / 6), 13.1 + 2.12 * cos((a * PI) / 6), z - 3.88]
    b.face(gold, p(i), p(i + 1), [x, 13.1, z - 3.88])
  }
  for (const end of [
    [x + 1.3, 13.95, z - 4],
    [x, 14.78, z - 4]
  ])
    b.beam([x, 13.1, z - 4], end, 0.16, ink)
  for (const s of both) b.box(x + s * 2.7, 5, z - 3.88, 0.88, 6.11, 0.12, glass)
}
function crane(b, x, z) {
  for (const s of both) b.beam([x + s * 3, 0, z], [x, 11, z], 0.63, orange)
  b.box(x, 14, z, 0.82, 12, 0.72, gold)
  b.box(x + 2.8, 17, z, 17.6, 0.75, 0.95, orange)
  b.beam([x, 20, z], [x + 11.53, 17, z], 0.16, gold)
  b.beam([x, 20, z], [x - 6, 17, z], 0.16, gold)
  b.box(x + 9, 13, z, 0.088, 8, 0.1, ink)
  b.box(x + 9, 9, z, 0.65, 0.64, 0.35, gold)
  b.box(x + 1.1, 15.3, z, 2.22, 2.15, 2.6, 0xde5049)
  b.box(x + 1.1, 15.5, z - 1.35, 1.97, 1.02, 0.11, glass)
}
function ferrisWheel(b) {
  const { x, y, z, radius: r } = wheel
  for (const s of both) b.beam([x + s * r * 0.51, 0, z], [x, y, z], 0.45, steel)
  const rim = (i, k) => [x + sin((i * PI) / 12) * k, y + cos((i * PI) / 12) * k, z]
  for (let i = 0; i < 24; i++) {
    const p = rim(i, r)
    b.animate(3, () => {
      b.beam(p, rim(i + 1, r), 0.19, white)
      b.beam(rim(i, r - 0.83), rim(i + 1, r - 0.83), 0.11, pink)
      b.beam([x, y, z], p, 0.068, i % 2 ? pink : gold)
    })
    if (i % 2)
      b.animate(4 + i, () => {
        b.box(p[0], p[1] - 0.62, z, 1.69, 1.58, 1.88, accentAt(i))
        b.box(p[0], p[1] - 0.37, z, 1.73, 0.68, 1.91, glass)
      })
  }
  b.stone(x, y, z, 1.96, 1.96, 1.51, gold)
}
const accentAt = (i) => accents[i % accents.length]
function umbrella(b, x, z, c) {
  b.box(x, 0.95, z, 0.07, 2.32, 0.07, white)
  b.cone(x, 1.88, z, 1.78, 0.1, 0.75, c, 10, white)
  b.box(x + 0.65, -0.06, z - 0.52, 1.08, 0.05, 2.45, c)
}
function lifeguard(b, z) {
  for (const s of both) for (const j of both) b.box(10.7 + s * 1.28, 1.16, z + j * 1.55, 0.19, 2.76, 0.2, ink)
  b.box(10.7, 2.5, z, 3.67, 0.38, 4.52, white)
  b.box(10.7, 3.75, z, 2.62, 2.25, 3, orange)
  b.box(10.7, 4.19, z, 2.68, 0.92, 3.08, glass)
  b.box(10.7, 4.98, z, 3.74, 0.25, 4, gold)
  b.box(10.7, 3.23, z - 1.54, 0.24, 0.8, 0.07, white)
  b.box(10.7, 3.23, z - 1.54, 0.83, 0.24, 0.07, white)
  b.box(11.78, 6.35, z, 0.08, 3, 0.08, white)
  b.face(pink, [11.78, 7.76, z], [11.78, 6.84, z], [13.46, 7.39, z])
}
function lighthouse(b) {
  const z = finish + 22
  b.stone(0, -2, z, 18, 3.4, 13, 0x47324f)
  for (let i = 0; i < 6; i++) {
    b.cone(0, i * 3, z, 3.84 - i * 0.29, 3.55 - i * 0.29, 3, i % 2 ? 0xec4b5e : 0xffd5b3, 12)
    b.box(0, 1.47 + i * 3, z - 3.81 + i * 0.29, 0.54, 1.37, 0.34, ink)
  }
  b.cone(0, 18, z, 3.58, 3.58, 0.46, ink, 12)
  b.cone(0, 18.46, z, 2.18, 2.18, 3, gold, 12)
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5
    b.box(cos(a) * 2.19, 20, z + sin(a) * 2.19, 0.15, 3.25, 0.17, ink)
  }
  b.cone(0, 21.46, z, 3.04, 0.08, 3.2, 0xbb3159, 12)
  b.box(0, 25.25, z, 0.12, 1.72, 0.12, ink)
  b.stone(0, 26.28, z, 0.37, 0.43, 0.37, white)
  b.box(0, 1.68, z - 3.81, 1.81, 3.36, 0.21, ink)
  b.box(0, 1.68, z - 3.98, 1.51, 3.11, 0.21, 0x914366)
}

// The lighthouse projects a rotating fan of fine rays.
function beacon() {
  const points = []
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    points.push(0, 0.68 * sin(a), 0.68 * cos(a), 69, 5.6 * sin(a), 5.6 * cos(a))
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying float fade;
      void main(){
        fade = 1.-position.x/69.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying float fade;
      void main(){ gl_FragColor = vec4(1.,.88,.55,.66*fade*fade); }`
  })
  return new THREE.LineSegments(shape, material)
}

function village(b, s, z, seed) {
  if (junctions.has(z)) return
  ground(b, s, z, 68, grass)
  pavementStrip(b, s, z)
  if (z === 350 || (z === 330 && s < 0)) tower(b, s, z, s * 13, 9.4, 9, 15, seed, true)
  else if (z === 130 && s < 0) clockTower(b, -14, z)
  else if (z === 250 && s > 0) {
    for (let i = 0; i < 5; i++) tree(b, 8 + rand(i) * 10, z + i * 3 - 7, 6 + rand(i) * 3)
  } else {
    house(b, s, z - 4.7, seed)
    if (rand(seed + 6) > 0.24) house(b, s, z + 5.2, seed + 11)
    else vehicle(b, 'car', s * 8.78, z + 2)
    if (z !== 10 || s < 0) tree(b, s * 7.9, z + 0.33, 4 + rand(seed + 10) * 3)
  }
  if (z < 300) {
    b.box(s * 6.58, 3.68, z + 7.8, 0.17, 7.39, 0.18, steel)
    b.box(s * 6.58, 7.12, z + 7.8, 1.72, 0.16, 0.17, ink)
    if (!junctions.has(z - 20))
      for (const k of both) {
        const x = s * 6.58 + k * 0.73
        b.beam([x, 7.25, z - 12.2], [x, 6.82, z - 2.2], 0.04, ink)
        b.beam([x, 6.82, z - 2.2], [x, 7.25, z + 7.8], 0.04, ink)
      }
  }
  if (z % 40 === 10 && (z !== 10 || s < 0)) lamp(b, s, z - 2.6, 5.4)
}

function highway(b, s, z, seed) {
  ground(b, s, z, 88, grass)
  const station = s < 0 && z >= 490 && z <= 530
  if (!station) railing(b, s, z, gold)
  if (z >= 690 && z <= 770) {
    if (s === 1) tunnel(b, z)
    return
  }
  if (station) {
    if (z === 510) fuelStation(b, z)
    return
  }
  for (let i = 0; i < 4; i++) {
    const x = 8.7 + rand(seed + i) * (z > 570 && z < 850 ? 2.0 : 13)
    tree(b, s * x, z + 5 * i - 8, 4 + rand(seed - i) * 8, 'pine')
  }
  if (z > 570 && z < 850) b.stone(s * 28, 2, z, 16, 17 + rand(seed) * 13, 19, 0x392c54)
  if (z % 60 === 30) lamp(b, s, z - 4, 8.3)
  if (z === 590 && s === 1) viaduct(b, z, false)
}

function park(b, s, z, seed) {
  const nearLake = s < 0 ? z >= 1010 && z < 1160 : z < 1070 || z >= 1130
  if (nearLake) {
    pavementStrip(b, s, z, 2.67)
    b.box(s * 7.16, 0.27, z, 0.18, 0.4, 20, steel)
    if (z % 60 === 10) tree(b, s * 6.27, z, 5, 'palm')
    if (z % 60 === 30) sailboat(b, s * (14 + rand(seed) * 16), z, 1 + rand(z))
    if (z % 80 === 50) {
      b.box(s * 12.2, 0.07, z, 10.23, 0.22, 2.46, 0x864762)
      for (let i = 0; i < 4; i++) b.box(s * (8 + i * 3), -0.16, z - 1, 0.24, 1.95, 0.26, ink)
    }
    for (let i = 0; i < 5; i++) tree(b, s * (46 + i * 3), z + i * 3 - 7, 9, 'pine')
    ground(b, s, z, 33, grass, 43, -0.32)
  } else {
    ground(b, s, z, 71, grass)
    pavementStrip(b, s, z, 3.6)
    for (let i = 0; i < 6; i++) tree(b, s * (9 + rand(seed + i) * 16), z + i * 3.1 - 8, 5 + rand(seed - i) * 7)
    b.box(6.97 * s, 0.63, z, 1.11, 0.15, 3.07, 0x975277)
    for (const i of both) b.box(6.97 * s, 0.32, z + i, 0.94, 0.62, 0.15, ink)
    lamp(b, s, z - 3)
  }
}

function downtown(b, s, z, seed) {
  if (junctions.has(z)) return
  ground(b, s, z, 76, asphalt)
  pavementStrip(b, s, z, 4.67)
  if (z === 1810 || z === 2090) {
    if (s === 1) viaduct(b, z, z === 1810)
    return
  }
  if ((z === 1750 && s === 1) || (z === 2050 && s < 0)) {
    // Glazed bus shelter, bench and route number.
    const x = 6.36 * s
    for (const k of both) b.box(x + s * 0.73, 1.72, z + k * 3, 0.13, 3.44, 0.16, steel)
    b.box(x + s * 0.74, 1.77, z, 0.1, 2.42, 6, glass)
    b.box(x, 3.4, z, 2.58, 0.25, 6.5, teal)
    b.box(x, 3.24, z, 2.61, 0.075, 6.51, mint)
    b.box(x, 0.68, z, 0.69, 0.14, 4.39, gold)
    for (const k of both) b.box(x, 0.34, z + k * 1.71, 0.62, 0.68, 0.12, steel)
    b.box(x, 2.66, z - 3, 1.98, 1.12, 0.2, ink)
    b.text('106', x, 2.66, z - 3.13, 0.52, gold)
  }
  if (s === 1 && z >= 1850 && z <= 1910) {
    ground(b, s, z, 15, pavement, 9.2, 0.132)
    if (z === 1890) clockTower(b, 15.2, z)
    else for (let i = 0; i < 4; i++) tree(b, 11.6, z + i * 4 - 6, 6, 'palm')
  } else {
    const h = 11 + rand(seed + 12) * 36
    tower(b, s, z, s * (13.1 + rand(seed + 11) * 2.54), h, 10, 14 + 3 * rand(seed + 4), seed, true)
    if (z % 40 === 10) tree(b, 6.39 * s, z - 6, 5.27)
  }
  tower(b, s, z, s * 32, 14 + rand(seed + 3) * 49, 14, 18, seed + 16)
  lamp(b, s, z + 5.4, 7)
}
function port(b, s, z, seed) {
  if (s < 0) {
    if (junctions.has(z)) return
    ground(b, s, z, 65, asphalt)
    pavementStrip(b, s, z)
    if (z === 2250 || z === 2410) crane(b, -16, z)
    else
      for (let i = 0; i < 3; i++) {
        const x = -9.68 - i * 4.37,
          height = 1 + Math.floor(rand(seed + i) * 3)
        for (let j = 0; j < height; j++) {
          const y = 1.65 + 3.3 * j,
            color = pick(seed + i * 4 + j, [0xb24249, 0x38608c, 0x19878b, 0x9d6145])
          b.box(x, y, z, 3.75, 3.25, 14.18, color)
          b.box(x, y, z - 7.12, 0.074, 3.12, 0.07, ink)
          for (const k of both) b.box(x + k * 1.06, y, z - 7.17, 0.087, 3.04, 0.08, steel)
          for (let k = -6; k <= 6; k++) b.box(x + 1.88, y, z + k, 0.08, 2.87, 0.105, ink)
        }
      }
  } else {
    pavementStrip(b, s, z, 3.28)
    if (z % 40 === 10) b.cone(7, 0.1, z, 0.46, 0.33, 0.83, steel)
    if (z === 2250 || z === 2350 || z === 2470) {
      b.box(21, 0.02, z, 9.94, 2.1, 41, 0x35314d)
      b.box(21, 1.12, z, 10, 0.22, 41.06, orange)
      for (let i = 0; i < 3; i++) b.box(21, 1.94 + i * 1.75, z + 9, 8 - i * 1.6, 1.77, 11 - i * 2, 0xa599af)
      for (let i = -2; i <= 2; i++) b.box(21 + i, 5.46, z + 5.44, 0.68, 0.79, 0.09, glass)
      b.box(21, 8, z + 9, 0.23, 5.3, 0.22, steel)
      b.box(21, 10, z + 9, 4, 0.18, 0.21, white)
      b.stone(21, 10.78, z + 9, 0.35, 0.32, 0.35, pink)
    }
  }
  if (z % 40 === 30) lamp(b, s, z, 6.33)
}
function beach(b, s, z, seed) {
  if (s < 0) {
    if (junctions.has(z)) return
    ground(b, s, z, 72, sand)
    pavementStrip(b, s, z, 4.17)
    if (z === wheel.z) ferrisWheel(b)
    else if (z === 2710 || z === 2770) {
      // Kiosks below the wheel.
      b.box(-12, 1.12, z, 5.4, 2.24, 5.4, teal)
      b.box(-12, 1.93, z, 5.52, 1.45, 5.51, ink)
      b.box(-12, 1.16, z, 6, 0.13, 5.89, gold)
      b.cone(-12, 2.65, z, 4.31, 0.63, 1.58, pink, 12, white)
      b.text(z === 2710 ? 'GELO' : 'COCO', -12, 1.98, z - 2.79, 0.63, gold)
      umbrella(b, -10.8, z + 6, mint)
    } else if (z < 2690 || z > 2790) {
      if (z % 60 === 10) house(b, s, z, seed)
      else tower(b, s, z, -16, 9 + rand(seed) * 18, 10, 14.5, seed, true)
    }
    tree(b, -7.35, z - 4, 7.71 + rand(seed) * 3, 'palm')
    if (z % 40 === 30) lamp(b, s, z)
  } else {
    pavementStrip(b, s, z, 2.38)
    // Two undulating stone bands along the promenade.
    for (let i = -10; i < 10; i += 0.5) {
      const point = (d, offset) => [5.86 + offset + 0.41 * sin((PI * d) / 4), 0.153, d]
      for (const offset of [-0.51, 0.08])
        b.face(
          0xddbdad,
          point(z + i, offset),
          point(z + i, offset + 0.36),
          point(z + i + 0.5, offset + 0.36),
          point(z + i + 0.5, offset)
        )
    }
    ground(b, s, z, 5.57, sand, 6.96, -0.12)
    b.face(sand, [12.5, -0.12, z - 10], [14.9, -1.13, z - 10], [14.9, -1.13, z + 10], [12.5, -0.12, z + 10])
    if (z === 2610 || z === 2850) lifeguard(b, z)
    else {
      for (let i = 0; i < 3; i++) umbrella(b, 8.85 + rand(seed + i) * 2.39, z + i * 5.31 - 5, pick(seed - i, accents))
      if (z % 40 === 10) tree(b, 7.32, z - 8, 8.5, 'palm')
    }
    if (z % 80 === 30) sailboat(b, 22 + rand(seed) * 19, z, 1.25 + rand(seed))
  }
}

const blockSize = 80
function buildBlock(origin, material, sea) {
  const b = new Block(),
    lake = new Block()
  for (let z = origin + 10; z < origin + blockSize; z += 20) {
    if (z > finish + 10) break
    if (z >= 930) {
      for (let i = -10; i < 10; i += 5) {
        lake.face(white, [-165, -1.06, z + i], [165, -1.06, z + i], [165, -1.06, z + i + 5], [-165, -1.06, z + i + 5])
      }
    }
    if (z === finish + 10) {
      lighthouse(b)
      lake.face(
        white,
        [-230, -1.06, finish + 20],
        [230, -1.06, finish + 20],
        [230, -1.06, finish + 250],
        [-230, -1.06, finish + 250]
      )
      b.box(0, -0.61, finish + 6, 11.6, 1.19, 12, pavement)
      break
    }
    roadWarnings(b,z)
    const custom = forkBlock(b,z) || irregularBlock(b,z)
    if (!custom && junctions.has(z)) intersection(b, z, z > 2180)
    for (const s of both) {
      const seed = z * s + 43
      if (custom) {
        if (z%40===10) tower(b,s,z,s*34,15+rand(seed)*22,11,17,seed)
        continue
      }
      if (z < 400) village(b, s, z, seed)
      else if (z < 920) highway(b, s, z, seed)
      else if (z < 1280) park(b, s, z, seed)
      else if (z < 1640 || z >= 3800) {
        const pier = z >= 3800
        b.box(5.03 * s, -0.39, z, 1.02, 0.87, 20, pier ? 0x9d5a5a : steel)
        railing(b, s, z, pier ? gold : mint)
        if (z % 40 === 10) lamp(b, s, z + 2, pier ? 4.16 : 7.78)
        if (!pier && s === 1 && [1350, 1510].includes(z)) bridge(b, z)
        if (z % 80 === 50) sailboat(b, s * (17 + rand(seed) * 29), z, 1.81)
      } else if (z < 2180) downtown(b, s, z, seed)
      else if (z < 2520) port(b, s, z, seed)
      else if(z>=3000) downtown(b,s,z,seed)
      else beach(b, s, z, seed)

      if (z < 1340 && z % 40 === 10) {
        const ridge = s * (72 + rand(seed) * 28)
        b.stone(ridge, -3, z, 38, 21 + rand(seed + 4) * 36, 56, 0x473864)
      }
      if (z >= 1370 && z < 1640) ground(b, s, z, 54, grass, 42, -0.35)
      if (z > 1380 && z < 2180 && z % 40 === 30 && z !== 1810 && z !== 2090)
        tower(b, s, z, 58 * s, 27 + rand(seed) * 36, 22, 22, seed)
    }
    if (gateways.has(z)) sign(b, z, ...gateways.get(z))
  }
  const group = new THREE.Group()
  for (const [batch, mat] of [
    [b, material],
    [lake, sea]
  ]) {
    if (!batch.indices.length) continue
    const mesh = new THREE.Mesh(batch.geometry(batch === b), mat)
    mesh.frustumCulled = false
    group.add(mesh)
  }
  return group
}

export function createCity(scene, uniforms) {
  const material = wireMaterial(uniforms),
    sea = water(uniforms)
  const light = beacon()
  scene.add(light)
  const active = new Map()
  function update(distance) {
    light.visible = distance > finish - 168
    if (light.visible) {
      light.position.set(0, 20, distance - finish - 22)
      light.rotation.y = uniforms.uTime.value * 1.48
    }
    const first = Math.max(0, Math.floor((distance - 40) / blockSize))
    const last = Math.floor(Math.min(finish, distance + 190) / blockSize)
    for (const [id, block] of active) {
      if (id >= first && id <= last) continue
      scene.remove(block)
      for (const mesh of block.children) mesh.geometry.dispose()
      active.delete(id)
    }
    for (let id = first; id <= last; id++) {
      if (active.has(id)) continue
      const block = buildBlock(id * blockSize, material, sea)
      scene.add(block)
      active.set(id, block)
    }
  }
  return { update, obstacleMaterial: wireMaterial(uniforms, true) }
}

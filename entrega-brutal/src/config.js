// Configurações globais, constantes da cidade e missões de entrega

export const CITY_HALF = 120;          // Cidade de 240m x 240m (compacta e rápida)
export const GRID_STEP = 44;           // Distância entre centros das avenidas
export const ROAD_WIDTH = 14;          // Largura das pistas (ampla para drifts em alta velocidade)
export const SIDEWALK_WIDTH = 2.6;     // Largura das calçadas
export const ROAD_CENTERS = [-88, -44, 0, 44, 88]; // 5 avenidas N-S e 5 L-O

export const INITIAL_TIME = 45;        // Segundos iniciais — ritmo frenético desde o segundo 0
export const MAX_TIME = 75;

export const CAR_CONFIG = {
  maxSpeed: 54,          // ~194 km/h padrão
  nitroMaxSpeed: 76,     // ~274 km/h com NITRO!
  reverseMaxSpeed: 20,
  accel: 52,             // 0-100 km/h em ~1s
  nitroAccel: 95,
  brakeForce: 62,
  coastDrag: 10,
  turnSpeed: 3.1,
  driftTurnSpeed: 4.3,
  grip: 10.5,
  driftGrip: 2.6,
  gravity: 34,
  nitroDrain: 34,        // por segundo
  nitroPassiveRegen: 6,  // por segundo
  maxHp: 100,
  length: 4.3,
  width: 2.05,
  height: 1.45,
};

export const LANDMARKS = [
  { id: 'praca', name: 'PRAÇA CENTRAL', x: 0, z: -10, color: 0x38d975, crowd: true },
  { id: 'posto', name: 'POSTO EXPLOSÃO', x: 66, z: -66, color: 0xff5a1f, volatile: true },
  { id: 'hospital', name: 'HOSPITAL SÃO PAU', x: -66, z: -44, color: 0xff3355 },
  { id: 'mercado', name: 'MERCADÃO POPULAR', x: -66, z: 66, color: 0xffc400, crowd: true },
  { id: 'delegacia', name: 'DELEGACIA CENTRAL', x: 66, z: 44, color: 0x2b7fff },
  { id: 'fabrica', name: 'FÁBRICA DE FOGOS', x: 108, z: 0, color: 0xff2a00, volatile: true },
  { id: 'bar', name: 'BAR DO ZÉ', x: -108, z: 0, color: 0xd938ff, crowd: true },
  { id: 'porto', name: 'DEPÓSITO SUL', x: 0, z: 108, color: 0x00e5ff },
  { id: 'torre', name: 'PRÉDIO DA PREFEITURA', x: 0, z: -108, color: 0xffaa00 },
  { id: 'oficina', name: 'OFICINA DO TIÃO', x: 15, z: -15, color: 0x66ff33 },
  { id: 'lanchonete', name: 'PODRÃO 24H', x: -15, z: 15, color: 0xff8800, crowd: true },
  { id: 'esquina_ne', name: 'AVENIDA NORTE', x: 88, z: -44, color: 0x00ffaa },
  { id: 'esquina_so', name: 'TREVO DA LOUCURA', x: -88, z: 44, color: 0xff44aa },
  { id: 'esquina_no', name: 'VILA TURBO', x: -44, z: -88, color: 0x55ffcc },
  { id: 'esquina_se', name: 'BEXIGA SUL', x: 44, z: 88, color: 0xffdd33 },
];

export const CARGO_TYPES = [
  { name: 'PIZZA FERVENDO', timeBonus: 13, points: 500, volatile: false },
  { name: 'ÓRGÃO PRA TRANSPLANTE', timeBonus: 15, points: 700, volatile: false },
  { name: 'CAIXA DE DINAMITE', timeBonus: 16, points: 900, volatile: true },
  { name: 'BOLINHO DA VOVÓ', timeBonus: 12, points: 550, volatile: false },
  { name: 'CHURRASCO NO PONTO', timeBonus: 13, points: 600, volatile: false },
  { name: 'ENCOMENDA SUSPEITA', timeBonus: 14, points: 750, volatile: true },
  { name: 'SORO ANTI-CAOS', timeBonus: 15, points: 800, volatile: false },
  { name: 'FOGOS CLANDESTINOS', timeBonus: 16, points: 950, volatile: true },
  { name: 'CAFÉ EXPRESSO TRIPLO', timeBonus: 11, points: 650, volatile: false },
  { name: 'CERVEJA GELADA', timeBonus: 12, points: 600, volatile: false },
];

export function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return (min + Math.floor(Math.random() * (max - min + 1)));
}

export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function distSq2D(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

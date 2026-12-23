// ============================================================
//  SOURCE ENGINE / HALF-LIFE 2 — CONSTANTES EXATAS (Source SDK 2013)
//  Referências: hl2_player.cpp, gamemovement.cpp, hl2_gamerules.cpp, in_mouse.cpp
//  Toda a simulação roda em Hammer Units (HU) reais; a câmera/cena usa HU_TO_M.
// ============================================================

export const HU_TO_M = 0.01905; // 16 HU = 1 pé = 0.3048 m

export const HL2 = {
  // Velocidades (hl2_player.cpp)
  WALK_SPEED:   150.0,  // hl2_walkspeed (Alt)
  NORM_SPEED:   190.0,  // hl2_normspeed (padrão)
  SPRINT_SPEED: 320.0,  // hl2_sprintspeed (Shift)
  CROUCH_MULT:  1 / 3,  // 63.33 HU/s (Ctrl)

  // Dinâmica (gamemovement.cpp / movevars_shared.cpp)
  GRAVITY:       600.0, // sv_gravity (HL2 SP default)
  FRICTION:      4.0,   // sv_friction
  STOPSPEED:     100.0, // sv_stopspeed
  ACCELERATE:    10.0,  // sv_accelerate
  AIRACCELERATE: 10.0,  // sv_airaccelerate
  AIR_SPEED_CAP: 30.0,  // wishspeed clamp no ar (permite air-strafing fiel ao HL2)
  JUMP_HEIGHT:   21.0,  // GAMEMOVEMENT_JUMP_HEIGHT
  JUMP_VEL:      Math.sqrt(2 * 600.0 * 21.0), // ~158.745 HU/s (CheckJumpButton)
  STEPSIZE:      18.0,  // sv_stepsize

  // Dimensões do jogador (hl2_gamerules.cpp)
  HULL_HALF:     16.0,  // 32 × 32 HU
  HULL_STAND:    72.0,
  HULL_DUCK:     36.0,
  VIEW_STAND:    64.0,  // VEC_VIEW
  VIEW_DUCK:     28.0,  // VEC_DUCK_VIEW

  // Mouse & Câmera (in_mouse.cpp / view.cpp)
  M_YAW:         0.022, // graus por count
  M_PITCH:       0.022,
  DEFAULT_SENS:  3.0,   // sensitivity padrão HL2
  FOV_4_3:       75.0,  // fov_desired = 75 (4:3 horiz => 58.71° vertical => ~90° em 16:9)

  // Aux Power (HEV Suit)
  AUX_MAX:       100.0,
  AUX_DRAIN:     12.5,  // ~8s de sprint contínuo
  AUX_REGEN:     10.0,
  AUX_DELAY:     1.2,

  // Fall Damage (hl2_player.cpp / player.cpp)
  SAFE_FALL_SPEED:  580.0,  // PLAYER_MAX_SAFE_FALL_SPEED
  FATAL_FALL_SPEED: 1024.0, // PLAYER_FATAL_FALL_SPEED
};

// Converte FOV horizontal 4:3 (75°) para FOV vertical (graus) usado pela PerspectiveCamera do Three.js (Hor+)
export const HL2_VFOV = 2 * Math.atan(Math.tan((HL2.FOV_4_3 * Math.PI / 180) / 2) * (3 / 4)) * (180 / Math.PI);

export function createHL2Player(spawnX = 0, spawnY = 0, spawnZ = 0, yawRad = 0) {
  return {
    // Posição dos pés em Hammer Units (X direita, Y cima, Z frente/trás no Three.js)
    x: spawnX, y: spawnY, z: spawnZ,
    vx: 0, vy: 0, vz: 0,
    yaw: yawRad,
    pitch: 0,
    // ViewPunch (recuo de câmera com mola amortecida do Source Engine)
    punchPitch: 0, punchYaw: 0,
    punchPitchVel: 0, punchYawVel: 0,
    // Estado de agachamento e chão
    onGround: false,
    ducked: false,
    viewHeight: HL2.VIEW_STAND,
    hullHeight: HL2.HULL_STAND,
    // HEV Suit
    health: 100,
    suit: 45,
    damageFlash: 0,
    aux: HL2.AUX_MAX,
    auxDelay: 0,
    sprinting: false,
    jumpReleased: true,
    // Contadores para passos e bobbing
    bobPhase: 0,
    stepDist: 0,
    stepSide: 1,
    sensitivity: HL2.DEFAULT_SENS,
  };
}

// AABB collision helper em Hammer Units: solid = { minX, maxX, minY, maxY, minZ, maxZ }
function overlaps(x, y, z, h, s) {
  const r = HL2.HULL_HALF;
  return (
    x + r > s.minX && x - r < s.maxX &&
    z + r > s.minZ && z - r < s.maxZ &&
    y + h > s.minY && y < s.maxY
  );
}

// Dano fiel ao HL2 (player.cpp / hl2_player.cpp):
// HEV Suit absorve 80% do dano (ARMOR_RATIO = 0.2, ARMOR_BONUS = 0.5); queda ignora Suit.
export function applyHL2Damage(p, dmg, isFall = false) {
  if (dmg <= 0) return;
  let healthDmg = dmg;
  if (!isFall && p.suit > 0) {
    const ratioDmg = dmg * 0.2;
    const armorCost = (dmg - ratioDmg) * 0.5;
    if (armorCost <= p.suit) {
      p.suit -= armorCost;
      healthDmg = ratioDmg;
    } else {
      const absorbed = p.suit * 2.0;
      p.suit = 0;
      healthDmg = Math.max(0, dmg - absorbed);
    }
  }
  p.health = Math.max(0, p.health - healthDmg);
  p.damageFlash = Math.min(1, p.damageFlash + Math.min(0.85, healthDmg / 35 + 0.22));
  if (p.health <= 0) {
    // Respawn limpo no ponto inicial para continuar testando sem travar
    p.health = 100;
    p.suit = 45;
    p.x = 0; p.y = 0; p.z = 120;
    p.vx = 0; p.vy = 0; p.vz = 0;
    p.ducked = false;
    p.hullHeight = HL2.HULL_STAND;
    p.viewHeight = HL2.VIEW_STAND;
  }
}

function canStandAtPos(x, y, z, solids) {
  for (let i = 0; i < solids.length; i++) {
    if (overlaps(x, y, z, HL2.HULL_STAND, solids[i])) return false;
  }
  return true;
}

function canStandAt(p, solids) {
  return canStandAtPos(p.x, p.y, p.z, solids);
}

// Friction() exata de gamemovement.cpp
function applyFriction(p, dt) {
  const speed = Math.hypot(p.vx, p.vz);
  if (speed < 0.1) { p.vx = 0; p.vz = 0; return; }
  const control = speed < HL2.STOPSPEED ? HL2.STOPSPEED : speed;
  const drop = control * HL2.FRICTION * dt;
  let newSpeed = speed - drop;
  if (newSpeed < 0) newSpeed = 0;
  const ratio = newSpeed / speed;
  p.vx *= ratio;
  p.vz *= ratio;
}

// Accelerate() exata de gamemovement.cpp
function accelerate(p, wishX, wishZ, wishSpeed, accel, dt) {
  const currentSpeed = p.vx * wishX + p.vz * wishZ;
  const addSpeed = wishSpeed - currentSpeed;
  if (addSpeed <= 0) return;
  let accelSpeed = accel * dt * wishSpeed;
  if (accelSpeed > addSpeed) accelSpeed = addSpeed;
  p.vx += accelSpeed * wishX;
  p.vz += accelSpeed * wishZ;
}

// AirAccelerate() exata de gamemovement.cpp (wishspeed clampado a 30 HU/s)
function airAccelerate(p, wishX, wishZ, wishSpeed, accel, dt) {
  const wishSpd = Math.min(wishSpeed, HL2.AIR_SPEED_CAP);
  const currentSpeed = p.vx * wishX + p.vz * wishZ;
  const addSpeed = wishSpd - currentSpeed;
  if (addSpeed <= 0) return;
  let accelSpeed = accel * wishSpeed * dt;
  if (accelSpeed > addSpeed) accelSpeed = addSpeed;
  p.vx += accelSpeed * wishX;
  p.vz += accelSpeed * wishZ;
}

// Move com resolução por eixo + auto-step de 18 HU (sv_stepsize)
function slideMove(p, dt, solids) {
  const r = HL2.HULL_HALF;
  const h = p.hullHeight;

  // 1) Eixo X (com tentativa de step-up se no chão)
  const targetX = p.x + p.vx * dt;
  let hitX = false;
  for (const s of solids) {
    if (overlaps(targetX, p.y, p.z, h, s)) { hitX = true; break; }
  }
  if (!hitX) {
    p.x = targetX;
  } else if (p.onGround) {
    // Tenta subir degrau até sv_stepsize (18 HU)
    let stepped = false;
    for (let step = 2; step <= HL2.STEPSIZE; step += 2) {
      let ok = true;
      for (const s of solids) {
        if (overlaps(targetX, p.y + step, p.z, h, s)) { ok = false; break; }
      }
      if (ok) {
        p.x = targetX;
        p.y += step;
        stepped = true;
        break;
      }
    }
    if (!stepped) {
      for (const s of solids) {
        if (overlaps(targetX, p.y, p.z, h, s)) {
          p.x = p.vx > 0 ? s.minX - r - 0.001 : s.maxX + r + 0.001;
          p.vx = 0;
        }
      }
    }
  } else {
    for (const s of solids) {
      if (overlaps(targetX, p.y, p.z, h, s)) {
        p.x = p.vx > 0 ? s.minX - r - 0.001 : s.maxX + r + 0.001;
        p.vx = 0;
      }
    }
  }

  // 2) Eixo Z (com tentativa de step-up se no chão)
  const targetZ = p.z + p.vz * dt;
  let hitZ = false;
  for (const s of solids) {
    if (overlaps(p.x, p.y, targetZ, h, s)) { hitZ = true; break; }
  }
  if (!hitZ) {
    p.z = targetZ;
  } else if (p.onGround) {
    let stepped = false;
    for (let step = 2; step <= HL2.STEPSIZE; step += 2) {
      let ok = true;
      for (const s of solids) {
        if (overlaps(p.x, p.y + step, targetZ, h, s)) { ok = false; break; }
      }
      if (ok) {
        p.z = targetZ;
        p.y += step;
        stepped = true;
        break;
      }
    }
    if (!stepped) {
      for (const s of solids) {
        if (overlaps(p.x, p.y, targetZ, h, s)) {
          p.z = p.vz > 0 ? s.minZ - r - 0.001 : s.maxZ + r + 0.001;
          p.vz = 0;
        }
      }
    }
  } else {
    for (const s of solids) {
      if (overlaps(p.x, p.y, targetZ, h, s)) {
        p.z = p.vz > 0 ? s.minZ - r - 0.001 : s.maxZ + r + 0.001;
        p.vz = 0;
      }
    }
  }

  // 3) Eixo Y (gravidade + aterrissagem)
  const targetY = p.y + p.vy * dt;
  p.onGround = false;
  let resolvedY = targetY;
  for (const s of solids) {
    if (overlaps(p.x, resolvedY, p.z, h, s)) {
      if (p.vy <= 0) {
        resolvedY = s.maxY;
        p.vy = 0;
        p.onGround = true;
      } else {
        resolvedY = s.minY - h - 0.001;
        p.vy = 0;
      }
    }
  }
  p.y = resolvedY;

  // Snap no chão ao descer degraus pequenos (<= 18 HU) se já estava caminhando
  if (!p.onGround && p.vy <= 0) {
    for (const s of solids) {
      if (p.x + r > s.minX && p.x - r < s.maxX && p.z + r > s.minZ && p.z - r < s.maxZ) {
        const dist = p.y - s.maxY;
        if (dist >= 0 && dist <= 0.15) {
          p.y = s.maxY;
          p.vy = 0;
          p.onGround = true;
          break;
        }
      }
    }
  }
}

export function stepHL2Movement(p, input, dt, solids, onFootstep, onJump, onLand) {
  const wasOnGround = p.onGround;
  const prevVy = p.vy;

  // 1) Agachamento (Ctrl / C) — FinishDuck/FinishUnDuck fiel ao Source Engine (hull 72 <-> 36 HU, eye 64 <-> 28 HU)
  if (input.duck) {
    if (!p.ducked) {
      p.ducked = true;
      p.hullHeight = HL2.HULL_DUCK;
      // Crouch-jump no ar recolhe o fundo do hull em +36 HU (permite subir blocos de 42 e 56 HU sem solavanco na câmera!)
      if (!p.onGround) {
        p.y += (HL2.HULL_STAND - HL2.HULL_DUCK); // +36 HU
        p.viewHeight = HL2.VIEW_DUCK;            // (y+36)+28 == y+64: olhos contínuos!
      }
    }
  } else if (p.ducked) {
    if (!p.onGround && canStandAtPos(p.x, p.y - (HL2.HULL_STAND - HL2.HULL_DUCK), p.z, solids)) {
      p.y -= (HL2.HULL_STAND - HL2.HULL_DUCK);
      p.ducked = false;
      p.hullHeight = HL2.HULL_STAND;
      p.viewHeight = HL2.VIEW_STAND;
    } else if (canStandAt(p, solids)) {
      p.ducked = false;
      p.hullHeight = HL2.HULL_STAND;
    }
  }
  const targetView = p.ducked ? HL2.VIEW_DUCK : HL2.VIEW_STAND;
  p.viewHeight += (targetView - p.viewHeight) * Math.min(1, dt * 16);
  if (p.damageFlash > 0) p.damageFlash = Math.max(0, p.damageFlash - dt * 2.4);

  // 2) Sprint & HEV Aux Power
  const moving = Math.abs(input.forward) > 0.01 || Math.abs(input.right) > 0.01;
  const wantsSprint = input.sprint && !p.ducked && !input.walk && moving && p.aux > 1;
  if (wantsSprint) {
    p.sprinting = true;
    p.aux = Math.max(0, p.aux - HL2.AUX_DRAIN * dt);
    p.auxDelay = HL2.AUX_DELAY;
  } else {
    p.sprinting = false;
    if (p.auxDelay > 0) p.auxDelay -= dt;
    else p.aux = Math.min(HL2.AUX_MAX, p.aux + HL2.AUX_REGEN * dt);
  }

  // 3) Velocidade máxima desejada (exata do hl2_player.cpp)
  let maxSpeed = HL2.NORM_SPEED;
  if (p.ducked) maxSpeed = HL2.NORM_SPEED * HL2.CROUCH_MULT;
  else if (p.sprinting) maxSpeed = HL2.SPRINT_SPEED;
  else if (input.walk) maxSpeed = HL2.WALK_SPEED;

  // Vetores forward e right no plano XZ (Three.js: yaw=0 olha para -Z)
  const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw);
  const rgtX =  Math.cos(p.yaw), rgtZ = -Math.sin(p.yaw);
  let wishX = fwdX * input.forward + rgtX * input.right;
  let wishZ = fwdZ * input.forward + rgtZ * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  let wishSpeed = 0;
  if (wishLen > 0.001) {
    wishX /= wishLen;
    wishZ /= wishLen;
    wishSpeed = maxSpeed;
  }

  // 4) Pulo (CheckJumpButton)
  if (!input.jump) p.jumpReleased = true;
  if (input.jump && p.onGround && p.jumpReleased) {
    p.vy = HL2.JUMP_VEL;
    p.onGround = false;
    p.jumpReleased = false;
    onJump?.();
  }

  // 5) Gravidade (metade antes) + Atrito + Aceleração
  if (!p.onGround) p.vy -= HL2.GRAVITY * 0.5 * dt;

  if (p.onGround) {
    applyFriction(p, dt);
    accelerate(p, wishX, wishZ, wishSpeed, HL2.ACCELERATE, dt);
  } else {
    airAccelerate(p, wishX, wishZ, wishSpeed, HL2.AIRACCELERATE, dt);
  }

  // 6) Integração + colisões
  const oldX = p.x, oldZ = p.z;
  slideMove(p, dt, solids);

  // Metade final da gravidade (Symplectic Source Engine)
  if (!p.onGround) p.vy -= HL2.GRAVITY * 0.5 * dt;

  // Aterrissagem + Fall Damage fiel ao HL2 (PLAYER_MAX_SAFE_FALL_SPEED = 580 HU/s)
  if (!wasOnGround && p.onGround && prevVy < -110) {
    const impactSpeed = Math.abs(prevVy);
    onLand?.(impactSpeed);
    if (impactSpeed > HL2.SAFE_FALL_SPEED) {
      const fallDmg = ((impactSpeed - HL2.SAFE_FALL_SPEED) * 100) / (HL2.FATAL_FALL_SPEED - HL2.SAFE_FALL_SPEED);
      applyHL2Damage(p, fallDmg, true);
    }
  }

  // 7) Passos e bobbing
  const horizDist = Math.hypot(p.x - oldX, p.z - oldZ);
  const horizSpeed = Math.hypot(p.vx, p.vz);
  if (p.onGround && horizSpeed > 25) {
    const stride = p.sprinting ? 96 : p.ducked ? 52 : 76; // HU por passo
    p.stepDist += horizDist;
    p.bobPhase += (horizDist / stride) * Math.PI;
    if (p.stepDist >= stride) {
      p.stepDist -= stride;
      p.stepSide = -p.stepSide;
      onFootstep?.(p.stepSide, horizSpeed);
    }
  } else {
    p.bobPhase *= Math.exp(-dt * 8);
  }

  // 8) DecayPunchAngle (mola amortecida fiel ao Source Engine)
  const spring = 65.0, damping = 9.0;
  p.punchPitchVel += (-spring * p.punchPitch - damping * p.punchPitchVel) * dt;
  p.punchYawVel   += (-spring * p.punchYaw   - damping * p.punchYawVel) * dt;
  p.punchPitch += p.punchPitchVel * dt;
  p.punchYaw   += p.punchYawVel * dt;
  if (Math.abs(p.punchPitch) < 0.001 && Math.abs(p.punchPitchVel) < 0.001) { p.punchPitch = 0; p.punchPitchVel = 0; }
  if (Math.abs(p.punchYaw)   < 0.001 && Math.abs(p.punchYawVel)   < 0.001) { p.punchYaw = 0; p.punchYawVel = 0; }
}

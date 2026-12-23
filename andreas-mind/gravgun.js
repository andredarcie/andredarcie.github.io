import * as THREE from 'three';
import { HU_TO_M } from './source_physics.js';

// ============================================================
//  GRAVITY GUN (Zero Point Energy Field Manipulator)
//  Constantes exatas de weapon_physcannon.cpp (Source SDK 2013)
// ============================================================

export const GRAVGUN = {
  MAX_FORCE:     1500.0, // physcannon_maxforce (HU/s) -> ~28.5 m/s no lançamento!
  MIN_FORCE:      700.0, // physcannon_minforce (HU/s)
  MAX_MASS:       250.0, // physcannon_maxmass (kg)
  TRACE_LENGTH:   250.0, // physcannon_tracelength (HU) — alcance de punt e captura direta
  PULL_LENGTH:    820.0, // alcance máximo para puxar props à distância
  PULL_FORCE:    4000.0, // physcannon_pullforce
  CONE_DOT:        0.95, // physcannon_cone (cone magnético generoso para mirar props)
  HOLD_DIST:       74.0, // distância do prop flutuando na frente das garras (HU)
  PUNT_COOLDOWN:   0.50, // cadência entre disparos de punt
  LAUNCH_EXPLODE_SPEED: 14.5, // velocidade (m/s) de impacto para barril explosivo detonar ao colidir!
};

export function createGravGunState() {
  return {
    heldProp: null,
    pulling: false,
    nextPunt: 0,
    recoil: 0,
    clawOpen: 0,       // 0 = fechado, 1 = aberto (ao mirar/segurar prop)
    glowIntensity: 0,
    flashTimer: 0,
    hasTarget: false,
  };
}

// Viewmodel geométrico fiel à silhueta da Gravity Gun (corpo escuro + núcleo laranja + 3 garras articuladas)
export function createGravGunViewmodel() {
  const root = new THREE.Group();
  const gun = new THREE.Group();
  root.add(gun);

  const matSteel  = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.42, metalness: 0.72 });
  const matDark   = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.65, metalness: 0.40 });
  const matCopper = new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.38, metalness: 0.68 });
  const matCore   = new THREE.MeshBasicMaterial({ color: 0xff9224 });
  const matFlash  = new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.88 });

  // Corpo principal cilíndrico
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.28, 12), matSteel);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, -0.01, -0.04);
  gun.add(body);

  // Colar frontal de cobre
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.045, 12), matCopper);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, -0.01, -0.17);
  gun.add(collar);

  // Núcleo energético laranja brilhante (Zero Point Crystal)
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 1), matCore);
  core.position.set(0, -0.01, -0.205);
  gun.add(core);

  // Alça superior estilo HL2
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.038, 0.14), matDark);
  handle.position.set(0, 0.042, -0.05);
  gun.add(handle);

  // 3 garras articuladas a 120° que abrem dinamicamente ao mirar ou segurar props!
  const claws = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * 0.042, -0.01 + Math.sin(angle) * 0.042, -0.175);
    pivot.rotation.z = angle;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.115), matSteel);
    arm.position.set(0.018, 0, -0.055);
    pivot.add(arm);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.042), matCopper);
    tip.position.set(0.008, 0, -0.12);
    tip.rotation.y = 0.35;
    pivot.add(tip);

    gun.add(pivot);
    claws.push({ pivot, baseAngle: angle });
  }

  // Flash de energia ao disparar Punt / Launch
  const flashMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0), matFlash);
  flashMesh.position.set(0, -0.01, -0.26);
  flashMesh.visible = false;
  gun.add(flashMesh);

  // Luz laranja dinâmica do núcleo
  const coreLight = new THREE.PointLight(0xff8c1a, 0.8, 3.8);
  coreLight.position.set(0, -0.01, -0.26);
  gun.add(coreLight);

  return { root, gun, core, claws, flashMesh, coreLight };
}

// Encontra o melhor prop dentro do cone magnético da Gravity Gun (physcannon_cone)
export function findBestGravTarget(camera, props, maxDistHU, raycaster, worldGroup) {
  const origin = camera.position;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const maxDistM = maxDistHU * HU_TO_M;

  // 1) Tenta raycast direto no centro da mira primeiro (mais preciso)
  raycaster.set(origin, fwd);
  raycaster.far = maxDistM;
  const hits = raycaster.intersectObjects(worldGroup.children, true);
  if (hits.length && hits[0].object.userData.prop?.alive) {
    const p = hits[0].object.userData.prop;
    if (p.mass <= GRAVGUN.MAX_MASS) return { prop: p, distM: hits[0].distance, point: hits[0].point };
  }

  // 2) Fallback: cone magnético physcannon_cone (como no weapon_physcannon.cpp)
  let best = null;
  let bestScore = -1;
  const toProp = new THREE.Vector3();
  for (const p of props) {
    if (!p.alive || p.mass > GRAVGUN.MAX_MASS) continue;
    const t = p.body.translation();
    toProp.set(t.x - origin.x, t.y - origin.y, t.z - origin.z);
    const dist = toProp.length();
    if (dist < 0.25 || dist > maxDistM) continue;
    const dot = toProp.dot(fwd) / dist;
    if (dot < GRAVGUN.CONE_DOT) continue;
    // Garante que não há parede sólida bloqueando no meio
    raycaster.set(origin, toProp.clone().divideScalar(dist));
    raycaster.far = dist - 0.15;
    const block = raycaster.intersectObjects(worldGroup.children, true);
    if (block.length && !block[0].object.userData.prop) continue;

    const score = dot * 2.0 - (dist / maxDistM) * 0.45;
    if (score > bestScore) {
      bestScore = score;
      best = { prop: p, distM: dist, point: new THREE.Vector3(t.x, t.y, t.z) };
    }
  }
  return best;
}

// Primary Fire (Mouse1): LANÇAR prop segurado ou PUNT em prop à frente!
export function gravPrimaryFire(gg, now, camera, world, raycaster, player, sfx) {
  if (now < gg.nextPunt) return false;
  gg.nextPunt = now + GRAVGUN.PUNT_COOLDOWN;

  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const launchSpeedM = GRAVGUN.MAX_FORCE * HU_TO_M; // ~28.5 m/s!

  if (gg.heldProp && gg.heldProp.alive) {
    const p = gg.heldProp;
    gg.heldProp = null;
    p.launchedHighSpeed = true;
    p.launchedTimer = 1.6;
    p.body.wakeUp();
    p.body.setLinvel({
      x: fwd.x * launchSpeedM,
      y: fwd.y * launchSpeedM + 2.2,
      z: fwd.z * launchSpeedM,
    }, true);
    p.body.setAngvel({
      x: (Math.random() * 2 - 1) * 7,
      y: (Math.random() * 2 - 1) * 5,
      z: (Math.random() * 2 - 1) * 7,
    }, true);

    gg.recoil = 1.0;
    gg.flashTimer = 0.085;
    player.punchPitchVel += 18.0;
    player.punchYawVel += (Math.random() * 2 - 1) * 6.0;
    sfx?.gravPunt();
    return true;
  }

  // Sem prop na mão: PUNT em qualquer prop dentro de physcannon_tracelength (250 HU)
  const target = findBestGravTarget(camera, world.props, GRAVGUN.TRACE_LENGTH, raycaster, world.worldGroup);
  if (target) {
    const p = target.prop;
    const distFrac = 1 - Math.min(1, target.distM / (GRAVGUN.TRACE_LENGTH * HU_TO_M)) * 0.35;
    const puntSpeedM = (GRAVGUN.MIN_FORCE + (GRAVGUN.MAX_FORCE - GRAVGUN.MIN_FORCE) * distFrac) * HU_TO_M;
    p.launchedHighSpeed = true;
    p.launchedTimer = 1.4;
    p.body.wakeUp();
    p.body.applyImpulseAtPoint(
      {
        x: fwd.x * p.mass * puntSpeedM * 0.78,
        y: Math.max(p.mass * 3.5, (fwd.y + 0.22) * p.mass * puntSpeedM * 0.78),
        z: fwd.z * p.mass * puntSpeedM * 0.78,
      },
      { x: target.point.x, y: target.point.y, z: target.point.z },
      true
    );

    // Faíscas laranjas no impacto do punt
    const hitHU = { x: target.point.x / HU_TO_M, y: target.point.y / HU_TO_M, z: target.point.z / HU_TO_M };
    for (let i = 0; i < 10; i++) {
      world.spawnParticle(
        hitHU.x, hitHU.y, hitHU.z,
        (Math.random() * 2 - 1) * 180 + fwd.x * 120,
        80 + Math.random() * 180,
        (Math.random() * 2 - 1) * 180 + fwd.z * 120,
        0xffa236, 0.25 + Math.random() * 0.2, 1.2, 480
      );
    }

    gg.recoil = 0.9;
    gg.flashTimer = 0.08;
    player.punchPitchVel += 14.0;
    sfx?.gravPunt();
    return true;
  }

  // Punt no ar vazio
  gg.recoil = 0.32;
  sfx?.gravDryFire();
  return false;
}

// Secondary Fire (Mouse2): SOLTAR se segurando, ou PUXAR/CAPTURAR se livre
export function gravSecondaryDown(gg, camera, world, raycaster, sfx) {
  if (gg.heldProp) {
    if (gg.heldProp.alive) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      gg.heldProp.body.setLinvel({ x: fwd.x * 1.4, y: 0.4, z: fwd.z * 1.4 }, true);
    }
    gg.heldProp = null;
    gg.pulling = false;
    sfx?.gravDrop();
    return false;
  }

  // Tenta captura imediata se estiver dentro de 250 HU
  const near = findBestGravTarget(camera, world.props, GRAVGUN.TRACE_LENGTH, raycaster, world.worldGroup);
  if (near) {
    gg.heldProp = near.prop;
    gg.heldProp.body.wakeUp();
    gg.pulling = false;
    sfx?.gravPickup();
    return true;
  }

  // Caso contrário, ativa modo PULL contínuo enquanto segura o botão secundário
  gg.pulling = true;
  return false;
}

export function gravSecondaryUp(gg) {
  gg.pulling = false;
}

export function gravDrop(gg, sfx) {
  if (gg.heldProp) {
    gg.heldProp = null;
    sfx?.gravDrop();
  }
  gg.pulling = false;
}

// Atualiza física da Gravity Gun (mola de hold, pull à distância, detonação por impacto em alta velocidade e animação das garras)
export function updateGravGun(gg, dt, active, camera, world, raycaster, sfx, player) {
  // Verifica detonação de barris explosivos arremessados pela Gravity Gun em alta velocidade!
  for (const p of world.props) {
    if (!p.alive || !p.launchedHighSpeed) continue;
    p.launchedTimer -= dt;
    const v = p.body.linvel();
    const spd = Math.hypot(v.x, v.y, v.z);
    if (p.prevLaunchSpd !== undefined) {
      // Desaceleração brusca = colisão forte com parede, chão ou outro barril!
      const deltaV = p.prevLaunchSpd - spd;
      if (deltaV > 8.5 && p.prevLaunchSpd > GRAVGUN.LAUNCH_EXPLODE_SPEED) {
        p.launchedHighSpeed = false;
        if (p.type === 'explosive_barrel') {
          world.explodeProp(p, sfx, player);
          continue;
        } else if (p.type === 'crate') {
          world.damageProp(p, 25, new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.body.translation().x, p.body.translation().y, p.body.translation().z), sfx, player);
          continue;
        } else {
          sfx?.metalHit(0.8);
        }
      }
    }
    p.prevLaunchSpd = spd;
    if (p.launchedTimer <= 0 || spd < 2.0) {
      p.launchedHighSpeed = false;
      p.prevLaunchSpd = undefined;
    }
  }

  if (!active) {
    if (gg.heldProp) gravDrop(gg, sfx);
    gg.pulling = false;
    return;
  }

  // Mantém o prop segurado flutuando na frente das garras com mola firme (estilo CGrabController)
  if (gg.heldProp) {
    if (!gg.heldProp.alive) {
      gg.heldProp = null;
    } else {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const holdDistM = GRAVGUN.HOLD_DIST * HU_TO_M;
      const target = camera.position.clone().addScaledVector(fwd, holdDistM);
      const pos = gg.heldProp.body.translation();
      const dx = target.x - pos.x, dy = target.y - pos.y, dz = target.z - pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 3.2) {
        gg.heldProp = null;
        sfx?.gravDrop();
      } else {
        gg.heldProp.body.setLinvel({ x: dx * 15, y: dy * 15, z: dz * 15 }, true);
        gg.heldProp.body.setAngvel({ x: 0, y: 0.4, z: 0 }, true);
      }
    }
  } else if (gg.pulling) {
    // Puxa prop distante até entrar no alcance de captura (250 HU) e trava nas garras!
    const farTarget = findBestGravTarget(camera, world.props, GRAVGUN.PULL_LENGTH, raycaster, world.worldGroup);
    if (farTarget) {
      const p = farTarget.prop;
      if (farTarget.distM <= GRAVGUN.TRACE_LENGTH * HU_TO_M * 0.92) {
        gg.heldProp = p;
        gg.pulling = false;
        p.body.wakeUp();
        sfx?.gravPickup();
      } else {
        const t = p.body.translation();
        const toCam = new THREE.Vector3(
          camera.position.x - t.x,
          (camera.position.y - 0.15) - t.y,
          camera.position.z - t.z
        ).normalize();
        const pullImp = (GRAVGUN.PULL_FORCE * HU_TO_M) * dt * 1.35;
        p.body.wakeUp();
        p.body.applyImpulse(
          { x: toCam.x * pullImp, y: toCam.y * pullImp + p.mass * 0.22, z: toCam.z * pullImp },
          true
        );
      }
    }
  }

  // Checa se está mirando em algum prop para abrir as garras automaticamente (detalhe clássico do HL2!)
  if (gg.heldProp) {
    gg.hasTarget = true;
  } else {
    const hover = findBestGravTarget(camera, world.props, GRAVGUN.TRACE_LENGTH, raycaster, world.worldGroup);
    gg.hasTarget = !!hover;
  }

  // Animação suave das garras, recuo e brilho
  const targetOpen = gg.heldProp ? 1.0 : gg.pulling ? 0.85 : gg.hasTarget ? 0.55 : 0.0;
  gg.clawOpen += (targetOpen - gg.clawOpen) * Math.min(1, dt * 14);
  gg.recoil *= Math.exp(-dt * 14);
  if (gg.flashTimer > 0) gg.flashTimer = Math.max(0, gg.flashTimer - dt);
  const targetGlow = gg.heldProp ? 2.4 : gg.pulling ? 1.8 : gg.hasTarget ? 1.3 : 0.7;
  gg.glowIntensity += (targetGlow - gg.glowIntensity) * Math.min(1, dt * 10);
}

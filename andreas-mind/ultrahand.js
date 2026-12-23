import * as THREE from 'three';
import { HU_TO_M } from './source_physics.js';
import { findBestGravTarget, GRAVGUN } from './gravgun.js';

// ============================================================
//  ULTRAHAND (Gravity Gun + Cola/Descola estilo Zelda: TotK)
//  - Levita objetos e engenhocas inteiras
//  - Mostra preview luminoso verde-esmeralda quando perto de outro prop
//  - Cola fisicamente com Rapier3D Fixed Joint (Mouse1 / COLAR)
//  - Descola instantaneamente (R / DESCOLAR)
//  - Rotaciona o objeto levitado em 45° (Z / X ou botão GIRAR)
// ============================================================

export const ULTRAHAND = {
  GRAB_RANGE:  420.0, // HU (~8 m)
  HOLD_DIST:    98.0, // HU (~1.86 m) — distância ideal para encostar e colar objetos
  GLUE_MARGIN:   0.85, // metros extras além dos raios para ativar o snap de cola
};

export function createUltrahandState(scene) {
  // Visual 3D do preview de cola (linha + esfera esmeralda pulsando entre os 2 objetos)
  const previewGroup = new THREE.Group();
  const prevMat = new THREE.MeshBasicMaterial({ color: 0x36ffaa, transparent: true, opacity: 0.72 });
  const prevOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), prevMat);
  const prevBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1, 8), prevMat);
  previewGroup.add(prevOrb, prevBeam);
  previewGroup.visible = false;
  scene.add(previewGroup);

  // Raio esmeralda conectando a arma ao objeto levitado
  const tetherMat = new THREE.MeshBasicMaterial({ color: 0x2ee89a, transparent: true, opacity: 0.42 });
  const tetherMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 1, 8), tetherMat);
  tetherMesh.visible = false;
  scene.add(tetherMesh);

  return {
    heldProp: null,
    targetQuat: new THREE.Quaternion(),
    glueCandidate: null,
    clawOpen: 0,
    recoil: 0,
    glowIntensity: 0.8,
    pulsePhase: 0,
    previewGroup,
    prevOrb,
    prevBeam,
    tetherMesh,
  };
}

// Viewmodel verde-esmeralda estilo Zonai + Gravity Gun
export function createUltrahandViewmodel() {
  const root = new THREE.Group();
  const gun = new THREE.Group();
  root.add(gun);

  const matDark  = new THREE.MeshStandardMaterial({ color: 0x1b2220, roughness: 0.48, metalness: 0.65 });
  const matGold  = new THREE.MeshStandardMaterial({ color: 0xb89446, roughness: 0.36, metalness: 0.72 });
  const matJade  = new THREE.MeshBasicMaterial({ color: 0x2ee89a });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.048, 0.27, 12), matDark);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, -0.01, -0.04);
  gun.add(body);

  // Anéis dourados estilo Zonai
  const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.026, 12), matGold);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.set(0, -0.01, -0.155);
  gun.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.018, 12), matJade);
  ring2.rotation.x = Math.PI / 2;
  ring2.position.set(0, -0.01, -0.115);
  gun.add(ring2);

  // Cristal esmeralda central
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 1), matJade);
  core.position.set(0, -0.01, -0.205);
  gun.add(core);

  // 3 garras articuladas douradas/escuras
  const claws = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * 0.042, -0.01 + Math.sin(angle) * 0.042, -0.175);
    pivot.rotation.z = angle;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.013, 0.115), matDark);
    arm.position.set(0.018, 0, -0.055);
    pivot.add(arm);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.044), matGold);
    tip.position.set(0.008, 0, -0.12);
    tip.rotation.y = 0.35;
    pivot.add(tip);

    gun.add(pivot);
    claws.push({ pivot, baseAngle: angle });
  }

  const coreLight = new THREE.PointLight(0x2ee89a, 0.9, 4.2);
  coreLight.position.set(0, -0.01, -0.26);
  gun.add(coreLight);

  return { root, gun, core, claws, coreLight };
}

export function ultrahandGrabOrRelease(uh, camera, world, raycaster, sfx) {
  if (uh.heldProp) {
    uh.heldProp = null;
    uh.glueCandidate = null;
    sfx?.gravDrop();
    return false;
  }
  const hit = findBestGravTarget(camera, world.props, ULTRAHAND.GRAB_RANGE, raycaster, world.worldGroup);
  if (hit) {
    uh.heldProp = hit.prop;
    uh.heldProp.body.wakeUp();
    const r = uh.heldProp.body.rotation();
    uh.targetQuat.set(r.x, r.y, r.z, r.w);
    sfx?.ultrahandGrab();
    return true;
  }
  return false;
}

export function ultrahandPrimary(uh, camera, world, raycaster, player, sfx) {
  // Se não está segurando nada, Mouse1 também levita o objeto mirado!
  if (!uh.heldProp) {
    return ultrahandGrabOrRelease(uh, camera, world, raycaster, sfx);
  }

  // Se há um objeto próximo em preview de cola -> COLAR!
  if (uh.glueCandidate && uh.glueCandidate.alive && uh.heldProp.alive) {
    const ok = world.glueProps(uh.heldProp, uh.glueCandidate);
    if (ok) {
      uh.heldProp = null;
      uh.glueCandidate = null;
      uh.recoil = 0.7;
      sfx?.ultrahandGlue();
      return true;
    }
  }

  // Sem alvo de cola próximo -> arremessa estilo Gravity Gun!
  const p = uh.heldProp;
  uh.heldProp = null;
  uh.glueCandidate = null;
  if (p.alive) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const launchSpeedM = GRAVGUN.MAX_FORCE * HU_TO_M * 0.72;
    p.body.wakeUp();
    p.body.setLinvel({ x: fwd.x * launchSpeedM, y: fwd.y * launchSpeedM + 2.0, z: fwd.z * launchSpeedM }, true);
    uh.recoil = 0.85;
    player.punchPitchVel += 12.0;
    sfx?.gravPunt();
    return true;
  }
  return false;
}

export function ultrahandDetach(uh, camera, world, raycaster, sfx) {
  let target = uh.heldProp;
  if (!target) {
    const hit = findBestGravTarget(camera, world.props, ULTRAHAND.GRAB_RANGE, raycaster, world.worldGroup);
    target = hit?.prop || null;
  }
  if (!target) return false;
  const count = world.detachProp(target);
  if (count > 0) {
    uh.recoil = 0.45;
    sfx?.ultrahandDetach();
    return true;
  }
  return false;
}

export function ultrahandRotate(uh, axis = 'y', stepRad = Math.PI / 4) {
  if (!uh.heldProp) return;
  const rotAxis = axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const dq = new THREE.Quaternion().setFromAxisAngle(rotAxis, stepRad);
  uh.targetQuat.premultiply(dq).normalize();
}

export function ultrahandDrop(uh, sfx) {
  if (uh.heldProp) {
    uh.heldProp = null;
    uh.glueCandidate = null;
    sfx?.gravDrop();
  }
}

const _yAxis = new THREE.Vector3(0, 1, 0);

export function updateUltrahand(uh, dt, active, camera, world, sfx) {
  uh.pulsePhase += dt * 6.5;

  if (!active) {
    if (uh.heldProp) ultrahandDrop(uh, sfx);
    uh.previewGroup.visible = false;
    uh.tetherMesh.visible = false;
    return;
  }

  uh.glueCandidate = null;

  if (uh.heldProp) {
    if (!uh.heldProp.alive) {
      uh.heldProp = null;
    } else {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const targetPos = camera.position.clone().addScaledVector(fwd, ULTRAHAND.HOLD_DIST * HU_TO_M);
      const pos = uh.heldProp.body.translation();
      const curPos = new THREE.Vector3(pos.x, pos.y, pos.z);
      const dx = targetPos.x - curPos.x, dy = targetPos.y - curPos.y, dz = targetPos.z - curPos.z;

      if (Math.hypot(dx, dy, dz) > 4.0) {
        uh.heldProp = null;
        sfx?.gravDrop();
      } else {
        uh.heldProp.body.wakeUp();
        uh.heldProp.body.setLinvel({ x: dx * 13, y: dy * 13, z: dz * 13 }, true);
        // Alinha suavemente à rotação desejada (45° snaps)
        const r = uh.heldProp.body.rotation();
        const curQ = new THREE.Quaternion(r.x, r.y, r.z, r.w);
        const errQ = uh.targetQuat.clone().multiply(curQ.invert());
        if (errQ.w < 0) { errQ.x = -errQ.x; errQ.y = -errQ.y; errQ.z = -errQ.z; errQ.w = -errQ.w; }
        const angle = 2 * Math.acos(Math.max(-1, Math.min(1, errQ.w)));
        const sinHalf = Math.sqrt(Math.max(0, 1 - errQ.w * errQ.w));
        if (sinHalf > 0.002 && angle > 0.01) {
          const gain = Math.min(10, angle * 12);
          uh.heldProp.body.setAngvel({
            x: (errQ.x / sinHalf) * gain,
            y: (errQ.y / sinHalf) * gain,
            z: (errQ.z / sinHalf) * gain,
          }, true);
        } else {
          uh.heldProp.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }

        // Procura o prop mais próximo elegível para COLAR (não pode já estar no mesmo grupo colado)
        const connected = world.getConnectedProps(uh.heldProp);
        const rA = Math.max(0.28, uh.heldProp.radiusHU * HU_TO_M);
        let bestCand = null;
        let bestDist = Infinity;
        for (const other of world.props) {
          if (!other.alive || connected.has(other)) continue;
          const ot = other.body.translation();
          const dist = Math.hypot(ot.x - curPos.x, ot.y - curPos.y, ot.z - curPos.z);
          const maxGlueDist = rA + Math.max(0.28, other.radiusHU * HU_TO_M) + ULTRAHAND.GLUE_MARGIN;
          if (dist < maxGlueDist && dist < bestDist) {
            bestDist = dist;
            bestCand = other;
          }
        }
        uh.glueCandidate = bestCand;

        // Atualiza raio esmeralda da arma até o objeto levitado
        const muzzleW = camera.position.clone()
          .addScaledVector(fwd, 0.55)
          .addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), 0.16)
          .addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(camera.quaternion), 0.15);
        const tDir = curPos.clone().sub(muzzleW);
        const tLen = tDir.length();
        uh.tetherMesh.visible = true;
        uh.tetherMesh.position.copy(muzzleW).lerp(curPos, 0.5);
        uh.tetherMesh.scale.set(1, Math.max(0.05, tLen), 1);
        if (tLen > 0.001) uh.tetherMesh.quaternion.setFromUnitVectors(_yAxis, tDir.divideScalar(tLen));
      }
    }
  } else {
    uh.tetherMesh.visible = false;
  }

  // Atualiza preview visual da cola verde-esmeralda conectando as SUPERFÍCIES exatas de contato!
  if (uh.heldProp && uh.glueCandidate) {
    const pA = uh.heldProp.body.translation();
    const pB = uh.glueCandidate.body.translation();
    const vA = new THREE.Vector3(pA.x, pA.y, pA.z);
    const vB = new THREE.Vector3(pB.x, pB.y, pB.z);
    const diff = vB.clone().sub(vA);
    const dist = diff.length();
    const dir = dist > 0.001 ? diff.clone().divideScalar(dist) : new THREE.Vector3(0, -1, 0);
    const extA = world.getSupportDistance(uh.heldProp, dir);
    const extB = world.getSupportDistance(uh.glueCandidate, dir.clone().negate());
    const surfA = vA.clone().addScaledVector(dir, extA);
    const surfB = vB.clone().addScaledVector(dir, -extB);
    const gap = surfB.clone().sub(surfA);
    const gapLen = gap.length();
    const pulse = 0.85 + 0.25 * Math.sin(uh.pulsePhase);

    uh.previewGroup.visible = true;
    uh.prevOrb.position.copy(surfB);
    uh.prevOrb.scale.setScalar(pulse * 1.15);
    uh.prevBeam.position.copy(surfA).lerp(surfB, 0.5);
    uh.prevBeam.scale.set(pulse, Math.max(0.04, gapLen), pulse);
    if (gapLen > 0.001) uh.prevBeam.quaternion.setFromUnitVectors(_yAxis, gap.divideScalar(gapLen));
  } else {
    uh.previewGroup.visible = false;
  }

  // Animação suave das garras e brilho
  const targetOpen = uh.heldProp ? 1.0 : 0.15;
  uh.clawOpen += (targetOpen - uh.clawOpen) * Math.min(1, dt * 14);
  uh.recoil *= Math.exp(-dt * 14);
  const targetGlow = uh.glueCandidate ? 2.8 : uh.heldProp ? 1.9 : 0.85;
  uh.glowIntensity += (targetGlow - uh.glowIntensity) * Math.min(1, dt * 10);
}

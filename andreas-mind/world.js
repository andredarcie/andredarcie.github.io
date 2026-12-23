import * as THREE from 'three';
import RAPIER from 'rapier';
import { HU_TO_M, HL2, applyHL2Damage } from './source_physics.js';

// Textura procedural estilo Valve Hammer Dev Texture (grade 64 HU / 128 HU)
function makeDevTexture(bgHex, lineHex, accentHex, label = '', maxAniso = 4) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = bgHex;
  g.fillRect(0, 0, 256, 256);

  g.strokeStyle = lineHex;
  g.globalAlpha = 0.22;
  g.lineWidth = 1;
  for (let i = 0; i <= 256; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  g.globalAlpha = 0.72;
  g.strokeStyle = accentHex;
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 253, 253);
  g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke();
  g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();

  if (label) {
    g.globalAlpha = 0.55;
    g.fillStyle = accentHex;
    g.font = '700 18px monospace';
    g.textAlign = 'center';
    g.fillText(label, 128, 72);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, Math.max(1, maxAniso));
  return t;
}

function makeLabelTexture(text, sub = '') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1d20';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#f5b82e';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 506, 122);
  g.fillStyle = '#f5b82e';
  g.font = '800 36px monospace';
  g.textAlign = 'center';
  g.fillText(text, 256, sub ? 58 : 76);
  if (sub) {
    g.fillStyle = '#cfd4da';
    g.font = '600 22px monospace';
    g.fillText(sub, 256, 98);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function createHL2World(scene, { maxAnisotropy = 4 } = {}) {
  await RAPIER.init();
  // Gravidade exata do HL2 convertida para metros: -600 * 0.01905 = -11.43 m/s²
  const physWorld = new RAPIER.World({ x: 0, y: -HL2.GRAVITY * HU_TO_M, z: 0 });
  physWorld.timestep = 1 / 60;

  const solids = [];       // AABBs estáticas em HU para o controlador Source do jogador
  const props = [];        // Barris e caixotes rígidos no Rapier3D
  const particles = [];
  const decals = [];
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const texGray   = makeDevTexture('#4c5056', '#d0d5dc', '#7f8792', '128 HU', maxAnisotropy);
  const texOrange = makeDevTexture('#b46224', '#ffe2c2', '#f0a050', 'MEASURE', maxAnisotropy);
  const texFloor  = makeDevTexture('#393d42', '#9aa2ad', '#5e6570', '', maxAnisotropy);

  const matFloor  = new THREE.MeshStandardMaterial({ map: texFloor, roughness: 0.88 });
  const matWall   = new THREE.MeshStandardMaterial({ map: texGray, roughness: 0.85 });
  const matOrange = new THREE.MeshStandardMaterial({ map: texOrange, roughness: 0.78 });

  // Bloco estático sincronizado entre Three.js, colisão Source do jogador e Rapier3D
  function addBlock(minX, minY, minZ, maxX, maxY, maxZ, mat = matWall) {
    const sx = maxX - minX, sy = maxY - minY, sz = maxZ - minZ;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
    const sxM = sx * HU_TO_M, syM = sy * HU_TO_M, szM = sz * HU_TO_M;
    const cxM = cx * HU_TO_M, cyM = cy * HU_TO_M, czM = cz * HU_TO_M;

    const geo = new THREE.BoxGeometry(sxM, syM, szM);
    const uv = geo.attributes.uv;
    const dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
    for (let f = 0; f < 6; f++) {
      const [uScale, vScale] = dims[f];
      for (let k = 0; k < 4; k++) {
        const idx = f * 4 + k;
        uv.setXY(idx, uv.getX(idx) * (uScale / 128), uv.getY(idx) * (vScale / 128));
      }
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cxM, cyM, czM);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isWorld = true;
    worldGroup.add(mesh);

    // Collider estático no Rapier3D
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(cxM, cyM, czM);
    const body = physWorld.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(sxM / 2, syM / 2, szM / 2)
      .setFriction(0.75)
      .setRestitution(0.10);
    physWorld.createCollider(colDesc, body);

    solids.push({ minX, maxX, minY, maxY, minZ, maxZ, mesh });
    return mesh;
  }

  function addSign(text, sub, x, y, z, rotY = 0) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(120 * HU_TO_M, 30 * HU_TO_M),
      new THREE.MeshBasicMaterial({ map: makeLabelTexture(text, sub) })
    );
    m.position.set(x * HU_TO_M, y * HU_TO_M, z * HU_TO_M);
    m.rotation.y = rotY;
    worldGroup.add(m);
  }

  // ---- ARENA PRINCIPAL (1600 × 1600 HU) ----
  addBlock(-800, -32, -800, 800, 0, 800, matFloor);
  addBlock(-832, 0, -832, 832, 256, -800, matWall);
  addBlock(-832, 0,  800, 832, 256,  832, matWall);
  addBlock(-832, 0, -800, -800, 256, 800, matWall);
  addBlock( 800, 0, -800,  832, 256, 800, matWall);

  // ---- ÁREA DE TESTE DE MOVIMENTAÇÃO (lado esquerdo, X < -200) ----
  for (let i = 0; i < 6; i++) {
    addBlock(-560 + i * 24, 0, 120, -560 + (i + 1) * 24, (i + 1) * 18, 260, matOrange);
  }
  addBlock(-416, 0, 120, -280, 108, 260, matOrange);
  addSign('18 HU STAIRS', 'sv_stepsize = 18', -480, 148, 118, 0);

  addBlock(-660, 0, -240, -580, 21, -160, matOrange);
  addSign('21 HU JUMP', 'Normal Jump', -620, 62, -158, 0);

  addBlock(-540, 0, -240, -460, 42, -160, matOrange);
  addSign('42 HU JUMP', 'Crouch-Jump (Space+Ctrl)', -500, 84, -158, 0);

  addBlock(-420, 0, -240, -340, 56, -160, matOrange);
  addSign('56 HU JUMP', 'Max Crouch-Jump', -380, 98, -158, 0);

  addBlock(-680, 0, -480, -640, 128, -320, matWall);
  addBlock(-520, 0, -480, -480, 128, -320, matWall);
  addBlock(-640, 42, -480, -520, 128, -320, matOrange);
  addSign('42 HU TUNNEL', 'Hold Ctrl (36 HU hull)', -580, 106, -318, 0);

  // ---- ESTANDE DE TIRO DE BARRIS (Rapier3D VPhysics) ----
  addBlock(-140, 0, -580, 420, 48, -480, matOrange);
  addSign('HL2 VPHYSICS · RAPIER3D', 'Shoot, Push, or [E] Grab Barrels | [T] Reset', 140, 170, -795, 0);

  // ---- MATERIAIS DE BARRIS E CAIXOTES ----
  const matExplosive = new THREE.MeshStandardMaterial({ color: 0xc22b22, roughness: 0.45, metalness: 0.35 });
  const matStripe    = new THREE.MeshStandardMaterial({ color: 0xebe6d8, roughness: 0.55, metalness: 0.15 });
  const matBlueMetal = new THREE.MeshStandardMaterial({ color: 0x355c7d, roughness: 0.48, metalness: 0.45 });
  const matCrate     = new THREE.MeshStandardMaterial({ color: 0xb0864d, roughness: 0.85, metalness: 0.05 });
  const matPlank     = new THREE.MeshStandardMaterial({ color: 0x9b6b3b, roughness: 0.82, metalness: 0.04 });
  const matRocketBody = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.35, metalness: 0.55 });
  const matRocketTip  = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.40, metalness: 0.35 });
  const matRocketFin  = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.48, metalness: 0.60 });
  const matRocketCore = new THREE.MeshBasicMaterial({ color: 0x2ee89a });
  const matGlue       = new THREE.MeshStandardMaterial({
    color: 0x1bf08d, emissive: 0x0ea862, emissiveIntensity: 0.95,
    roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.94
  });
  const matGlueDark   = new THREE.MeshStandardMaterial({
    color: 0x0b7a49, emissive: 0x075232, emissiveIntensity: 0.65,
    roughness: 0.20, metalness: 0.10, transparent: true, opacity: 0.96
  });
  const glueBlobGeo   = new THREE.SphereGeometry(0.085, 10, 8);
  const glueDiscGeo   = new THREE.CylinderGeometry(0.18, 0.20, 0.055, 14);
  const glueJoints = [];  // { joint, propA, propB, localA, localB, localNormalA, vis }
  const pendingGlues = []; // { propA, propB, startPosA, targetPosA, groupOffsets, progress, duration, sfx }

  // Barril físico real (oildrum001_explosive.mdl: 45 HU altura, 14.5 HU raio, ~50 kg!)
  function createBarrel(x, y, z, explosive = true) {
    const r = 14.5, h = 45.0;
    const rM = r * HU_TO_M, halfHM = (h / 2) * HU_TO_M;
    const xM = x * HU_TO_M, yM = (y + h / 2 + 0.2) * HU_TO_M, zM = z * HU_TO_M;

    const g = new THREE.Group();
    const bodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rM, rM, h * HU_TO_M, 18),
      explosive ? matExplosive : matBlueMetal
    );
    bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
    g.add(bodyMesh);
    for (const dy of [-12, 12]) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry((r + 0.6) * HU_TO_M, (r + 0.6) * HU_TO_M, 2.2 * HU_TO_M, 18),
        explosive ? matStripe : matWall
      );
      ring.position.y = dy * HU_TO_M;
      g.add(ring);
    }

    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(xM, yM, zM)
      .setLinearDamping(0.22)
      .setAngularDamping(0.32)
      .setCcdEnabled(true);
    const body = physWorld.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cylinder(halfHM, rM)
      .setMass(explosive ? 45.0 : 50.0)
      .setFriction(0.62)
      .setRestitution(0.18);
    physWorld.createCollider(colDesc, body);

    const prop = {
      type: explosive ? 'explosive_barrel' : 'metal_barrel',
      shape: 'cylinder',
      halfExtents: { x: rM, y: halfHM, z: rM },
      mesh: g,
      body,
      radiusHU: r,
      halfHHU: h / 2,
      mass: explosive ? 45.0 : 50.0,
      hp: explosive ? 25 : 9999, // 25 HP = 5 tiros de 9mm USP Match
      burning: false,
      burnTimer: 0,
      alive: true,
    };
    g.position.set(xM, yM, zM);
    g.traverse(o => { if (o.isMesh) o.userData.prop = prop; });
    worldGroup.add(g);
    props.push(prop);
    return prop;
  }

  function createCrate(x, y, z, size = 32) {
    const sM = size * HU_TO_M, halfM = sM / 2;
    const xM = x * HU_TO_M, yM = (y + size / 2 + 0.2) * HU_TO_M, zM = z * HU_TO_M;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sM, sM, sM), matCrate);
    mesh.castShadow = true; mesh.receiveShadow = true;

    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(xM, yM, zM)
      .setLinearDamping(0.25)
      .setAngularDamping(0.35)
      .setCcdEnabled(true);
    const body = physWorld.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfM, halfM, halfM)
      .setMass(24.0)
      .setFriction(0.68)
      .setRestitution(0.12);
    physWorld.createCollider(colDesc, body);

    const prop = {
      type: 'crate',
      shape: 'box',
      halfExtents: { x: halfM, y: halfM, z: halfM },
      mesh,
      body,
      radiusHU: size * 0.55,
      halfHHU: size / 2,
      mass: 24.0,
      hp: 20,
      burning: false,
      burnTimer: 0,
      alive: true,
    };
    mesh.position.set(xM, yM, zM);
    mesh.userData.prop = prop;
    worldGroup.add(mesh);
    props.push(prop);
    return prop;
  }

  // Ripa de madeira (ideal para montar engenhocas colando barris e foguetes!)
  function createPlank(x, y, z, lenHU = 96, thickHU = 6, widthHU = 20, rotY = 0) {
    const lM = lenHU * HU_TO_M, tM = thickHU * HU_TO_M, wM = widthHU * HU_TO_M;
    const xM = x * HU_TO_M, yM = (y + thickHU / 2 + 0.3) * HU_TO_M, zM = z * HU_TO_M;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(lM, tM, wM), matPlank);
    mesh.castShadow = true; mesh.receiveShadow = true;

    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(xM, yM, zM)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(0.24)
      .setAngularDamping(0.36)
      .setCcdEnabled(true);
    const body = physWorld.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(lM / 2, tM / 2, wM / 2)
      .setMass(16.0)
      .setFriction(0.72)
      .setRestitution(0.10);
    physWorld.createCollider(colDesc, body);

    const prop = {
      type: 'plank',
      shape: 'box',
      halfExtents: { x: lM / 2, y: tM / 2, z: wM / 2 },
      mesh,
      body,
      radiusHU: lenHU * 0.42,
      halfHHU: thickHU / 2,
      mass: 16.0,
      hp: 9999,
      burning: false,
      burnTimer: 0,
      alive: true,
    };
    mesh.position.set(xM, yM, zM);
    mesh.quaternion.copy(q);
    mesh.userData.prop = prop;
    worldGroup.add(mesh);
    props.push(prop);
    return prop;
  }

  // Foguete / Míssil estilo Zonai (aperte E para ativar e voar com empuxo físico real no Rapier3D!)
  function createRocket(x, y, z, tiltX = 0, rotY = 0) {
    const r = 7.2, h = 40.0;
    const rM = r * HU_TO_M, halfHM = (h / 2) * HU_TO_M;
    const xM = x * HU_TO_M, yM = (y + (Math.abs(tiltX) > 0.5 ? r : h / 2) + 0.4) * HU_TO_M, zM = z * HU_TO_M;

    const g = new THREE.Group();
    // Fuselagem metálica (eixo +Y local é o nariz/direção do empuxo!)
    const bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(rM * 0.88, rM, h * 0.68 * HU_TO_M, 14), matRocketBody);
    bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
    g.add(bodyMesh);

    // Ogiva vermelha no topo (+Y)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(rM * 0.88, h * 0.34 * HU_TO_M, 14), matRocketTip);
    nose.position.y = h * 0.50 * HU_TO_M;
    nose.castShadow = true;
    g.add(nose);

    // Anel luminoso verde-esmeralda (indica que pode ser ativado com E!)
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rM * 1.03, rM * 1.03, 3.2 * HU_TO_M, 14), matRocketCore);
    ring.position.y = h * 0.14 * HU_TO_M;
    g.add(ring);

    // 4 aletas traseiras estabilizadoras
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(rM * 0.28, h * 0.26 * HU_TO_M, rM * 1.1), matRocketFin);
      const a = (i * Math.PI) / 2;
      fin.position.set(Math.sin(a) * rM * 0.95, -h * 0.24 * HU_TO_M, Math.cos(a) * rM * 0.95);
      fin.rotation.y = a;
      g.add(fin);
    }

    // Bocal traseiro + cone de chama visível quando ligado
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(rM * 0.58, rM * 0.78, 5.5 * HU_TO_M, 12), matRocketFin);
    nozzle.position.y = -h * 0.38 * HU_TO_M;
    g.add(nozzle);

    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a24, transparent: true, opacity: 0.92 });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(rM * 0.85, 28 * HU_TO_M, 10), flameMat);
    flame.rotation.x = Math.PI;
    flame.position.y = -h * 0.38 * HU_TO_M - 14 * HU_TO_M;
    flame.visible = false;
    g.add(flame);

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, rotY, 0, 'YXZ'));
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(xM, yM, zM)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(0.14)
      .setAngularDamping(0.42)
      .setCcdEnabled(true);
    const body = physWorld.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cylinder(halfHM, rM)
      .setMass(14.0)
      .setFriction(0.55)
      .setRestitution(0.16);
    physWorld.createCollider(colDesc, body);

    const prop = {
      type: 'rocket',
      shape: 'cylinder',
      halfExtents: { x: rM, y: halfHM, z: rM },
      mesh: g,
      flame,
      body,
      radiusHU: r * 1.6,
      halfHHU: h / 2,
      mass: 14.0,
      hp: 9999,
      burning: false,
      burnTimer: 0,
      ignited: false,
      fuel: 4.2, // segundos de empuxo intenso!
      alive: true,
    };
    g.position.set(xM, yM, zM);
    g.quaternion.copy(q);
    g.traverse(o => { if (o.isMesh) o.userData.prop = prop; });
    worldGroup.add(g);
    props.push(prop);
    return prop;
  }

  // ---- SISTEMA DE COLA FÍSICA COM CONTATO DE SUPERFÍCIE EXATO (ULTRAHAND / RAPIER3D) ----
  // Ponto mais próximo na superfície real (OBB ou cilindro) de `prop` até `pointW` no mundo
  function closestPointOnProp(prop, pointW) {
    const t = prop.body.translation();
    const r = prop.body.rotation();
    const pos = new THREE.Vector3(t.x, t.y, t.z);
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const invQ = q.clone().invert();
    const local = pointW.clone().sub(pos).applyQuaternion(invQ);
    const he = prop.halfExtents || { x: prop.radiusHU * HU_TO_M, y: prop.halfHHU * HU_TO_M, z: prop.radiusHU * HU_TO_M };

    if (prop.shape === 'cylinder') {
      local.y = Math.max(-he.y, Math.min(he.y, local.y));
      const rad = Math.hypot(local.x, local.z);
      if (rad > he.x && rad > 1e-5) {
        const s = he.x / rad;
        local.x *= s;
        local.z *= s;
      }
    } else {
      local.x = Math.max(-he.x, Math.min(he.x, local.x));
      local.y = Math.max(-he.y, Math.min(he.y, local.y));
      local.z = Math.max(-he.z, Math.min(he.z, local.z));
    }
    return local.applyQuaternion(q).add(pos);
  }

  // Encontra o par exato de pontos mais próximos nas superfícies físicas de propA e propB (2 iterações alternadas = precisão milimétrica!)
  function getClosestSurfacePair(propA, propB) {
    const tA = propA.body.translation();
    const tB = propB.body.translation();
    let surfA = new THREE.Vector3(tA.x, tA.y, tA.z);
    let surfB = new THREE.Vector3(tB.x, tB.y, tB.z);
    for (let i = 0; i < 3; i++) {
      surfB = closestPointOnProp(propB, surfA);
      surfA = closestPointOnProp(propA, surfB);
    }
    const gapVec = surfB.clone().sub(surfA);
    const gapDist = gapVec.length();
    const normal = gapDist > 1e-4
      ? gapVec.clone().divideScalar(gapDist)
      : new THREE.Vector3(tB.x - tA.x, tB.y - tA.y, tB.z - tA.z).normalize();
    if (normal.lengthSq() < 0.01) normal.set(0, -1, 0);
    return { surfA, surfB, gapVec, gapDist, normal };
  }

  // Visual orgânico e bem perceptível de cola verde esmeralda (estilo Zelda: TotK) espremida na emenda!
  function makeGlueVisual() {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(glueDiscGeo, matGlueDark);
    disc.scale.set(1.22, 1.0, 1.22);
    g.add(disc);

    const core = new THREE.Mesh(glueBlobGeo, matGlue);
    core.scale.set(1.65, 0.62, 1.65);
    g.add(core);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.18;
      const dist = 0.12 + (i % 3) * 0.045;
      const blob = new THREE.Mesh(glueBlobGeo, i % 2 === 0 ? matGlue : matGlueDark);
      const sx = 0.78 + (i % 3) * 0.24;
      const sy = 0.52 + ((i + 1) % 2) * 0.22;
      const sz = 0.72 + ((i + 2) % 3) * 0.22;
      blob.scale.set(sx, sy, sz);
      blob.position.set(Math.cos(a) * dist, ((i % 3) - 1) * 0.018, Math.sin(a) * dist);
      g.add(blob);
    }

    worldGroup.add(g);
    return { g };
  }

  // Trava fisicamente propA em contato direto com propB (0 mm de vão!)
  function finalizeGlue(propA, propB, sfx) {
    if (!propA?.alive || !propB?.alive || propA === propB) return false;
    for (const j of glueJoints) {
      if ((j.propA === propA && j.propB === propB) || (j.propA === propB && j.propB === propA)) {
        return false;
      }
    }

    // Garante encoste final exato antes de criar a junta rígida
    const { surfA, surfB, gapVec, gapDist, normal } = getClosestSurfacePair(propA, propB);
    const embed = normal.clone().multiplyScalar(0.012); // 1.2 cm de encaixe firme na cola
    const shift = gapDist > 1e-4 ? gapVec.clone().add(embed) : new THREE.Vector3();

    const groupA = getConnectedProps(propA);
    for (const gp of groupA) {
      if (!gp.alive) continue;
      const gt = gp.body.translation();
      gp.body.setTranslation({ x: gt.x + shift.x, y: gt.y + shift.y, z: gt.z + shift.z }, true);
      gp.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      gp.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    propB.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    propB.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

    const tA = propA.body.translation(), rA = propA.body.rotation();
    const tB = propB.body.translation(), rB = propB.body.rotation();
    const pA = new THREE.Vector3(tA.x, tA.y, tA.z);
    const pB = new THREE.Vector3(tB.x, tB.y, tB.z);
    const qA = new THREE.Quaternion(rA.x, rA.y, rA.z, rA.w);
    const qB = new THREE.Quaternion(rB.x, rB.y, rB.z, rB.w);
    const invQA = qA.clone().invert();
    const invQB = qB.clone().invert();

    const contactW = surfB.clone();
    const localA = contactW.clone().sub(pA).applyQuaternion(invQA);
    const localB = contactW.clone().sub(pB).applyQuaternion(invQB);
    const localNormalA = normal.clone().applyQuaternion(invQA).normalize();

    const relQ = invQA.clone().multiply(qB);
    const jData = RAPIER.JointData.fixed(
      { x: localA.x, y: localA.y, z: localA.z },
      { x: relQ.x,   y: relQ.y,   z: relQ.z,   w: relQ.w },
      { x: localB.x, y: localB.y, z: localB.z },
      { x: 0,        y: 0,        z: 0,        w: 1 }
    );
    const joint = physWorld.createImpulseJoint(jData, propA.body, propB.body, true);
    const vis = makeGlueVisual();
    glueJoints.push({ joint, propA, propB, localA, localB, localNormalA, vis });

    const midHU = { x: contactW.x / HU_TO_M, y: contactW.y / HU_TO_M, z: contactW.z / HU_TO_M };
    for (let i = 0; i < 16; i++) {
      spawnParticle(
        midHU.x, midHU.y, midHU.z,
        (Math.random()*2-1)*130, 45 + Math.random()*130, (Math.random()*2-1)*130,
        0x2ee89a, 0.36 + Math.random()*0.22, 1.35, 240
      );
    }
    sfx?.ultrahandGlue();
    return true;
  }

  // Inicia o voo magnético suave de propA até encostar fisicamente em propB, e só então cola!
  function glueProps(propA, propB, sfx) {
    if (!propA?.alive || !propB?.alive || propA === propB) return false;
    for (const j of glueJoints) {
      if ((j.propA === propA && j.propB === propB) || (j.propA === propB && j.propB === propA)) return false;
    }
    for (const pg of pendingGlues) {
      if (pg.propA === propA || pg.propB === propA) return false;
    }

    const { gapDist } = getClosestSurfacePair(propA, propB);
    if (gapDist <= 0.03) {
      return finalizeGlue(propA, propB, sfx);
    }

    const tA = propA.body.translation();
    const startPosA = new THREE.Vector3(tA.x, tA.y, tA.z);
    const groupA = getConnectedProps(propA);
    const groupOffsets = [];
    for (const gp of groupA) {
      if (!gp.alive) continue;
      const gt = gp.body.translation();
      groupOffsets.push({ prop: gp, offset: new THREE.Vector3(gt.x - startPosA.x, gt.y - startPosA.y, gt.z - startPosA.z) });
    }
    pendingGlues.push({
      propA,
      propB,
      groupOffsets,
      progress: 0,
      duration: Math.max(0.10, Math.min(0.24, gapDist * 0.28)),
      sfx,
    });
    return true;
  }

  function detachProp(prop) {
    let removed = 0;
    for (let i = glueJoints.length - 1; i >= 0; i--) {
      const g = glueJoints[i];
      if (g.propA === prop || g.propB === prop) {
        try { physWorld.removeImpulseJoint(g.joint, true); } catch {}
        worldGroup.remove(g.vis.g);
        glueJoints.splice(i, 1);
        removed++;
      }
    }
    if (removed > 0 && prop?.alive) {
      const t = prop.body.translation();
      for (let i = 0; i < 10; i++) {
        spawnParticle(
          t.x / HU_TO_M, t.y / HU_TO_M, t.z / HU_TO_M,
          (Math.random()*2-1)*110, 40 + Math.random()*100, (Math.random()*2-1)*110,
          0x2ee89a, 0.28 + Math.random()*0.15, 1.1, 260
        );
      }
    }
    return removed;
  }

  function isGlued(prop) {
    for (const g of glueJoints) {
      if (g.propA === prop || g.propB === prop) return true;
    }
    return false;
  }

  function getConnectedProps(rootProp) {
    const visited = new Set([rootProp]);
    const queue = [rootProp];
    while (queue.length) {
      const cur = queue.shift();
      for (const g of glueJoints) {
        if (g.propA === cur && !visited.has(g.propB)) { visited.add(g.propB); queue.push(g.propB); }
        if (g.propB === cur && !visited.has(g.propA)) { visited.add(g.propA); queue.push(g.propA); }
      }
    }
    return visited;
  }

  // Ativa o foguete mirado — ou TODOS os foguetes colados na mesma engenhoca (como no Zelda TotK!)
  function igniteRocket(prop, sfx) {
    if (!prop?.alive) return false;
    const connected = getConnectedProps(prop);
    let count = 0;
    for (const p of connected) {
      if (p.type === 'rocket' && p.alive && !p.ignited && p.fuel > 0) {
        p.ignited = true;
        p.flame.visible = true;
        p.body.wakeUp();
        count++;
      }
    }
    if (count > 0) {
      sfx?.rocketIgnite();
      return true;
    }
    return false;
  }

  function activateTargetRocket(camera, raycaster, sfx) {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    raycaster.set(camera.position, dir);
    raycaster.far = 220 * HU_TO_M;
    const hits = raycaster.intersectObjects(worldGroup.children, true);
    if (hits.length && hits[0].object.userData.prop?.alive) {
      return igniteRocket(hits[0].object.userData.prop, sfx);
    }
    return false;
  }

  function removeProp(p) {
    if (!p.alive) return;
    detachProp(p);
    p.alive = false;
    worldGroup.remove(p.mesh);
    physWorld.removeRigidBody(p.body);
  }

  let heldProp = null;

  function spawnDefaultProps() {
    heldProp = null;
    pendingGlues.length = 0;
    for (const g of glueJoints) {
      try { physWorld.removeImpulseJoint(g.joint, true); } catch {}
      worldGroup.remove(g.vis.g);
    }
    glueJoints.length = 0;
    for (const p of props) {
      if (p.alive) {
        worldGroup.remove(p.mesh);
        physWorld.removeRigidBody(p.body);
      }
    }
    props.length = 0;

    // Fileira frontal de barris explosivos vermelhos (fáceis de testar tiro, tombamento e empurrão!)
    createBarrel(-60, 0, -240, true);
    createBarrel(  0, 0, -240, true);
    createBarrel( 60, 0, -240, true);

    // Grupo em cadeia (reação em cadeia de explosões!)
    createBarrel(210, 0, -320, true);
    createBarrel(246, 0, -342, true);
    createBarrel(185, 0, -354, true);
    createBarrel(218, 0, -376, true);
    createBarrel(215, 46, -348, true);

    // Barris metálicos azuis físicos (tombam, rolam e podem ser empurrados ou pegos com E)
    createBarrel(-190, 0, -270, false);
    createBarrel(-150, 0, -295, false);
    createBarrel(-170, 46, -282, false);

    // Barris na plataforma elevada ao fundo (48 HU de altura)
    createBarrel(-40, 48, -530, true);
    createBarrel( 50, 48, -530, false);
    createBarrel(140, 48, -530, true);
    createBarrel(230, 48, -530, true);
    createBarrel(320, 48, -530, false);

    // Pilha de caixotes
    createCrate(360, 0, -260, 32);
    createCrate(396, 0, -260, 32);
    createCrate(378, 33, -260, 32);

    // Ripas de madeira no chão (para levitar e colar em barris e foguetes com a Ultrahand!)
    createPlank(-120, 0, -70,  96, 6, 20, 0.12);
    createPlank(-120, 0, -108, 96, 6, 20, -0.05);
    createPlank( 130, 0, -80,  96, 6, 20, -0.18);
    createPlank( 130, 0, -118, 96, 6, 20, 0.08);

    // Foguetes / Mísseis (cole em ripas ou barris e aperte E para acionar!)
    createRocket( -50, 0, -88, 0, 0);
    createRocket( -22, 0, -88, 0, 0);
    createRocket(  22, 0, -88, -Math.PI / 2, 0);       // deitado apontando para os barris (-Z)
    createRocket(  56, 0, -88, -Math.PI / 2, -0.18);   // deitado pronto para teste rápido!
  }
  spawnDefaultProps();

  // ---- PARTÍCULAS E MARCAS DE BALA ----
  const sparkGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
  const fireGeo  = new THREE.SphereGeometry(0.14, 8, 6);
  const decalGeo = new THREE.CircleGeometry(0.032, 8);
  const decalMat = new THREE.MeshBasicMaterial({ color: 0x161616, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

  function spawnParticle(x, y, z, vx, vy, vz, color, life, scale = 1, gravity = 450) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const m = new THREE.Mesh(scale > 2 ? fireGeo : sparkGeo, mat);
    m.position.set(x * HU_TO_M, y * HU_TO_M, z * HU_TO_M);
    m.scale.setScalar(scale);
    worldGroup.add(m);
    particles.push({ mesh: m, mat, x, y, z, vx, vy, vz, life, maxLife: life, scale, gravity });
  }

  function addBulletDecal(pointM, normal) {
    const m = new THREE.Mesh(decalGeo, decalMat);
    m.position.copy(pointM).addScaledVector(normal, 0.004);
    m.lookAt(pointM.clone().add(normal));
    worldGroup.add(m);
    decals.push(m);
    if (decals.length > 60) worldGroup.remove(decals.shift());
  }

  function explodeProp(p, sfx, player) {
    if (!p.alive) return;
    if (heldProp === p) heldProp = null;
    const posM = p.body.translation();
    const px = posM.x / HU_TO_M, py = posM.y / HU_TO_M, pz = posM.z / HU_TO_M;
    removeProp(p);
    sfx?.explosion();

    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 240;
      spawnParticle(px, py + 8, pz, Math.cos(a)*spd, 90 + Math.random()*260, Math.sin(a)*spd,
        i % 3 === 0 ? 0xffd24d : i % 2 === 0 ? 0xff5a1f : 0x333333,
        0.35 + Math.random() * 0.45, 2.5 + Math.random() * 2.8, i % 3 === 2 ? -60 : 350);
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 180 + Math.random() * 340;
      spawnParticle(px, py + 10, pz, Math.cos(a)*spd, 140 + Math.random()*280, Math.sin(a)*spd,
        0xffc857, 0.45 + Math.random() * 0.35, 1.3, 600);
    }

    // Onda de choque radial real no Rapier3D (lança barris e caixotes e causa reação em cadeia!)
    const blastRadiusM = 240 * HU_TO_M;
    for (const other of props) {
      if (!other.alive || other === p) continue;
      const oPos = other.body.translation();
      const dx = oPos.x - posM.x, dy = oPos.y - posM.y, dz = oPos.z - posM.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < blastRadiusM && dist > 0.01) {
        const falloff = 1 - dist / blastRadiusM;
        const mag = 460 * falloff; // N·s proporcional à explosão de barril HL2
        other.body.applyImpulse(
          { x: (dx / dist) * mag, y: Math.max(140 * falloff, (dy / dist + 0.55) * mag), z: (dz / dist) * mag },
          true
        );
        other.body.applyTorqueImpulse(
          { x: (Math.random()*2-1)*45*falloff, y: (Math.random()*2-1)*30*falloff, z: (Math.random()*2-1)*45*falloff },
          true
        );
        const dmg = 42 * falloff;
        other.hp -= dmg;
        if (other.type === 'explosive_barrel' && other.hp <= 0) {
          other.burning = true;
          other.burnTimer = Math.min(other.burnTimer || 0.22, 0.12 + dist * 0.05);
        } else if (other.type === 'crate' && other.hp <= 0) {
          removeProp(other);
        }
      }
    }

    if (player) {
      const dx = player.x - px, dy = (player.y + 36) - py, dz = player.z - pz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 260 && dist > 1) {
        const f = 1 - dist / 260;
        player.punchPitchVel += (Math.random() * 2 - 1) * 35 * f;
        player.punchYawVel   += (Math.random() * 2 - 1) * 28 * f;
        player.vx += (dx / dist) * 220 * f;
        player.vy += 120 * f;
        player.vz += (dz / dist) * 220 * f;
        // Dano explosivo real do barril HL2 (absorvido em 80% pela HEV Suit)
        applyHL2Damage(player, 120 * f, false);
      }
    }
  }

  // Tiro de pistola: aplica impulso real no ponto exato de impacto (applyImpulseAtPoint)!
  function damageProp(p, dmg, dir, hitPointM, sfx, player) {
    if (!p.alive) return;
    // Calibrado para o barril de 45–50 kg dar aquela andada/balançada fiel do HL2 e tombar com 2–3 tiros no alto!
    const imp = p.type === 'crate' ? 88 : 138;
    p.body.applyImpulseAtPoint(
      { x: dir.x * imp, y: dir.y * imp + 14, z: dir.z * imp },
      { x: hitPointM.x, y: hitPointM.y, z: hitPointM.z },
      true
    );

    const hitHU = { x: hitPointM.x / HU_TO_M, y: hitPointM.y / HU_TO_M, z: hitPointM.z / HU_TO_M };
    for (let i = 0; i < 5; i++) {
      spawnParticle(hitHU.x, hitHU.y, hitHU.z,
        -dir.x * 110 + (Math.random()*2-1)*110, 70 + Math.random()*130, -dir.z * 110 + (Math.random()*2-1)*110,
        p.type === 'crate' ? 0xd9b37c : 0xffe07a, 0.22 + Math.random()*0.15, 0.9, 600);
    }

    if (p.type === 'explosive_barrel') {
      p.hp -= dmg;
      sfx?.metalHit(1.0);
      if (p.hp <= 0) {
        explodeProp(p, sfx, player);
      } else if (p.hp <= 10 && !p.burning) {
        p.burning = true;
        p.burnTimer = 1.25;
        sfx?.barrelHiss();
      }
    } else if (p.type === 'metal_barrel') {
      sfx?.metalHit(0.86);
    } else if (p.type === 'crate') {
      p.hp -= dmg;
      sfx?.concreteHit();
      if (p.hp <= 0) removeProp(p);
    }
  }

  // Empurrão físico do personagem (VPhysics player push): andar ou correr contra barris empurra e tomba!
  function pushPropsWithPlayer(player, dt, ignoreProp = null) {
    const pxM = player.x * HU_TO_M;
    const pyBottomM = player.y * HU_TO_M;
    const pyTopM = (player.y + player.hullHeight) * HU_TO_M;
    const pzM = player.z * HU_TO_M;
    const pRadM = HL2.HULL_HALF * HU_TO_M;
    const pVxM = player.vx * HU_TO_M;
    const pVzM = player.vz * HU_TO_M;
    const pSpeedM = Math.hypot(pVxM, pVzM);

    for (const p of props) {
      if (!p.alive || p === heldProp || p === ignoreProp) continue;
      const t = p.body.translation();
      const propRadM = p.radiusHU * HU_TO_M;
      const propHalfHM = p.halfHHU * HU_TO_M;

      // Checa sobreposição vertical
      if (pyTopM < t.y - propHalfHM || pyBottomM > t.y + propHalfHM) continue;

      const dx = t.x - pxM, dz = t.z - pzM;
      const dist = Math.hypot(dx, dz);
      const minDist = pRadM + propRadM;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist, nz = dz / dist;
        const overlap = minDist - dist;
        // Velocidade do jogador na direção do barril
        const into = Math.max(0.6, pVxM * nx + pVzM * nz);
        const pushForce = p.mass * (into * 1.15 + overlap * 16.0) * Math.min(1, dt * 60) * 0.28;
        // Aplica ligeiramente acima do centro de massa para o barril inclinar/tombar se você correr contra ele!
        p.body.applyImpulseAtPoint(
          { x: nx * pushForce, y: Math.min(22, pushForce * 0.14), z: nz * pushForce },
          { x: t.x - nx * propRadM * 0.5, y: t.y + propHalfHM * 0.25, z: t.z - nz * propRadM * 0.5 },
          true
        );
        // Leve resistência no jogador (sensação de peso real de ~50 kg!)
        const resist = Math.min(0.6, overlap / 0.12);
        player.x -= (nx * overlap * 0.45) / HU_TO_M;
        player.z -= (nz * overlap * 0.45) / HU_TO_M;
        if (pSpeedM > 0.2) {
          player.vx *= (1 - 0.12 * resist);
          player.vz *= (1 - 0.12 * resist);
        }
      }
    }
  }

  // +use (tecla E): pegar / soltar / arremessar barris como no Half-Life 2!
  function toggleHold(camera, raycaster) {
    if (heldProp) {
      heldProp = null;
      return false;
    }
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    raycaster.set(camera.position, dir);
    raycaster.far = 135 * HU_TO_M;
    const hits = raycaster.intersectObjects(worldGroup.children, true);
    if (hits.length && hits[0].object.userData.prop?.alive) {
      heldProp = hits[0].object.userData.prop;
      heldProp.body.wakeUp();
      return true;
    }
    return false;
  }

  function throwHeld(camera, sfx) {
    if (!heldProp || !heldProp.alive) return false;
    const p = heldProp;
    heldProp = null;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    // Arremesso manual do +use (E) fiel ao HL2 (sem Gravity Gun: ~4.2 m/s)
    p.body.setLinvel({ x: dir.x * 4.2, y: dir.y * 4.2 + 1.2, z: dir.z * 4.2 }, true);
    p.body.setAngvel({ x: (Math.random()*2-1)*2.2, y: (Math.random()*2-1)*1.5, z: (Math.random()*2-1)*2.2 }, true);
    sfx?.metalHit(0.95);
    return true;
  }

  let physAccum = 0;
  function updateWorld(dt, sfx, player, camera, ignorePushProp = null) {
    // 1) Empurrão do personagem nos barris
    pushPropsWithPlayer(player, dt, ignorePushProp);

    // 2) Objeto segurado na mão (mola suave estilo CPlayerPickupController do HL2)
    if (heldProp) {
      if (!heldProp.alive) {
        heldProp = null;
      } else {
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const holdDist = 78 * HU_TO_M;
        const target = camera.position.clone().addScaledVector(fwd, holdDist);
        const pos = heldProp.body.translation();
        const dx = target.x - pos.x, dy = target.y - pos.y, dz = target.z - pos.z;
        if (Math.hypot(dx, dy, dz) > 2.6) {
          heldProp = null; // solta se ficar preso atrás de um muro
        } else {
          heldProp.body.setLinvel({ x: dx * 12, y: dy * 12, z: dz * 12 }, true);
          heldProp.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
    }

    // 2b) Animação de voo magnético até encostar fisicamente antes de travar a cola!
    for (let i = pendingGlues.length - 1; i >= 0; i--) {
      const pg = pendingGlues[i];
      if (!pg.propA.alive || !pg.propB.alive) {
        pendingGlues.splice(i, 1);
        continue;
      }
      pg.progress = Math.min(1, pg.progress + dt / pg.duration);
      const { gapVec, gapDist, normal } = getClosestSurfacePair(pg.propA, pg.propB);
      if (pg.progress >= 1 || gapDist <= 0.02) {
        finalizeGlue(pg.propA, pg.propB, pg.sfx);
        pendingGlues.splice(i, 1);
      } else {
        // Puxa suavemente propA (e seu grupo) na direção da superfície de propB
        const stepFrac = Math.min(1, (dt / Math.max(0.016, pg.duration * (1 - pg.progress))) * 1.15);
        const move = gapVec.clone().addScaledVector(normal, 0.01).multiplyScalar(stepFrac);
        for (const item of pg.groupOffsets) {
          if (!item.prop.alive) continue;
          const gt = item.prop.body.translation();
          item.prop.body.setTranslation({ x: gt.x + move.x, y: gt.y + move.y, z: gt.z + move.z }, true);
          item.prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          item.prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
        pg.propB.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        pg.propB.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    }

    // 3) Empuxo físico real dos foguetes ativados + Step fixo 60 Hz do Rapier3D
    physAccum = Math.min(0.1, physAccum + dt);
    const step = 1 / 60;
    const _up = new THREE.Vector3();
    const _quat = new THREE.Quaternion();
    const _vel = new THREE.Vector3();
    const _axis = new THREE.Vector3();
    while (physAccum >= step) {
      for (const p of props) {
        if (!p.alive || p.type !== 'rocket' || !p.ignited) continue;
        p.fuel -= step;
        if (p.fuel <= 0) {
          p.ignited = false;
          p.flame.visible = false;
          continue;
        }
        const r = p.body.rotation();
        _quat.set(r.x, r.y, r.z, r.w);
        // Eixo +Y local é o nariz do foguete (direção do empuxo!)
        _up.set(0, 1, 0).applyQuaternion(_quat).normalize();
        const thrustN = 860; // ~860 N: empurra facilmente ripas + barris colados!
        p.body.applyImpulse({ x: _up.x * thrustN * step, y: _up.y * thrustN * step, z: _up.z * thrustN * step }, true);

        // Estabilização aerodinâmica leve pelas aletas (alinha suavemente o nariz com a trajetória)
        const v = p.body.linvel();
        const spd = Math.hypot(v.x, v.y, v.z);
        if (spd > 3.5) {
          _vel.set(v.x / spd, v.y / spd, v.z / spd);
          _axis.crossVectors(_up, _vel);
          const sinErr = _axis.length();
          if (sinErr > 0.01) {
            const stab = Math.min(18, spd * 0.45) * step;
            p.body.applyTorqueImpulse({ x: _axis.x * stab, y: _axis.y * stab, z: _axis.z * stab }, true);
          }
        }

        // Se o foguete estiver colado em um barril explosivo e bater forte em alta velocidade, detona o barril!
        if (p.prevRocketSpd !== undefined && (p.prevRocketSpd - spd) > 9.0 && p.prevRocketSpd > 13.5) {
          const connected = getConnectedProps(p);
          for (const cp of connected) {
            if (cp.alive && cp.type === 'explosive_barrel') explodeProp(cp, sfx, player);
          }
        }
        p.prevRocketSpd = spd;
      }
      physWorld.step();
      physAccum -= step;
    }

    // 4) Sincroniza Three.js meshes com Rapier3D + efeitos de foguetes + timer de barris queimando
    for (const p of props) {
      if (!p.alive) continue;
      const t = p.body.translation();
      const q = p.body.rotation();
      p.mesh.position.set(t.x, t.y, t.z);
      p.mesh.quaternion.set(q.x, q.y, q.z, q.w);

      if (p.type === 'rocket' && p.ignited) {
        p.flame.scale.set(0.85 + Math.random() * 0.35, 0.75 + Math.random() * 0.55, 0.85 + Math.random() * 0.35);
        _quat.set(q.x, q.y, q.z, q.w);
        _up.set(0, -1, 0).applyQuaternion(_quat);
        const tailX = (t.x + _up.x * 0.42) / HU_TO_M;
        const tailY = (t.y + _up.y * 0.42) / HU_TO_M;
        const tailZ = (t.z + _up.z * 0.42) / HU_TO_M;
        if (Math.random() < dt * 60) {
          spawnParticle(tailX, tailY, tailZ,
            _up.x * 180 + (Math.random()*2-1)*45, _up.y * 180 + (Math.random()*2-1)*45, _up.z * 180 + (Math.random()*2-1)*45,
            Math.random() < 0.55 ? 0xff9b2e : 0xd8dce4, 0.28 + Math.random()*0.2, 1.8, -40);
        }
      }

      if (p.burning) {
        p.burnTimer -= dt;
        const px = t.x / HU_TO_M, py = t.y / HU_TO_M, pz = t.z / HU_TO_M;
        if (Math.random() < dt * 24) {
          spawnParticle(px + (Math.random()*2-1)*6, py + p.halfHHU * 0.7, pz + (Math.random()*2-1)*6,
            (Math.random()*2-1)*35, 95 + Math.random()*70, (Math.random()*2-1)*35,
            Math.random() < 0.6 ? 0xff7b29 : 0x555555, 0.35, 2.2, -90);
        }
        if (p.burnTimer <= 0) {
          explodeProp(p, sfx, player);
        }
      }
    }

    // 4b) Atualiza visual da cola verde esmeralda exatamente na emenda de contato entre os objetos!
    const _vA = new THREE.Vector3(), _vB = new THREE.Vector3(), _nW = new THREE.Vector3();
    const _qA = new THREE.Quaternion(), _qB = new THREE.Quaternion();
    const _yAxis = new THREE.Vector3(0, 1, 0);
    for (const g of glueJoints) {
      const tA = g.propA.body.translation(), rA = g.propA.body.rotation();
      const tB = g.propB.body.translation(), rB = g.propB.body.rotation();
      _qA.set(rA.x, rA.y, rA.z, rA.w);
      _qB.set(rB.x, rB.y, rB.z, rB.w);
      _vA.copy(g.localA).applyQuaternion(_qA).add(new THREE.Vector3(tA.x, tA.y, tA.z));
      _vB.copy(g.localB).applyQuaternion(_qB).add(new THREE.Vector3(tB.x, tB.y, tB.z));
      g.vis.g.position.copy(_vA).lerp(_vB, 0.5);
      _nW.copy(g.localNormalA).applyQuaternion(_qA).normalize();
      g.vis.g.quaternion.setFromUnitVectors(_yAxis, _nW);
    }

    // 5) Partículas
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        worldGroup.remove(pt.mesh);
        pt.mat.dispose();
        particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      if (pt.y < 1) { pt.y = 1; pt.vy = -pt.vy * 0.3; }
      pt.mesh.position.set(pt.x * HU_TO_M, pt.y * HU_TO_M, pt.z * HU_TO_M);
      pt.mat.opacity = Math.max(0, pt.life / pt.maxLife);
    }
  }

  return {
    solids, props, worldGroup,
    damageProp, explodeProp, addBulletDecal, spawnParticle, updateWorld, spawnDefaultProps,
    toggleHold, throwHeld,
    glueProps, detachProp, isGlued, getConnectedProps, getClosestSurfacePair, igniteRocket, activateTargetRocket,
    glueCount: () => glueJoints.length,
    isHolding: () => !!heldProp,
    aliveBarrels: () => props.filter(p => p.alive && p.type === 'explosive_barrel').length,
  };
}

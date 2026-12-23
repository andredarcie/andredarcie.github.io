import * as THREE from 'three';
import { HL2, HU_TO_M, HL2_VFOV, createHL2Player, stepHL2Movement } from './source_physics.js';
import { PISTOL, createPistolState, getPistolSpreadDeg, startReload, updatePistol, onTriggerRelease } from './pistol.js';
import { createHL2Audio } from './audio.js';
import { createHL2World } from './world.js';
import { detectTouchDevice, createMobileControls } from './mobile_controls.js';
import { createGravGunState, createGravGunViewmodel, gravPrimaryFire, gravSecondaryDown, gravSecondaryUp, gravDrop, updateGravGun } from './gravgun.js';
import { createUltrahandState, createUltrahandViewmodel, ultrahandPrimary, ultrahandGrabOrRelease, ultrahandDetach, ultrahandRotate, ultrahandDrop, updateUltrahand } from './ultrahand.js';

// ---- DETECÇÃO DE DISPOSITIVO & RENDERER WEBGL À PROVA DE HARDWARE MOBILE ----
const isMobile = detectTouchDevice();
if (isMobile) document.body.classList.add('is-mobile');
const cpuCores = navigator.hardwareConcurrency || 4;
const isLowEndMobile = isMobile && cpuCores <= 4;

const canvas = document.getElementById('c');

function createSafeRenderer(canvasEl) {
  const attempts = isMobile
    ? [
        { canvas: canvasEl, antialias: false, powerPreference: 'default', alpha: false, stencil: false, preserveDrawingBuffer: false },
        { canvas: canvasEl, antialias: false, alpha: false },
      ]
    : [
        { canvas: canvasEl, antialias: true, powerPreference: 'high-performance', alpha: false },
        { canvas: canvasEl, antialias: false, alpha: false },
      ];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      return new THREE.WebGLRenderer(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('WebGL indisponível neste dispositivo.');
}

const renderer = createSafeRenderer(canvas);
const maxDpr = isLowEndMobile ? 1.25 : isMobile ? 1.5 : 2;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Sombras seguras em GPUs mobile (Adreno / Mali / Apple GPU)
renderer.shadowMap.enabled = !isLowEndMobile;
renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88a4be);
scene.fog = new THREE.Fog(0x88a4be, 45, 130);

// Câmera com FOV vertical exato do HL2 em landscape e ajuste automático em portrait (celular em pé)
const camera = new THREE.PerspectiveCamera(HL2_VFOV, 1, 0.05, 160);
scene.add(camera);

function getViewportSize() {
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
  const h = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
  return { w, h };
}

function updateViewport() {
  const { w, h } = getViewportSize();
  const aspect = w / h;
  camera.aspect = aspect;
  // Em celulares na vertical (aspect < 1), garante pelo menos ~66° de FOV horizontal sem ficar claustrofóbico
  if (aspect < 1) {
    const minHFovRad = 66 * Math.PI / 180;
    const neededVFovDeg = 2 * Math.atan(Math.tan(minHFovRad / 2) / aspect) * 180 / Math.PI;
    camera.fov = Math.min(88, Math.max(HL2_VFOV, neededVFovDeg));
  } else {
    camera.fov = HL2_VFOV;
  }
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(w, h, false);
}
updateViewport();

// Recuperação limpa caso o sistema operacional pause o contexto WebGL em segundo plano (iOS/Android)
let contextLost = false;
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  contextLost = true;
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  updateViewport();
}, false);

// Iluminação limpa de greybox
scene.add(new THREE.HemisphereLight(0xdceaff, 0x4b4e54, 0.88));
const sun = new THREE.DirectionalLight(0xfff5e2, 1.85);
sun.position.set(16, 26, 12);
sun.castShadow = !isLowEndMobile;
const shadowRes = isMobile ? 1024 : 2048;
sun.shadow.mapSize.set(shadowRes, shadowRes);
sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
sun.shadow.camera.top  =  22; sun.shadow.camera.bottom = -22;
sun.shadow.camera.near = 2;   sun.shadow.camera.far = 75;
sun.shadow.bias = -0.0006;
scene.add(sun);

// ---- VIEWMODEL SIMPLES DA 9mm USP MATCH ----
const vmGroup = new THREE.Group();
camera.add(vmGroup);
const vmGun = new THREE.Group();
vmGroup.add(vmGun);

const matSlide = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.32, metalness: 0.72 });
const matFrame = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.62, metalness: 0.25 });
const matComp  = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.45, metalness: 0.65 });
const matFlash = new THREE.MeshBasicMaterial({ color: 0xffe47a, transparent: true, opacity: 0.92 });

const vmFrame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.20), matFrame);
vmFrame.position.set(0, -0.012, -0.02);
vmGun.add(vmFrame);

const vmGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.105, 0.050), matFrame);
vmGrip.position.set(0, -0.068, 0.045);
vmGrip.rotation.x = 0.22;
vmGun.add(vmGrip);

const vmComp = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.044, 0.062), matComp);
vmComp.position.set(0, 0.002, -0.145);
vmGun.add(vmComp);

const vmSlide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.030, 0.185), matSlide);
vmSlide.position.set(0, 0.014, -0.022);
vmGun.add(vmSlide);

const vmSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.009, 0.010), matFrame);
vmSight.position.set(0, 0.032, -0.108);
vmGun.add(vmSight);

const vmFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), matFlash);
vmFlash.position.set(0, 0.012, -0.205);
vmFlash.visible = false;
vmGun.add(vmFlash);

const vmFlashLight = new THREE.PointLight(0xffcb66, 0, 5);
vmFlashLight.position.set(0.14, -0.08, -0.45);
camera.add(vmFlashLight);

// ---- VIEWMODEL DA GRAVITY GUN (Zero Point Energy Field Manipulator) ----
const ggVm = createGravGunViewmodel();
camera.add(ggVm.root);
ggVm.root.visible = false;

// ---- VIEWMODEL DA ULTRAHAND (Gravity Gun + Cola estilo Zelda: TotK) ----
const uhVm = createUltrahandViewmodel();
camera.add(uhVm.root);
uhVm.root.visible = false;

// ---- ESTADO DO JOGO ----
const sfx = createHL2Audio();
const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
const world = await createHL2World(scene, { maxAnisotropy: isMobile ? Math.min(2, maxAniso) : maxAniso });
const player = createHL2Player(0, 0, 120, 0);
const pistol = createPistolState();
const gravgun = createGravGunState();
const ultrahand = createUltrahandState(scene);
const WEAPONS = ['pistol', 'gravgun', 'ultrahand'];
let currentWeapon = 'pistol'; // 'pistol' | 'gravgun' | 'ultrahand'
const raycaster = new THREE.Raycaster();
const keys = {};
let locked = false;       // Pointer Lock (Desktop)
let mobilePlaying = false; // Sessão ativa no Mobile
let swayX = 0, swayY = 0;

function isPlaying() { return locked || mobilePlaying; }

function switchWeapon(target) {
  if (target === currentWeapon) return;
  if (currentWeapon === 'gravgun') gravDrop(gravgun, sfx);
  if (currentWeapon === 'ultrahand') ultrahandDrop(ultrahand, sfx);
  onTriggerRelease(pistol, performance.now() / 1000);
  currentWeapon = target;
  vmGroup.visible   = currentWeapon === 'pistol';
  ggVm.root.visible = currentWeapon === 'gravgun';
  uhVm.root.visible = currentWeapon === 'ultrahand';
  sfx.ensure();
}

function cycleWeapon(dir = 1) {
  const idx = WEAPONS.indexOf(currentWeapon);
  switchWeapon(WEAPONS[(idx + dir + WEAPONS.length) % WEAPONS.length]);
}

// ---- HUD ----
const overlayEl  = document.getElementById('overlay');
const healthEl   = document.getElementById('hudHealth');
const suitEl     = document.getElementById('hudSuit');
const auxBoxEl   = document.getElementById('auxBox');
const auxFillEl  = document.getElementById('auxFill');
const ammoClipEl = document.getElementById('hudClip');
const ammoResEl  = document.getElementById('hudRes');
const weaponLblEl = document.getElementById('hudWeaponLabel');
const showposEl  = document.getElementById('showpos');
const hintEl     = document.getElementById('contextHint');
const crossArcL  = document.getElementById('arcHealth');
const crossArcR  = document.getElementById('arcAmmo');
const dmgFlashEl = document.getElementById('dmgFlash');
const mobileHudEl = document.getElementById('mobileHud');

function applyLook(dx, dy, scale = 1.0) {
  const degToRad = Math.PI / 180;
  const dYaw   = -dx * player.sensitivity * HL2.M_YAW * scale * degToRad;
  const dPitch = -dy * player.sensitivity * HL2.M_PITCH * scale * degToRad;
  player.yaw += dYaw;
  player.pitch = Math.max(-89 * degToRad, Math.min(89 * degToRad, player.pitch + dPitch));
  swayX = Math.max(-0.025, Math.min(0.025, swayX - dx * 0.00018));
  swayY = Math.max(-0.020, Math.min(0.020, swayY + dy * 0.00018));
}

function toggleFullscreen() {
  const docEl = document.documentElement;
  if (!document.fullscreenElement && !document.webkitFullscreenElement) {
    (docEl.requestFullscreen || docEl.webkitRequestFullscreen)?.call(docEl)?.catch?.(() => {});
  } else {
    (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
  }
}

// ---- CONTROLES MOBILE ----
const mobile = createMobileControls({
  rootEl: mobileHudEl,
  onLookDelta: (dx, dy) => {
    // Escala calibrada para touch: 1 arrasto de meia tela ≈ 180° com sens padrão 3.0
    applyLook(dx, dy, 2.6);
  },
  onFireDown: () => {
    sfx.ensure();
    if (world.isHolding()) {
      world.throwHeld(camera, sfx);
      return;
    }
    if (currentWeapon === 'gravgun') {
      gravPrimaryFire(gravgun, performance.now() / 1000, camera, world, raycaster, player, sfx);
      return;
    }
    if (currentWeapon === 'ultrahand') {
      ultrahandPrimary(ultrahand, camera, world, raycaster, player, sfx);
      return;
    }
    pistol.triggerDown = true;
    pistol.pendingTap = true;
  },
  onFireUp: () => {
    onTriggerRelease(pistol, performance.now() / 1000);
  },
  onReload: () => {
    sfx.ensure();
    if (currentWeapon === 'pistol') {
      startReload(pistol, sfx);
    } else if (currentWeapon === 'ultrahand') {
      // Se estiver colado, descola; se estiver segurando solto, gira 45°!
      if (!ultrahandDetach(ultrahand, camera, world, raycaster, sfx) && ultrahand.heldProp) {
        ultrahandRotate(ultrahand, 'y', Math.PI / 4);
      }
    }
  },
  onGrabDown: () => {
    sfx.ensure();
    if (!gravgun.heldProp && !ultrahand.heldProp && !world.isHolding()) {
      if (world.activateTargetRocket(camera, raycaster, sfx)) return;
    }
    if (currentWeapon === 'gravgun') {
      gravSecondaryDown(gravgun, camera, world, raycaster, sfx);
    } else if (currentWeapon === 'ultrahand') {
      ultrahandGrabOrRelease(ultrahand, camera, world, raycaster, sfx);
    } else {
      world.toggleHold(camera, raycaster);
    }
  },
  onGrabUp: () => {
    if (currentWeapon === 'gravgun') gravSecondaryUp(gravgun);
  },
  onSwitchWeapon: () => {
    cycleWeapon(1);
  },
  onResetProps: () => {
    sfx.ensure();
    gravDrop(gravgun, sfx);
    ultrahandDrop(ultrahand, sfx);
    world.spawnDefaultProps();
  },
  onAdjustSens: (delta) => {
    player.sensitivity = Math.max(0.4, Math.min(10, +(player.sensitivity + delta).toFixed(2)));
  },
  onTogglePause: () => {
    mobilePlaying = false;
    mobile.setPlaying(false);
    overlayEl.style.display = 'flex';
  },
  onFullscreen: toggleFullscreen,
});

function startMobileSession() {
  sfx.ensure();
  document.body.classList.add('is-mobile');
  mobile.show();
  mobilePlaying = true;
  mobile.setPlaying(true);
  overlayEl.style.display = 'none';
  updateViewport();
}

// ---- CONTROLES DESKTOP (Mouse Pointer Lock fiel ao m_yaw = 0.022) ----
canvas.addEventListener('click', () => {
  sfx.ensure();
  if (mobile.state.enabled) {
    if (!mobilePlaying) startMobileSession();
    return;
  }
  if (!locked) canvas.requestPointerLock?.();
});

overlayEl.addEventListener('touchstart', e => {
  e.preventDefault();
  startMobileSession();
}, { passive: false });

overlayEl.addEventListener('click', () => {
  sfx.ensure();
  if (mobile.state.enabled || !canvas.requestPointerLock) {
    startMobileSession();
    return;
  }
  canvas.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!mobilePlaying) {
    overlayEl.style.display = locked ? 'none' : 'flex';
  }
  if (!locked) {
    for (const k in keys) keys[k] = false;
    onTriggerRelease(pistol, performance.now() / 1000);
  }
});

document.addEventListener('mousemove', e => {
  if (!locked) return;
  applyLook(e.movementX, e.movementY, 1.0);
});

addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousedown', e => {
  if (!locked) return;
  if (e.button === 0) {
    if (world.isHolding()) {
      world.throwHeld(camera, sfx);
      return;
    }
    if (currentWeapon === 'gravgun') {
      gravPrimaryFire(gravgun, performance.now() / 1000, camera, world, raycaster, player, sfx);
      return;
    }
    if (currentWeapon === 'ultrahand') {
      ultrahandPrimary(ultrahand, camera, world, raycaster, player, sfx);
      return;
    }
    pistol.triggerDown = true;
    pistol.pendingTap = true;
  } else if (e.button === 2) {
    if (currentWeapon === 'gravgun') gravSecondaryDown(gravgun, camera, world, raycaster, sfx);
    else if (currentWeapon === 'ultrahand') ultrahandGrabOrRelease(ultrahand, camera, world, raycaster, sfx);
  }
});
addEventListener('mouseup', e => {
  if (e.button === 0) onTriggerRelease(pistol, performance.now() / 1000);
  if (e.button === 2) gravSecondaryUp(gravgun);
});
addEventListener('wheel', e => {
  if (!locked) return;
  if (currentWeapon === 'ultrahand' && ultrahand.heldProp) {
    ultrahandRotate(ultrahand, 'y', e.deltaY > 0 ? Math.PI / 4 : -Math.PI / 4);
    return;
  }
  cycleWeapon(e.deltaY > 0 ? 1 : -1);
}, { passive: true });

addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!isPlaying()) return;
  if (e.code === 'Digit1' && !e.repeat) switchWeapon('gravgun');
  if (e.code === 'Digit2' && !e.repeat) switchWeapon('pistol');
  if (e.code === 'Digit3' && !e.repeat) switchWeapon('ultrahand');
  if (e.code === 'KeyQ'   && !e.repeat) cycleWeapon(1);
  if (e.code === 'KeyZ'   && !e.repeat && currentWeapon === 'ultrahand') ultrahandRotate(ultrahand, 'y', Math.PI / 4);
  if (e.code === 'KeyX'   && !e.repeat && currentWeapon === 'ultrahand') ultrahandRotate(ultrahand, 'x', Math.PI / 4);
  if (e.code === 'KeyE'   && !e.repeat) {
    // E ativa foguete (ou engenhoca com foguete) se estiver mirando nele; senão pega/solta (+use)
    if (!world.activateTargetRocket(camera, raycaster, sfx)) {
      world.toggleHold(camera, raycaster);
    }
  }
  if (e.code === 'KeyR'   && !e.repeat) {
    if (currentWeapon === 'pistol') startReload(pistol, sfx);
    else if (currentWeapon === 'ultrahand') ultrahandDetach(ultrahand, camera, world, raycaster, sfx);
  }
  if (e.code === 'KeyT'   && !e.repeat) { gravDrop(gravgun, sfx); ultrahandDrop(ultrahand, sfx); world.spawnDefaultProps(); }
  if (e.code === 'BracketLeft')  player.sensitivity = Math.max(0.2, +(player.sensitivity - 0.25).toFixed(2));
  if (e.code === 'BracketRight') player.sensitivity = Math.min(12,  +(player.sensitivity + 0.25).toFixed(2));
  if (e.code === 'Space' || e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });

addEventListener('resize', updateViewport);
addEventListener('orientationchange', () => setTimeout(updateViewport, 120));
if (window.visualViewport) window.visualViewport.addEventListener('resize', updateViewport);

// ---- HITSCAN DA PISTOLA COM SPREAD EXATO (VECTOR_CONE_1DEGREES .. 6DEGREES) ----
function firePistolHitscan(spreadDeg) {
  const halfAngleRad = (spreadDeg * 0.5) * (Math.PI / 180);
  const r = Math.sqrt(Math.random()) * Math.tan(halfAngleRad);
  const theta = Math.random() * Math.PI * 2;
  const dir = new THREE.Vector3(Math.cos(theta) * r, Math.sin(theta) * r, -1).normalize();
  dir.applyQuaternion(camera.quaternion);

  raycaster.set(camera.position, dir);
  raycaster.far = 120;
  const hits = raycaster.intersectObjects(world.worldGroup.children, true);
  if (!hits.length) return;

  const hit = hits[0];
  const hitHU = { x: hit.point.x / HU_TO_M, y: hit.point.y / HU_TO_M, z: hit.point.z / HU_TO_M };
  const prop = hit.object.userData.prop;
  if (prop) {
    world.damageProp(prop, PISTOL.DAMAGE, dir, hit.point, sfx, player);
  } else if (hit.face) {
    const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    world.addBulletDecal(hit.point, worldNormal);
    for (let i = 0; i < 4; i++) {
      world.spawnParticle(hitHU.x, hitHU.y, hitHU.z,
        worldNormal.x * 80 + (Math.random()*2-1)*70, 50 + Math.random()*90, worldNormal.z * 80 + (Math.random()*2-1)*70,
        0xd6d2c8, 0.18 + Math.random()*0.1, 0.7, 500);
    }
    sfx.concreteHit();
  }
}

// ---- LOOP PRINCIPAL ----
let last = performance.now();
function tick(nowMs) {
  requestAnimationFrame(tick);
  if (contextLost) return;

  const dt = Math.min(0.05, Math.max(0.001, (nowMs - last) / 1000));
  last = nowMs;
  const now = nowMs / 1000;

  const kbFwd   = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
  const kbRight = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);

  const input = {
    forward: Math.max(-1, Math.min(1, kbFwd + mobile.state.forward)),
    right:   Math.max(-1, Math.min(1, kbRight + mobile.state.right)),
    jump:    !!(keys['Space'] || mobile.state.jump),
    duck:    !!(keys['ControlLeft'] || keys['ControlRight'] || keys['KeyC'] || mobile.state.duck),
    sprint:  !!(keys['ShiftLeft'] || keys['ShiftRight'] || mobile.state.sprint),
    walk:    !!(keys['AltLeft'] || keys['AltRight']),
  };

  if (isPlaying()) {
    stepHL2Movement(player, input, dt, world.solids,
      (side, spd) => sfx.footstep(side, spd),
      null,
      (vel) => sfx.land(vel)
    );
    if (currentWeapon === 'pistol') {
      updatePistol(pistol, dt, now, player, firePistolHitscan, sfx);
    }
  }
  updateGravGun(gravgun, dt, currentWeapon === 'gravgun' && isPlaying(), camera, world, raycaster, sfx, player);
  updateUltrahand(ultrahand, dt, currentWeapon === 'ultrahand' && isPlaying(), camera, world, sfx);
  world.updateWorld(dt, sfx, player, camera, gravgun.heldProp || ultrahand.heldProp);

  // Detecta se está mirando em um foguete (ou engenhoca com foguete) para exibir dica [E] ATIVAR FOGUETE
  let aimingRocket = false;
  if (isPlaying() && !gravgun.heldProp && !ultrahand.heldProp && !world.isHolding()) {
    const fwdDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    raycaster.set(camera.position, fwdDir);
    raycaster.far = 220 * HU_TO_M;
    const rhits = raycaster.intersectObjects(world.worldGroup.children, true);
    const hp = rhits.length ? rhits[0].object.userData.prop : null;
    if (hp?.alive) {
      for (const cp of world.getConnectedProps(hp)) {
        if (cp.type === 'rocket' && cp.alive && !cp.ignited && cp.fuel > 0) { aimingRocket = true; break; }
      }
    }
  }
  const canDetach = !!(ultrahand.heldProp && world.isGlued(ultrahand.heldProp));
  mobile.updateContext({
    holding: world.isHolding() || !!gravgun.heldProp || !!ultrahand.heldProp,
    weapon: currentWeapon,
    canGlue: !!(ultrahand.heldProp && ultrahand.glueCandidate),
    canDetach,
    aimingRocket,
  });

  if (hintEl) {
    let hintText = '';
    if (currentWeapon === 'ultrahand' && ultrahand.heldProp && ultrahand.glueCandidate) {
      hintText = isMobile ? 'TOQUE [COLAR] PARA GRUDAR' : '[Mouse1] COLAR OBJETOS  ·  [Z/X/Scroll] GIRAR';
    } else if (currentWeapon === 'ultrahand' && canDetach) {
      hintText = isMobile ? 'TOQUE [DESCOL] PARA DESCOLAR' : '[R] DESCOLAR  ·  [Mouse2] SOLTAR';
    } else if (aimingRocket) {
      hintText = isMobile ? 'TOQUE [LIGAR] PARA ATIVAR FOGUETE' : '[E] ATIVAR FOGUETE';
    }
    hintEl.textContent = hintText;
    hintEl.classList.toggle('show', !!hintText && isPlaying());
  }

  // Atualiza câmera (posição em metros + ViewPunch)
  const bobY = Math.sin(player.bobPhase * 2) * 0.014 * Math.min(1, Math.hypot(player.vx, player.vz) / 190);
  camera.position.set(
    player.x * HU_TO_M,
    (player.y + player.viewHeight) * HU_TO_M + bobY,
    player.z * HU_TO_M
  );
  const deg = Math.PI / 180;
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw + player.punchYaw * deg;
  camera.rotation.x = Math.max(-89*deg, Math.min(89*deg, player.pitch + player.punchPitch * deg));
  camera.rotation.z = 0;

  // Atualiza viewmodel da USP Match (bobbing + sway + recuo + slide + reload)
  swayX *= Math.exp(-dt * 12);
  swayY *= Math.exp(-dt * 12);
  const spdNorm = Math.min(1, Math.hypot(player.vx, player.vz) / 190);
  const vmBobX = Math.cos(player.bobPhase) * 0.008 * spdNorm;
  const vmBobY = Math.abs(Math.sin(player.bobPhase)) * 0.009 * spdNorm;
  vmGroup.position.set(0.155 + swayX + vmBobX, -0.145 + swayY - vmBobY - pistol.reloadDip * 0.14, -0.28 + pistol.kickBack * 0.035);
  vmGun.rotation.set(pistol.kickUp * 0.19 - pistol.reloadDip * 0.55, 0, -pistol.reloadDip * 0.35);
  vmSlide.position.z = -0.022 + pistol.slideBack * 0.036;
  vmFlash.visible = pistol.muzzleFlash > 0;
  if (vmFlash.visible) vmFlash.rotation.z = Math.random() * Math.PI;
  vmFlashLight.intensity = pistol.muzzleFlash > 0 ? 4.2 : 0;

  // Atualiza viewmodel da Gravity Gun (garras articuladas + brilho do núcleo + recuo)
  ggVm.root.position.set(0.18 + swayX + vmBobX, -0.175 + swayY - vmBobY, -0.32 + gravgun.recoil * 0.065);
  ggVm.gun.rotation.set(gravgun.recoil * 0.14, 0, 0);
  ggVm.core.rotation.y += dt * (1.8 + gravgun.glowIntensity * 2.2);
  ggVm.core.rotation.x += dt * 1.1;
  ggVm.coreLight.intensity = gravgun.flashTimer > 0 ? 6.0 : gravgun.glowIntensity;
  ggVm.flashMesh.visible = gravgun.flashTimer > 0;
  if (ggVm.flashMesh.visible) {
    ggVm.flashMesh.rotation.z = Math.random() * Math.PI;
    ggVm.flashMesh.scale.setScalar(0.85 + Math.random() * 0.45);
  }
  for (const c of ggVm.claws) {
    const spread = 0.042 + gravgun.clawOpen * 0.022;
    c.pivot.position.x = Math.cos(c.baseAngle) * spread;
    c.pivot.position.y = -0.01 + Math.sin(c.baseAngle) * spread;
    c.pivot.rotation.y = -gravgun.clawOpen * 0.24;
  }

  // Atualiza viewmodel da Ultrahand (garras douradas + cristal esmeralda)
  uhVm.root.position.set(0.18 + swayX + vmBobX, -0.175 + swayY - vmBobY, -0.32 + ultrahand.recoil * 0.055);
  uhVm.gun.rotation.set(ultrahand.recoil * 0.12, 0, 0);
  uhVm.core.rotation.y += dt * (2.2 + ultrahand.glowIntensity * 2.0);
  uhVm.core.rotation.z += dt * 1.3;
  uhVm.coreLight.intensity = ultrahand.glowIntensity;
  for (const c of uhVm.claws) {
    const spread = 0.042 + ultrahand.clawOpen * 0.022;
    c.pivot.position.x = Math.cos(c.baseAngle) * spread;
    c.pivot.position.y = -0.01 + Math.sin(c.baseAngle) * spread;
    c.pivot.rotation.y = -ultrahand.clawOpen * 0.24;
  }

  // Atualiza HUD HL2 + telemetria cl_showpos
  const hSpeed = Math.hypot(player.vx, player.vz);
  healthEl.textContent = String(Math.round(player.health));
  suitEl.textContent   = String(Math.round(player.suit));
  if (currentWeapon === 'gravgun') {
    if (weaponLblEl) weaponLblEl.textContent = 'GRAV';
    ammoClipEl.textContent = gravgun.heldProp ? 'HOLD' : '∞';
    ammoResEl.textContent  = '';
  } else if (currentWeapon === 'ultrahand') {
    if (weaponLblEl) weaponLblEl.textContent = 'COLA';
    ammoClipEl.textContent = ultrahand.glueCandidate ? 'SNAP' : ultrahand.heldProp ? 'HOLD' : String(world.glueCount());
    ammoResEl.textContent  = '';
  } else {
    if (weaponLblEl) weaponLblEl.textContent = '9MM';
    ammoClipEl.textContent = String(pistol.clip);
    ammoResEl.textContent  = String(pistol.reserve);
  }
  auxBoxEl.style.opacity = player.aux < 99.5 ? '1' : '0';
  auxFillEl.style.width  = `${player.aux.toFixed(0)}%`;
  if (crossArcL) {
    const hFrac = Math.max(0, Math.min(1, player.health / 100));
    crossArcL.style.strokeDashoffset = String(42 * (1 - hFrac));
    crossArcL.setAttribute('stroke', player.health <= 25 ? '#ff3b2f' : '#f5b82e');
  }
  if (crossArcR) {
    const frac = pistol.clip / PISTOL.CLIP_SIZE;
    crossArcR.style.strokeDashoffset = String(42 * (1 - frac));
  }
  if (dmgFlashEl) {
    dmgFlashEl.style.opacity = player.damageFlash.toFixed(3);
  }
  if (!isMobile) {
    const armaLabel = currentWeapon === 'gravgun'
      ? 'GRAVITY GUN (1500 HU/s)'
      : currentWeapon === 'ultrahand'
        ? `ULTRAHAND (colas: ${world.glueCount()})`
        : `9mm USP (${getPistolSpreadDeg(pistol).toFixed(2)}°)`;
    showposEl.textContent =
      `vel:  ${hSpeed.toFixed(1).padStart(6)} HU/s  (${player.ducked ? 'DUCK' : player.sprinting ? 'SPRINT' : input.walk ? 'WALK' : 'NORM'})\n` +
      `pos:  ${player.x.toFixed(0)} ${player.y.toFixed(0)} ${player.z.toFixed(0)} HU\n` +
      `eye:  ${player.viewHeight.toFixed(0)} HU  |  ground: ${player.onGround ? '1' : '0'}\n` +
      `arma: ${armaLabel}  |  [1/2/3/Q]\n` +
      `phys: Rapier3D WASM  |  barris: ${world.aliveBarrels()}  |  [E] foguete  [T] reset`;
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(tick);

window.render_game_to_text = () => JSON.stringify({
  playing: isPlaying(),
  isMobile,
  locked,
  mobilePlaying,
  weapon: currentWeapon,
  gravHolding: !!gravgun.heldProp,
  ultraHolding: !!ultrahand.heldProp,
  glueCount: world.glueCount(),
  propsCount: world.props.filter(p => p.alive).length,
  player: {
    x: +player.x.toFixed(1), y: +player.y.toFixed(1), z: +player.z.toFixed(1),
    speedHU: +Math.hypot(player.vx, player.vz).toFixed(1),
    onGround: player.onGround, ducked: player.ducked, viewHeight: +player.viewHeight.toFixed(1),
    aux: +player.aux.toFixed(1), sensitivity: player.sensitivity
  },
  pistol: {
    clip: pistol.clip, reserve: pistol.reserve, reloading: pistol.reloading,
    spreadDeg: +getPistolSpreadDeg(pistol).toFixed(2), shotsFired: pistol.shotsFired
  },
  aliveBarrels: world.aliveBarrels()
});

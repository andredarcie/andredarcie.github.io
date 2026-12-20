import * as THREE from 'three';
import {
  CARGO_TYPES, INITIAL_TIME, LANDMARKS, MAX_TIME,
  clamp, distSq2D, pick, randRange,
} from './config.js';
import { createTextures } from './textures.js';
import { City } from './city.js';
import { EffectsManager } from './effects.js';
import { PlayerCar } from './car.js';
import { EntityManager } from './entities.js';
import { SoundEngine } from './audio.js';
import { HudRenderer } from './hud.js';
import { Controls, touchDevice } from './controls.js';
import { Finish } from './finish.js';
import { WetRoad, cityEnvironment } from './lighting.js';

const BEST_KEY = 'entrega_brutal_best_v1';

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.hudCanvas = document.getElementById('hud');
    this.titleEl = document.getElementById('title-overlay');
    this.overEl = document.getElementById('gameover-overlay');
    this.overReasonEl = document.getElementById('over-reason');
    this.overStatsEl = document.getElementById('over-stats');
    this.bestEl = document.getElementById('best-score');

    // Renderer 3D cinematográfico com ACES Tone Mapping + alto FPS
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !touchDevice,
      powerPreference: 'high-performance',
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.fogDay = new THREE.Color(0xd38562);
    this.fogApoc = new THREE.Color(0x521216);
    this.sunDay = new THREE.Color(0xffb56c);
    this.sunApoc = new THREE.Color(0xff5a24);
    this.hemiDay = new THREE.Color(0x95caff);
    this.hemiApoc = new THREE.Color(0x88222a);
    this.fogColor = this.fogDay.clone();
    this.scene.fog = new THREE.Fog(this.fogColor.getHex(), 34, 327);

    this.camera = new THREE.PerspectiveCamera(64, 1, 0.4, 460);

    // Iluminação 3-pontos vibrante (Entardecer dourado -> Apocalipse rubro)
    this.hemi = new THREE.HemisphereLight(0x95caff, 0x51415b, .91);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffb56c, 4.25);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(touchDevice ? 1024 : 1536);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 175;
    const d = 56;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Luz de contorno (rim light azulada suave) para destacar silhueta metálica do carro e prédios
    this.rimLight = new THREE.DirectionalLight(0x81b8ff, .95);
    this.rimLight.position.set(-48, 35, 28);
    this.scene.add(this.rimLight);

    // Módulos do jogo
    this.textures = createTextures(touchDevice);
    this.city = new City(this.scene, this.textures);
    this.effects = new EffectsManager(this.scene, this.textures);
    this.car = new PlayerCar(this.scene, this.textures);
    this.entities = new EntityManager(this.scene, this.city, this.textures);
    this.audio = new SoundEngine();
    this.hud = new HudRenderer(this.hudCanvas);

    this._buildDeliveryVisuals();
    this.scene.environment = cityEnvironment();
    this.finish = new Finish(this.renderer,touchDevice);
    this.slowFrames = 0;
    this.lowPower = touchDevice && navigator.deviceMemory <= 2;
    this.road = new WetRoad(this.scene, this.city, this.car, this.beaconGroup);

    this.controls = new Controls(() => this._throwPackage());
    this.input = this.controls.input;

    this.mode = 'title';
    this.score = 0;
    this.bestScore = 0;
    try {
      this.bestScore = Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      // Navegadores com armazenamento restrito mantêm o recorde só na sessão.
    }
    this.deliveries = 0;
    this.kills = 0;
    this.explosions = 0;
    this.chaosLevel = 0;
    this.chaosBlend = 0;
    this.timeLeft = INITIAL_TIME;
    this.combo = 0;
    this.comboTimer = 0;
    this.delivery = null;
    this.lastLandmarkId = '';
    this.dyingTimer = 0;
    this.gameOverReason = '';

    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.shakeMag = 0;
    this.camPos = new THREE.Vector3(0, 12, 60);
    this.camLook = new THREE.Vector3(0, 1.5, 40);

    this.callbacks = this._makeCallbacks();
    this._updateBestLabel();
    this._bindEvents();
    this._onResize();

    this.prevTime = performance.now();
    window.render_game_to_text = () => JSON.stringify({
      mode: this.mode, time: +this.timeLeft.toFixed(2), score: Math.floor(this.score),
      deliveries: this.deliveries, chaos: this.chaosLevel, combo: this.combo,
      coordinates: 'meters, +x east, +z south, heading in radians from +z toward +x',
      car: { x: this.car.x, y: this.car.y, z: this.car.z, heading: this.car.heading,
        kmh: Math.round(this.car.speed * 3.6), hp: this.car.hp, nitro: this.car.nitro,
        boosting: this.car.isNitro, thrown: this.car.thrown.active },
      controls: this.controls.touch ? 'touch' : 'keyboard', input: this.input,
      throwCooldown: Math.max(0,this.car.throwCooldown),
      delivery: this.delivery, reason: this.mode === 'gameover' ? this.gameOverReason : undefined,
    });
    window.advanceTime = ms => {
      const frames = Math.max(1, Math.round(ms * .06));
      for (let i = 1; i <= frames; i++) {
        this._step(ms / frames / 1000, (this.prevTime + i * ms / frames) / 1000, i === frames);
      }
      this.prevTime = performance.now();
    };
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _buildDeliveryVisuals() {
    // Baliza do destino com faixas animadas.
    this.beaconGroup = new THREE.Group();
    this.beaconUniforms = {
      uColor: { value: new THREE.Color(0x22ff88) },
      uTime: { value: 0 },
    };

    const pillarGeo = new THREE.CylinderGeometry(1.4, 4.6, 32, 24, 1, true);
    const pillarMat = new THREE.ShaderMaterial({
      uniforms: this.beaconUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float fade = pow(1.0 - vUv.y, 1.75);
          float bands = 0.65 + 0.35 * sin(vUv.y * 26.0 - uTime * 7.0);
          float alpha = fade * (0.07 + bands * 0.13 + 0.55 * pow(abs(sin(vUv.x * 25.13274)), 46.0));
          gl_FragColor = vec4(uColor * (1.2 + (1.0 - vUv.y) * 0.6), alpha);
        }
      `,
    });
    this.beaconPillar = new THREE.Mesh(pillarGeo, pillarMat);
    this.beaconPillar.position.y = 16;
    this.beaconGroup.add(this.beaconPillar);

    // Anel externo + anel interno giratório no chão
    const ringGeo = new THREE.RingGeometry(5.95, 6.35, 64);
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0x22ff88,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beaconRing = new THREE.Mesh(ringGeo, this.beaconRingMat);
    this.beaconRing.position.y = 0.14;
    this.beaconGroup.add(this.beaconRing);

    const innerRingGeo = new THREE.RingGeometry(4.15, 4.32, 8);
    innerRingGeo.rotateX(-Math.PI / 2);
    this.beaconInnerRing = new THREE.Mesh(innerRingGeo, this.beaconRingMat);
    this.beaconInnerRing.position.y = 0.16;
    this.beaconGroup.add(this.beaconInnerRing);

    this.beaconBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.8, 2.0),
      new THREE.MeshStandardMaterial({ map: this.textures.crate, emissive: 0x332200, roughness: 0.5 })
    );
    this.beaconBox.position.y = 3.2;
    this.beaconGroup.add(this.beaconBox);

    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
  }

  _throwPackage() {
    if (this.mode !== 'playing' || !this.car.launchPackage(false, this.effects)) return;
    this.audio.playThrow();
    this.hud.addPopup('PACOTE LANÇADO!', '#ffdd00');
  }

  _pause() {
    if (this.mode !== 'playing' && this.mode !== 'dying') return;
    this.beforePause = this.mode;
    this.mode = 'paused';
    this.controls.reset();
    this.controls.root.hidden = true;
    this.pauseEl.classList.remove('hidden');
    this.audio.updateContinuous(0, false);
  }

  _resume() {
    if (this.mode !== 'paused') return;
    this.audio.unlock();
    this.mode = this.beforePause;
    this.prevTime = performance.now();
    this.pauseEl.classList.add('hidden');
    this._layout();
  }

  _bindEvents() {
    const byId = id => document.getElementById(id);
    this.pauseEl = byId('pause-overlay');
    const sound = byId('sound');
    const pauseSound = byId('pause-sound');
    const fullscreen = byId('pause-fullscreen');
    fullscreen.hidden = !document.fullscreenEnabled;
    const toggleSound = () => {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      sound.setAttribute('aria-pressed', String(muted));
      pauseSound.textContent = muted ? 'SOM DESLIGADO' : 'SOM LIGADO';
      if (this.mode === 'playing') this.hud.addPopup(muted ? 'SOM DESLIGADO' : 'SOM LIGADO', '#fff');
    };
    const toggleFullscreen = () => {
      const change = document.fullscreenElement ?
        document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      change?.catch(() => { fullscreen.hidden = true; });
    };
    document.addEventListener('fullscreenchange', () => {
      fullscreen.textContent = document.fullscreenElement ? 'SAIR DA TELA CHEIA' : 'TELA CHEIA';
    });
    sound.addEventListener('click', toggleSound);
    pauseSound.addEventListener('click', toggleSound);
    fullscreen.addEventListener('click', toggleFullscreen);
    byId('pause').addEventListener('click', () => this._pause());
    byId('resume').addEventListener('click', () => this._resume());
    for (const id of ['btn-start','btn-restart','pause-restart']) {
      byId(id).addEventListener('click', () => this.startGame());
    }

    window.addEventListener('keydown', e => {
      if (e.altKey && e.code === 'Enter') {
        e.preventDefault();
        if (!e.repeat) toggleFullscreen();
        return;
      }
      const confirm = e.code === 'Enter' || e.code === 'Space';
      if (confirm && e.target instanceof HTMLButtonElement) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'KeyM') return toggleSound();
      if (e.code === 'KeyR' && this.mode !== 'title') return this.startGame();
      if (this.mode === 'paused') {
        if (confirm || e.code === 'Escape' || e.code === 'KeyP') this._resume();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') return this._pause();
      if (this.mode === 'title' || this.mode === 'gameover') {
        if (confirm || e.code === 'KeyW') {
          this.startGame();
          if (e.code === 'KeyW') this.controls.key(e.code, true);
        }
        return;
      }
      if (e.code === 'KeyE' || e.code === 'KeyF') return this._throwPackage();
      this.controls.key(e.code,true);
    });
    window.addEventListener('keyup', e => this.controls.key(e.code,false));
    const leave = () => {
      this.controls.reset();
      this._pause();
    };
    this.canvas.addEventListener('webglcontextlost', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
    window.addEventListener('resize', () => {
      cancelAnimationFrame(this.pendingResize);
      this.pendingResize = requestAnimationFrame(() => this._onResize());
    });
  }

  _layout() {
    const active = this.mode === 'playing' || this.mode === 'dying';
    const touch = this.controls.resize(active);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1,h);
    this.hud.resize(w,h,touch);
    if (touch) {
      // Mantém a traseira do carro acima da faixa reservada aos polegares.
      const target = touch.y + (touch.gaugesAbove ? touch.padTop-61 : touch.height-56);
      const lift = Math.min(h*.172, Math.max(0,h*(w<h ? .80 : .88)-target));
      this.camera.setViewOffset(w,h,0,lift,w,h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  _onResize() {
    const portrait = window.innerHeight > window.innerWidth;
    if (this.portrait !== portrait) this.controls.reset();
    this.portrait = portrait;
    this._layout();
    this._sizeRenderer();
  }

  _sizeRenderer() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pixelBudget = touchDevice ? (this.lowPower ? 470000 : 960000) : 2600000;
    const pixelRatio = Math.min(devicePixelRatio || 1, this.lowPower ? 1 : 1.5, Math.sqrt(pixelBudget/(w*h)));
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.finish.resize(this.canvas.width,this.canvas.height);
    this.road.resize(w,h,this.lowPower);
  }

  _updateBestLabel() {
    if (this.bestEl) {
      this.bestEl.textContent = String(Math.floor(this.bestScore)).padStart(6, '0');
    }
  }

  startGame() {
    this.audio.unlock();
    this.controls.reset();
    this.pauseEl.classList.add('hidden');
    this.mode = 'playing';
    this.prevTime = performance.now();
    this._layout();
    this.titleEl.classList.add('hidden');
    this.overEl.classList.add('hidden');

    this.score = 0;
    this.deliveries = 0;
    this.kills = 0;
    this.explosions = 0;
    this.chaosLevel = 0;
    this.chaosBlend = 0;
    this.timeLeft = INITIAL_TIME;
    this.combo = 0;
    this.comboTimer = 0;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.shakeMag = 0;
    this.lastLandmarkId = '';

    this.effects.reset();
    this.hud.reset();
    this.car.reset(0, 44, Math.PI);
    this.entities.reset(0, 44);

    this.camPos.set(0, 3.15, 51.65);
    this.camera.fov = 55 + Math.max(0,1-this.camera.aspect)*39;
    this.camLook.set(0, .75, 36);

    this.beaconGroup.visible = true;
    this._pickNextDelivery(true);
  }

  _pickNextDelivery(first = false) {
    let candidates = LANDMARKS.filter((lm) => {
      if (lm.id === this.lastLandmarkId) return false;
      const d = Math.hypot(lm.x - this.car.x, lm.z - this.car.z);
      if (first) return d > 25 && d < 62;
      return d > 55 && d < 155;
    });
    if (!candidates.length) {
      candidates = LANDMARKS.filter((lm) => lm.id !== this.lastLandmarkId);
    }

    const landmark = first
      ? (LANDMARKS.find((l) => l.id === 'praca') || pick(candidates))
      : pick(candidates);
    const cargo = pick(CARGO_TYPES);
    this.lastLandmarkId = landmark.id;
    this.delivery = { landmark, cargo };

    this.beaconGroup.position.set(landmark.x, 0, landmark.z);
    const col = cargo.volatile ? 0xff591a : 0x0cfff1;
    this.beaconUniforms.uColor.value.setHex(col);
    this.beaconRingMat.color.setHex(col);

    if (landmark.crowd || Math.random() < 0.55) {
      this.entities.spawnCrowdNear(landmark.x, landmark.z, 7 + Math.min(8, this.chaosLevel * 2));
    }
    if (this.chaosLevel >= 2 && Math.random() < 0.65) {
      this.entities.spawnRoadblockNear(landmark.x, landmark.z);
    }
  }

  _addCombo(pts, label, color, sub = '') {
    this.combo++;
    this.comboTimer = 3.8;
    const mult = 1 + Math.min(14, this.combo - 1) * 0.25;
    const gained = Math.round(pts * mult);
    this.score += gained;
    this.hud.bumpCombo();
    if (label) {
      this.hud.addPopup(`${label} +${gained}`, color, sub);
    }
  }

  _completeDelivery(method = 'drive') {
    const d = this.delivery;
    if (!d) return;

    const isGrave = method === 'grave';
    const isThrow = method === 'throw';
    const volMult = d.cargo.volatile ? 2 : 1;
    const bonusPts = (isGrave ? 1000 : (isThrow ? 350 : 0));
    const totalPts = Math.round((d.cargo.points + bonusPts) * volMult * (1 + Math.min(8, this.combo) * 0.15));

    this.deliveries++;
    this.score += totalPts;
    const addSec = Math.max(7, d.cargo.timeBonus - Math.floor(this.deliveries * 0.45)) + (isGrave ? 6 : 0);
    this.timeLeft = Math.min(MAX_TIME, this.timeLeft + addSec);

    if (isGrave) {
      this.mode = 'playing';
      this.car.reset(d.landmark.x, d.landmark.z, this.car.heading);
      this.car.invulnTimer = 2.0;
      this.audio.playRevive();
      this.hud.showBanner('ENTREGA DO ALÉM! REVIVIDO!', '#00ffaa', 2.4);
    } else {
      this.car.heal(40);
      this.car.addNitro(55);
      this.audio.playDelivery();
      const title = isThrow ? `ARREMESSO PERFEITO! +${addSec}s` : `ENTREGUE! +${addSec}s`;
      this.hud.showBanner(title, isThrow ? '#ffdd00' : '#22ff88', 1.6);
    }

    this.car.thrown.active = false;
    this.car.thrownMesh.visible = false;

    this.effects.spawnDeliveryCelebration(d.landmark.x, d.landmark.z);
    this.hud.triggerFlash('#56ffe3', 0.14);
    this.hud.addPopup(`+${totalPts} PTS`, '#38ff99', d.cargo.name);
    this.shakeMag = Math.max(this.shakeMag, 0.35);

    const newChaos = Math.min(6, Math.floor(this.deliveries / 1));
    if (newChaos > this.chaosLevel) {
      this.chaosLevel = newChaos;
      if (this.chaosLevel === 1) this.hud.addPopup('VIATURAS NA SUA COLA!', '#3399ff', 'BLITZ POLICIAL ATIVADA');
      else if (this.chaosLevel === 2) this.hud.addPopup('BARRICADAS NAS AVENIDAS!', '#ff8800', 'DESTRUA TUDO NO CAMINHO');
      else if (this.chaosLevel === 3) this.hud.showBanner('ATAQUE AÉREO INICIADO!', '#ff2233', 2.2);
      else if (this.chaosLevel === 5) this.hud.showBanner('APOCALIPSE DA ENTREGA!', '#ff1122', 2.4);
    }

    this._pickNextDelivery(false);
  }

  _triggerGameOver(reason) {
    this.mode = 'gameover';
    this.controls.reset();
    this.controls.root.hidden = true;
    this.gameOverReason = reason;
    if (this.score > this.bestScore) {
      this.bestScore = Math.floor(this.score);
      try {
        localStorage.setItem(BEST_KEY, String(this.bestScore));
      } catch {
        // Uma falha ao salvar não deve impedir o reinício.
      }
    }
    this._updateBestLabel();
    this.overReasonEl.textContent = reason;
    this.overStatsEl.innerHTML = `
      <div><span>PONTUAÇÃO</span><strong>${Math.floor(this.score)}</strong></div>
      <div><span>ENTREGAS</span><strong>${this.deliveries}</strong></div>
      <div><span>VÍTIMAS</span><strong>${this.kills}</strong></div>
      <div><span>EXPLOSÕES</span><strong>${this.explosions}</strong></div>
      <div><span>RECORDE</span><strong>${Math.floor(this.bestScore)}</strong></div>
    `;
    this.overEl.classList.remove('hidden');
  }

  _makeCallbacks() {
    return {
      onWallHit: (impact) => {
        this.shakeMag = Math.max(this.shakeMag, clamp(impact * 0.04, 0.25, 1.1));
        if (this.delivery && this.delivery.cargo.volatile && impact > 24) {
          this.hud.addPopup('CARGA EXPLOSIVA BALANÇOU!', '#ff5500');
        }
      },
      onJump: () => {
        this.hud.addPopup('RAMPA! VOO BRUTAL!', '#33eeff');
        this.car.addNitro(15);
      },
      onLand: (airTime) => {
        this.shakeMag = Math.max(this.shakeMag, 0.55);
        if (airTime > 0.65) {
          this._addCombo(200, 'SALTO MONSTRO!', '#33eeff');
        }
      },
      onPedKill: (count, x, z, source) => {
        this.kills += count;
        this.audio.playGoreSplat(this.combo + count);
        this.shakeMag = Math.max(this.shakeMag, count >= 3 ? 1.1 : 0.48);
        this.hitstopTimer = Math.max(this.hitstopTimer, count >= 3 ? 0.045 : 0.022);
        if (count >= 4) {
          this.slowMoTimer = 0.28;
          this._addCombo(count * 150, `MASSACRE x${count}!`, '#ff1133', '+2s DE CAOS!');
          this.timeLeft = Math.min(MAX_TIME, this.timeLeft + 2);
        } else if (source === 'airstrike') {
          this._addCombo(count * 180, 'ISCA DE BOMBA!', '#ff4400');
        } else if (count > 1) {
          this._addCombo(count * 120, `SPLAT DUPLO x${count}!`, '#ff2244');
        } else {
          this._addCombo(100, this.car.isNitro ? 'MOÍDO NO NITRO!' : 'ATROPELAMENTO!', '#ff2244');
        }
      },
      onVehicleRam: (isPolice) => {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
        this.shakeMag = Math.max(this.shakeMag, 0.95);
        this.hud.triggerFlash('#ffaa22', 0.22);
        this._addCombo(isPolice ? 250 : 140, isPolice ? 'VIATURA ESMAGADA!' : 'ARREMESSADO!', '#ffaa00');
      },
      onVehicleKill: (isPolice) => {
        this._addCombo(isPolice ? 400 : 220, isPolice ? 'CHURRASCO DE VIATURA!' : 'CARRO DETONADO!', '#ff5500', '+2s');
        this.timeLeft = Math.min(MAX_TIME, this.timeLeft + 2);
        this.car.addNitro(25);
      },
      onPropSmash: (type) => {
        if (type === 'gaspump') {
          this.slowMoTimer = Math.max(this.slowMoTimer, 0.3);
          this._addCombo(500, 'POSTO DETONADO!', '#ff4400', 'REAÇÃO EM CADEIA!');
        } else if (type === 'barrel') {
          this._addCombo(180, 'BARRIL EXPLODIDO!', '#ff6600');
        } else if (type === 'hydrant') {
          this._addCombo(90, 'HIDRANTE ESTOURADO!', '#33ddff');
        } else if (type === 'stall') {
          this._addCombo(120, 'FEIRA DESTRUÍDA!', '#ffcc22');
        } else {
          this.score += 40;
        }
      },
      onExplosion: (x, z, radius, scale) => {
        this.explosions++;
        const d = Math.hypot(x - this.car.x, z - this.car.z);
        const prox = clamp(1 - d / 65, 0.15, 1);
        this.shakeMag = Math.max(this.shakeMag, (0.9 + scale * 0.65) * prox);
        if (d < 34) {
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
          this.hud.triggerFlash('#ff7711', 0.3 * prox);
        }
      },
      onPlayerDeath: () => {
        if (this.mode !== 'playing') return;
        this.mode = 'dying';
        this.dyingTimer = 2.4;
        this.slowMoTimer = 0.4;
        this.entities.queueExplosion(this.car.x, this.car.y + 0.8, this.car.z, 16, 1.55, 0, 'player');
        this.hud.triggerFlash('#ff2200', 0.55);
        this.hud.showBanner('CARRO EXPLODIU! ÚLTIMO SUSPIRO...', '#ff3322', 2.2);
      },
    };
  }

  _updateAtmosphere(dt, nowSec) {
    const targetChaos = clamp(this.chaosLevel / 5, 0, 1);
    this.chaosBlend += (targetChaos - this.chaosBlend) * Math.min(1, dt * 1.2);
    const t = this.chaosBlend;

    this.fogColor.copy(this.fogDay).lerp(this.fogApoc, t);
    this.scene.fog.color.copy(this.fogColor);
    this.sun.color.copy(this.sunDay).lerp(this.sunApoc, t);
    this.hemi.color.copy(this.hemiDay).lerp(this.hemiApoc, t);

    this.city.updateAtmosphere(t, this.car.x, this.car.z, nowSec);
  }

  _updateCameraAndGuides(dt, rawDt, nowSec) {
    if (this.delivery) {
      this.beaconUniforms.uTime.value = nowSec;
      const pulse = 1 + Math.sin(nowSec * 8) * 0.14;
      this.beaconRing.scale.set(pulse, pulse, 1);
      this.beaconInnerRing.rotation.y = nowSec * 2.2;
      this.beaconBox.rotation.y += rawDt * 2.8;
      this.beaconBox.position.y = 3.1 + Math.sin(nowSec * 5) * 0.55;
    }

    const fwd = this.car.getForward();
    const speedNorm = clamp(this.car.speed / 65, 0, 1.2);
    const backDist = 7.65 + speedNorm * .45 + (this.car.grounded ? 0 : 1.35);
    const height = 3.15 + speedNorm * 1.5 + (this.car.grounded ? 0 : 1.6);

    const desiredX = this.car.x - fwd.x * backDist;
    const desiredY = Math.max(2.2, this.car.y + height);
    const desiredZ = this.car.z - fwd.z * backDist;

    // Compensa o deslocamento longitudinal sem eliminar a inércia nas curvas.
    this.camPos.x += this.car.vx*dt;
    this.camPos.z += this.car.vz*dt;
    this.camLook.x += this.car.vx*dt;
    this.camLook.z += this.car.vz*dt;
    const followK = 1 - Math.exp(-9.5 * rawDt);
    this.camPos.x += (desiredX - this.camPos.x) * followK;
    this.camPos.y += (desiredY - this.camPos.y) * followK;
    this.camPos.z += (desiredZ - this.camPos.z) * followK;

    const lookK = 1 - Math.exp(-12 * rawDt);
    this.camLook.x += (this.car.x + fwd.x * 7.8 - this.camLook.x) * lookK;
    this.camLook.y += (this.car.y + .75 - this.camLook.y) * lookK;
    this.camLook.z += (this.car.z + fwd.z * 7.8 - this.camLook.z) * lookK;

    let sx = 0, sy = 0, sz = 0;
    if (this.shakeMag > 0.01) {
      sx = randRange(-1, 1) * this.shakeMag;
      sy = randRange(-0.8, 0.8) * this.shakeMag;
      sz = randRange(-1, 1) * this.shakeMag;
      this.shakeMag = Math.max(0, this.shakeMag - rawDt * 3.6);
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z + sz);
    this.camera.lookAt(this.camLook.x, this.camLook.y, this.camLook.z);

    const targetFov = 55 + speedNorm * 9 + (this.car.isNitro ? 8 : 0) + Math.max(0, 1 - this.camera.aspect) * 39;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, rawDt * 7);
    this.camera.updateProjectionMatrix();

    // A área de sombra acompanha o carro com a luz vindo do horizonte.
    this.sun.position.set(this.car.x + 7, 27, this.car.z - 83);
    this.sun.target.position.set(this.car.x, 0, this.car.z);
    this.sun.target.updateMatrixWorld();
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.prevTime) / 1000));
    this.prevTime = now;
    if (touchDevice && !this.lowPower && this.mode === 'playing') {
      // Evita reduzir a resolução por uma pausa breve de compilação ou rotação.
      this.slowFrames = Math.max(0,this.slowFrames + (rawDt > .036 ? 1 : -1));
      if (this.slowFrames >= 45) {
        this.lowPower = true;
        this._sizeRenderer();
      }
    }
    this._step(rawDt, now * .001);
  }

  _step(rawDt, nowSec, draw = true) {
    if (this.mode === 'title' || this.mode === 'paused' || this.mode === 'gameover') return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      if (draw) this.hud.render(rawDt, this);
      return;
    }

    let timeScale = 1.0;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      timeScale = 0.36;
    }
    const dt = rawDt * timeScale;

    if (this.mode === 'playing' || this.mode === 'dying') {
      this.car.update(dt, this.input, this.city, this.effects, this.audio, this.callbacks);
      this.entities.update(dt, this.car, this.chaosLevel, this.effects, this.audio, this.callbacks);
      this.effects.update(dt);

      if (this.mode === 'playing') {
        this.timeLeft -= rawDt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this._triggerGameOver('TEMPO ESGOTADO! O CLIENTE FICOU FURIOSO!');
        }
      } else if (this.mode === 'dying') {
        this.dyingTimer -= rawDt;
        if (this.dyingTimer <= 0) {
          this._triggerGameOver('SEU CARRO VIROU CINZAS ANTES DA ENTREGA!');
        }
      }

      if (this.combo > 0) {
        this.comboTimer -= rawDt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      if (this.delivery && (this.mode === 'playing' || this.mode === 'dying')) {
        const lx = this.delivery.landmark.x;
        const lz = this.delivery.landmark.z;
        if (distSq2D(this.car.x, this.car.z, lx, lz) < 7.8 * 7.8) {
          this._completeDelivery(this.mode === 'dying' ? 'grave' : 'drive');
        } else if (this.car.thrown.active && distSq2D(this.car.thrown.x, this.car.thrown.z, lx, lz) < 8.6 * 8.6) {
          this._completeDelivery(this.mode === 'dying' || this.car.thrown.fromDeath ? 'grave' : 'throw');
        }
      }
    } else {
      this.effects.update(dt);
    }

    this._updateAtmosphere(rawDt, nowSec);
    this._updateCameraAndGuides(dt, rawDt, nowSec);
    this.audio.updateContinuous(
      rawDt,
      this.mode === 'playing',
      this.car.speed,
      this.car.isNitro,
      this.car.driftAmount,
      this.entities.nearestCopDist,
      this.chaosLevel
    );

    if (draw) {
      this.road.reflect(this.renderer, this.scene, this.camera);
      this.finish.render(this.renderer, this.scene, this.camera, this.car);
      this.hud.render(rawDt, this);
      if (this.controls.touch) this.controls.feedback(this.car);
    }
  }
}

new Game();

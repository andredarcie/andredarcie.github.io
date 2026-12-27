// main.js — BLACK VIGIL: liga render, mundo, jogador, inimigos, HUD e som; laço do jogo.
import * as THREE from 'three';
import { PS1Renderer, shared } from './ps1.js';
import { makeTextures } from './textures.js';
import { buildLevel, H, PIT, abyss } from './level.js';
import { Player } from './player.js';
import { Enemies } from './enemies.js';
import { Gore } from './gore.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { Fauna } from './fauna.js';
import { fontsReady, FONT } from './font.js';

const SAVE_KEY = 'black-vigil-save-v1';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch { return null; }
}
function writeSave(s) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* sem armazenamento: segue sem salvar */ }
}

const INTRO = [
  'THE BELLS OF SAINT VEYL HAVE NOT RUNG IN A HUNDRED YEARS.',
  'THE DEAD WERE THROWN INTO THE LIME PIT, AND FORGOTTEN.',
  'BUT YOU DID NOT STAY DEAD.',
];

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    // o HUD é desenhado fora da tela e entra no mesmo quadro 320x240 (como os sprites do PS1)
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.width = 320;
    this.hudCanvas.height = 240;
    this.time = 0;
    this.mode = 'title';
    this.ps1 = new PS1Renderer(this.canvas, this.hudCanvas);
    this.scene = new THREE.Scene();
    this.T = makeTextures();
    this.L = buildLevel(this.scene, this.T);
    this.world = this.L.W;
    this.sound = new Sound();
    this.sound.setAmbient(this.L.ambient);
    this.sound.prepare();   // grava os efeitos enquanto a tela de título está aberta
    this.hud = new Hud(this.hudCanvas);
    // toda mensagem e todo nome de lugar novo têm som
    {
      const hm = this.hud.message.bind(this.hud), ha = this.hud.areaName.bind(this.hud);
      this.hud.message = (t) => { hm(t); this.sound.play('uiMsg', null, { vol: 0.55 }); };
      this.hud.areaName = (n) => { ha(n); this.sound.play('areaReveal', null, { vol: 0.85 }); };
    }
    this.gore = new Gore(this.scene, this.world);
    this.gore.sound = this.sound;
    this.player = new Player(this);
    this.scene.add(this.player.cam);
    this.enemies = new Enemies(this, this.L.spawns);
    this.fauna = new Fauna(this, this.L.crows);
    this.items = this.L.items.map((it) => ({ ...it, taken: false }));
    this.save = loadSave() || { kindled: false, marrow: 0, maxDraughts: 3, taken: [], boss: false, key: false };
    this.items.forEach((it) => { if (this.save.taken.includes(it.id)) it.taken = true; });
    if (this.save.boss && !this.save.key && !this.save.taken.includes('key')) this.dropKey(V(-24, H(-24, 36.4), 36.4));
    this.player.marrow = this.save.marrow || 0;
    this.player.maxDraughts = this.save.maxDraughts || 3;
    this.player.draughts = this.player.maxDraughts;
    this.mode = 'title';
    this.time = 0;
    this.modeT = 0;
    this.redFlash = 0;
    this.fade = 0;
    this.stain = null;
    this.stainLight = this.world.light(0, -999, 0, 0.5, 0.9, 0.6, 5, 0.2);
    this.stainLight.on = false;
    this.zone = null;
    this.zoneT = 0;
    this.seen = new Set();
    this.marrowFlash = 0;
    this.input = { f: false, b: false, l: false, r: false, sprint: false, jump: false, block: false };
    this.prompt = null;
    this.endT = 0;
    this.deadT = 0;
    this.bellCool = 0;
    this.lastSafe = V(0, 0, 0);
    if (this.save.boss) for (const e of this.enemies.list) if (e.def.boss) { e.alive = false; e.rig.root.visible = false; e.shadow.visible = false; e.state = 'dead'; }
    this.bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  resize() {
    this.ps1.resize(this.player.cam);
    this.hud.resize(this.ps1.w, this.ps1.h);
    this.ps1.rebindHud(this.hudCanvas);
  }

  // ---------- entrada ----------
  bindInput() {
    const c = this.hudCanvas;
    // ao entrar no jogo: tela cheia do navegador + mouse preso (os dois pedem o clique/tecla)
    const lock = () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      if (document.pointerLockElement !== document.body) document.body.requestPointerLock?.();
    };
    document.addEventListener('mousedown', (e) => {
      this.sound.init();
      if (this.mode === 'title') { this.start(); lock(); return; }
      if (this.mode === 'intro') { this.skipIntro(); lock(); return; }
      if (this.mode === 'paused') { this.mode = 'play'; this.sound.play('uiClose', null, { vol: 0.8 }); lock(); return; }
      if (this.mode === 'end') return;
      if (document.pointerLockElement !== document.body) { lock(); return; }
      if (this.mode !== 'play') return;
      if (e.button === 0) this.player.attackPress();
      if (e.button === 2) this.input.block = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.player.attackRelease();
      if (e.button === 2) this.input.block = false;
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === document.body && (this.mode === 'play')) this.player.look(e.movementX, e.movementY);
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== document.body && this.mode === 'play') {
        this.mode = 'paused';
        this.sound.play('uiOpen', null, { vol: 0.8 });
        this.input.block = false;
        this.player.attackRelease();
      }
    });
    const key = (e, down) => {
      const k = e.code;
      if (k === 'KeyW' || k === 'ArrowUp') this.input.f = down;
      else if (k === 'KeyS' || k === 'ArrowDown') this.input.b = down;
      else if (k === 'KeyA' || k === 'ArrowLeft') this.input.l = down;
      else if (k === 'KeyD' || k === 'ArrowRight') this.input.r = down;
      else if (k === 'ShiftLeft' || k === 'ShiftRight') this.input.sprint = down;
      else if (k === 'Space') { if (down && !e.repeat) this.input.jump = true; e.preventDefault(); }
      else if (k === 'KeyE' && down && !e.repeat) this.use();
      else if (k === 'KeyR' && down && !e.repeat && this.mode === 'play') this.player.drinkPress();
      else if (k === 'KeyQ' && down && !e.repeat && this.mode === 'play') this.player.drinkPress();
    };
    document.addEventListener('keydown', (e) => {
      this.sound.init();
      // "PRESS ANY KEY" na tela de título
      if (this.mode === 'title' && this.time > 1 && !e.repeat) { this.start(); lock(); return; }
      if (this.mode === 'intro' && !e.repeat && e.code !== 'KeyW' && e.code !== 'KeyA' && e.code !== 'KeyS' && e.code !== 'KeyD') { this.skipIntro(); lock(); }
      key(e, true);
    });
    document.addEventListener('keyup', (e) => key(e, false));
    window.addEventListener('blur', () => { for (const k in this.input) this.input[k] = false; });
    void c;
  }

  // ---------- fluxo ----------
  start() {
    this.sound.play('uiStart', null, { vol: 0.9 });
    if (this.save.kindled) {
      this.respawn();
      this.mode = 'play';
      this.fade = 1;
      this.hud.areaName('OSSUARY OF SAINT VEYL');
      this.seen.add('OSSUARY OF SAINT VEYL');
    } else {
      this.mode = 'intro';
      this.modeT = 0;
      this.introIdx = -1;
      this.gasped = false;
      const y = H(PIT.x + 1.5, PIT.z);
      this.player.spawnAt(PIT.x + 1.5, y, PIT.z, -Math.PI / 2);
    }
  }

  skipIntro() { if (this.modeT < 13) this.modeT = 13; }

  respawn() {
    const P = this.player;
    if (this.save.kindled) P.spawnAt(0, H(0, 2.4), 2.4, 0);
    else P.spawnAt(PIT.x + 1.5, H(PIT.x + 1.5, PIT.z), PIT.z, -Math.PI / 2);
    P.draughts = P.maxDraughts;
  }

  resetWorld() {
    this.enemies.reset();
    if (this.save.boss) for (const e of this.enemies.list) if (e.def.boss) { e.alive = false; e.rig.root.visible = false; e.shadow.visible = false; e.state = 'dead'; }
    this.gore.clear();
    this.fauna.reset();
  }

  persist() {
    this.save.marrow = this.player.marrow;
    this.save.maxDraughts = this.player.maxDraughts;
    writeSave(this.save);
  }

  giveMarrow(n) {
    this.player.marrow += n;
    this.marrowFlash = 1.2;
    this.sound.play('marrow', null, { vol: n >= 300 ? 0.9 : 0.6, delay: 0.25 });
  }

  onPlayerDeath(cause) {
    this.mode = 'dead';
    this.deadT = 0;
    // caindo no abismo grita; morto em luta geme e a armadura vai ao chão
    if (cause === 'fall') { this.sound.play('pFall', null, { vol: 0.9 }); this.sound.play('bell', null, { f: 98, vol: 0.7, delay: 1.6 }); }
    else this.sound.play('death', null, { vol: 0.9 });
    if (this.stain) { this.stain = null; this.stainLight.on = false; }
    if (this.player.marrow > 0) {
      const p = cause === 'fall' ? this.lastSafe.clone() : this.player.pos.clone();
      this.stain = { x: p.x, y: this.world.groundAt(p.x, p.z, p.y + 1), z: p.z, marrow: this.player.marrow };
      this.player.marrow = 0;
    }
    this.persist();
  }

  onBossDeath(e) {
    this.sound.play('victory');
    this.save.boss = true;
    this.persist();
    setTimeout(() => this.hud.bigText('THE GAOLER IS DEAD', { dur: 4.5, band: true }), 1400);
    this.dropKey(e.pos.clone());
  }

  dropKey(p) {
    if (this.items.some((i) => i.id === 'key')) return;
    this.items.push({ id: 'key', x: p.x, y: this.world.groundAt(p.x, p.z, p.y + 1) + 0.25, z: p.z, label: "GAOLER'S KEY", key: true, taken: false });
  }

  rest(first) {
    this.fadeTo = 1;
    this.mode = 'resting';
    this.modeT = 0;
    this.restFirst = first;
    this.sound.play('sit', null, { vol: 0.9 });
    this.sound.play('kindle', null, { vol: first ? 1 : 0.6 });
  }

  // tecla E: o que estiver em foco
  use() {
    if (this.mode === 'end' && this.endT > 4) { this.mode = 'play'; this.fade = 1; this.respawn(); return; }
    if (this.mode !== 'play' || !this.prompt || this.player.dead) return;
    const p = this.prompt, P = this.player;
    if (p.kind === 'item') {
      const it = p.ref;
      it.taken = true;
      this.save.taken.push(it.id);
      // abaixar para pegar (armadura) + o som da coisa pega
      this.sound.play('armor', null, { vol: 0.4, pitch: 0.95 });
      if (!it.text) this.sound.play('pickup', null, { vol: 0.8 });
      if (it.draught) { P.maxDraughts++; P.draughts++; this.hud.message('Tallow Draught (+1 flask)'); this.sound.play('flaskEmpty', null, { vol: 0.6, delay: 0.1 }); }
      if (it.marrow) { this.giveMarrow(it.marrow); this.hud.message(it.label + ' (+' + it.marrow + ' marrow)'); }
      if (it.key) { this.save.key = true; this.hud.message("Gaoler's Key"); this.sound.play('keyGet', null, { vol: 0.9 }); }
      if (it.text) { it.taken = false; this.save.taken.pop(); this.sound.play('paper', null, { vol: 0.9 }); this.hud.bigText(it.text[0], { sub: it.text[1], style: FONT.small, dur: 5.5, read: true }); return; }
      this.persist();
      return;
    }
    if (p.kind === 'stain') {
      this.giveMarrow(this.stain.marrow);
      this.hud.message('Marrow reclaimed (+' + this.stain.marrow + ')');
      this.sound.play('marrow', null, { vol: 1, pitch: 0.85 });
      this.stain = null;
      this.stainLight.on = false;
      this.persist();
      return;
    }
    const id = p.ref.id;
    if (id === 'vigil') {
      if (this.enemies.list.some((e) => e.alert && e.pos.distanceTo(P.pos) < 14)) { this.hud.message('You cannot rest with enemies near'); return; }
      const first = !this.save.kindled;
      this.save.kindled = true;
      this.rest(first);
    } else if (id === 'bell') {
      if (this.bellCool > 0) return;
      this.bellCool = 6;
      this.sound.play('bell', null, { cracked: true, vol: 0.9, f: 174 });
      this.hud.message('The cracked bell gives a dead, hollow note');
      setTimeout(() => {
        for (const e of this.enemies.list) if (e.alive && !e.def.boss && e.pos.distanceTo(P.pos) < 48) e.wake();
        this.hud.message('Something stirs below');
        this.sound.play('stir', null, { vol: 0.9 });
      }, 1800);
    } else if (id === 'crypt') {
      if (this.save.key) {
        this.sound.play('door', null);
        this.mode = 'end';
        this.endT = 0;
        document.exitPointerLock?.();
      } else {
        this.sound.play('locked', null, { vol: 0.6 });
        this.hud.message('Locked. The keyhole is crusted with old blood');
      }
    } else if (p.ref.text) {
      this.sound.play('paper', null, { vol: 0.8 });
      this.hud.bigText(p.ref.text[0], { sub: p.ref.text[1], style: FONT.small, dur: 5.5, read: true });
    }
  }

  findPrompt() {
    const P = this.player, eye = P.eye, f = P.forward;
    let best = null, bd = 1e9;
    const consider = (x, y, z, r, kind, ref, name, verb) => {
      const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > r || Math.abs(y - eye.y) > 2.4) return;
      const dot = d > 0.01 ? (dx * f.x + dz * f.z) / d : 1;
      if (dot < 0.45 && d > 0.9) return;
      const s = d * (1.5 - dot);
      if (s < bd) { bd = s; best = { kind, ref, name, verb }; }
    };
    for (const it of this.items) if (!it.taken) consider(it.x, it.y, it.z, 1.7, 'item', it, it.label.toUpperCase(), it.text ? 'READ' : 'TAKE');
    if (this.stain) consider(this.stain.x, this.stain.y, this.stain.z, 1.6, 'stain', this.stain, 'YOUR LOST MARROW', 'RECLAIM');
    for (const o of this.L.interact) {
      const names = { vigil: ['VIGIL FIRE', this.save.kindled ? 'REST' : 'KINDLE'], bell: ['CRACKED BELL', 'RING'], crypt: ['UNDERCROFT DOOR', 'OPEN'] };
      const nv = names[o.id] || ['GRAVESTONE', 'READ'];
      consider(o.x, o.y, o.z, o.r, 'obj', o, nv[0], nv[1]);
    }
    return best;
  }

  surfaceAt(x, z) {
    if (z < 12 && x > -16 && x < 15 && z > -14) return 'stone';
    if (x > -7 && x < 7 && z < -12 && z > -33) return 'stone';
    if (Math.abs(x) < 2.3 && z > 12 && z < 21.5) return 'stone';
    return z > 13 ? 'grass' : 'dirt';
  }

  // ---------- laço ----------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    // 30 quadros por segundo, como a maioria dos jogos 3D do PS1
    if (now - this.last < 1000 / 30 - 3) return;
    let dt = Math.max(0, Math.min(0.066, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    this.modeT += dt;
    const P = this.player, cam = P.cam;
    const W = this.world;

    if (this.mode === 'title') {
      const a = this.time * 0.07;
      cam.position.set(Math.sin(a) * 7.5, 2.4, Math.cos(a) * 7.5);
      cam.lookAt(0, 1.3, 0);
      P.armR.visible = P.armL.visible = false;
    } else if (this.mode === 'intro') {
      this.updateIntro(dt);
    } else if (this.mode === 'play') {
      if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * 0.9);
      P.update(dt, this.input);
      if (P.onGround && !abyss(P.pos.x, P.pos.z) && P.pos.y > -6) this.lastSafe.copy(P.pos);
      this.enemies.update(dt);
      this.prompt = P.dead ? null : this.findPrompt();
      this.zoneT -= dt;
      if (this.zoneT <= 0) {
        this.zoneT = 0.4;
        const z = this.L.zones.find((zz) => zz.test(P.pos.x, P.pos.z));
        if (z && z.name !== this.zone && !this.seen.has(z.name)) { this.hud.areaName(z.name); this.seen.add(z.name); }
        this.zone = z ? z.name : null;
      }
    } else if (this.mode === 'dead') {
      this.deadT += dt;
      P.update(dt, this.input);
      this.enemies.update(dt);
      if (this.deadT > 1.3 && !this.deathShown) { this.deathShown = true; this.hud.bigText('YOU ARE UNMADE', { style: FONT.death, dur: 4.2, band: true }); }
      if (this.deadT > 4.6) this.fade = Math.min(1, (this.deadT - 4.6) / 1.2);
      if (this.deadT > 6.2) {
        this.deathShown = false;
        this.resetWorld();
        this.respawn();
        this.sound.play('respawn', null, { vol: 0.9 });
        this.mode = 'play';
        this.fade = 1;
        this.persist();
      }
    } else if (this.mode === 'resting') {
      this.fade = Math.min(1, this.modeT / 0.9);
      P.update(dt, { f: false, b: false, l: false, r: false, block: false, jump: false });
      if (this.modeT > 1.2 && !this.restDone) {
        this.restDone = true;
        this.resetWorld();
        P.hp = P.maxHp; P.hpGhost = P.maxHp; P.draughts = P.maxDraughts; P.st = P.maxSt;
        this.persist();
      }
      if (this.modeT > 1.6) {
        this.mode = 'play';
        this.restDone = false;
        if (this.restFirst) this.hud.bigText('VIGIL KINDLED', { dur: 3.6 });
        else this.hud.message('You rest. The dead rise again');
      }
    } else if (this.mode === 'end') {
      this.endT += dt;
    }

    if (this.mode !== 'paused') {
      this.gore.update(dt);
      this.fauna.update(dt, this.time, cam);
      W.update(dt, this.time, cam);
      if (this.bellCool > 0) this.bellCool -= dt;
      // brasas subindo da fogueira
      if (Math.random() < dt * 16) this.gore.glow((Math.random() - 0.5) * 0.6, 0.6, (Math.random() - 0.5) * 0.6, [1, 0.5 + Math.random() * 0.3, 0.15], 0.025 + Math.random() * 0.02, 1.6 + Math.random(), 1 + Math.random() * 1.2);
      if (this.L.braz && Math.random() < dt * 8) this.gore.glow(-19.5 + (Math.random() - 0.5) * 0.4, H(-19.5, 25.2) + 1.5, 25.2 + (Math.random() - 0.5) * 0.4, [1, 0.55, 0.15], 0.025, 1.4, 1.2);
      for (const it of this.items) if (!it.taken && Math.random() < dt * 9) this.gore.glow(it.x + (Math.random() - 0.5) * 0.25, it.y, it.z + (Math.random() - 0.5) * 0.25, it.key ? [1, 0.85, 0.4] : [0.9, 0.88, 0.75], 0.022, 1.0, 0.35);
      if (this.stain && this.mode === 'play') {
        this.stainLight.on = true;
        this.stainLight.pos.set(this.stain.x, this.stain.y + 0.6, this.stain.z);
        if (Math.random() < dt * 20) this.gore.glow(this.stain.x + (Math.random() - 0.5) * 0.5, this.stain.y + 0.05, this.stain.z + (Math.random() - 0.5) * 0.5, [0.55, 0.95, 0.65], 0.03, 1.4, 0.5);
      }
    }
    this.redFlash = Math.max(0, this.redFlash - dt * 1.6);
    if (this.marrowFlash > 0) this.marrowFlash -= dt;
    // efeitos de tela = polígonos de tela cheia: subtrativo cinza (escurece), subtrativo ciano (puxa
    // para o vermelho) e as faixas aditivas vermelhas da vida baixa
    let gray = this.fade;
    if (this.mode === 'title') gray = Math.max(gray, 0.1);
    if (this.mode === 'paused') gray = Math.max(gray, 0.24);
    if (this.mode === 'intro') gray = Math.max(gray, this.introBlack ?? 1);
    if (this.mode === 'end') gray = Math.max(gray, Math.min(1, this.endT / 1.5));
    let cyan = this.redFlash * 0.32;
    if (this.mode === 'dead') { cyan = Math.max(cyan, Math.min(0.3, this.deadT * 0.2)); gray = Math.max(gray, Math.min(0.12, this.deadT * 0.06)); }
    this.ps1.post.uniforms.uSub.value.set(gray, gray + cyan, gray + cyan);
    this.ps1.post.uniforms.uVig.value = P.hp < 35 && !P.dead && this.mode === 'play' ? (1 - P.hp / 35) * (0.7 + 0.3 * Math.sin(this.time * 5)) : 0;

    const fx = P.forward;
    this.sound.setListener(cam.position.x, cam.position.y, cam.position.z, P.yaw);
    const indoor = (P.pos.x > -6 && P.pos.x < 6 && P.pos.z < -14.5 && P.pos.z > -32.5) || (Math.abs(P.pos.x - 12.5) < 2 && Math.abs(P.pos.z + 16.2) < 2);
    const boss = this.enemies.list.find((e) => e.def.boss && e.alert);
    const playing = this.mode === 'play';
    this.sound.update(dt, { fireDist: Math.hypot(cam.position.x, cam.position.z), indoor, boss: !!boss && playing, dead: this.mode === 'dead', title: this.mode === 'title' || this.mode === 'intro', hp: playing ? P.hp / P.maxHp : undefined, st: playing ? P.st / P.maxSt : undefined });
    void fx;

    this.hud.update(dt);
    const tgt = this.mode === 'play' ? (boss || this.enemies.target(P)) : null;
    const markers = [{ h: Math.atan2(0 - P.pos.x, -(0 - P.pos.z)), kind: 'fire' }];
    if (this.stain) markers.push({ h: Math.atan2(this.stain.x - P.pos.x, -(this.stain.z - P.pos.z)), kind: 'stain' });
    for (const e of this.enemies.list) if (e.alert && e.pos.distanceTo(P.pos) < 30) markers.push({ h: Math.atan2(e.pos.x - P.pos.x, -(e.pos.z - P.pos.z)), kind: 'enemy' });
    this.hud.draw({
      mode: this.mode === 'resting' ? 'play' : this.mode,
      time: this.mode === 'title' ? this.time : this.time,
      heading: -P.yaw,
      markers,
      player: P,
      combat: this.enemies.list.some((e) => e.alert),
      target: tgt ? { name: tgt.def.name, hp: Math.max(0, tgt.hp), max: tgt.def.hp, ghost: Math.max(0, tgt.ghost), boss: !!tgt.def.boss } : null,
      prompt: this.mode === 'play' ? this.prompt : null,
      lowHp: P.hp < 35 && !P.dead ? (1 - P.hp / 35) * (0.7 + 0.3 * Math.sin(this.time * 5)) : 0,
      fade: this.fade,
      marrowFlash: this.marrowFlash,
      hasSave: this.save.kindled,
      introBlack: this.introBlack ?? 1,
      introLine: this.introLine,
      endT: this.endT,
    });
    this.ps1.render(this.scene, cam);
  }

  updateIntro(dt) {
    const P = this.player, cam = P.cam, t = this.modeT;
    P.armR.visible = P.armL.visible = false;
    const L = 4.0;
    const i = Math.floor(t / L);
    // no escuro, cada linha vem com o coração batendo; ao abrir os olhos, o ar entra de uma vez
    if (i !== this.introIdx) { this.introIdx = i; if (i < INTRO.length) this.sound.play('heartbeat', null, { vol: 0.55 + i * 0.08 }); }
    if (i >= INTRO.length && !this.gasped && t - i * L > 0) { this.gasped = true; this.sound.play('pGasp', null, { vol: 0.9 }); }
    if (i < INTRO.length) {
      const lt = t - i * L;
      this.introLine = { text: INTRO[i], a: Math.min(1, lt / 0.8, (L - lt) / 0.8) };
      this.introBlack = 1;
    } else this.introLine = null;
    // acorda no meio dos corpos: olhando o céu, depois levanta
    const wakeT = Math.max(0, t - 12.5);
    this.introBlack = i < INTRO.length ? 1 : Math.max(0, 1 - wakeT / 2.5);
    const k = Math.min(1, Math.max(0, (wakeT - 2.0) / 3.0));
    const e = k * k * (3 - 2 * k);
    const y = P.pos.y + 0.35 + e * 1.27;
    cam.position.set(P.pos.x - (1 - e) * 0.6, y, P.pos.z + (1 - e) * 0.2);
    cam.rotation.set(1.25 * (1 - e) + Math.sin(t * 0.7) * 0.02 * (1 - e), P.yaw + 0.4 * (1 - e), 0.5 * (1 - e));
    if (wakeT > 5.2) {
      this.mode = 'play';
      this.introLine = null;
      this.introBlack = 0;
      P.pitch = 0;
      this.hud.areaName('THE LIME PIT');
      this.seen.add('THE LIME PIT');
      this.hud.message('Find the Vigil Fire');
    }
  }
}

// a fonte (a "texture page" das letras) precisa estar carregada antes de pintar o HUD
fontsReady().then(() => { window.__game = new Game(); });

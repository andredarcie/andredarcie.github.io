// REGRA INVIOLÁVEL DO JOGO PULSO:
// O personagem é composto EXCLUSIVAMENTE pelos seus riscos brancos 3D (esqueleto vetorial oco) e NADA além disso
// (sem núcleo colorido, sem pontos de articulação, sem tênis coloridos, sem anéis/hexágonos no chão, sem aura,
// sem fitas/rastros, sem satélites orbitais, sem escudo holográfico, sem scan de spawn e sem tint/glitch colorido).
import * as THREE from 'three'
import { createImpact, impactSound } from './impact.js'
import { createAir, approach } from './soundscape.js'
import { wire } from './wire.js'
import { createCity } from './city.js'
import { obstacleGeometry } from './models.js'
import { split, merge, forkShape, forkHeight, roofs, alleys, drops, dropAt, districtAt, districts, finish, roadAt, route, heightAt, cornerAt, cornerX, cornerShader, gaps, rainAt } from './route.js'
import { createStreetLife, hazardGeometry } from './street-life.js'

const canvas = document.getElementById('game')
const $ = id => document.getElementById(id)
const tau = Math.PI * 2
const { sin, cos, min, max, abs, floor, sqrt } = Math
const clamp = x => min(1, max(0, x))
const lerp = (a, b, f) => a + (b - a) * f
const smooth = x => x * x * (3 - 2 * x)
const rand = i => { const v = sin(137.91 * i + 7.4) * 21987.32; return v - floor(v) }
// beat.js stores the bass level of pulso.mp3 in 30 ms windows. Keep one
// accent per kick, including quiet hits and breaks in the arrangement.
const bassWindow = .03
function findKicks(levels) {
  const kicks = []
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i]
    if (level < 7 || level <= (levels[i - 1] ?? 0) || level < (levels[i + 1] ?? 0)) continue
    const at = (i + .5) * bassWindow
    const previous = kicks.at(-1)
    if (previous && at - previous.at < .32) {
      if (level <= previous.level) continue
      kicks.pop()
    }
    kicks.push({ at, level })
  }
  return kicks
}
const kicks = findKicks(typeof beat !== 'undefined' ? beat : [])
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let pulsePreference = null
try { pulsePreference = localStorage.getItem('pulsoVisual') } catch {}
const pulseEnabled = () => pulsePreference === null ? !reducedMotion.matches : pulsePreference === 'on'

// ==================== SAYONARA WILD HEARTS 3-ACT POP-ALBUM PALETTES ====================
const acts = [
  {
    name: '01 / VELUDO NEON',
    skyTop: [14, 5, 36], skyMid: [76, 18, 138], fog: [255, 146, 206],
    neon: [255, 42, 148], cyan: [44, 242, 255], gold: [255, 234, 166],
    road: [15, 8, 36], far: [122, 54, 166], near: [36, 14, 72]
  },
  {
    name: '02 / ECLIPSE CIANO',
    skyTop: [6, 11, 40], skyMid: [22, 52, 152], fog: [152, 242, 255],
    neon: [38, 240, 255], cyan: [255, 54, 154], gold: [255, 244, 192],
    road: [10, 15, 46], far: [52, 122, 202], near: [18, 32, 92]
  },
  {
    name: '03 / SOLSTÍCIO',
    skyTop: [26, 6, 42], skyMid: [138, 20, 96], fog: [255, 210, 142],
    neon: [255, 86, 66], cyan: [212, 88, 255], gold: [255, 248, 202],
    road: [22, 8, 38], far: [182, 72, 128], near: [60, 16, 62]
  }
]
const palKeys = ['skyTop', 'skyMid', 'fog', 'neon', 'cyan', 'gold', 'road', 'far', 'near']
const pal = {}
const palCol = {}
for (const k of palKeys) {
  pal[k] = [...acts[0][k]]
  palCol[k] = new THREE.Color(acts[0][k][0] / 255, acts[0][k][1] / 255, acts[0][k][2] / 255)
}
const rgbCSS = a => `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`
const LANE_W = 2.6

// ==================== GAME STATE ====================
let w = innerWidth, h = innerHeight
let mode = 'menu', time = 0, distance = 0, anim = 0, run = 0, lane = 0, pos = 0
let jump = 0, slide = 0, hits = 0, chain = 0, gems = 0, points = 0
let grace = 0, flash = 0, phase = 0, prevPhase = 0, pulse = 0, nextItem = 0
let muted = false, best = 0
try { best = +localStorage.pulsoRecord || 0 } catch {}

let shake = 0, absorb = 0, fxSeq = 0, fastSim = false, splashCd = 0
let hitstop = 0, hitTilt = 0, drag = 0, vignette = 0, overTime = 0
let bank = 0, land = 0, stumble = 0, stumbleDir = 1, jumpSide = 1, slideSide = 1
let jumpBuf = 0, fastFall = false, overdrive = 0, portalPulse = 0, lastPortal = 0, camRoll = 0, horizonWave = 0
let lastCutTime = -9, nearCd = 0, nearMisses = 0, maxChain = 0, isNewBest = false
let cameraLane = 0, camBlend = 0, hbCd = 0, slowmo = 0
let camYOff = 0, lookYOff = 0, branch = 0, falling = 0
const roofHeight = (d,path=branch) => heightAt(d)+(path===-1?forkHeight(d):0)
let items = [], shards3D = [], debris3D = [], wires3D = [], orbs3D = [], rings3D = [], ripples = []

const speed = () => min(52.5, 27.5 + time * .4)
// Start training just before an encounter, at the pace of a full run.
const starts = [
  [0,'Baía do Sol'], [102,'Beco dos Arcos'], [221,'Telhados'], [445,'Rodovia'],
  [699,'Bifurcação'], [979,'Parque dos Lagos'], [1270,'Ponte da Lagoa'],
  [1694,'Centro'], [2154,'Porto Velho'], [2493,'Praia do Sol'], [2584,'Meteoro'],
  [3070,'Morro das Antenas'], [3442,'Mercado'], [3801,'Píer do Farol']
]
let selected=0, origin=0, lastHit=''
const score = () => floor(distance-origin) + points
const advice = {
  turn:'Entre na faixa indicada pelas setas da curva.',
  meteor:'Atravesse a cratera pelo poste na faixa esquerda.',
  bridge:'Alinhe-se com a prancha antes da borda.',
  gap:'Salte nas setas douradas antes do vão.',
  jump:'Pule a barreira com ↑ ou espaço.',
  slide:'Passe por baixo usando ↓ ou deslize para baixo.',
  door:'A porta abre para o centro. Use a faixa oposta.',
  missile:'Saia da faixa marcada pelo triângulo vermelho.',
  wall:'Siga os cristais para desviar dos veículos.'
}
const paceAt = d => d < 2500 ? (Math.sqrt(27.5**2+.8*d)-27.5)/.4 : 62.5+(d-2500)/52.5
const curveX = z => uBend.value * clamp(z / 110) ** 2 + cornerX(z,uCorner.value.x,uCorner.value.y)
const curveY = z => uHill.value * clamp(z / 115) ** 2 + roofHeight(distance+z)-uHeight.value

// ==================== WEB AUDIO API SYNTHESIZER (F# MINOR) ====================
const chimeScale = [739.99, 880, 987.77, 1108.73, 1318.51, 1479.98, 1760, 1975.53, 2217.46]
const mixLevel = .72
let actx, sfxBus, noiseBuf, master, airMix
function ensureAudio() {
  try {
    if (!actx) {
      const Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) return null
      actx = new Ctx()
      const comp = actx.createDynamicsCompressor()
      comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 6
      master = actx.createGain()
      master.gain.value = muted ? 0 : mixLevel
      master.connect(actx.destination)
      sfxBus = actx.createGain(); sfxBus.gain.value = .82
      sfxBus.connect(comp); comp.connect(master)
      airMix = createAir(actx,sfxBus)
      const len = floor(actx.sampleRate * .36)
      noiseBuf = actx.createBuffer(1, len, actx.sampleRate)
      const ch = noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1
    }
    if (actx.state === 'suspended' || actx.state === 'interrupted') actx.resume().catch(() => {})
    return actx
  } catch { return null }
}
// The soundtrack and beat map follow the same audio clock, independent of
// frame rate, slow motion and media-element shortcuts in browser extensions.
let musicBuffer, musicSource, musicFade, loadingMusic = false
let musicOffset = 0, musicStart = 0
function musicTime() {
  if (!musicSource) return musicOffset
  return (musicOffset + actx.currentTime - musicStart) % musicBuffer.duration
}
async function startMusic() {
  if (!actx || loadingMusic || musicSource) return
  if (!musicBuffer) {
    loadingMusic = true
    try {
      const response = await fetch('pulso.mp3')
      if (!response.ok) throw new Error('HTTP ' + response.status)
      musicBuffer = await actx.decodeAudioData(await response.arrayBuffer())
    } catch (error) {
      console.warn('Falha ao carregar a trilha do PULSO', error)
      return
    } finally {
      loadingMusic = false
    }
  }
  // The player may have paused or finished while decoding.
  if (mode !== 'play') return
  musicSource = actx.createBufferSource()
  musicSource.buffer = musicBuffer
  musicSource.loop = true
  musicFade = actx.createGain()
  musicSource.connect(musicFade).connect(master)
  musicStart = actx.currentTime
  musicFade.gain.setValueAtTime(0, musicStart)
  musicFade.gain.linearRampToValueAtTime(1, musicStart + .012)
  musicSource.start(musicStart, musicOffset)
}
function stopMusic() {
  if (!musicSource) return
  musicOffset = musicTime()
  const now = actx.currentTime
  musicFade.gain.cancelScheduledValues(now)
  musicFade.gain.setTargetAtTime(0, now, .004)
  musicSource.stop(now + .025)
  musicSource = musicFade = null
}
function withAudio(fn) {
  if (muted || fastSim) return
  const ctx = ensureAudio()
  if (!ctx || ctx.state !== 'running') return
  try { fn(ctx, ctx.currentTime) } catch {}
}
const sfxShatter = combo => withAudio((ctx, now) => {
  const target = chimeScale[min(chimeScale.length - 1, floor(max(0, combo - 1) / 2))]
  const thump = ctx.createOscillator(), tg = ctx.createGain()
  thump.type = 'sine'; thump.frequency.setValueAtTime(215, now); thump.frequency.exponentialRampToValueAtTime(66, now + .065)
  tg.gain.setValueAtTime(.22, now); tg.gain.exponentialRampToValueAtTime(.0008, now + .075)
  thump.connect(tg); tg.connect(sfxBus); thump.start(now); thump.stop(now + .08)

  const crack = ctx.createBufferSource(); crack.buffer = noiseBuf
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3400; hp.Q.value = 1.1
  const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 6800; pk.Q.value = 2.4; pk.gain.value = 7
  const cg = ctx.createGain(); cg.gain.setValueAtTime(.001, now); cg.gain.linearRampToValueAtTime(.32, now + .002); cg.gain.exponentialRampToValueAtTime(.0008, now + .095)
  crack.connect(hp); hp.connect(pk); pk.connect(cg); cg.connect(sfxBus); crack.start(now); crack.stop(now + .105)

  const freqs = [2793, 3520, 4186, 4978, 5919, 6984], delays = [0, .011, .025, .043, .065, .092]
  for (let i = 0; i < freqs.length; i++) {
    const t0 = now + delays[i], dur = .048 + i * .013
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = i % 2 ? 'sine' : 'triangle'
    const det = 1 + (rand(combo * 19 + i * 7) - .5) * .09
    o.frequency.setValueAtTime(freqs[i] * det, t0); o.frequency.exponentialRampToValueAtTime(freqs[i] * det * 1.04, t0 + dur)
    g.gain.setValueAtTime(.0008, t0); g.gain.linearRampToValueAtTime(.085 * (1 - i * .08), t0 + .002); g.gain.exponentialRampToValueAtTime(.0006, t0 + dur)
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = (i / (freqs.length - 1) - .5) * 1.25; o.connect(g); g.connect(p); p.connect(sfxBus) }
    else { o.connect(g); g.connect(sfxBus) }
    o.start(t0); o.stop(t0 + dur + .01)
  }
  const whoosh = ctx.createBufferSource(); whoosh.buffer = noiseBuf
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4.8
  bp.frequency.setValueAtTime(580, now + .02); bp.frequency.exponentialRampToValueAtTime(2700, now + .25)
  const wg = ctx.createGain(); wg.gain.setValueAtTime(.0008, now + .02); wg.gain.linearRampToValueAtTime(.09, now + .19); wg.gain.exponentialRampToValueAtTime(.0008, now + .27)
  whoosh.connect(bp); bp.connect(wg); wg.connect(sfxBus); whoosh.start(now + .02); whoosh.stop(now + .28)
  const pull = ctx.createOscillator(), pg = ctx.createGain()
  pull.type = 'sine'; pull.frequency.setValueAtTime(target * .42, now + .02); pull.frequency.exponentialRampToValueAtTime(target * .96, now + .25)
  pg.gain.setValueAtTime(.0008, now + .02); pg.gain.linearRampToValueAtTime(.065, now + .19); pg.gain.exponentialRampToValueAtTime(.0008, now + .26)
  pull.connect(pg); pg.connect(sfxBus); pull.start(now + .02); pull.stop(now + .27)
})
const sfxAbsorb = combo => withAudio((ctx, now) => {
  const f = chimeScale[min(chimeScale.length - 1, floor(max(0, combo - 1) / 2))]
  for (const [freq, type, amp, dur] of [[f, 'triangle', .17, .22], [f * 2, 'sine', .075, .12], [f * .5, 'sine', .085, .09]]) {
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, now)
    g.gain.setValueAtTime(.0008, now); g.gain.linearRampToValueAtTime(amp, now + .003); g.gain.exponentialRampToValueAtTime(.0006, now + dur)
    o.connect(g); g.connect(sfxBus); o.start(now); o.stop(now + dur + .01)
  }
})
const sfxCrash = fatal => withAudio((ctx, now) => {
  const sub = ctx.createOscillator(), sg = ctx.createGain()
  sub.type = 'sine'; sub.frequency.setValueAtTime(fatal ? 165 : 145, now); sub.frequency.exponentialRampToValueAtTime(fatal ? 28 : 38, now + (fatal ? .42 : .24))
  sg.gain.setValueAtTime(fatal ? .42 : .34, now); sg.gain.exponentialRampToValueAtTime(.0008, now + (fatal ? .45 : .26))
  sub.connect(sg); sg.connect(sfxBus); sub.start(now); sub.stop(now + (fatal ? .47 : .28))

  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'
  lp.frequency.setValueAtTime(fatal ? 2200 : 1800, now); lp.frequency.exponentialRampToValueAtTime(140, now + (fatal ? .38 : .20))
  const cg = ctx.createGain(); cg.gain.setValueAtTime(.22, now); cg.gain.exponentialRampToValueAtTime(.0008, now + (fatal ? .40 : .22))
  lp.connect(cg); cg.connect(sfxBus)
  for (const f of (fatal ? [110, 155.56, 73.42] : [116.54, 164.81])) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'
    o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * (fatal ? .34 : .58), now + (fatal ? .38 : .20))
    o.connect(lp); o.start(now); o.stop(now + (fatal ? .40 : .22))
  }
  const n = ctx.createBufferSource(); n.buffer = noiseBuf
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1450; bp.Q.value = .85
  const ng = ctx.createGain(); ng.gain.setValueAtTime(.001, now); ng.gain.linearRampToValueAtTime(fatal ? .36 : .28, now + .003); ng.gain.exponentialRampToValueAtTime(.0008, now + (fatal ? .32 : .17))
  n.connect(bp); bp.connect(ng); ng.connect(sfxBus); n.start(now); n.stop(now + (fatal ? .34 : .19))

  const mFreqs = fatal ? [920, 640, 1280, 480, 1540, 390, 1110] : [880, 622, 1244, 520]
  for (let i = 0; i < mFreqs.length; i++) {
    const t0 = now + i * .018, dur = .065 + i * .012
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'square'; o.frequency.setValueAtTime(mFreqs[i], t0); o.frequency.exponentialRampToValueAtTime(mFreqs[i] * .72, t0 + dur)
    g.gain.setValueAtTime(.0008, t0); g.gain.linearRampToValueAtTime(.065 * (1 - i * .08), t0 + .002); g.gain.exponentialRampToValueAtTime(.0006, t0 + dur)
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = (i / (mFreqs.length - 1) - .5) * 1.2; o.connect(g); g.connect(p); p.connect(sfxBus) }
    else { o.connect(g); g.connect(sfxBus) }
    o.start(t0); o.stop(t0 + dur + .01)
  }
})
const sfxMove = dir => withAudio((ctx, now) => {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'; o.frequency.setValueAtTime(dir > 0 ? 554.37 : 493.88, now); o.frequency.exponentialRampToValueAtTime(dir > 0 ? 880 : 739.99, now + .055)
  g.gain.setValueAtTime(.0008, now); g.gain.linearRampToValueAtTime(.055, now + .008); g.gain.exponentialRampToValueAtTime(.0006, now + .06)
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = dir * .55; o.connect(g); g.connect(p); p.connect(sfxBus) }
  else { o.connect(g); g.connect(sfxBus) }
  o.start(now); o.stop(now + .065)
})
const sfxJump = () => withAudio((ctx, now) => {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'triangle'; o.frequency.setValueAtTime(277.18, now); o.frequency.exponentialRampToValueAtTime(739.99, now + .12)
  g.gain.setValueAtTime(.001, now); g.gain.linearRampToValueAtTime(.11, now + .012); g.gain.exponentialRampToValueAtTime(.0008, now + .14)
  o.connect(g); g.connect(sfxBus); o.start(now); o.stop(now + .15)
})
const sfxSlide = () => withAudio((ctx, now) => {
  const n = ctx.createBufferSource(); n.buffer = noiseBuf
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.4
  bp.frequency.setValueAtTime(1400, now); bp.frequency.exponentialRampToValueAtTime(360, now + .22)
  const g = ctx.createGain(); g.gain.setValueAtTime(.001, now); g.gain.linearRampToValueAtTime(.12, now + .015); g.gain.exponentialRampToValueAtTime(.0008, now + .24)
  n.connect(bp); bp.connect(g); g.connect(sfxBus); n.start(now); n.stop(now + .25)
})
const sfxLand = () => withAudio((ctx, now) => {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'; o.frequency.setValueAtTime(132, now); o.frequency.exponentialRampToValueAtTime(48, now + .065)
  g.gain.setValueAtTime(.12, now); g.gain.exponentialRampToValueAtTime(.0008, now + .07)
  o.connect(g); g.connect(sfxBus); o.start(now); o.stop(now + .075)
})
const sfxSplash = big => withAudio((ctx, now) => {
  const n = ctx.createBufferSource(); n.buffer = noiseBuf
  const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.Q.value = 1.8
  hp.frequency.setValueAtTime(2200, now); hp.frequency.exponentialRampToValueAtTime(4800, now + (big ? .16 : .09))
  const g = ctx.createGain(); g.gain.setValueAtTime(.001, now); g.gain.linearRampToValueAtTime(big ? .13 : .07, now + .008); g.gain.exponentialRampToValueAtTime(.0008, now + (big ? .18 : .10))
  n.connect(hp); hp.connect(g); g.connect(sfxBus); n.start(now); n.stop(now + .19)
  const drops = big ? [1479.98, 1975.53, 2637.02] : [1760, 2217.46]
  for (let i = 0; i < drops.length; i++) {
    const t0 = now + i * .022, o = ctx.createOscillator(), dg = ctx.createGain()
    o.type = 'sine'; o.frequency.setValueAtTime(drops[i], t0); o.frequency.exponentialRampToValueAtTime(drops[i] * 1.18, t0 + .045)
    dg.gain.setValueAtTime(.0008, t0); dg.gain.linearRampToValueAtTime(.038, t0 + .004); dg.gain.exponentialRampToValueAtTime(.0006, t0 + .05)
    o.connect(dg); dg.connect(sfxBus); o.start(t0); o.stop(t0 + .055)
  }
})
const sfxNearMiss = () => withAudio((ctx, now) => {
  for (const [i, f] of [739.99, 1108.73, 1479.98].entries()) {
    const t0 = now + i * .028, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t0)
    g.gain.setValueAtTime(.0008, t0); g.gain.linearRampToValueAtTime(.09, t0 + .005); g.gain.exponentialRampToValueAtTime(.0006, t0 + .11)
    o.connect(g); g.connect(sfxBus); o.start(t0); o.stop(t0 + .12)
  }
})
const sfxTier = mult => withAudio((ctx, now) => {
  const base = mult >= 4 ? 1108.73 : mult === 3 ? 987.77 : 739.99
  for (const [k, f] of [base, base * 1.2, base * 1.5, base * 2].entries()) {
    const t0 = now + k * .035, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t0)
    g.gain.setValueAtTime(.0008, t0); g.gain.linearRampToValueAtTime(.085, t0 + .008); g.gain.exponentialRampToValueAtTime(.0006, t0 + .24)
    o.connect(g); g.connect(sfxBus); o.start(t0); o.stop(t0 + .25)
  }
})
const sfxChapter = () => withAudio((ctx, now) => {
  for (const f of [185, 277.18, 369.99, 440, 554.37]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter()
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now)
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, now); lp.frequency.exponentialRampToValueAtTime(1600, now + .28); lp.frequency.exponentialRampToValueAtTime(520, now + .85)
    g.gain.setValueAtTime(.0006, now); g.gain.linearRampToValueAtTime(.026, now + .16); g.gain.exponentialRampToValueAtTime(.0005, now + .88)
    o.connect(lp); lp.connect(g); g.connect(sfxBus); o.start(now); o.stop(now + .90)
  }
})
const sfxPortal = () => withAudio((ctx, now) => {
  const n = ctx.createBufferSource(); n.buffer = noiseBuf
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3.2
  bp.frequency.setValueAtTime(920, now); bp.frequency.exponentialRampToValueAtTime(2800, now + .16)
  const g = ctx.createGain()
  g.gain.setValueAtTime(.0008, now); g.gain.linearRampToValueAtTime(.052, now + .03); g.gain.exponentialRampToValueAtTime(.0006, now + .19)
  n.connect(bp); bp.connect(g); g.connect(sfxBus); n.start(now); n.stop(now + .20)
  const o = ctx.createOscillator(), og = ctx.createGain()
  o.type = 'sine'; o.frequency.setValueAtTime(739.99, now); o.frequency.exponentialRampToValueAtTime(1108.73, now + .14)
  og.gain.setValueAtTime(.0006, now); og.gain.linearRampToValueAtTime(.032, now + .02); og.gain.exponentialRampToValueAtTime(.0005, now + .16)
  o.connect(og); og.connect(sfxBus); o.start(now); o.stop(now + .17)
})
const sfxSlam = () => withAudio((ctx, now) => {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'; o.frequency.setValueAtTime(195, now); o.frequency.exponentialRampToValueAtTime(36, now + .16)
  g.gain.setValueAtTime(.24, now); g.gain.exponentialRampToValueAtTime(.0008, now + .18)
  o.connect(g); g.connect(sfxBus); o.start(now); o.stop(now + .19)
  const n = ctx.createBufferSource(); n.buffer = noiseBuf
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1100, now); lp.frequency.exponentialRampToValueAtTime(220, now + .11)
  const ng = ctx.createGain(); ng.gain.setValueAtTime(.14, now); ng.gain.exponentialRampToValueAtTime(.0008, now + .12)
  n.connect(lp); lp.connect(ng); ng.connect(sfxBus); n.start(now); n.stop(now + .13)
})
const sfxHeartbeat = () => withAudio((ctx, now) => {
  for (const [delay, amp] of [[0, .12], [.17, .085]]) {
    const t0 = now + delay, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'sine'; o.frequency.setValueAtTime(68, t0); o.frequency.exponentialRampToValueAtTime(34, t0 + .11)
    g.gain.setValueAtTime(.0008, t0); g.gain.linearRampToValueAtTime(amp, t0 + .014); g.gain.exponentialRampToValueAtTime(.0006, t0 + .13)
    o.connect(g); g.connect(sfxBus); o.start(t0); o.stop(t0 + .14)
  }
})

// ==================== THREE.JS 100% 3D SCENE & HDR BLOOM PIPELINE ====================
// MSAA is already applied on the scene target. Cap backing pixels on high-DPI displays.
let quality = 1, sampledFrames = 0, sampledMs = 0, sustainedFast = 0
function renderRatio(){
  return min(2,devicePixelRatio||1,Math.sqrt(2550000/max(1,w*h)))*quality
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(renderRatio())
renderer.setSize(w, h, false)
renderer.toneMapping = THREE.NoToneMapping

const isGL2 = renderer.capabilities.isWebGL2
const rtType = isGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType
const rtOpts = (samples = 0, depth = false) => ({
  type: rtType, samples, depthBuffer: depth, stencilBuffer: false,
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
})
let pr = renderRatio()
let sceneRT = new THREE.WebGLRenderTarget(max(2, floor(w * pr)), max(2, floor(h * pr)), rtOpts(isGL2 ? 4 : 0, true))
let bloomA = new THREE.WebGLRenderTarget(max(2, floor(w * pr * .5)), max(2, floor(h * pr * .5)), rtOpts(0, false))
let bloomB = new THREE.WebGLRenderTarget(max(2, floor(w * pr * .5)), max(2, floor(h * pr * .5)), rtOpts(0, false))
let bloomW1 = new THREE.WebGLRenderTarget(max(2, floor(w * pr * .25)), max(2, floor(h * pr * .25)), rtOpts(0, false))
let bloomW2 = new THREE.WebGLRenderTarget(max(2, floor(w * pr * .25)), max(2, floor(h * pr * .25)), rtOpts(0, false))

const postScene = new THREE.Scene()
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const postQuadGeo = new THREE.PlaneGeometry(2, 2)
const postVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const uPulse = { value: 0 }
const uHorizon = { value: new THREE.Vector2(.5,0) }
const uAct = { value: 0 }
const uBloomPulse = { value: 0 }
const bloomExtractMat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tSrc: { value: null }, uThresh: { value: .78 }, uBloomPulse },
  vertexShader: postVert,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tSrc; uniform float uThresh, uBloomPulse;
    void main(){
      vec3 c = texture2D(tSrc, vUv).rgb;
      float l = max(c.r, max(c.g, c.b));
      float k = smoothstep(uThresh, uThresh + 0.55, l);
      // Feed only colored highlights into the extra bloom. Favor thin edges
      // over bright expanses of sky, so the horizon stays legible.
      float chroma = l - min(c.r, min(c.g, c.b));
      float detail = smoothstep(.04, .48, length(fwidth(c)));
      float neon = smoothstep(.055, .32, chroma) * smoothstep(.32, .86, l);
      k += uBloomPulse * neon * (.10 + 2.65 * detail);
      vec3 sat = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.08);
      gl_FragColor = vec4(max(vec3(0.0), sat) * k, 1.0);
    }
  `
})
const blurMat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2(1, 0) } },
  vertexShader: postVert,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir;
    void main(){
      vec3 sum = texture2D(tSrc, vUv).rgb * 0.227027;
      sum += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * 0.316216;
      sum += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * 0.070270;
      gl_FragColor = vec4(sum, 1.0);
    }
  `
})
const compositeMat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: {
    tScene: { value: null }, tBloom: { value: null }, tBloomW: { value: null },
    uVig: { value: .32 }, uTime: { value: 0 }, uPulse, uHorizon
  },
  vertexShader: postVert,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tScene, tBloom, tBloomW;
    uniform float uVig, uTime, uPulse;
    uniform vec2 uHorizon;
    void main(){
      vec2 dc = vUv - 0.5;
      float r2 = dot(dc, dc);
      // Asphalt stores wetness in alpha. Mirror the skyline about the
      // projected horizon, breaking the reflection into wind-streaked bands.
      vec4 surface = texture2D(tScene, vUv);
      vec3 base = surface.rgb;
      float wet = 1. - surface.a;
      if (wet > .01) {
        float horizon = uHorizon.x + dc.x*uHorizon.y;
        float wave = sin(vUv.y*391.+uTime*.8)*.003 + sin(vUv.y*1351.+dc.x*22.)*.002;
        vec2 uv = vec2(vUv.x+wave,2.*horizon-vUv.y+wave*2.);
        vec3 echo = texture2D(tScene,uv).rgb*.46;
        echo += texture2D(tScene,uv+vec2(.001,.009)).rgb*.29;
        echo += texture2D(tScene,uv-vec2(.001,.009)).rgb*.25;
        float visibility = smoothstep(.015,.14,horizon-vUv.y)*(1.-smoothstep(.84,1.,uv.y));
        base += max(echo-.055,vec3(0.))*wet*visibility;
      }
      vec3 b1 = texture2D(tBloom, vUv).rgb;
      vec3 b2 = texture2D(tBloomW, vUv).rgb;
      // Boost color around the current luminance without replacing the
      // district palette. Keep the runner's white lines free of colored spill.
      float peak = max(base.r, max(base.g, base.b));
      float range = peak - min(base.r, min(base.g, base.b));
      float white = smoothstep(.50, .89, peak) * (1. - smoothstep(.035, .15, range));
      float luma = dot(base, vec3(.299, .587, .114));
      float accent = uPulse * smoothstep(.025, .28, range);
      vec3 tint = (base - vec3(luma)) * .58 + base * .075;
      vec3 vivid = max(base + tint * accent, base * .34);
      vec3 col = mix(vivid + b1 * .13 + b2 * .09, base, white);
      // Display-calibrated filmic soft-shoulder keeping crisp minimalist contrast without glare
      vec3 over = max(vec3(0.0), col - 0.84);
      col = col / (1.0 + over * 0.62);
      // Subtle atmospheric lens vignette framing the highway
      col *= 1.0 - r2 * uVig;
      // Tiny triangular dither eliminates any subtle 8-bit gradient banding in the twilight sky
      float dither = (fract(sin(dot(gl_FragCoord.xy + fract(uTime), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
    }
  `
})
const postQuad = new THREE.Mesh(postQuadGeo, bloomExtractMat)
postScene.add(postQuad)

function resizePostTargets() {
  pr = renderRatio()
  uDpr.value = max(.9,pr)
  const bw = max(2, floor(w * pr)), bh = max(2, floor(h * pr))
  sceneRT.setSize(bw, bh)
  bloomA.setSize(max(2, bw >> 1), max(2, bh >> 1))
  bloomB.setSize(max(2, bw >> 1), max(2, bh >> 1))
  bloomW1.setSize(max(2, bw >> 2), max(2, bh >> 2))
  bloomW2.setSize(max(2, bw >> 2), max(2, bh >> 2))
}

function renderPost() {
  // 1. Render full 3D HDR MSAA scene
  renderer.setRenderTarget(sceneRT)
  renderer.render(scene, camera)
  // 2. Extract HDR bright neon regions to half-res bloomA
  postQuad.material = bloomExtractMat
  bloomExtractMat.uniforms.tSrc.value = sceneRT.texture
  renderer.setRenderTarget(bloomA); renderer.render(postScene, postCam)
  // 3. Tight silky Gaussian blur (half-res H -> V)
  postQuad.material = blurMat
  blurMat.uniforms.tSrc.value = bloomA.texture
  blurMat.uniforms.uDir.value.set(1.2 / bloomA.width, 0)
  renderer.setRenderTarget(bloomB); renderer.render(postScene, postCam)
  blurMat.uniforms.tSrc.value = bloomB.texture
  blurMat.uniforms.uDir.value.set(0, 1.2 / bloomA.height)
  renderer.setRenderTarget(bloomA); renderer.render(postScene, postCam)
  if(quality>.8){
  blurMat.uniforms.tSrc.value = bloomA.texture
  blurMat.uniforms.uDir.value.set(1.8 / bloomW1.width, 0)
  renderer.setRenderTarget(bloomW2); renderer.render(postScene, postCam)
  blurMat.uniforms.tSrc.value = bloomW2.texture
  blurMat.uniforms.uDir.value.set(0, 1.8 / bloomW1.height)
  renderer.setRenderTarget(bloomW1); renderer.render(postScene, postCam)
  }
  // Composite at the original line positions to preserve sharp strokes.
  postQuad.material = compositeMat
  compositeMat.uniforms.tScene.value = sceneRT.texture
  compositeMat.uniforms.tBloom.value = bloomA.texture
  compositeMat.uniforms.tBloomW.value = quality>.8 ? bloomW1.texture : bloomA.texture
  compositeMat.uniforms.uTime.value = anim
  renderer.setRenderTarget(null)
  renderer.render(postScene, postCam)
}

const scene = new THREE.Scene()
scene.background = palCol.skyTop.clone()
scene.fog = new THREE.FogExp2(palCol.fog.getHex(), .0064)

const camera = new THREE.PerspectiveCamera(62, w / max(1, h), .1, 600)
camera.position.set(0, 3.6, 7.6)

// Shared shader uniforms updated every frame
const uTime = { value: 0 }
const uDpr = { value: pr }
const uDist = { value: 0 }
const uBend = { value: 0 }
const uHill = { value: 0 }
const uCorner = { value: new THREE.Vector2() }
const uShift = { value: 0 }
const uHeight = { value: 0 }
const uRain = { value: 0 }
const uLights={value:[new THREE.Vector3(),new THREE.Vector3()]}
const uVoids = { value: Array.from({length:4},()=>new THREE.Vector3()) }
const uOverdrive = { value: 0 }
const uSkyTop = { value: palCol.skyTop }
const uSkyMid = { value: palCol.skyMid }
const uFog = { value: palCol.fog }
const uNeon = { value: palCol.neon }
const uCyan = { value: palCol.cyan }
const uGold = { value: palCol.gold }
const uRoad = { value: palCol.road }
const wireUniforms = { uDpr, uFog, uRoad, uSkyMid, uNeon, uCyan, uGold }
const MAX_PUDDLES = 6
const uPuddles = { value: Array.from({ length: MAX_PUDDLES }, () => new THREE.Vector4(0, -999, 1, 1)) }
const uPuddleSeeds = { value: Array.from({ length: MAX_PUDDLES }, () => new THREE.Vector4(0, 0, 0, 0)) }
const MAX_RIPPLES = 6
const uRipples = { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, -999, 1, 0)) }
const MAX_WAVES = 3
const uBeatWaves = { value: Array.from({ length: MAX_WAVES }, () => new THREE.Vector3(-999, 0, 0)) }

// ==================== 1. 100% 3D STARRY COSMOS SKY DOME (GLSL) ====================
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: { uTime, uPulse, uRain, uSkyTop, uSkyMid, uFog, uNeon, uCyan, uGold },
  vertexShader: `
    varying vec3 vDir;
    void main(){
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vDir;
    uniform float uTime, uPulse, uRain;
    uniform vec3 uSkyTop, uSkyMid, uFog, uNeon, uCyan, uGold;

    float h21(vec2 p){
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    vec3 starLayer(vec2 uv, float scale, float density, float sparkle){
      vec2 g = uv * scale;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float r = h21(id);
      if(r < density) return vec3(0.0);
      vec2 off = vec2(h21(id + 17.3) - 0.5, h21(id + 41.9) - 0.5) * 0.68;
      vec2 d = f - off;
      float tw = 0.45 + 0.55 * sin(uTime * (1.8 + fract(r * 19.3) * 3.5) + r * 62.8);
      float dist = length(d);
      float core = smoothstep(0.085, 0.0, dist);
      float star4 = 0.0;
      if(sparkle > 0.5 && r > 0.965){
        float crossD = min(abs(d.x) * 6.5 + abs(d.y), abs(d.y) * 6.5 + abs(d.x));
        star4 = smoothstep(0.28 + uPulse * 0.05, 0.0, crossD) * 1.15;
      }
      vec3 col = r > 0.97 ? uGold : (fract(r * 31.7) > 0.72 ? uCyan : vec3(1.0, 0.98, 0.96));
      return col * (core + star4) * tw;
    }

    void main(){
      vec3 d = normalize(vDir);
      float y = d.y;
      // Twilight-to-pastel horizon sky above, deep cosmic void below horizon
      vec3 col;
      if(y >= 0.0){
        vec3 deepTop = uSkyTop * 0.55;
        vec3 lower = mix(uSkyMid, uNeon, 0.42);
        col = mix(uFog, lower, smoothstep(0.0, 0.14, y));
        col = mix(col, uSkyMid, smoothstep(0.10, 0.34, y));
        col = mix(col, uSkyTop, smoothstep(0.28, 0.64, y));
        col = mix(col, deepTop, smoothstep(0.58, 0.95, y));
      } else {
        col = mix(uFog, uSkyTop * 0.42, smoothstep(0.0, 0.35, -y));
      }
      // Spherical star projection for crisp 3D starry cosmos
      vec2 suv = vec2(atan(d.x, -d.z) / 6.283185 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.141592 + 0.5);
      float skyMask = smoothstep(0.04, 0.24, y);
      // Diagonal Milky Way cosmic nebula band
      float nebDist = (suv.y - 0.66) - (suv.x - 0.5) * 0.24;
      float neb = exp(-nebDist * nebDist * 85.0) * skyMask;
      col += (uCyan * 0.14 + uFog * 0.10) * neb * (1.0 + uPulse * 0.28);
      // 3 crisp star layers (delicate minimalist twilight stars)
      vec3 stars = vec3(0.0);
      stars += starLayer(suv, 150.0, 0.90, 0.0) * 0.58;
      stars += starLayer(suv + 0.37, 82.0, 0.92, 0.0) * 0.78;
      stars += starLayer(suv + 0.71, 38.0, 0.93, 1.0) * 1.05;
      col += stars * skyMask;
      // Stylized drifting Sayonara backlit pastel cloud ribbons above the horizon
      float cloudBand = smoothstep(0.02, 0.14, y) * smoothstep(0.32, 0.12, y);
      float cw1 = sin(suv.x * 26.0 + uTime * 0.045) * 0.5 + sin(suv.x * 58.0 - uTime * 0.03) * 0.3 + cos(suv.x * 112.0 + uTime * 0.02) * 0.2;
      float clMask = smoothstep(0.18, 0.65, cw1 * 0.5 + 0.5 - abs(y - 0.14) * 3.4) * cloudBand;
      col = mix(col, mix(uFog, uGold, 0.35), clMask * 0.16);
      // Calm horizon atmospheric glow behind the moon
      float moonDir = max(0.0, dot(normalize(vec3(d.x, max(0.0, d.y - 0.12), d.z)), vec3(0.0, 0.0, -1.0)));
      col += uFog * pow(moonDir, 9.0) * (0.18 + uPulse * 0.06) * smoothstep(-0.08, 0.22, y);
      gl_FragColor = vec4(mix(col, col*vec3(.39,.61,.78),uRain), 1.0);
    }
  `
})
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), skyMat)
scene.add(skyDome)

// 3D Celestial Constellations & Shooting Stars in the upper sky dome
const constGroup = new THREE.Group()
scene.add(constGroup)
const constLineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .34, fog: false })
const constStarMat = new THREE.LineBasicMaterial({ color: 0xffffff, fog: false })
const constStarGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(.85, 0))
const constDefs = [
  [[-115, 76, -240], [-92, 92, -245], [-68, 84, -248], [-54, 104, -242]],
  [[62, 96, -242], [84, 78, -246], [108, 88, -240], [122, 68, -238]],
  [[-42, 108, -244], [-22, 94, -248], [-38, 82, -245]]
]
for (const pts of constDefs) {
  const arr = []
  for (let i = 0; i < pts.length; i++) {
    const m = new THREE.LineSegments(constStarGeo, constStarMat)
    m.position.set(pts[i][0], pts[i][1], pts[i][2])
    constGroup.add(m)
    if (i > 0) arr.push(...pts[i - 1], ...pts[i])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
  constGroup.add(new THREE.LineSegments(g, constLineMat))
}
// 3D Shooting Stars
const meteors = []
for (let i = 0; i < 3; i++) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -14, 7, 0], 3))
  const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false }))
  scene.add(m)
  meteors.push(m)
}

// ==================== 2. 100% 3D MONUMENTAL TAROT MOON & ORBITAL RINGS ====================
const moonGroup = new THREE.Group()
moonGroup.position.set(0, 32, -235)
scene.add(moonGroup)

// Rotating graticule with a rim measured against the view direction.
const moonMat = new THREE.ShaderMaterial({
  uniforms: { ...wireUniforms, uPulse, uAct },
  vertexShader: `
    varying vec3 globe;
    varying vec3 eyeNormal;
    varying vec3 eye;
    void main(){
      globe = position;
      eyeNormal = normalMatrix * normal;
      vec4 view = modelViewMatrix * vec4(position,1.);
      eye = -view.xyz;
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: wire + `
    uniform float uPulse, uAct;
    varying vec3 globe;
    varying vec3 eyeNormal;
    varying vec3 eye;
    void main(){
      vec3 n = normalize(globe);
      float lat = asin(clamp(n.y,-1.,1.));
      float meridian = atan(n.x,n.z);
      float parallels = repeatStroke(lat * 12./3.141593,1.45);
      float longitude = repeatStroke(meridian * 12./3.141593,.9);
      float light = max(parallels, longitude*(1.-smoothstep(.86,.99,abs(n.y))));
      float angle = dot(normalize(eyeNormal),normalize(eye));
      float rim = 1.-smoothstep(.11,.21,angle);
      vec3 bands = mix(uNeon,uGold,smoothstep(-.48,.38,n.y));
      bands = mix(bands,vec3(1.,.98,.93),smoothstep(.38,.96,n.y));
      float ink = max(rim,light*(.94+.06*uPulse));
      vec3 twilight = uSkyMid*.42 + bands*.23 + uNeon*.08;
      // The wire globe passes through an eclipse, then resolves into sunrise.
      vec3 normal = normalize(eyeNormal);
      float eclipse = smoothstep(0.,1.,uAct);
      float sunrise = smoothstep(1.,2.,uAct);
      float limb = 1.-smoothstep(.12,.51,angle);
      vec3 night = uRoad*.67 + uSkyMid*angle*.13 + limb*mix(uNeon,uGold,.23);
      night += uGold*rim + uNeon*light*.14;
      float stripe = smoothstep(-.56,-.47,sin(normal.y*39.)+.48+normal.y);
      vec3 day = mix(uNeon,uGold,smoothstep(-.88,.87,normal.y));
      day = mix(uSkyMid*.45 + uNeon*.06,day*.92,stripe);
      vec3 globeColor = mix(mix(twilight,bands,ink),night,eclipse);
      gl_FragColor = vec4(mix(globeColor,day+uGold*rim*.18,sunrise),1.);
    }`
})
const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(42, 64, 42),moonMat)
moonMesh.rotation.set(.23,0,-.22)
moonGroup.add(moonMesh)

// Real 3D Rotating Tarot Orbital Rings & Orbiting 3D Diamond Pips
const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .38, fog: false })
const orbitRingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .28, fog: false })
const outerRing = new THREE.Mesh(new THREE.TorusGeometry(60, .24, 8, 96), outerRingMat)
moonGroup.add(outerRing)

const orbitRing1 = new THREE.Mesh(new THREE.TorusGeometry(66, .20, 8, 96), orbitRingMat)
orbitRing1.rotation.set(1.18, .18, -.22)
moonGroup.add(orbitRing1)

const orbitRing2 = new THREE.Mesh(new THREE.TorusGeometry(56, .18, 8, 96), orbitRingMat)
orbitRing2.rotation.set(1.22, -.24, .28)
moonGroup.add(orbitRing2)

const pipGroup = new THREE.Group()
moonGroup.add(pipGroup)
const pipGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(2.6, 0))
const pipMat = new THREE.LineBasicMaterial({ color: 0xffffff, fog: false })
for (let i = 0; i < 8; i++) {
  const a = i * tau / 8
  const m = new THREE.LineSegments(pipGeo, i % 2 === 0 ? constStarMat : pipMat)
  m.position.set(cos(a) * 60, sin(a) * 60, 0)
  m.scale.set(i % 2 === 0 ? 1.2 : .65, i % 2 === 0 ? 1.5 : .65, i % 2 === 0 ? 1.2 : .65)
  pipGroup.add(m)
}
// 3D Vertical Tarot Axis Spire above the Moon
const spireMesh = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 34, 6), outerRingMat)
spireMesh.position.set(0, 62, 0)
const spireStar = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(3.2, 0)), constStarMat)
spireStar.position.set(0, 79, 0)
moonGroup.add(spireMesh, spireStar)

// Expanding 3D Horizon Wave Torus triggered on Act transitions
const waveMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false })
const waveTorus = new THREE.Mesh(new THREE.TorusGeometry(45, .15, 6, 96), waveMat)
moonGroup.add(waveTorus)

// Subtle Rotating 3D Starlight Rays radiating behind the Tarot Moon
const moonRays = new THREE.Group()
moonRays.position.z = -12
const moonRayMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
const moonRayGeo = new THREE.CylinderGeometry(.12, .12, 108, 5)
for (let i = 0; i < 12; i++) {
  const ray = new THREE.Mesh(moonRayGeo, moonRayMat)
  ray.rotation.z = i * tau / 12
  moonRays.add(ray)
}
moonGroup.add(moonRays)

// 12 Articulated 3D Origami Vector Swallows gliding & flapping in a cohesive flock across the twilight moon!
const birdsGroup = new THREE.Group()
scene.add(birdsGroup)
const birdEdgeMat = new THREE.LineBasicMaterial({ fog: false })
const wingGeoL = new THREE.BufferGeometry()
wingGeoL.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 2.2, -5.2, .35, -.8, 0, 0, -2.0], 3))
const wingGeoR = new THREE.BufferGeometry()
wingGeoR.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 2.2, 0, 0, -2.0, 5.2, .35, -.8], 3))
const wingEdgesL = new THREE.EdgesGeometry(wingGeoL)
const wingEdgesR = new THREE.EdgesGeometry(wingGeoR)
const birds = []
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group()
  const lw = new THREE.Group(), rw = new THREE.Group()
  lw.add(new THREE.LineSegments(wingEdgesL, birdEdgeMat))
  rw.add(new THREE.LineSegments(wingEdgesR, birdEdgeMat))
  g.add(lw, rw)
  const sc = .68 + rand(i * 17 + 3) * .52
  g.scale.setScalar(sc)
  birdsGroup.add(g)
  birds.push({
    g, lw, rw,
    phase: rand(i * 29 + 1) * tau,
    spd: 5.2 + rand(i * 31 + 2) * 2.4,
    vRank: i - 5.5,
    yBase: 26 + (i % 4) * 4.4 + rand(i * 13) * 3.5,
    zPos: -96 - rand(i * 23) * 42
  })
}

// Fixed street blocks and shared obstacle materials.
const city = createCity(scene, { ...wireUniforms, uTime, uDist, uBend, uHill, uPulse, uCorner, uHeight, uShift })
const impact=createImpact(scene)
const streetLife = createStreetLife(scene,city.obstacleMaterial)
const boxUnit = new THREE.BoxGeometry(1, 1, 1)
const boxEdgesGeo = new THREE.EdgesGeometry(boxUnit)

// ==================== 4. 100% 3D CURVED HIGHWAY WITH GLSL STARRY PUDDLES SHADER ====================
const roadGeo = new THREE.PlaneGeometry(9.2, 200, 26, 160)
roadGeo.rotateX(-Math.PI / 2)
roadGeo.translate(0, 0, -92)

const segmentMask = spans => spans.map(([a,b]) => `(step(${a}.,wz)-step(${b}.,wz))`).join('+')
const roadMat = new THREE.ShaderMaterial({
  fog: false,
  extensions: { derivatives: true },
  uniforms: {
    uTime, uDist, uPulse, uBend, uHill, uOverdrive, uCorner, uHeight, uVoids, uRain, uLights,
    ...wireUniforms,
    uPuddles, uPuddleSeeds, uRipples, uBeatWaves
  },
  vertexShader: cornerShader + `
    uniform float uBend, uHill;
    varying float vLaneX;
    varying float vAhead;
    varying vec3 vWorldPos;
    void main(){
      vec3 p = position;
      vLaneX = p.x;
      vAhead = -p.z;
      float f = clamp(max(0.0, vAhead) / 110.0, 0.0, 1.0);
      float fy = clamp(max(0.0, vAhead) / 115.0, 0.0, 1.0);
      p.x += uBend * f * f + cornerX(vAhead);
      p.y += uHill * fy * fy;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: wire + `
    varying float vLaneX;
    varying float vAhead;
    varying vec3 vWorldPos;
    uniform float uTime, uDist, uPulse, uOverdrive, uRain;
    uniform vec3 uVoids[4], uLights[2];

    uniform vec4 uPuddles[${MAX_PUDDLES}];
    uniform vec4 uPuddleSeeds[${MAX_PUDDLES}];
    uniform vec4 uRipples[${MAX_RIPPLES}];
    uniform vec3 uBeatWaves[${MAX_WAVES}];

    float h21(vec2 p){
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    vec3 starReflect(vec2 uv, float scale, float dens, float spark){
      vec2 g = uv * scale;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float r = h21(id);
      if(r < dens) return vec3(0.0);
      vec2 off = vec2(h21(id + 13.7) - 0.5, h21(id + 39.1) - 0.5) * 0.62;
      vec2 d = f - off;
      float tw = 0.48 + 0.52 * sin(uTime * (2.2 + fract(r * 17.1) * 4.0) + r * 62.8);
      float core = smoothstep(0.20, 0.0, length(d));
      float s4 = 0.0;
      if(spark > 0.5 && r > 0.88){
        float cd = min(abs(d.x) * 4.4 + abs(d.y), abs(d.y) * 4.4 + abs(d.x));
        s4 = smoothstep(0.42 + uPulse * 0.08, 0.0, cd) * 1.65;
      }
      vec3 col = r > 0.94 ? uGold : (fract(r * 27.3) > 0.55 ? uCyan : vec3(1.0, 0.98, 1.0));
      return col * (core + s4) * tw;
    }

    void main(){
      float ax = abs(vLaneX);
      float wz = vAhead + uDist;
      if(wz > ${finish}.0 || (wz>=${split}. && wz<${merge}.)) discard;
      ${drops.map(([a,b])=>`if(wz>${a}. && wz<${b}.) discard;`).join('\n')}
      float roof = ${segmentMask(roofs)};
      float alley = ${segmentMask(alleys)};
      float depth = max(0.,vAhead);
      float visibility = exp(-depth*.015);
      float pier = step(3800.,wz);
      for(int i=0;i<4;i++){
        vec3 hole=uVoids[i];
        if(abs(wz-hole.x)<hole.y && abs(vLaneX-hole.z)>.94) discard;
      }
      if(abs(wz-2766.)<29. && uDist>2658.){
        float rim=abs(wz-2766.)-26.*smoothstep(2658.,2689.,uDist);
        rim+=.28*sin(vLaneX*5.)+.12*sin(vLaneX*14.);
        if(rim<0.)discard;
        if(rim<.32){gl_FragColor=vec4(1.,.29,.04,1.);return;}
      }
      float curb = stroke(ax-4.11,1.85)*(.76 + uPulse*.17);
      curb += stroke(ax-4.36,1.)*.25;
      float dash = stroke(ax-1.3,1.55)*step(.44,fract(wz*.25));
      float guides = repeatStroke(vLaneX/1.30,.9)*.072;
      float crossbars = repeatStroke(wz/6.,1.1)*.12;
      float boards = repeatStroke(wz*1.65,1.)*.23;
      vec3 rail = mix(uNeon,vec3(1.),.32);
      vec3 lane = mix(uCyan,vec3(1.),.30);
      vec3 bar = mod(floor(wz/12.),2.) < .5 ? uCyan : uNeon;
      vec3 ink = rail*curb + lane*(dash*mix(.81,.18,pier) + guides);
      ink += mix(bar*crossbars,uGold*boards,pier);
      vec3 seams = rail*curb + lane*.29*repeatStroke(vLaneX*.43,1.) + uGold*.22*repeatStroke(wz*.29,1.);
      ink = mix(ink,seams,roof);
      float paving = repeatStroke(wz*.85,1.) + repeatStroke(vLaneX*.65+.5*mod(floor(wz*.85),2.),1.);
      ink = mix(ink,rail*curb+uGold*paving*.11,alley);
      // The beat moves the transverse lines without filling the asphalt.
      for(int i=0; i<${MAX_WAVES}; i++){
        vec3 bw = uBeatWaves[i];
        float wave = stroke(vAhead - bw.x,1.25);
        vec3 beat = (uOverdrive > .2 || bw.z > .5) ? uGold : uCyan;
        ink += beat*wave*bw.y*(.19 + .18*smoothstep(1.8,4.,ax) + .06*uOverdrive);
      }

      // ==================== ORGANIC RAINWATER PUDDLES REFLECTING STARRY SKY (ANALYTICAL fwidth AA!) ====================
      float bestEdge = 0.0;
      float inPuddle = 0.0;
      for(int i = 0; i < ${MAX_PUDDLES}; i++){
        vec4 pd = uPuddles[i]; // (px, pzAhead, rx, rz)
        if(pd.y < -15.0) continue;
        vec2 rel = vec2((vLaneX - pd.x) / pd.z, (vAhead - pd.y) / pd.w);
        float rad = length(rel);
        if(rad > 1.55) continue;
        float ang = atan(rel.y, rel.x);
        vec4 sd = uPuddleSeeds[i]; // (f1, p1, f2, p2)
        float lobe = 1.0 + sin(ang * 2.0 + sd.y) * sd.x + cos(ang * 3.0 + sd.w) * sd.z;
        float d = rad / lobe;
        float fw = max(fwidth(d) * 1.35, 0.005);
        float m = 1.-smoothstep(1.0 - fw, 1.0 + fw, d);
        float rim = stroke(d-1.,1.5);
        inPuddle = max(inPuddle, m);
        bestEdge = max(bestEdge, rim);
      }
      // Keep puddles cleanly inside the highway rails
      float railClip = 1.-smoothstep(3.84, 4.02, ax);
      inPuddle *= railClip;
      bestEdge *= railClip;

      if(inPuddle > .005){
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vec3(sin(wz*2.2 + uTime*4.8)*.015, 1.,
                                cos(vLaneX*3.1 + wz*1.6 - uTime*4.1)*.015));
        vec3 R = reflect(-V,N);
        vec2 uv = vec2(atan(R.x,-R.z)/6.283185+.5,asin(clamp(R.y,-1.,1.))/3.141592+.5);
        uv.x += sin(wz*3.6 + uTime*5.2)*.0022;
        vec3 stars = starReflect(uv,340.,.80,0.);
        stars += starReflect(uv+.37,185.,.82,0.)*1.38;
        stars += starReflect(uv+.71,92.,.84,1.)*1.85;
        float moon = exp(-vLaneX*vLaneX*.46)*(1.-smoothstep(.02,.32,R.y));
        ink += inPuddle*(stars + uGold*moon*(.15+.07*uPulse));
      }
      ink += lane*bestEdge*.72;
      for(int i=0;i<${MAX_RIPPLES};i++){
        vec4 rp = uRipples[i];
        float radius = length(vec2(vLaneX-rp.x,(vAhead-rp.y)*.72));
        float ring = rp.w*(1.18 - pow(1.-rp.z,2.));
        ink += step(.001,rp.w)*(uCyan*stroke(radius-ring,1.35)+vec3(.44)*stroke(radius-ring*.66,1.))*(1.-rp.z)*.72;
      }
      vec3 asphalt = uRoad*.88 + uSkyMid*(inPuddle*.22+uRain*.09);
      if(uRain>.01) ink += uRain*.15*repeatStroke(wz*1.4+sin(vLaneX*11.),.7)*lane;
      // Headlight pools and broken tail-light reflections on wet asphalt.
      for(int i=0;i<2;i++){
        vec3 lamp=uLights[i];
        float behind=lamp.y-vAhead;
        float lateral=abs(vLaneX-lamp.x)-.72;
        float fade=1.-smoothstep(0.,12.,behind);
        float halo=exp(-abs(lateral)*4./(1.+max(0.,behind)*.065)) * fade;
        if(behind>=0. && behind<12.) asphalt+=halo*mix(uNeon,uGold,lamp.z)*(.24+uRain*.18);
      }
      float streak = .5+.5*sin(19.*vLaneX + sin(wz*1.4)*.82);
      if(uDist>2658. && uDist<2710.){
        float glow=(1.-smoothstep(2658.,2710.,uDist))*smoothstep(9.,60.,vAhead);
        asphalt+=vec3(.83,.16,.017)*glow*(.36+streak*.5)*exp(-abs(vLaneX)*.53);
      }
      float film = .10+.09*streak+.14*uRain+.26*inPuddle;
      film *= (1.-roof*.85)*(1.-pier*.75)*(1.-smoothstep(26.,72.,depth));
      gl_FragColor = vec4(haze(asphalt + ink*visibility,depth),1.-film);
    }
  `
})
const roadMesh = new THREE.Mesh(roadGeo, roadMat)
scene.add(roadMesh)
roadMesh.frustumCulled=false
// Sample once per cross-section. Ramp heights also drive the runner, props and impacts.
const roadVertices=roadGeo.attributes.position
roadVertices.setUsage(THREE.DynamicDrawUsage)
function updateSurface() {
  uHeight.value=roofHeight(distance)
  uShift.value=8*branch*forkShape(distance)
  uCorner.value.set(...cornerAt(distance))
  uRain.value=rainAt(distance)
  const columns=roadGeo.parameters.widthSegments+1
  for(let i=0;i<roadVertices.count;i+=columns){
    const y=heightAt(distance-roadVertices.getZ(i))-uHeight.value
    for(let j=0;j<columns;j++) roadVertices.setY(i+j,y)
  }
  roadVertices.needsUpdate=true
  let light=0
  for(const o of items){
    if(o.kind!=='wall'||o.z<0||o.z>64||o.path)continue
    uLights.value[light++].set(o.l*LANE_W,o.z,o.moving?1:0)
    if(light===2)break
  }
  while(light<2)uLights.value[light++].set(0,-100,0)
  let slot=0
  for(const g of gaps){
    if(g.at<distance-26||g.at>distance+210)continue
    if(g.at===2766)continue
    const collapse = [1398, 3560, 3860].includes(g.at)
    const open = collapse ? smooth(clamp((distance + 75 - g.at) / 38)) : 1
    uVoids.value[slot++].set(g.at,open*g.width/2,g.bridge==null?50:g.bridge*LANE_W)
  }
  while(slot<uVoids.value.length)uVoids.value[slot++].set(-1,0,0)
}

// 80 Floating 3D Starlight Embers (delicate low-glare atmospheric dust)
const EMBER_COUNT = 80
const emberGeo = new THREE.OctahedronGeometry(.052, 0)
const emberMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, fog: true })
const emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT)
emberMesh.frustumCulled = false
scene.add(emberMesh)
const emberDummy = new THREE.Object3D()

// 3D Cosmic Speed Streaks + Peripheral High-Speed / Overdrive 3D Warp Tunnel (78 streaks!)
const streakCount = 78
const streakGeo = new THREE.BufferGeometry()
const streakPos = new Float32Array(streakCount * 6)
streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3))
const streakMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .52, blending: THREE.AdditiveBlending, fog: true })
const streakLines = new THREE.LineSegments(streakGeo, streakMat)
streakLines.frustumCulled = false
scene.add(streakLines)

// ==================== 6. 100% 3D HOLLOW WHITE-STROKE WIREFRAME RUNNER (ONLY WHITE LINES — GAME RULE) ====================
// Periodic Catmull-Rom spline over 8 biomechanical motion-capture keyframes
function spline(k, u) {
  const n = k.length, s = (((u % 1) + 1) % 1) * n, i = floor(s), t = s - i
  const p0 = k[(i - 1 + n) % n], p1 = k[i], p2 = k[(i + 1) % n], p3 = k[(i + 2) % n]
  const t2 = t * t, t3 = t2 * t
  return .5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}
const kFootZ = [25, 0, -29, -47, -36, -3, 35, 40]
const kFootY = [5, 4, 6, 22, 54, 48, 36, 15]
const kFootP = [.20, 0, -.44, -.85, -.68, -.12, .32, .28]
const kHandZ = [0, -12, -18, -11, 4, 23, 32, 18]
const kHandY = [-36, -37, -33, -37, -35, -22, -4, -21]
const kHandX = [1, 3, 4.5, 2, 0, -4, -7, -3]

function solveIK(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const raw = Math.hypot(dx, dy, dz) || .001
  const d = min(l1 + l2 - .4, max(abs(l1 - l2) + .4, raw))
  const ux = dx / raw, uy = dy / raw, uz = dz / raw
  const dot = bend[0] * ux + bend[1] * uy + bend[2] * uz
  let bx = bend[0] - ux * dot, by = bend[1] - uy * dot, bz = bend[2] - uz * dot
  const bl = Math.hypot(bx, by, bz) || 1
  bx /= bl; by /= bl; bz /= bl
  const along = (l1 * l1 + d * d - l2 * l2) / (2 * d)
  const out = sqrt(max(0, l1 * l1 - along * along))
  return [a[0] + ux * along + bx * out, a[1] + uy * along + by * out, a[2] + uz * along + bz * out]
}

// Strictly pure white 3D wireframe rods ONLY — no joints, no colored core, no ribbons, no rings, no aura!
const MAX_W_RODS = 380
const runnerGroup = new THREE.Group()
scene.add(runnerGroup)
const rodUnitGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false)
const rodWhiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.94, .94, .96), fog: false })
const rodWhiteMesh = new THREE.InstancedMesh(rodUnitGeo, rodWhiteMat, MAX_W_RODS)
rodWhiteMesh.frustumCulled = false
runnerGroup.add(rodWhiteMesh)
const _m4 = new THREE.Matrix4(), _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vd = new THREE.Vector3(), _vm = new THREE.Vector3(), _vs = new THREE.Vector3(), _vq = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0)

// Runner biomechanics helper returning 3D world-space core + bone edges (captured for fatal shatter!)
const S_RUN = 0.0124 // 190 biomechanical units -> ~2.36 meters tall in Three.js!
let lastRunnerEdges = []
let runnerCoreWorld = new THREE.Vector3(0, 1.45, 0)
let leftHeelWorld = new THREE.Vector3(-.2, .1, 0)
let rightHeelWorld = new THREE.Vector3(.2, .1, 0)

function buildRunner3D() {
  const t = run, u = (((t / tau) % 1) + 1) % 1
  const pace = mode === 'menu' ? .42 : clamp((speed() - 27.5) / 25)
  const jp = jump > 0 ? 1 - jump : 0
  const air = jump > 0 ? 4 * jp * (1 - jp) : 0
  const drop=dropAt(distance)
  const flight=drop?sin(Math.PI*(distance-drop[0])/(drop[1]-drop[0])):0
  const jw = max(flight, jump > 0 ? smooth(min(1, jp * 6)) * smooth(min(1, (1 - jp) * 5)) : 0)
  const sp = slide > 0 ? 1 - slide / .82 : 0
  const duck = slide > 0 ? smooth(min(1, sp / .15) * min(1, (1 - sp) / .24)) : 0
  const lDip = land > 0 ? sin(land * Math.PI) : 0
  const st = stumble * stumble
  const runW = max(0, (1 - jw) * (1 - duck))

  const bob = -cos((u - .125) * 2 * tau) * (5.8 + pace * 2.2) * runW
  const comX = cos((u - .125) * tau) * 3.4 * runW + bank * 4
  const cutDip = abs(bank) * 7.5 * (1 - jw) * (1 - duck)
  const py = (92 + bob - lDip * 14 - cutDip - st * 10) * (1 - duck) + 23 * duck + air * 142
  const pz = (-4 * lDip - st * 9) * (1 - duck) - 9 * duck

  let torsoPitch = .24 + pace * .13 + lDip * .18 - st * .38 - absorb * .07
  if (jw > .001) {
    const jPitch = jp < .22 ? lerp(.12, .36, jp / .22) : jp < .72 ? .36 : lerp(.36, .16, (jp - .72) / .28)
    torsoPitch = lerp(torsoPitch, jPitch, jw)
  }
  if (duck > .001) {
    const sPitch = sp < .76 ? -.68 : lerp(-.68, .20, (sp - .76) / .24)
    torsoPitch = lerp(torsoPitch, sPitch, duck)
  }
  const spineLen = 58 * (1 - duck * .14)
  const cy = py + cos(torsoPitch) * spineLen
  const cz = pz + sin(torsoPitch) * spineLen
  const neckPitch = torsoPitch * .35 - duck * .18
  const hy = cy + cos(neckPitch) * 27, hz = cz + sin(neckPitch) * 27

  const pTwist = sin((u - .125) * tau) * (.18 + pace * .05) * runW - stumbleDir * .18 * st
  const cTwist = -pTwist * 1.48 + stumbleDir * .46 * st + duck * slideSide * -.32
  const pRoll = cos((u - .125) * tau) * .085 * runW
  const cRoll = -pRoll * .72

  const yaw = mode === 'menu' ? 0 : bank * .34
  const roll = mode === 'menu' ? 0 : bank * .28
  const cyaw = cos(yaw), syaw = sin(yaw), croll = cos(roll), sroll = sin(roll)
  const baseX = pos * LANE_W

  // Convert runner local coords (+X right, +Y up, +Z forward) -> Three.js world (+X right, +Y up, -Z forward!)
  const toWorld = v => {
    const lx = v[0], ly = v[1] - py, lz = v[2] - pz
    const xr = lx * croll + ly * sroll, yr = -lx * sroll + ly * croll
    const x1 = xr * cyaw + lz * syaw, z1 = -xr * syaw + lz * cyaw
    return [baseX + x1 * S_RUN, (yr + py) * S_RUN, -(z1 + pz) * S_RUN]
  }
  const xform = (cx0, cy0, cz0, lx, ly, lz, pitch, yaw0, roll0 = 0) => {
    const cr = cos(roll0), sr = sin(roll0), cp0 = cos(pitch), sp0 = sin(pitch), cy0a = cos(yaw0), sy0a = sin(yaw0)
    const xr = lx * cr + ly * sr, yr = -lx * sr + ly * cr
    const y1 = yr * cp0 - lz * sp0, z1 = yr * sp0 + lz * cp0
    return [cx0 + xr * cy0a + z1 * sy0a, cy0 + y1, cz0 - xr * sy0a + z1 * cy0a]
  }

  let wRod = 0
  const capEdges = []

  const addEdge = (a, b) => {
    const wa = toWorld(a), wb = toWorld(b)
    capEdges.push({ a: wa, b: wb })
    _va.set(wa[0], wa[1], wa[2]); _vb.set(wb[0], wb[1], wb[2])
    _vd.subVectors(_vb, _va)
    const len = _vd.length()
    if (len > .004 && wRod < MAX_W_RODS) {
      _vm.addVectors(_va, _vb).multiplyScalar(.5)
      _vq.setFromUnitVectors(_up, _vd.multiplyScalar(1 / len))
      const rad = .0145
      _vs.set(rad, len + rad * .7, rad)
      _m4.compose(_vm, _vq, _vs)
      rodWhiteMesh.setMatrixAt(wRod++, _m4)
    }
  }
  const addRing = pts => { for (let i = 0; i < pts.length; i++) addEdge(pts[i], pts[(i + 1) % pts.length]) }
  const addConn = (r0, r1) => { for (let i = 0; i < r0.length; i++) addEdge(r0[i], r1[i]) }
  const addCone = (ap, r0) => { for (const p of r0) addEdge(ap, p) }
  const addPrism = (a, b, r0, r1, sides = 4, spin = Math.PI / 4) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1
    const tx = dx / len, ty = dy / len, tz = dz / len
    const ref = abs(tz) < .85 ? [0, 0, 1] : [1, 0, 0]
    let ux = ty * ref[2] - tz * ref[1], uy = tz * ref[0] - tx * ref[2], uz = tx * ref[1] - ty * ref[0]
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux
    const ring0 = [], ring1 = []
    for (let i = 0; i < sides; i++) {
      const ang = spin + i * tau / sides, ca = cos(ang), sa = sin(ang)
      ring0.push([a[0] + (ux * ca + vx * sa) * r0, a[1] + (uy * ca + vy * sa) * r0, a[2] + (uz * ca + vz * sa) * r0])
      ring1.push([b[0] + (ux * ca + vx * sa) * r1, b[1] + (uy * ca + vy * sa) * r1, b[2] + (uz * ca + vz * sa) * r1])
    }
    addRing(ring0); addRing(ring1); addConn(ring0, ring1)
  }

  // 1. Articulated hollow 6-sided ribcage & mid-waist (invisible core anchor only — zero colored core!)
  const chestRing = [], waistRing = []
  const hex = [[1, 0], [.5, .88], [-.5, .88], [-1, 0], [-.5, -.88], [.5, -.88]]
  const wy = lerp(py, cy, .24), wz = lerp(pz, cz, .24)
  for (const [hx, hz0] of hex) {
    chestRing.push(xform(comX, cy, cz, hx * 20.5, 2, hz0 * 12, torsoPitch, cTwist, cRoll))
    waistRing.push(xform(comX, wy, wz, hx * 11.5, 0, hz0 * 8, torsoPitch * .45, lerp(pTwist, cTwist, .35), pRoll * .5))
  }
  addRing(chestRing); addRing(waistRing); addConn(chestRing, waistRing)
  const neckBase = xform(comX, cy, cz, 0, 8, 1, torsoPitch, cTwist, cRoll)
  addEdge(chestRing[0], neckBase); addEdge(chestRing[3], neckBase); addEdge(chestRing[1], chestRing[4])

  const cw = toWorld([comX, (py + cy) * .5 + 6, (pz + cz) * .5 + 2])
  runnerCoreWorld.set(cw[0], cw[1], cw[2])

  // 2. Hollow pelvis wedge
  const pelvPitch = torsoPitch * .25 - duck * .55
  const pelvRing = [[-12.5, 0], [0, 8.5], [12.5, 0], [0, -8.5]].map(([px, pz0]) => xform(comX, py - 3, pz, px, 0, pz0, pelvPitch, pTwist, pRoll))
  const pelvBot = xform(comX, py - 14, pz, 0, 0, 0, pelvPitch, pTwist, pRoll)
  addRing(pelvRing); addCone(pelvBot, pelvRing)
  addEdge(waistRing[0], pelvRing[2]); addEdge(waistRing[3], pelvRing[0])

  // 3. Neck & stabilized sculpted 3D faceted head (strictly pure white strokes)
  const headPitch = .06 * (1 - duck) + duck * .28 - st * .28 + lDip * .1
  const headYaw = cTwist * .18 + bank * .14 - stumbleDir * .26 * st
  const headRoll = -bank * .16
  const headBase = xform(comX, hy, hz, 0, -12, -1, headPitch, headYaw, headRoll)
  addPrism(neckBase, headBase, 5.2, 4.4, 4, 0)
  const hCrown = xform(comX, hy, hz, 0, 15, -1, headPitch, headYaw, headRoll)
  const hChin = xform(comX, hy, hz, 0, -13, 2, headPitch, headYaw, headRoll)
  const hBrow = [], hJaw = []
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI / 4 + i * Math.PI / 2, ca = cos(ang), sa = sin(ang)
    hBrow.push(xform(comX, hy, hz, ca * 12, 5, sa * 13, headPitch, headYaw, headRoll))
    hJaw.push(xform(comX, hy, hz, ca * 9, -5, sa * 10, headPitch, headYaw, headRoll))
  }
  addCone(hCrown, hBrow); addRing(hBrow); addConn(hBrow, hJaw); addRing(hJaw); addCone(hChin, hJaw)

  // 4. Biomechanical 3D legs (2-bone IK + articulated pure white wireframe shoes)
  const groundOff = air * 142, strideZ = 1 + pace * .10, strideY = 1 + pace * .12
  for (const d of [-1, 1]) {
    const hip = xform(comX, py - 4, pz, 10.5 * d, 0, 0, pelvPitch, pTwist, pRoll)
    const lu = d > 0 ? u : (u + .5) % 1
    let fx = comX + 10.5 * d + bank * 5.5 * (d * bank > 0 ? 1.3 : .5)
    let fy = spline(kFootY, lu) * strideY + groundOff
    let fz = spline(kFootZ, lu) * strideZ
    let fp = spline(kFootP, lu)
    if (lDip > .001 && jw < .2) { fy = lerp(fy, 4, lDip * .45); fx += d * 3 * lDip }
    if (jw > .001) {
      const lead = d === jumpSide
      let jx = comX + 11 * d, jy, jz, jfp
      if (jp < .24) {
        const k = smooth(jp / .24)
        jy = (lead ? lerp(24, 48, k) : lerp(6, 24, k)) + groundOff
        jz = lead ? lerp(18, 36, k) : lerp(-32, -26, k); jfp = lead ? .30 : -.72
      } else if (jp < .72) {
        const k = (jp - .24) / .48
        jy = (lead ? 46 - k * 4 : 30 + sin(k * Math.PI) * 14) + groundOff
        jz = lead ? 38 - k * 4 : -26 + k * 6; jfp = lead ? .32 : -.65
      } else {
        const k = smooth((jp - .72) / .28)
        jy = (lead ? lerp(42, 10, k) : lerp(30, 14, k)) + groundOff
        jz = lead ? lerp(34, 18, k) : lerp(-20, -8, k); jfp = lerp(lead ? .30 : -.50, .22, k)
      }
      fx = lerp(fx, jx, jw); fy = lerp(fy, jy, jw); fz = lerp(fz, jz, jw); fp = lerp(fp, jfp, jw)
    }
    if (duck > .001) {
      const lead = d === slideSide, vib = sin(anim * 42) * 1.1
      fx = lerp(fx, comX + (lead ? 8.5 * d : 19 * d), duck)
      fy = lerp(fy, lead ? 6 + vib : 10, duck)
      fz = lerp(fz, lead ? 57 : -4, duck)
      fp = lerp(fp, lead ? .34 : -.35, duck)
    }
    const ankle = [fx, max(3.5, fy), fz]
    const kneePole = duck > .1 && d !== slideSide ? [d * .78, .36, .52] : [d * .08 - pTwist * .4, duck * .28, 1]
    const knee = solveIK(hip, ankle, 46, 45, kneePole)
    addPrism(hip, knee, 9.0, 5.8, 4)
    addPrism(knee, ankle, 5.6, 3.5, 4)
    const fYaw = pTwist * .45 + (duck > .1 && d !== slideSide ? d * .45 : 0)
    const shoePt = (lx, ly, lz) => xform(ankle[0], ankle[1], ankle[2], lx, ly, lz, -fp, fYaw, 0)
    const clampG = v => [v[0], max(2, v[1]), v[2]]
    const heel = clampG(shoePt(0, -4.5, -7)), toe = clampG(shoePt(0, -4, 22))
    const fL = clampG(shoePt(-5, -4.5, 5)), fR = clampG(shoePt(5, -4.5, 5)), fTop = clampG(shoePt(0, 4, 5))
    addEdge(heel, fL); addEdge(heel, fR); addEdge(fL, toe); addEdge(fR, toe)
    addEdge(fL, fR); addEdge(fTop, heel); addEdge(fTop, toe); addEdge(fTop, fL); addEdge(fTop, fR)
    const hw = toWorld(heel)
    if (d < 0) leftHeelWorld.set(hw[0], hw[1], hw[2])
    else rightHeelWorld.set(hw[0], hw[1], hw[2])
  }

  // 5. Biomechanical 3D arms ("cheek-to-hip" drive + 2-bone IK + pyramid hands, pure white strokes)
  for (const d of [-1, 1]) {
    const au = d > 0 ? (u + .5) % 1 : u
    const hzRel = spline(kHandZ, au) * (1 + pace * .10), hyRel = spline(kHandY, au), hxRel = spline(kHandX, au)
    const shPro = hzRel * .09 * runW, shElev = max(0, hzRel) * .06 * runW
    const sh = xform(comX, cy, cz, 20.5 * d, -3 + shElev, shPro, torsoPitch, cTwist, cRoll)
    let wx = sh[0] + (2 + hxRel) * d + st * 15 * d + lDip * 6 * d
    let wy = sh[1] + hyRel + st * 12, wz = sh[2] + hzRel
    if (jw > .001) {
      const opp = d !== jumpSide
      wx = lerp(wx, sh[0] + (opp ? 4 : 11) * d, jw)
      wy = lerp(wy, sh[1] + (opp ? lerp(8, -4, jp) : lerp(-14, -4, jp)), jw)
      wz = lerp(wz, sh[2] + (opp ? lerp(30, 16, jp) : lerp(-24, 8, jp)), jw)
    }
    if (duck > .001) {
      const lead = d === slideSide
      wx = lerp(wx, comX + (lead ? 21 * d : 30 * d), duck)
      wy = lerp(wy, lead ? cy - 4 : max(10, py - 6), duck)
      wz = lerp(wz, lead ? cz + 16 : cz - 22, duck)
    }
    const wrist = [wx, wy, wz]
    const elbow = solveIK(sh, wrist, 30, 29, [d * (.22 + st * .4), -.42, -1])
    addPrism(sh, elbow, 6.2, 4.4, 4)
    addPrism(elbow, wrist, 4.3, 2.8, 4)
    const hdx = wrist[0] - elbow[0], hdy = wrist[1] - elbow[1], hdz = wrist[2] - elbow[2], hl = Math.hypot(hdx, hdy, hdz) || 1
    addPrism(wrist, [wrist[0] + hdx / hl * 12, wrist[1] + hdy / hl * 12, wrist[2] + hdz / hl * 12], 2.9, .4, 3)
  }

  lastRunnerEdges = capEdges
  rodWhiteMesh.count = wRod; rodWhiteMesh.instanceMatrix.needsUpdate = true

  // GAME RULE: Runner is strictly crisp pure white lines and nothing else (only subtle opacity blink during grace)
  rodWhiteMat.color.setRGB(1, 1, 1)
  const blink = grace > 0 && floor(grace * 12) % 2 === 1
  rodWhiteMat.transparent = blink; rodWhiteMat.opacity = blink ? .38 : 1

  runnerGroup.visible = mode !== 'over'
}

// ==================== 7. WIREFRAME GLASS CRYSTALS & STREET OBSTACLES ====================
// The glass has no fill. Both the front and rear edges remain visible through it.
const crystalGeo = new THREE.OctahedronGeometry(.59, 0)
crystalGeo.scale(.86, 1.24, .86)
const crystalEdgesGeo = new THREE.EdgesGeometry(crystalGeo)
const orbGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(.155, 0))
const tetherGeo = new THREE.CylinderGeometry(.014, .014, 2.2, 5)
const causticGeo = new THREE.TorusGeometry(.41, .014, 4, 16)
causticGeo.rotateX(-Math.PI / 2)

crystalEdgesGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(crystalEdgesGeo.attributes.position.count * 3), 3))
const crystalEdgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.25,1.25,1.25), vertexColors: true, fog: true })
const orbCoreMat = new THREE.LineBasicMaterial({ fog: true })
const gemGlass = new THREE.ShaderMaterial({
  uniforms: { uGold, uCyan, uNeon },
  transparent:true, depthWrite:false, side:THREE.DoubleSide,
  vertexShader:`
    varying vec3 p;
    void main(){
      vec4 eye = modelViewMatrix*vec4(position,1.);
      p=eye.xyz;
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader:`
    uniform vec3 uGold,uCyan,uNeon;
    varying vec3 p;
    void main(){
      vec3 n=normalize(cross(dFdx(p),dFdy(p)));
      float edge=1.-abs(dot(n,normalize(p)));
      float facet=pow(max(0.,dot(n,normalize(vec3(-.6,.64,.58)))),8.);
      vec3 tint=mix(uNeon,uCyan,smoothstep(-.45,.6,n.y));
      gl_FragColor=vec4(mix(tint,uGold,facet),.095+.3*edge+.3*facet);
    }`
})
const guideMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .42, depthWrite: false })

function makeCrystalMesh(air) {
  const root = new THREE.Group()
  const prism = new THREE.Group()
  prism.position.y = air ? 2.65 : 1.32
  const edges = new THREE.LineSegments(crystalEdgesGeo, crystalEdgeMat)
  const orb = new THREE.LineSegments(orbGeo, orbCoreMat)
  prism.add(new THREE.Mesh(crystalGeo,gemGlass),orb, edges)
  const caustic = new THREE.Mesh(causticGeo, guideMat)
  caustic.position.y = .03
  root.add(caustic, prism)
  if (air) {
    const tether = new THREE.Mesh(tetherGeo, guideMat)
    tether.position.y = 1.15
    root.add(tether)
  }
  root.userData = { prism, orb }
  scene.add(root)
  return root
}

const obstacles = new Map()
function makeObstacleMesh(model) {
  if (!obstacles.has(model)) obstacles.set(model, ['target','door'].includes(model) ? hazardGeometry(model) : obstacleGeometry(model))
  const mesh = new THREE.Mesh(obstacles.get(model), city.obstacleMaterial)
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

// ==================== 8. 100% 3D SHATTER, ORB SUCTION, DEBRIS & WIREFRAME BREAKDOWN FX ====================
// Keep shards and sparks hollow, like the objects they came from.
const shardEdgesGeo = new THREE.BufferGeometry()
shardEdgesGeo.setAttribute('position', new THREE.Float32BufferAttribute([
  0, .42, 0,  .32, -.28, .04,  -.30, -.24, -.04
], 3))
const sparkGeo = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0,-.09,0), new THREE.Vector3(.06,.08,0), new THREE.Vector3(-.06,.08,0)
])
const ringOctGeo = new THREE.RingGeometry(.978, 1.0, 8)
const ringCirGeo = new THREE.RingGeometry(.98, 1.0, 32)
const wireRodGeo = new THREE.CylinderGeometry(.020, .020, 1, 5)

function spawn3DShard(x, y, z, vx, vy, vz, sc, isSpark, color, life) {
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .78, depthWrite: false, fog: false })
  const mesh = new THREE.LineLoop(isSpark ? sparkGeo : shardEdgesGeo, mat)
  mesh.scale.setScalar(sc)
  mesh.position.set(x, y, z)
  scene.add(mesh)
  shards3D.push({
    mesh, isSpark, vx, vy, vz, g: isSpark ? 14 : 20,
    rx: (rand(++fxSeq * 7) - .5) * 14, ry: (rand(fxSeq * 11) - .5) * 16, rz: (rand(fxSeq * 13) - .5) * 14,
    life, maxLife: life
  })
}

function spawn3DRing(x, y, z, kind, color, maxScale, dur, follow = false) {
  const geo = kind === 'shatter' ? ringOctGeo : ringCirGeo
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .52, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  if (kind === 'near') mesh.rotation.z = .55
  else if (kind === 'land') mesh.rotation.x = -Math.PI / 2
  scene.add(mesh)
  rings3D.push({ mesh, mat, kind, maxScale, t: 0, dur, follow })
}

function shatter3D(o, gain, combo) {
  fxSeq++
  const gx = o.l * LANE_W, gy = o.air ? 2.65 : 1.32, gz = 0
  shake = min(.20, max(shake, .12))
  spawn3DRing(gx, gy, gz, 'shatter', 0xffffff, 1.15, .19)
  spawn3DRing(gx, gy, gz, 'absorb', palCol.neon, .85, .17)
  // 14 real 3D tumbling triangular glass shards!
  for (let i = 0; i < 14; i++) {
    const s = fxSeq * 31 + i * 13, a = (i / 14) * tau + (rand(s) - .5) * .45
    const spd = 3.6 + rand(s + 1) * 6.5
    const color = i % 3 === 0 ? palCol.neon : palCol.cyan
    spawn3DShard(gx, gy, gz, cos(a) * spd, sin(a) * spd + 3.4, (rand(s + 2) - .3) * 6, .21 + rand(s + 3) * .36, false, color, .22 + rand(s + 4) * .12)
  }
  for (let i = 0; i < 10; i++) {
    const s = fxSeq * 53 + i * 17, a = rand(s) * tau, spd = 5 + rand(s + 1) * 8
    spawn3DShard(gx, gy, gz, cos(a) * spd, sin(a) * spd + 2.4, (rand(s + 2) - .3) * 7, .7 + rand(s + 3) * .8, true, i % 2 ? 0xffffff : palCol.gold, .28 + rand(s + 4) * .22)
  }
  // Released 3D core orb ("bolinha") curving into the hollow 3D wireframe chest with a 3D ribbon tail!
  const orbGrp = new THREE.LineSegments(orbGeo,orbCoreMat)
  orbGrp.position.set(gx, gy, gz)
  scene.add(orbGrp)
  const tailGeo = new THREE.BufferGeometry()
  tailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3))
  tailGeo.setDrawRange(0, 0)
  const tailLine = new THREE.Line(tailGeo, new THREE.LineBasicMaterial({ color: palCol.gold, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, fog: false }))
  tailLine.frustumCulled = false
  scene.add(tailLine)

  const side = combo % 2 ? 1 : -1
  orbs3D.push({
    mesh: orbGrp, tail: tailLine, pts: [[gx, gy, gz]],
    sx: gx, sy: gy, sz: gz,
    cx: gx + side * (1.2 + rand(fxSeq * 7) * 1.0), cy: gy + 1.3 + rand(fxSeq * 7 + 1) * .9, cz: gz + .9,
    t: 0, dur: .27, gain, combo
  })
  sfxShatter(combo)
}

function crash3D(o, fatal) {
  fxSeq++
  const gx = (o.spansRoad ? pos : o.l) * LANE_W, gy = o.kind === 'wall' ? 1.4 : o.kind === 'slide' ? 2.2 : .65, gz = 0
  hitstop = fatal ? .085 : .055
  shake = fatal ? .46 : .35
  hitTilt = stumbleDir * (fatal ? .062 : .045)
  flash = fatal ? .42 : .26
  vignette = 1; drag = fatal ? 1 : .85

  spawn3DRing(gx, gy, gz, 'shatter', palCol.neon, fatal ? 4.4 : 3.2, fatal ? .48 : .34)
  spawn3DRing(gx, gy, gz, 'absorb', 0xffffff, fatal ? 2.8 : 2.1, .28)

  // Scatter a handful of wireframe fragments.
  const nDeb = fatal ? 18 : 13
  for (let i = 0; i < nDeb; i++) {
    const s = fxSeq * 41 + i * 19, a = (i / nDeb) * tau + (rand(s) - .5) * .5
    const spd = 4.2 + rand(s + 1) * (fatal ? 11 : 8.5)
    const g = new THREE.LineSegments(boxEdgesGeo, new THREE.LineBasicMaterial({ color: i % 2 ? palCol.neon : 0xffffff, transparent: true, fog: false }))
    g.scale.set(.32 + rand(s + 2) * .62, .18 + rand(s + 3) * .42, .16 + rand(s + 4) * .28)
    g.position.set(gx + (rand(s + 5) - .5) * 1.6, gy + (rand(s + 6) - .5) * 1.1, gz)
    scene.add(g)
    debris3D.push({
      mesh: g,
      vx: cos(a) * spd + stumbleDir * 2.2, vy: sin(a) * spd + 4.8, vz: 2 + rand(s + 7) * 9, gAcc: 22,
      rx: (rand(s + 8) - .5) * 14, ry: (rand(s + 9) - .5) * 14, rz: (rand(s + 10) - .5) * 14,
      life: (fatal ? 1.1 : .68) + rand(s + 11) * .35, maxLife: (fatal ? 1.1 : .68) + rand(s + 11) * .35
    })
  }

  // 2. Shear real 3D wireframe rods off the runner's live 3D skeleton (or shatter ENTIRE skeleton on Hit #3!)
  const count = fatal ? lastRunnerEdges.length : min(18, lastRunnerEdges.length)
  for (let i = 0; i < count; i++) {
    const edge = fatal ? lastRunnerEdges[i] : lastRunnerEdges[floor((i / max(1, count)) * lastRunnerEdges.length)]
    const a = new THREE.Vector3(...edge.a), b = new THREE.Vector3(...edge.b)
    const diff = b.clone().sub(a), len = diff.length()
    if (len < .03) continue
    const midP = a.clone().add(b).multiplyScalar(.5)
    const s = fxSeq * 73 + i * 13
    const outDir = midP.clone().sub(runnerCoreWorld)
    if (outDir.lengthSq() < .001) outDir.set(rand(s) - .5, .5, .5)
    outDir.normalize()
    const spd = (fatal ? 3.2 : 5.0) + rand(s + 1) * (fatal ? 8.8 : 7.5)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, fog: false })
    const rod = new THREE.Mesh(wireRodGeo, mat)
    rod.scale.set(1, len, 1)
    rod.position.copy(midP)
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize())
    scene.add(rod)
    const life = (fatal ? 1.25 : .48) + rand(s + 2) * .45
    wires3D.push({
      mesh: rod, mat,
      vx: outDir.x * spd + (rand(s + 3) - .5) * 3.5 + stumbleDir * 1.4,
      vy: outDir.y * spd + 3.6 + rand(s + 4) * 3,
      vz: outDir.z * spd + 1.5 + rand(s + 5) * 5,
      gAcc: fatal ? 14 : 18,
      rx: (rand(s + 6) - .5) * 14, ry: (rand(s + 7) - .5) * 14, rz: (rand(s + 8) - .5) * 14,
      life, maxLife: life
    })
  }

  for (let i = 0; i < (fatal ? 22 : 12); i++) {
    const s = fxSeq * 89 + i * 11, a = rand(s) * tau, spd = 5 + rand(s + 1) * 10
    spawn3DShard(gx, gy, gz, cos(a) * spd, sin(a) * spd + 3.5, 1 + rand(s + 2) * 8, .9 + rand(s + 3) * .9, true, i % 2 ? palCol.neon : 0xffffff, .38 + rand(s + 4) * .25)
  }

  sfxCrash(fatal)
}

// ==================== PUDDLE LAYOUT (SHARED BETWEEN GLSL SHADER & 3D PHYSICS!) ====================
function puddleAt(id) {
  if (id < 0 || dropAt(id*16) || id * 16 > 3792 || gaps.some(g=>abs(g.at-id*16)<g.width/2+10) || id % 4 === 2) return null
  const rx = id === 0 ? 1.65 : 1.25 + rand(id * 19 + 3) * .92
  const rz = id === 0 ? 3.8 : 3.0 + rand(id * 19 + 4) * 2.4
  const maxX = max(.2, 3.85 - rx)
  const px = id === 0 ? -1.45 : (rand(id * 19 + 1) * 2 - 1) * maxX
  const pz = id * 16 + (id === 0 ? 3.4 : (rand(id * 19 + 2) - .5) * 5.5) - distance
  const f1 = .16 + rand(id * 31) * .13, p1 = rand(id * 31 + 1) * tau
  const f2 = .10 + rand(id * 31 + 2) * .10, p2 = rand(id * 31 + 3) * tau
  return { id, px, pz, rx, rz, f1, p1, f2, p2 }
}
function isOverPuddle(lanePos, zAhead) {
  const baseId = floor((distance + zAhead) / 16), wx = lanePos * LANE_W
  for (let k = -1; k <= 1; k++) {
    const pd = puddleAt(baseId + k)
    if (pd && abs(pd.pz - zAhead) < pd.rz * .88 && abs(wx - pd.px) < pd.rx * .94) return true
  }
  return false
}
function syncPuddleUniforms() {
  const baseId = floor(distance / 16)
  let slot = 0
  for (let k = -1; k <= 8 && slot < MAX_PUDDLES; k++) {
    const pd = puddleAt(baseId + k)
    if (!pd || pd.pz < -9 || pd.pz > 130) continue
    uPuddles.value[slot].set(pd.px, pd.pz, pd.rx, pd.rz)
    uPuddleSeeds.value[slot].set(pd.f1, pd.p1, pd.f2, pd.p2)
    slot++
  }
  for (; slot < MAX_PUDDLES; slot++) uPuddles.value[slot].set(0, -999, 1, 1)

  for (let i = 0; i < MAX_RIPPLES; i++) {
    const rp = ripples[i]
    if (rp) uRipples.value[i].set(rp.x, rp.z, rp.t, rp.maxR)
    else uRipples.value[i].set(0, -999, 1, 0)
  }
}

// ==================== TRACK GENERATOR & GAMEPLAY ACTIONS ====================
function loadCourse() {
  while (nextItem < route.length && route[nextItem].at <= distance + 160) {
    const entry = route[nextItem++]
    const { lane: l, kind, model, air, at } = entry
    const mesh = model ? makeObstacleMesh(model) : kind==='gem' ? makeCrystalMesh(air) : new THREE.Group()
    // Traffic travels towards its encounter point instead of waiting there.
    const relativeSpeed=entry.moving ? 1.32 : 1
    if(entry.moving) mesh.rotation.y=Math.PI
    items.push({ ...entry, l, relativeSpeed, z: (at-distance)*relativeSpeed, mesh, spin: at*.09 + l*.7 })
  }
}

function triggerAct() {
  horizonWave = 1
  sfxChapter()
}

function awardNearMiss() {
  if (nearCd > 0) return
  nearCd = .36; nearMisses++; points += 50; fxSeq++
  sfxNearMiss()
}

function doJump() {
  jump = 1; slide = 0; land = 0; jumpBuf = 0; fastFall = false
  const u0 = (((run / tau) % 1) + 1) % 1
  jumpSide = u0 > .5 ? 1 : -1
  sfxJump()
}

// Particle materials and orb trails are allocated per hit. Their source meshes
// and the obstacle library are shared between runs.
function releaseEffect(fx) {
  scene.remove(fx.mesh)
  if (fx.tail) {
    scene.remove(fx.tail)
    fx.tail.material.dispose()
    fx.tail.geometry.dispose()
  } else {
    fx.mesh.traverse(node => node.material?.dispose())
  }
}

function clearDynamic3D() {
  for (const o of items) scene.remove(o.mesh)
  for (const effects of [shards3D, debris3D, wires3D, orbs3D, rings3D]) effects.forEach(releaseEffect)
  items = []; shards3D = []; debris3D = []; wires3D = []; orbs3D = []; rings3D = []; ripples = []
}

// Lay out the stops at their actual distances along the route.
const routeStops = [...districts.map(district => district.start), finish].map(metres => {
  const stop = document.createElement('i')
  stop.style.left = (100 * metres / finish) + '%'
  $('course').insertBefore(stop, $('marker'))
  return { metres, stop }
})
$('course').setAttribute('aria-valuemax', finish)
const lengthKm = (finish / 1000).toLocaleString('pt-BR') + ' km'
$('route-length').textContent = lengthKm

function syncUIState() {
  const menu = mode === 'menu', playing = mode === 'play'
  const paused = mode === 'pause', won = mode === 'finish'
  $('overlay').hidden = $('top-right').hidden = playing
  if (playing) return

  $('overlay').classList.toggle('dim', !menu)
  $('menu-head').hidden = $('controls-hint').hidden = !menu
  $('state-panel').hidden = menu
  $('go-label').textContent = menu ? (selected?'Treinar':'Correr') : paused ? 'Continuar' : 'De novo'
  $('options').hidden = menu
  $('practice').hidden = mode!=='over' || distance<starts[1][0]
  $('advice').hidden = mode!=='over' || !lastHit
  $('advice').textContent = advice[lastHit] || ''
  if (menu) {
    $('route-label').textContent = starts[selected][1]
    $('route-length').textContent = selected ? (finish-starts[selected][0]).toLocaleString('pt-BR')+' m' : lengthKm
    $('route-mode').textContent = selected ? 'Treino  /  '+String(selected).padStart(2,'0')+' de '+(starts.length-1) : best?'Recorde  '+best.toLocaleString('pt-BR')+' pts':'Corrida completa'
    return
  }

  const remaining = Math.ceil(finish - distance)
  $('state-title').textContent = paused ? 'Pausa' : won ? 'Chegada!' : 'Fim de jogo'
  $('district').textContent = branch ? (branch<0?'Viaduto da Serra':'Estrada Baixa') : districtAt(distance).name
  $('remaining').textContent = won ? (origin?'Treino concluído':lengthKm) : remaining.toLocaleString('pt-BR') + ' m até o farol'
  $('course').style.setProperty('--position', 100 * distance / finish + '%')
  $('course').setAttribute('aria-valuenow', floor(distance))
  for (const { metres, stop } of routeStops) stop.classList.toggle('passed', distance >= metres)

  $('state-pts').textContent = score().toLocaleString('pt-BR')
  $('state-best').textContent = 'Recorde ' + best.toLocaleString('pt-BR')
  if (origin) $('state-best').textContent='Treino · '+starts[selected][1]
  $('state-best').hidden = !origin && (!best || (!paused && isNewBest))
  $('new-best').hidden = paused || !isNewBest
  $('rank-badge').hidden = paused || !!origin
  $('stats-strip').hidden = paused
  $('hud-left').hidden = !paused
  if (paused) {
    const lives = $('lives-bar')
    lives.setAttribute('aria-label', (3 - hits) + ' de 3 vidas')
    for (let i = 0; i < lives.children.length; i++) lives.children[i].classList.toggle('lost', i >= 3 - hits)
    return
  }

  const rkVal = score() + gems * 40 + maxChain * 35 + nearMisses * 90
  const rank = rkVal >= 6500 ? 'S+' : rkVal >= 4000 ? 'S' : rkVal >= 2200 ? 'A' : rkVal >= 1000 ? 'B' : 'C'
  $('rank-val').textContent = rank
  const travelled = distance-origin
  $('st-dist').textContent = travelled >= 1000 ? (travelled / 1000).toFixed(2).replace('.', ',') + ' km' : floor(travelled) + ' m'
  $('st-gems').textContent = String(gems)
  $('st-chain').textContent = String(maxChain)
  $('st-near').textContent = String(nearMisses)
}

let lastPaletteTime = 0
function syncPalette(dt = 0) {
  const tgt = acts[phase], rate = dt > 0 ? 1-Math.exp(-dt*1.9) : 1
  for (const k of palKeys) {
    const cur = pal[k], dst = tgt[k]
    for (let i = 0; i < 3; i++) cur[i] += (dst[i] - cur[i]) * rate
    palCol[k].setRGB(cur[0] / 255, cur[1] / 255, cur[2] / 255)
  }
  scene.background.copy(palCol.skyTop)
  scene.fog.color.copy(palCol.fog)
  constLineMat.color.copy(palCol.gold)
  constStarMat.color.copy(palCol.gold).multiplyScalar(1.05)
  outerRingMat.color.copy(palCol.gold)
  orbitRingMat.color.copy(palCol.cyan)
  pipMat.color.copy(palCol.cyan)
  moonRayMat.color.copy(palCol.gold)
  birdEdgeMat.color.copy(palCol.gold)
  waveMat.color.copy(palCol.neon)
  orbCoreMat.color.copy(palCol.gold).multiplyScalar(1.25)
  guideMat.color.copy(palCol.cyan)
  const colors = crystalEdgesGeo.attributes.color
  for (let i = 0; i < colors.count; i++) {
    const y = crystalEdgesGeo.attributes.position.getY(i)
    const color = y > 0 ? palCol.cyan : y < 0 ? palCol.neon : palCol.gold
    colors.setXYZ(i,color.r,color.g,color.b)
  }
  colors.needsUpdate = true
  const rootS = document.documentElement.style
  rootS.setProperty('--neon', rgbCSS(pal.neon))
  rootS.setProperty('--cyan', rgbCSS(pal.cyan))
  rootS.setProperty('--gold', rgbCSS(pal.gold))
}
syncPalette(0)

function change(m) {
  touch=null
  mode = m
  if (m === 'play') startMusic()
  else {
    stopMusic()
    airMix?.(false,0,0,false)
  }
  if (m === 'over' || m === 'finish') {
    const sc = score()
    isNewBest = !origin && sc > best && sc > 0
    if (isNewBest) {
      best=sc
      try { localStorage.pulsoRecord = best } catch {}
    }
    runnerGroup.visible = m === 'finish'
  } else {
    runnerGroup.visible = true
  }
  syncUIState()
}

function prepareRun() {
  clearDynamic3D()
  time = distance = run = lane = pos = jump = slide = hits = chain = gems = points = grace = flash = phase = prevPhase = nextItem = 0
  shake = absorb = fxSeq = hitstop = hitTilt = drag = vignette = overTime = splashCd = 0
  bank = land = stumble = jumpBuf = overdrive = portalPulse = lastPortal = camRoll = horizonWave = nearCd = nearMisses = maxChain = 0
  hbCd = slowmo = camYOff = lookYOff = 0
  lastCutTime = -9; fastFall = isNewBest = false; stumbleDir = jumpSide = slideSide = 1
  shake = cameraLane = branch = falling = 0
  lastHit=''
  origin=distance=starts[selected][0]
  time=paceAt(origin)
  phase=prevPhase=districtAt(distance).phase
  nextItem=route.findIndex(item=>item.at>=origin)
  lastPortal=districts.filter(d=>d.start+10<=origin).length
  camBlend=0
  musicOffset=0
  syncPalette(0)
}

function selectRoute(index) {
  selected=(index+starts.length)%starts.length
  prepareRun()
  change('menu')
  canvas.focus()
}
$('prev-route').onclick=()=>selectRoute(selected-1)
$('next-route').onclick=()=>selectRoute(selected+1)
$('back-menu').onclick=()=>selectRoute(selected)
$('practice').onclick=()=>{
  selected=starts.findLastIndex(([at])=>at<=distance)
  go()
}

function go() {
  if (mode === 'play') return
  ensureAudio()
  const fresh = mode !== 'pause'
  if (fresh) {
    prepareRun()
    camBlend=selected ? .78 : 0
    loadCourse()
  }
  change('play'); canvas.focus()
  if (fresh) triggerAct()
}

// ==================== STEP & 3D FX SIMULATION ====================
function stepFx3D(dt) {
  shake = max(0, shake - dt)
  absorb = max(0, absorb - dt * 3.5)
  hitTilt *= max(0, 1 - dt * 11)
  if (mode !== 'play') camRoll *= max(0, 1 - dt * 6)
  vignette = max(0, vignette - dt * 2.1)
  drag = max(0, drag - dt * 2.0)

  for (let i = shards3D.length - 1; i >= 0; i--) {
    const s = shards3D[i]
    s.life -= dt
    if (s.life <= 0) { releaseEffect(s); shards3D.splice(i, 1); continue }
    s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt
    s.vy -= s.g * dt
    s.mesh.rotation.x += s.rx * dt; s.mesh.rotation.y += s.ry * dt; s.mesh.rotation.z += s.rz * dt
    const a = clamp(s.life / s.maxLife)
    s.mesh.material.opacity = a
  }
  for (let i = debris3D.length - 1; i >= 0; i--) {
    const d = debris3D[i]
    d.life -= dt
    if (d.life <= 0) { releaseEffect(d); debris3D.splice(i, 1); continue }
    d.mesh.position.x += d.vx * dt; d.mesh.position.y += d.vy * dt; d.mesh.position.z += d.vz * dt
    d.vy -= d.gAcc * dt
    d.mesh.rotation.x += d.rx * dt; d.mesh.rotation.y += d.ry * dt; d.mesh.rotation.z += d.rz * dt
    const a = clamp(d.life / d.maxLife)
    d.mesh.material.opacity = a
  }
  for (let i = wires3D.length - 1; i >= 0; i--) {
    const w0 = wires3D[i]
    w0.life -= dt
    if (w0.life <= 0) { releaseEffect(w0); wires3D.splice(i, 1); continue }
    w0.mesh.position.x += w0.vx * dt; w0.mesh.position.y += w0.vy * dt; w0.mesh.position.z += w0.vz * dt
    w0.vy -= w0.gAcc * dt
    w0.mesh.rotation.x += w0.rx * dt; w0.mesh.rotation.y += w0.ry * dt; w0.mesh.rotation.z += w0.rz * dt
    w0.mat.opacity = clamp(w0.life / w0.maxLife)
  }
  for (let i = rings3D.length - 1; i >= 0; i--) {
    const r = rings3D[i]
    r.t += dt / r.dur
    if (r.t >= 1) { releaseEffect(r); rings3D.splice(i, 1); continue }
    if (r.follow) r.mesh.position.copy(runnerCoreWorld)
    const ease = 1 - (1 - r.t) ** 3
    r.mesh.scale.setScalar(.22 + ease * r.maxScale)
    if (r.kind === 'shatter') r.mesh.rotation.z += dt * 2.5
    r.mat.opacity = (1 - r.t) * .48
  }
  for (let i = orbs3D.length - 1; i >= 0; i--) {
    const o = orbs3D[i]
    o.t = min(1, o.t + dt / o.dur)
    const e = o.t < .22 ? o.t * .92 : .2024 + .7976 * ((o.t - .22) / .78) ** 2.15
    const inv = 1 - e
    const ox = inv * inv * o.sx + 2 * inv * e * o.cx + e * e * runnerCoreWorld.x
    const oy = inv * inv * o.sy + 2 * inv * e * o.cy + e * e * runnerCoreWorld.y
    const oz = inv * inv * o.sz + 2 * inv * e * o.cz + e * e * runnerCoreWorld.z
    o.mesh.position.set(ox, oy, oz)
    o.mesh.scale.setScalar(1 + sin(o.t * Math.PI) * .35 - o.t * .25)
    o.pts.push([ox, oy, oz]); if (o.pts.length > 12) o.pts.shift()
    const tArr = o.tail.geometry.attributes.position.array
    for (let k = 0; k < o.pts.length; k++) { tArr[k * 3] = o.pts[k][0]; tArr[k * 3 + 1] = o.pts[k][1]; tArr[k * 3 + 2] = o.pts[k][2] }
    o.tail.geometry.attributes.position.needsUpdate = true
    o.tail.geometry.setDrawRange(0, o.pts.length)
    if (o.t >= 1) {
      releaseEffect(o); orbs3D.splice(i, 1)
      absorb = 1
      sfxAbsorb(o.combo)
    }
  }
}

function step(dt) {
  if(mode==='pause')return
  anim += dt
  horizonWave = max(0, horizonWave - dt * .95)

  if (mode === 'menu') {
    camBlend = max(0, camBlend - dt * 2.5)
    run += dt * 11.25
    return
  }
  if (mode === 'over' || mode === 'finish') {
    overTime += dt; flash = max(0, flash - dt)
    if (hitstop > 0) { hitstop = max(0, hitstop - dt); return }
    stepFx3D(dt * .52)
    return
  }
  if (mode !== 'play') return

  camBlend = min(1, camBlend + dt * 2.2)
  if (hitstop > 0) { hitstop = max(0, hitstop - dt); flash = max(0, flash - dt * .6); return }

  // Cinematic Micro Slow-Mo dilation when crossing into x3 / x4 Overdrive!
  let simDt = dt
  if (slowmo > 0) {
    slowmo = max(0, slowmo - dt)
    simDt = dt * lerp(1, .62, smooth(clamp(slowmo / .24)))
  }

  time += simDt
  const spd = speed() * (1 - drag * .28), delta = simDt * spd
  run += simDt * (12.2 + (max(27.5, spd) - 27.5) * .22) * (1 - drag * .2)
  const previousDistance=distance
  distance = min(finish, distance + delta)
  if(previousDistance<2587 && distance>=2587)withAudio(ctx=>impactSound(ctx,sfxBus,noiseBuf,'fall'))
  if(previousDistance<2658 && distance>=2658){
    shake=.52
    withAudio(ctx=>impactSound(ctx,sfxBus,noiseBuf,'boom'))
  }
  if(previousDistance<2714 && distance>=2714){shake=.18;sfxSlam()}
  if(previousDistance<split && distance>=split) branch=lane<0?-1:1
  if(previousDistance<merge && distance>=merge) branch=0
  if(dropAt(previousDistance) && !dropAt(distance)){land=1;shake=.12;sfxSlam()}
  falling=max(0,falling-simDt)
  if (distance >= finish) {
    overTime = 0
    sfxChapter()
    change('finish')
    return
  }
  loadCourse()
  phase = districtAt(distance).phase
  if (phase !== prevPhase) { prevPhase = phase; triggerAct() }

  const curPortal = districts.findLastIndex(d => distance >= d.start + 10) + 1
  if (curPortal > lastPortal) { lastPortal = curPortal; portalPulse = 1; sfxPortal() }
  portalPulse = max(0, portalPulse - dt * 3.4)

  // Diegetic Critical-Health subtle rhythmic heartbeat when on final life (zero HUD!)
  if (hits === 2) {
    hbCd -= dt
    if (hbCd <= 0) { hbCd = .82; sfxHeartbeat() }
  } else hbCd = 0

  overdrive += ((chain >= 10 ? 1 : 0) - overdrive) * min(1, dt * 3.5)

  const prevPos = pos, prevJ = jump
  pos += Math.sign(lane - pos) * min(abs(lane - pos), simDt * 8.75)
  cameraLane += (pos-cameraLane)*(1-Math.exp(-simDt*16))
  const latVel = simDt > 0 ? (pos - prevPos) / (simDt * 8.75) : 0
  const targetBank = max(-1, min(1, latVel + (lane - pos) * .65))
  bank += (targetBank - bank) * min(1, dt * 14)

  const [toCorner,dir]=cornerAt(distance)
  const targetCamRoll = -cos(distance * .012) * .016 + bank * .020 - dir*.09*clamp(1-abs(toCorner)/30)
  camRoll += (targetCamRoll - camRoll) * min(1, dt * 6.5)

  jump = max(0, jump - simDt / (fastFall ? .24 : .86))
  jumpBuf = max(0, jumpBuf - dt); nearCd = max(0, nearCd - dt)
  const justLanded = prevJ > 0 && jump === 0
  if (justLanded) {
    const wasFast = fastFall
    land = 1; fastFall = false
    if (wasFast) { shake = max(shake, .11); sfxSlam() } else sfxLand()
    if (jumpBuf > 0) doJump()
  }
  land = max(0, land - simDt / .22)
  stumble = max(0, stumble - simDt / .42)
  slide = max(0, slide - simDt); grace = max(0, grace - dt); flash = max(0, flash - dt)

  // Smooth Vertical Jump / Slide Chase-Camera Offset
  const curJp = jump > 0 ? 1 - jump : 0
  const curAir = jump > 0 ? 4 * curJp * (1 - curJp) : 0
  const curSp = slide > 0 ? 1 - slide / .82 : 0
  const curDuck = slide > 0 ? smooth(min(1, curSp / .15) * min(1, (1 - curSp) / .24)) : 0
  camYOff += ((curAir * .82 - curDuck * .68) - camYOff) * min(1, dt * 8.5)
  lookYOff += ((curAir * .45 - curDuck * .42) - lookYOff) * min(1, dt * 8.5)

  // Puddle ripples & starlight splash droplets when running/landing in a starry puddle!
  splashCd = max(0, splashCd - dt)
  for (let i = ripples.length - 1; i >= 0; i--) {
    ripples[i].z -= delta; ripples[i].t += simDt / ripples[i].dur
    if (ripples[i].t >= 1) ripples.splice(i, 1)
  }
  if (jump === 0) {
  const inPuddle = isOverPuddle(pos, 0)
    const landedInPuddle = justLanded && inPuddle
    if (inPuddle && (landedInPuddle || splashCd <= 0)) {
      splashCd = slide > 0 ? .06 : .11
      const big = landedInPuddle || slide > 0
      if (ripples.length >= MAX_RIPPLES) ripples.shift()
      ripples.push({ x: pos * LANE_W, z: 0, t: 0, dur: big ? .58 : .44, maxR: big ? 2.2 : 1.45 })
      sfxSplash(big)
      const cnt = landedInPuddle ? 9 : 4
      for (let i = 0; i < cnt; i++) {
        fxSeq++
        const a = rand(fxSeq * 13) * tau, spdS = 1.8 + rand(fxSeq * 17) * (big ? 4.2 : 2.6)
        spawn3DShard(pos * LANE_W + (rand(fxSeq * 19) - .5) * .5, .15, 0, cos(a) * spdS, 2.2 + rand(fxSeq * 23) * (big ? 3.5 : 2.2), 1.5 + rand(fxSeq * 29) * 3, .45 + rand(fxSeq * 31) * .4, true, i % 2 ? palCol.cyan : 0xffffff, .30)
      }
    }
  }

  for (let i = items.length - 1; i >= 0; i--) {
    const o = items[i]
    o.z = (o.at-distance)*o.relativeSpeed
    const dx = abs(pos - o.l)
    if (!o.sounded && (!o.path || o.path===branch)) {
      const danger=o.kind==='missile'
      if ((danger && o.z<spd*.94) || (o.moving && o.z<spd*.26)){
        o.sounded=true
        withAudio(ctx=>approach(ctx,sfxBus,o.l-pos,danger))
      }
    }
    if(o.path && o.path!==branch && o.z<=0){scene.remove(o.mesh);items.splice(i,1);continue}
    if(o.width){
      if(o.z>o.width/2)continue
      // Test footing over the entire opening, including early landings.
      // A small grace interval at either lip makes the visual jump match the feet.
      const lip = o.kind==='gap' && abs(o.z)>o.width/2-min(1.65,spd*.05)
      const supported=lip || jump>0 || (o.kind==='bridge' && dx*LANE_W<=.94)
      if(supported && o.z>-o.width/2)continue
      if(o.z<=-o.width/2){awardNearMiss();items.splice(i,1);continue}
    }else if(o.z>0)continue
    if (o.kind === 'wall' && dx > .5) {
      if (!o.passed && dx < 1.32 && time - lastCutTime < .38) awardNearMiss()
      o.passed = true
      if (o.z > -o.mesh.geometry.boundingBox.max.z) continue
    }
    if(o.kind==='missile'){
      for(let i=0;i<12;i++){
        const angle=tau*i/12
        spawn3DShard(o.l*LANE_W,.27,0,cos(angle)*5,3+rand(i)*6,sin(angle)*4,.95,true,i%2?0xff6552:0xffcd70,.38)
      }
      sfxSlam()
    }
    scene.remove(o.mesh)
    if (!o.spansRoad && dx > .5) { items.splice(i, 1); continue }
    if (o.kind === 'gem') {
      if (o.air && jump < .06) { items.splice(i, 1); continue }
      const prevTier = min(4, 1 + floor(chain / 5))
      const gain = 25 * prevTier
      points += gain; chain++; gems++
      if (chain > maxChain) maxChain = chain
      const newTier = min(4, 1 + floor(chain / 5))
      if (newTier > prevTier) {
        sfxTier(newTier)
        if (newTier >= 3) slowmo = .24
      }
      shatter3D(o, gain, chain)
    } else {
      const clearedJump = o.kind === 'jump' && jump > .06 && jump < .96
      const clearedSlide = o.kind === 'slide' && slide > .04
      const turned = o.kind==='turn' && dx<.5
      if (clearedJump || clearedSlide || turned) {
        awardNearMiss()
      } else if (!grace) {
        lastHit=o.at===2766?'meteor':o.kind
        if(o.width) falling=.53
        hits++; chain = 0; grace = 1.45; stumble = 1; stumbleDir = hits % 2 ? 1 : -1
        const fatal = hits === 3
        crash3D(o, fatal)
        items.splice(i, 1)
        if (fatal) { overTime = 0; change('over'); break }
        continue
      }
    }
    items.splice(i, 1)
  }
  stepFx3D(simDt)
}

// ==================== 3D SCENE UPDATE & RENDER ====================
// Sample once per rendered frame, independently of slow motion, impact
// freezes and simulation substeps. A seek or loop snaps back to the music.
function syncRhythm() {
  const preview = mode === 'menu'
  const playing = mode === 'play' && musicSource && actx.state === 'running'
  const active = pulseEnabled() && (playing || preview)
  const clock = preview ? .30 + anim % 6.4 : musicTime()
  const last = active ? kicks.findLastIndex(kick => kick.at <= clock) : -1
  pulse = 0
  let glow = 0
  if (active) {
    // Color rises into the kick. The light on the neon trails it slightly.
    const next = kicks[last + 1]
    const kick = next && next.at - clock < .055 ? next : kicks[last]
    if (kick) {
      const age = clock - kick.at
      const strength = (.55 + (kick.level - 7) * .15) * (preview ? .32 : 1)
      pulse = strength * smooth(clamp(1 + age / .055)) * smooth(clamp(1 - age / .29))
      glow = strength * smooth(clamp((age + .035) / .064)) * smooth(clamp(1 - (age - .029) / .31))
    }
  }
  uPulse.value = pulse
  uBloomPulse.value = glow

  // Use the same time reference for the three travelling road lines.
  for (let i = 0; i < MAX_WAVES; i++) {
    const kick = kicks[last - i]
    const z = playing && kick ? (clock - kick.at) * 98 : Infinity
    if (z < 135) uBeatWaves.value[i].set(z, 1 - z / 135, (last - i) % 2)
    else uBeatWaves.value[i].set(-999, 0, 0)
  }
  if (preview) {
    $('overlay').style.setProperty('--beat-color', (1 + pulse * 1.8).toFixed(3))
    $('overlay').style.setProperty('--beat-glow', (glow * 13).toFixed(2) + 'px')
  }
}

function sync3DWorld() {
  syncRhythm()
  uTime.value = anim; uDist.value = distance
  const [bend, hill] = roadAt(distance)
  uBend.value = bend; uHill.value = hill; uOverdrive.value = overdrive
  updateSurface()
  city.update(distance)
  streetLife(distance,time,curveX,curveY)
  impact(distance)
  if(mode==='play')airMix?.(true,clamp((speed()-27.5)/25),uRain.value,distance>680&&distance<780)
  runnerGroup.position.y=falling ? -3.1*sin(Math.PI*falling/.53) : 0
  syncPuddleUniforms()

  // Animate 3D Moon, Tarot Orbital Rings, Celestial Rays, Origami Birds Flock, Meteors & Horizon Wave
  const skyPhase = smooth(clamp((distance-875)/110)) + smooth(clamp((distance-2120)/145))
  uAct.value = skyPhase
  const sun = max(0,skyPhase-1)
  const shift = 56*sin(distance*.0046) + 12*sin(distance*.011)
  moonGroup.position.set(shift + curveX(80)*.52, 48 + 11*sin(distance*.007)-sun*12 + curveY(95)*.18,-235)
  moonGroup.scale.setScalar(.86 + .24*sun)
  pipGroup.visible = spireMesh.visible = spireStar.visible = skyPhase<1.6
  orbitRingMat.opacity = .29 - sun*.2
  moonMesh.scale.setScalar(1 + pulse * .022)
  moonMesh.rotation.y = anim*.085
  moonRays.rotation.z = -anim * .055
  moonRays.scale.setScalar(1 + pulse * .05)
  moonRayMat.opacity = .04 + pulse * .025
  outerRing.rotation.z = anim * .12
  pipGroup.rotation.z = anim * .18
  orbitRing1.rotation.z = -.22 + sin(anim * .25) * .12
  orbitRing1.rotation.y = anim * .16
  orbitRing2.rotation.z = .28 - sin(anim * .22) * .10
  orbitRing2.rotation.y = -anim * .14
  spireStar.rotation.y = anim * 1.4
  if (horizonWave > 0) {
    waveTorus.visible = true
    waveTorus.scale.setScalar(1 + (1 - horizonWave) * 3.4)
    waveMat.opacity = horizonWave * .46
  } else {
    waveTorus.visible = false
  }
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i]
    const cyc = ((anim * .055 + i * .038) % 1)
    const bx = lerp(-62, 62, cyc) + b.vRank * 3.8 + sin(anim * .9 + b.phase) * 4.5 + curveX(90) * .45
    const by = b.yBase + sin(anim * 1.4 + b.phase) * 3.6 + sin(cyc * Math.PI) * 5.5 + curveY(95) * .32
    b.g.position.set(bx, by, b.zPos)
    b.g.rotation.set(.22 + sin(anim * .9 + b.phase) * .14, .82, sin(anim * 1.1 + b.phase) * .20)
    const flap = sin(anim * b.spd + b.phase) * .72
    b.lw.rotation.z = flap; b.rw.rotation.z = -flap
  }
  for (let i = 0; i < 3; i++) {
    const cyc = (anim * .17 + i * .34) % 1
    if (cyc < .26) {
      const f = cyc / .26
      meteors[i].position.set(-140 + i * 95 + f * 75, 95 - i * 12 - f * 36, -230)
      meteors[i].material.opacity = sin(f * Math.PI) * .85
    } else meteors[i].material.opacity = 0
  }

  // Update 80 Floating 3D Starlight Embers (calm atmospheric fireflies)
  for (let i = 0; i < EMBER_COUNT; i++) {
    const t = (rand(i * 19 + 5) + distance / 75 + anim * .018) % 1
    const zAhead = 88 - 94 * t
    const side = i % 2 ? 1 : -1
    const wx = curveX(max(0, zAhead)) + side * (2.6 + rand(i * 7) * 8.5) + sin(anim * (1.2 + rand(i) * 1.5) + i) * .65
    const wy = curveY(max(0, zAhead)) + .6 + rand(i * 11) * 7.8 + cos(anim * 1.6 + i * 2.1) * .35
    emberDummy.position.set(wx, wy, -zAhead)
    emberDummy.rotation.set(anim + i, anim * 1.7 + i, 0)
    const es = (.52 + rand(i * 13) * .78) * (1 + pulse * .22) * sin(t * Math.PI)
    emberDummy.scale.setScalar(max(.001, es))
    emberDummy.updateMatrix()
    emberMesh.setMatrixAt(i, emberDummy.matrix)
    emberMesh.setColorAt(i, i % 3 === 0 ? palCol.gold : i % 2 === 0 ? palCol.cyan : palCol.neon)
  }
  emberMesh.instanceMatrix.needsUpdate = true
  emberMesh.instanceColor.needsUpdate = true

  // Update 78 3D Speed Streaks + Peripheral High-Speed / Overdrive 3D Warp Tunnel!
  const paceNorm = mode === 'play' ? clamp((speed() - 27.5) / 25) : 0
  const speedAmp = mode === 'menu' ? .45 : paceNorm + min(.5, chain * .04) + overdrive * .65
  const warpActive = mode === 'play' && (paceNorm > .18 || overdrive > .05)
  for (let i = 0; i < streakCount; i++) {
    const o = i * 6
    if (i < 42) {
      const t = (rand(i + 87) + distance / 34) % 1, zAhead = 46 - 52 * t
      const side = i % 2 ? 1 : -1, xOff = side * (4.4 + rand(i * 3) * 5.2)
      const y = .4 + rand(i * 7) * 6.5, len = 2.5 + rand(i * 11) * 5.5 * (1 + speedAmp)
      const cx0 = curveX(max(0, zAhead)) + xOff, cx1 = curveX(max(0, zAhead + len)) + xOff
      const cy0 = curveY(max(0, zAhead)) + y, cy1 = curveY(max(0, zAhead + len)) + y
      streakPos[o] = cx0; streakPos[o + 1] = cy0; streakPos[o + 2] = -zAhead
      streakPos[o + 3] = cx1; streakPos[o + 4] = cy1; streakPos[o + 5] = -(zAhead + len)
    } else if (warpActive) {
      const t = (rand(i * 17 + 19) + distance / 20) % 1, zAhead = 34 - 44 * t
      const ang = (i - 42) / 36 * tau + sin(i * 1.7) * .25
      const rad = 5.0 + rand(i * 23) * 3.4 - overdrive * .85
      const xOff = cos(ang) * rad, yOff = 3.5 + sin(ang) * rad * .62
      const len = (3.8 + rand(i * 29) * 6.5) * (.55 + paceNorm * .75 + overdrive * 1.15)
      const cx0 = curveX(max(0, zAhead)) + xOff, cx1 = curveX(max(0, zAhead + len)) + xOff
      const cy0 = curveY(max(0, zAhead)) + max(.3, yOff), cy1 = curveY(max(0, zAhead + len)) + max(.3, yOff)
      streakPos[o] = cx0; streakPos[o + 1] = cy0; streakPos[o + 2] = -zAhead
      streakPos[o + 3] = cx1; streakPos[o + 4] = cy1; streakPos[o + 5] = -(zAhead + len)
    } else {
      streakPos[o] = streakPos[o + 1] = streakPos[o + 2] = streakPos[o + 3] = streakPos[o + 4] = streakPos[o + 5] = -999
    }
  }
  streakGeo.attributes.position.needsUpdate = true
  if (overdrive > .18) streakMat.color.setHSL((anim * .52) % 1, .82, .62)
  else streakMat.color.copy(palCol.cyan)
  streakMat.opacity = mode === 'play' ? min(.19, .028 + speedAmp * .07) : 0

  // Update 3D Collectible Glass Crystals & Obstacles following 3D Curves & Hills
  for (const o of items) {
    const cx = curveX(o.z) + o.l * LANE_W
    const cy = curveY(o.z)
    o.mesh.position.set(cx, cy, -o.z)
    if(o.moving) o.mesh.position.z-=o.mesh.geometry.boundingBox.max.z
    if(o.path){
      const f=forkShape(distance+o.z)
      o.mesh.position.x+=o.path*8*f-uShift.value
      o.mesh.position.y+=roofHeight(distance+o.z,o.path)-roofHeight(distance+o.z)
    }
    if(o.kind==='door'){
      o.mesh.position.x+=o.side*1.57
      o.mesh.rotation.y=o.side*1.48*smooth(clamp((78-o.z)/32))
    }
    if(o.kind==='missile')o.mesh.scale.setScalar(.93+.12*sin(time*12))
    if (o.kind === 'gem') {
      const { prism, orb } = o.mesh.userData
      prism.position.y = (o.air ? 2.65 : 1.32) + sin(anim * 4.3 + o.spin) * .12
      prism.rotation.y = anim * 2.55 + o.spin
      prism.rotation.z = sin(anim * 1.8 + o.spin) * .08
      const ps = 1 + pulse * .14
      orb.scale.setScalar(ps)
    }
  }

  // Dynamic 3D Camera (Close Heroic Orbit <-> Close Chase Cam + Vertical Jump/Slide + Hills + Speed FOV + Curve Roll)
  const aspect = w / max(1, h)
  const mobileZ = aspect < .82 ? 2.1 : 0
  const mAng = selected ? .22 : .38 + sin(anim * .26) * .13
  const previewRadius = (selected?5.35:4.85)+mobileZ*.48
  const mPosX = sin(mAng)*previewRadius, mPosY = selected?2.32:1.82, mPosZ = cos(mAng)*previewRadius
  const cPosX = cameraLane * 1.55, cPosY = 3.38 + camYOff + min(.83,max(0,curveY(-6))*.36), cPosZ = 6.24 + mobileZ - overdrive * .26 + (slowmo > 0 ? -.22 * (slowmo / .24) : 0)

  const cb = smooth(camBlend)
  let cx = lerp(mPosX, cPosX, cb), cy = lerp(mPosY, cPosY, cb), cz = lerp(mPosZ, cPosZ, cb)
  if (shake > 0 && !reducedMotion.matches) {
    const amp = shake * .34
    cx += sin(anim * 125 + fxSeq * 2.1) * amp
    cy += cos(anim * 148 + fxSeq * 3.7) * amp
  }
  const arrival = mode === 'finish' ? smooth(clamp(overTime / 1.65)) : 0
  camera.position.set(cx + arrival*3, cy + arrival*1.95, cz + arrival*4)
  const lookX = lerp(0, cameraLane * 1.04 + curveX(30) * .28, cb)
  const lookY = lerp(1.42, 1.62 + lookYOff + max(-4,min(2.15,curveY(21)*.48)) - max(0,curveY(-6))*.61, cb)
  const lookZ = lerp(-2.2, -22, cb)
  camera.lookAt(lookX, lookY + arrival*2, lookZ + arrival*15)
  runnerGroup.visible = mode !== 'over'

  const totalRoll = reducedMotion.matches ? 0 : hitTilt + camRoll*.7
  if (abs(totalRoll) > .0005) camera.rotation.z += totalRoll
  const pitch = (cy + arrival*1.95 - lookY - arrival*2) / Math.max(1,cz - lookZ - arrival*11)
  uHorizon.value.set(.5 + .5*pitch/Math.tan(camera.fov*Math.PI/360), -totalRoll*aspect)

  const paceF = mode === 'play' ? clamp((speed() - 27.5) / 25) : 0
  const baseFov = aspect < .82 ? 69 : 62
  const targetFov = baseFov + (mode === 'play' && !reducedMotion.matches ? paceF * 5.5 + pulse * .55 + overdrive * 3.2 + shake * 4.2 : 0)
  if (abs(camera.fov - targetFov) > .05) { camera.fov = targetFov; camera.updateProjectionMatrix() }
}

function syncHUD() {
  // Pure HUD-less gameplay: keep only organic lens effects (vignette/flash/portal glow) and menu/pause/over screens
  const vig = $('vignette')
  if (vignette > .01) {
    vig.style.opacity = (vignette * .32).toFixed(3)
    vig.style.background = `radial-gradient(circle at 50% 50%, transparent 48%, ${rgbCSS(pal.neon)} 122%)`
  } else vig.style.opacity = '0'

  const fl = $('flash')
  if (flash > .01) {
    fl.style.opacity = min(.22, flash * .65).toFixed(3)
    fl.style.background = hitstop > 0 ? '#ffffff' : rgbCSS(pal.neon)
  } else fl.style.opacity = '0'

  $('portal-flash').style.opacity = (mode === 'play' && portalPulse > .01) ? (portalPulse * .12).toFixed(3) : '0'
  const reveal = mode === 'finish' ? clamp((overTime - .62) / .58)
    : mode === 'over' ? clamp((overTime - .08) / .28) : 1
  $('overlay').style.opacity = reveal
  $('top-right').style.opacity = reveal
  $('overlay').style.visibility = $('top-right').style.visibility = reveal ? 'visible' : 'hidden'

  if (mode !== 'play') {
    const eq = $('eq-bars').children
    for (let i = 0; i < 5; i++) {
      eq[i].style.height = muted ? '4px' : (5 + (1 + cos(i * 1.7 + anim * 3.5) + pulse * 1.8) * 3.5).toFixed(1) + 'px'
    }
  }
}

function draw() {
  if(anim!==lastPaletteTime)syncPalette(min(.08,max(0,anim-lastPaletteTime)))
  lastPaletteTime=anim
  if (mode!=='over') buildRunner3D()
  sync3DWorld()
  renderPost()
  syncHUD()
}

// ==================== INPUT, RESIZE & TEST HOOKS ====================
function move(key) {
  if (mode !== 'play') return
  if (key === 'left' || key === 'right') {
    const dir = key === 'right' ? 1 : -1, next = max(-1, min(1, lane + dir))
    if (next !== lane) { lane = next; lastCutTime = time; sfxMove(dir) }
  }
  if (dropAt(distance) && (key==='up'||key==='down')) return
  if (key === 'up') { if (jump === 0) doJump(); else jumpBuf = .18 }
  if (key === 'down') {
    if (slide <= 0) slideSide = lane !== 0 ? Math.sign(lane) : -slideSide
    jumpBuf = 0
    if (jump > 0) { fastFall = true; jump = min(jump, .16) }
    slide = .82; sfxSlide()
  }
}
function pause() { if (mode === 'play') change('pause'); else if (mode === 'pause') go() }
function resize() {
  w = innerWidth; h = innerHeight
  camera.aspect = w / max(1, h); camera.updateProjectionMatrix()
  renderer.setPixelRatio(renderRatio())
  renderer.setSize(w, h, false)
  resizePostTargets()
}

const pulseButton = $('pulse-toggle')
function syncPulseButton() {
  const enabled = pulseEnabled()
  pulseButton.ariaPressed = String(enabled)
  pulseButton.title = enabled ? 'Desativar pulso visual (B)' : 'Ativar pulso visual (B)'
}
pulseButton.onclick = () => {
  pulsePreference = pulseEnabled() ? 'off' : 'on'
  try { localStorage.setItem('pulsoVisual', pulsePreference) } catch {}
  syncPulseButton()
}
reducedMotion.addEventListener('change', syncPulseButton)
syncPulseButton()

$('go').onclick = go
$('pause').onclick = pause
$('sound').onclick = () => {
  muted = !muted
  const ctx = ensureAudio()
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : mixLevel, ctx.currentTime, .005)
  if (!muted && mode === 'play') startMusic()
  $('sound').classList.toggle('muted', muted)
  $('sound').ariaPressed = String(!muted)
  $('sound').title = muted ? 'Ativar som (M)' : 'Desativar som (M)'
}
const fullscreenButton = $('full')
fullscreenButton.hidden = !document.fullscreenEnabled
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement
  fullscreenButton.ariaPressed = String(active)
  fullscreenButton.title = active ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'
})
fullscreenButton.onclick = async () => {
  if (!document.fullscreenEnabled) return
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    fullscreenButton.title = 'Tela cheia indisponível'
  }
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const key = e.key.toLowerCase()
  if ((key === ' ' || key === 'enter') && e.target.tagName === 'BUTTON') return
  if (e.repeat) return
  if(mode==='menu' && (key==='arrowleft'||key==='arrowright')){
    selectRoute(selected+(key==='arrowleft'?-1:1))
    return
  }
  ensureAudio()
  if (key === 'b') pulseButton.click()
  if (key === 'm') $('sound').click()
  if (key === 'f') $('full').click()
  if (key === 'p' || key === 'escape') pause()
  if (mode !== 'play' && (key === ' ' || key === 'enter')) go()
  else move(({ a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'up' })[key] || key.replace('arrow', ''))
})
// Commit on crossing the gesture threshold, not on finger release.
let touch
canvas.onpointerdown = e => {
  if(mode!=='play') return
  if(touch && e.pointerId!==touch.id){
    touch=null
    pause()
    return
  }
  ensureAudio()
  touch={id:e.pointerId,x:e.clientX,y:e.clientY,used:false}
  canvas.setPointerCapture(e.pointerId)
}
function swipe(e){
  if(!touch || touch.id!==e.pointerId || touch.used)return
  const x=e.clientX-touch.x, y=e.clientY-touch.y
  if(max(abs(x),abs(y))<min(26,max(14,w*.036)))return
  touch.used=true
  move(abs(x)>abs(y) ? (x>0?'right':'left') : (y>0?'down':'up'))
}
canvas.onpointermove=swipe
canvas.onpointerup=e=>{
  if(!touch || touch.id!==e.pointerId)return
  swipe(e)
  if(!touch.used)move('up')
  touch=null
}
canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(touch?.id===e.pointerId)touch=null
}
addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause() })

window.render_game_to_text = () => JSON.stringify({
  engine: 'three-webgl-3d', mode, origin,
  meteor: distance<2584||distance>2792?null:distance<2658?'fall':distance<2672?'impact':distance<2714?'toppling':'bridge', lastHit, score: score(), best, lives: 3 - hits,
  speed: mode === 'play' ? speed() : 0, distance, finish, remaining: finish - distance,
  district: districtAt(distance).name, branch, falling, elevation:roofHeight(distance), rain:rainAt(distance), phase, time, grace,
  axes: 'l = -1 left, 0 middle, 1 right. z = metres ahead. span = all lanes.',
  gems, chain, maxChain, nearMisses, overdrive, muted,
  music: { position: musicTime(), duration: musicBuffer?.duration, rate: musicSource?.playbackRate.value, state: actx?.state },
  rhythm: { enabled: pulseEnabled(), color: uPulse.value, glow: uBloomPulse.value },
  player: { lane, pos, jump, slide },
  fx: { shards: shards3D.length, debris: debris3D.length, wires: wires3D.length, orbs: orbs3D.length, rings: rings3D.length, ripples: ripples.length },
  items: items.map(o => ({ l: o.l, kind: o.kind, z: o.z, air: o.air, model: o.model, span: o.spansRoad, width:o.width, moving:o.moving, path:o.path }))
})
window.advanceTime = ms => {
  const prev = fastSim; if (ms > 120) fastSim = true
  for (let i = 0; i < ms; i += 1000 / 120) step(min(1 / 120, (ms - i) / 1000))
  fastSim = prev; draw()
}

resize()
if(location.hash==='#meteoro')selectRoute(starts.findIndex(([at])=>at===2584))
syncUIState(); buildRunner3D()
$('go').disabled = false
let last = performance.now()
function frame(now) {
  const dt=now-last
  last=now
  if(!document.hidden && mode!=='pause' && dt>0 && dt<220){
    sampledMs+=dt
    if(++sampledFrames>=75){
      const mean=sampledMs/sampledFrames
      sustainedFast=mean<18.4 ? sustainedFast+1 : 0
      const level=mean>25 ? max(.67,quality-.165) : sustainedFast>=4 ? min(1,quality+.165) : quality
      if(abs(level-quality)>.01){
        quality=level
        sustainedFast=0
        resize()
      }
      sampledFrames=sampledMs=0
    }
  }
  window.advanceTime(max(0,min(80,dt)))
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

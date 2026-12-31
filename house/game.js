// House Walkthrough — walking sim 3D em primeira pessoa.
// Reconstrução fiel da planta de house.md / house.jpeg (Pav. Térreo). Todo texto de tela em inglês.
// Comentários/variáveis em português DE PROPÓSITO.
import * as THREE from 'three';
import { illuminateRooms, makeView } from './lighting.js';
import { timber, weave, mapBox, upholstery, landscape, clayTiles, clouds, foliage } from './finishes.js';

import { buildSuite } from './suite.js';

import { finishRooms } from './rooms.js';

import { dolphinMini } from './dolphin.js';

import { setupSunlight } from './sunlight.js';

import { createWalker } from './walking.js';

import { streetscape, streetAt, streets, hillsideForest } from './street.js';

const BUILD = 40;

// ============================================================
//  DADOS DA PLANTA  (metros da planta, medidos direto na house.jpeg)
//  X: 0 = divisa oeste  ->  10 = divisa leste
//  Z: 0 = alinhamento da rua (face externa do muro da frente) -> 20 = divisa dos fundos
//  Y: altura. Olho do jogador 1.60.
//
//  BUILD 17 — refit 100% pela planta (faces de parede lidas em pixels, 64,68 px/m:
//  x = (px-28)/64.68 · z = (1357-py)/64.68). Paredes de 0,20.
//  BUILD 18 — salto visual: texturas PBR procedurais (cor + relevo + rugosidade)
//  em escala real, quinas arredondadas, AO de contato, sondas de reflexo/luz
//  rebatida por cômodo, telhado de duas águas, grama e folhagem instanciadas,
//  adaptação de exposição e luminárias dinâmicas. Geometria estática fundida
//  por material (centenas de draw calls a menos).
// ============================================================
const H    = 2.70;   // pé-direito interno
const MURO = 2.20;   // altura dos muros de divisa
const CEIL = H;
const ZMAX = 20.00;  // fundo do lote (planta: 10,00 × 20,00)
// BUILD 19: a SALA tem pé-direito mais alto que o resto da casa (correção do André).
// Toda parede cujo pedaço cai dentro do bloco da sala (incluindo as próprias paredes)
// sobe até H_SALA, e o telhado da sala é uma água mais alta.
const H_SALA = 3.20;
const SALA_BLOCK = { x0:6.50, x1:10.01, z0:1.98, z1:5.99 };
const inSala = (x,z)=> x >= SALA_BLOCK.x0 && x <= SALA_BLOCK.x1 && z >= SALA_BLOCK.z0 && z <= SALA_BLOCK.z1;

// Ambientes = retângulos internos (face a face das paredes).
// f = acabamento de piso · fy = cota do piso · indoor = tem forro.
const ROOMS = [
  { k:'ramp',     name:'Garage',           x0:0.20, z0:0.00,  x1:4.30, z1:1.39,  fy:-0.02, f:'concrete', indoor:false, slope:[-0.30,-0.02] },
  { k:'garage',   name:'Garage',           x0:0.20, z0:1.39,  x1:4.30, z1:5.80,  fy:-0.02, f:'paving', indoor:false },
  { k:'yard',     name:'Front Yard',       x0:4.30, z0:0.00,  x1:9.80, z1:1.99,  fy:-0.02, f:'concrete', indoor:false },
  { k:'dorm1',    name:'Home Office',      x0:4.50, z0:2.20,  x1:6.51, z1:5.80,  fy:0.00,  f:'wood',     indoor:true  },
  { k:'sestar',   name:'Living Room',      x0:6.69, z0:2.20,  x1:9.80, z1:5.80,  fy:0.00,  f:'tileBig',  indoor:true, ch:H_SALA },
  // Jantar/Coz. é o HUB: Dorm.1, Dorm.02, WC social, suíte, sala e serviço abrem nela.
  { k:'jantar',   name:'Dining / Kitchen', x0:5.06, z0:5.98,  x1:9.80, z1:10.14, fy:0.00,  f:'tileBig',  indoor:true  },
  { k:'dorm2',    name:'Kids Room',        x0:1.70, z0:5.98,  x1:4.85, z1:8.55,  fy:0.00,  f:'wood',     indoor:true  },
  { k:'wcsocial', name:'Guest Bathroom',   x0:2.35, z0:8.74,  x1:4.85, z1:10.14, fy:0.00,  f:'tile',     indoor:true  },
  { k:'suite',    name:'Master Suite',     x0:2.35, z0:10.34, x1:6.15, z1:13.14, fy:0.00,  f:'wood',     indoor:true  },
  { k:'nicho',    name:'Master Suite',     x0:4.76, z0:13.14, x1:6.15, z1:15.74, fy:0.00,  f:'wood',     indoor:true  },
  { k:'wcsuite',  name:'Ensuite Bathroom', x0:2.35, z0:13.34, x1:4.55, z1:15.74, fy:0.00,  f:'tile',     indoor:true  },
  { k:'servico',  name:'Laundry Yard',     x0:6.35, z0:10.34, x1:9.80, z1:15.94, fy:-0.02, f:'paving', indoor:false },
  { k:'corr1',    name:'Side Corridor',    x0:0.20, z0:5.98,  x1:1.50, z1:8.74,  fy:-0.04, f:'concrete', indoor:false },
  { k:'corr2',    name:'Side Corridor',    x0:0.20, z0:8.74,  x1:2.15, z1:15.94, fy:-0.04, f:'grass',    indoor:false },
  { k:'backyard', name:'Backyard',         x0:0.20, z0:15.94, x1:9.80, z1:19.79, fy:-0.04, f:'grass',    indoor:false },
];
const INDOOR = ROOMS.filter(r=>r.indoor);
// cômodos que compartilham a mesma sonda de luz (o nicho é parte da suíte)
const PROBE = { dorm1:'dorm1', sestar:'sestar', jantar:'jantar', dorm2:'dorm2',
                wcsocial:'wcsocial', suite:'suite', nicho:'suite', wcsuite:'wcsuite' };

// Vãos — "at" = centro do vão no eixo comprido da parede (coordenada de mundo)
const door = (at, w, h=2.10) => ({ at, w, y0:0.00, y1:h });                  // porta (passável)
const opening = (at, w, h=2.30) => ({ at, w, y0:0.00, y1:h });               // vão livre (passável)
const win  = (at,w,s,h)       => ({ at, w, y0:s, y1:s+h, glass:true });      // janela (bloqueia)
const glassdoor = (at,w,h=2.10,open=false) => ({ at, w, y0:0.00, y1:h, glass:true, open }); // porta de correr de vidro
const arch = (at, w, h, r)    => ({ at, w, y0:0.00, y1:h, arch:r });         // vão livre com cantos redondos

// Paredes = RETÂNGULO real da alvenaria: [x0,z0, x1,z1, altura, vãos, base?]
const socialGate = opening(7.38,1.00);
const WALLS = [
  // ---- Muros de divisa ----
  [0.00,0.19, 0.20,19.79, MURO, []],                         // oeste
  [0.00,19.79, 10.00,20.00, MURO, []],                       // fundos
  [9.80,0.19, 10.00,1.99, MURO, []],                         // leste: jardim da frente
  [9.80,10.34, 10.00,19.79, MURO, []],                       // leste: serviço + quintal
  // A elevação frontal e seus colisores são construídos em frontElevation.

  // ---- Casa: parede leste colada na divisa (sala + cozinha) ----
  [9.80,1.99, 10.00,10.34, H, []],

  // ---- Fachada da frente (Dorm.1 + Sala) ----
  [4.30,1.99, 9.80,2.20, H, [win(5.50,1.00,1.00,1.50), door(7.40,1.00,2.20), win(9.01,1.00,1.00,1.50)]],
  [4.30,2.20, 4.50,5.80, H, []],                             // oeste do Dorm.1 (= leste da garagem)
  [6.51,2.20, 6.69,5.80, H, []],                             // Dorm.1 | Sala

  // ---- Linha z 5,80–5,98: garagem→corredor · Dorm.02 · Dorm.1 · Sala↔cozinha ----
  // (o vão da sala tem os cantos de cima arredondados — raio 0,30)
  [0.20,5.80, 9.80,5.98, H, [door(0.865,0.80), door(6.00,0.80), arch(7.97,2.40,2.10,0.30)]],

  // ---- Faixa oeste ----
  [1.50,5.98, 1.70,8.55, H, [win(7.29,1.50,1.10,1.00)]],                       // oeste Dorm.02
  [1.50,8.55, 4.85,8.74, H, []],                                               // Dorm.02 | WC social
  [2.15,8.74, 2.35,15.74, H, [win(9.44,1.00,1.50,0.60), glassdoor(11.735,1.80)]], // fachada oeste WC social + suíte

  // ---- Oeste da cozinha: porta Dorm.02 (0,80, ponta sul) + porta WC social (0,70, ponta norte) ----
  [4.85,5.98, 5.06,10.14, H, [door(6.495,0.80), door(9.685,0.70)]],

  // ---- Linha z 10,14–10,34: suíte/WC social ↔ cozinha ↔ serviço ----
  [2.35,10.14, 9.80,10.34, H, [door(5.655,0.80), glassdoor(8.01,2.20,2.10,true)]],

  // ---- Suíte ----
  [6.15,10.34, 6.35,15.74, H, []],                                              // leste = parede do serviço
  [2.35,13.14, 4.76,13.34, H, []],                                              // sul do WC suíte
  [4.55,13.34, 4.76,15.74, H, [door(14.37,0.80)]],                              // WC suíte -> nicho
  [2.15,15.74, 6.35,15.94, H, [win(3.48,2.20,1.10,1.00), win(5.51,0.80,0.30,1.80)]], // fundos
];

// ============================================================
//  RENDERER
// ============================================================
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const isMobile = isTouch || /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent);
const HQ = !isMobile;                      // celular: texturas, sombras e probes leves e estáveis
const TB = HQ ? 1024 : 512;                // textura "grande" (pisos, paredes)
const TS = HQ ? 512  : 256;                // textura "pequena" (móveis, detalhes)

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: HQ, powerPreference: HQ ? 'high-performance' : 'default' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, HQ ? 2 : 1.5));
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  const t = document.getElementById('toast');
  if(t){ t.textContent = 'WebGL context lost — reloading…'; t.style.display = 'block'; }
});
canvas.addEventListener('webglcontextrestored', () => location.reload());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;          // resposta fotográfica (não satura o amarelo das lâmpadas)
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Cena 100% estática: o shadow map é calculado UMA vez (setar needsUpdate ao mexer).
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9d9e6, 53, 215);           // névoa de distância (a vizinhança some suave no fim da rua)

// FOV pela proporção da tela: ~90° na horizontal, como o olho enxerga um cômodo.
const camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.05, 300);
function fitFov(){
  const a = window.innerWidth / window.innerHeight;
  camera.fov = Math.max(50, Math.min(75, THREE.MathUtils.radToDeg(2*Math.atan(1/a))));
  camera.aspect = a;
  camera.updateProjectionMatrix();
}
fitFov();

// ============================================================
//  TEXTURAS PBR PROCEDURAIS (canvas 2D — nada externo)
//  Cada conjunto = cor + normal (derivada de um mapa de altura) + rugosidade.
//  "tile" = quantos METROS a textura cobre; a geometria usa UV em metros,
//  então tudo fica na escala real (régua de 20 cm, porcelanato 60×60, tijolo...).
// ============================================================
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const rnd = (a,b)=> a + Math.random()*(b-a);
const rgb = (r,g,b,a)=> 'rgba('+(r|0)+','+(g|0)+','+(b|0)+','+(a===undefined?1:a)+')';
const gray = (v,a)=> rgb(v,v,v,a);
function cnv(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function tex(c, srgb, tile){
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if(tile) t.repeat.set(1/tile, 1/tile);
  return t;
}
// normal map a partir do canal R de um mapa de altura (Sobel com wrap -> continua tileável)
function heightToNormal(hc, k){
  const s = hc.width, src = hc.getContext('2d').getImageData(0,0,s,s).data;
  const out = cnv(s), g = out.getContext('2d'), img = g.createImageData(s,s), d = img.data;
  const h = new Float32Array(s*s);
  for(let i=0;i<s*s;i++) h[i] = src[i*4]/255;
  for(let y=0;y<s;y++){
    const ym = ((y-1+s)%s)*s, yp = ((y+1)%s)*s, yr = y*s;
    for(let x=0;x<s;x++){
      const xm = (x-1+s)%s, xp = (x+1)%s;
      const nx = -(h[yr+xp]-h[yr+xm])*k, ny = (h[yp+x]-h[ym+x])*k;
      const l = Math.sqrt(nx*nx + ny*ny + 1), i = (yr+x)*4;
      d[i] = (nx/l*0.5+0.5)*255; d[i+1] = (ny/l*0.5+0.5)*255; d[i+2] = (1/l*0.5+0.5)*255; d[i+3] = 255;
    }
  }
  g.putImageData(img,0,0);
  return out;
}
// draw(g = cor, gh = altura, gr = rugosidade|null, s)
function pbr(size, tile, draw, nk, withRough){
  const c = cnv(size), hc = cnv(size), rc = withRough ? cnv(size) : null;
  const g = c.getContext('2d'), gh = hc.getContext('2d'), gr = rc ? rc.getContext('2d') : null;
  gh.fillStyle = '#808080'; gh.fillRect(0,0,size,size);
  if(gr){ gr.fillStyle = '#808080'; gr.fillRect(0,0,size,size); }
  draw(g, gh, gr, size);
  return { map: tex(c, true, tile),
           normalMap: nk ? tex(heightToNormal(hc, nk), false, tile) : null,
           roughnessMap: rc ? tex(rc, false, tile) : null };
}
// desenha um retângulo repetindo nas bordas (p/ manter a textura sem emenda)
function wrapRect(s, x, y, w, h, fn){
  for(const ox of [-s, 0, s]) for(const oy of [-s, 0, s]){
    if(x+ox+w < 0 || x+ox > s || y+oy+h < 0 || y+oy > s) continue;
    fn(x+ox, y+oy, w, h);
  }
}
function blotches(g, s, n, rmin, rmax, colFn){
  for(let i=0;i<n;i++){
    const x = Math.random()*s, y = Math.random()*s, r = rnd(rmin, rmax)*s;
    const grd = g.createRadialGradient(x,y,0,x,y,r);
    grd.addColorStop(0, colFn()); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x-r, y-r, r*2, r*2);
  }
}
function specks(g, s, n, rmin, rmax, colFn){
  for(let i=0;i<n;i++){
    g.fillStyle = colFn();
    g.beginPath(); g.arc(Math.random()*s, Math.random()*s, rnd(rmin,rmax), 0, 7); g.fill();
  }
}
const px = s => s/1024;   // 1 px numa textura de 1024 (as espessuras escalam com o tamanho)

// Piso em réguas de 20 cm com emendas desencontradas.
const T_WOOD = pbr(TB, 2.4, timber([163,116,78],true), 1.15, true);

// ---- porcelanato 60×60 com veio suave, rejunte de 3 mm ----
function tileSet(size, tile, cols, rows, base, grout, opts){
  opts = opts || {};
  return pbr(size, tile, (g, gh, gr, s)=>{
    const cw = s/cols, ch = s/rows, gw = Math.max(1.5, (opts.grout || 3.2)*px(s));
    g.fillStyle = grout; g.fillRect(0,0,s,s);
    gh.fillStyle = gray(40); gh.fillRect(0,0,s,s);
    gr.fillStyle = gray(225); gr.fillRect(0,0,s,s);
    for(let j=0;j<rows;j++) for(let i=-1;i<=cols;i++){
      const off = opts.stagger && j%2 ? cw/2 : 0;
      const x = i*cw + off + gw/2, y = j*ch + gw/2, w = cw-gw, h = ch-gw;
      if(x > s || x+w < 0) continue;
      const t = rnd(0.965, 1.025);
      g.fillStyle = rgb(base[0]*t, base[1]*t, base[2]*t); g.fillRect(x,y,w,h);
      g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip();
      if(opts.veins) for(let k=0;k<opts.veins;k++){               // veio de mármore
        g.strokeStyle = rgb(base[0]*0.72, base[1]*0.70, base[2]*0.68, rnd(0.05,0.13));
        g.lineWidth = rnd(1, 5)*px(s);
        g.beginPath(); g.moveTo(x+rnd(-0.2,0.4)*w, y-4);
        g.bezierCurveTo(x+rnd(0,1)*w, y+h*0.3, x+rnd(0,1)*w, y+h*0.7, x+rnd(0.4,1.2)*w, y+h+4);
        g.stroke();
      }
      g.restore();
      gh.fillStyle = gray(205); gh.fillRect(x,y,w,h);
      gh.strokeStyle = gray(165); gh.lineWidth = gw*1.2; gh.strokeRect(x+gw*0.6, y+gw*0.6, w-gw*1.2, h-gw*1.2); // bisotê
      gr.fillStyle = gray(opts.rough || 40); gr.fillRect(x,y,w,h);
    }
    if(opts.speck) specks(g, s, opts.speck, 0.5*px(s), 1.6*px(s), ()=> gray(rnd(90,170), 0.25));
  }, opts.nk || 3.2, true);
}
const T_PORC   = tileSet(TB, 1.2, 2, 2, [222,216,205], '#a29b90', { veins:6, rough:38 });
const T_BATHFL = tileSet(TB, 1.2, 2, 2, [184,174,159], '#8a8f8c', { speck:9000, rough:70 });
const T_BATHWL = tileSet(TB, 1.2, 2, 1, [234,225,209], '#b7ae9d', { grout:2, veins:7, rough:32 });
const T_SUBWAY = tileSet(TS, 0.6, 4, 8, [244,242,236], '#cfcac0', { grout:3, rough:20, stagger:true, nk:4 });

// ---- reboco pintado (casca de laranja do rolo) ----
const T_PLASTER = pbr(TS, 1.5, (g, gh, gr, s)=>{
  g.fillStyle = '#efe9df'; g.fillRect(0,0,s,s);
  blotches(g, s, 40, 0.05, 0.22, ()=> rgb(205,195,178,0.05));
  blotches(g, s, 30, 0.05, 0.18, ()=> rgb(255,255,255,0.05));
  specks(gh, s, 9000, 0.6, 1.8*px(s)*2, ()=> gray(rnd(90,170), 0.35));
}, 0.9, false);
// ---- fachada: textura "grafiato" (riscos verticais) ----
const T_EXT = pbr(TS, 1.0, (g, gh, gr, s)=>{
  g.fillStyle = '#d9cfbd'; g.fillRect(0,0,s,s);
  blotches(g, s, 30, 0.05, 0.25, ()=> rgb(180,168,148,0.06));
  for(let i=0;i<5000;i++){
    const x = Math.random()*s, y = Math.random()*s, l = rnd(4,16)*px(s)*2, v = rnd(50,210);
    gh.strokeStyle = gray(v, 0.5); gh.lineWidth = rnd(1,2.2)*px(s)*2;
    gh.beginPath(); gh.moveTo(x,y); gh.lineTo(x+rnd(-1,1), y+l); gh.stroke();
    if(i%4 === 0){ g.strokeStyle = gray(v > 130 ? 245 : 150, 0.06); g.lineWidth = gh.lineWidth;
      g.beginPath(); g.moveTo(x,y); g.lineTo(x, y+l); g.stroke(); }
  }
}, 2.2, false);
// ---- muro: reboco desempenado contínuo e uniforme (100% seamless nas bordas) ----
const T_MURO = pbr(TB, 3.2, (g, gh, gr, s)=>{
  g.fillStyle = '#cac3b6'; g.fillRect(0,0,s,s);
  const wrapBlotch = (ctx, x, y, r, col) => {
    for(const ox of [-s, 0, s]) for(const oy of [-s, 0, s]){
      if(x+ox+r < 0 || x+ox-r > s || y+oy+r < 0 || y+oy-r > s) continue;
      const grd = ctx.createRadialGradient(x+ox, y+oy, 0, x+ox, y+oy, r);
      grd.addColorStop(0, col); grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd; ctx.fillRect(x+ox-r, y+oy-r, r*2, r*2);
    }
  };
  // Nuances muito sutis e toroidais (sem emenda) de reboco natural
  for(let i=0;i<55;i++) wrapBlotch(g, Math.random()*s, Math.random()*s, rnd(0.06,0.18)*s, rgb(155,148,136,rnd(0.014,0.032)));
  for(let i=0;i<35;i++) wrapBlotch(g, Math.random()*s, Math.random()*s, rnd(0.05,0.16)*s, rgb(228,223,213,rnd(0.014,0.028)));
  // Micro-granulação fina de areia do reboco na cor e no relevo
  specks(g, s, 18000, 0.4*px(s), 1.3*px(s), ()=> gray(rnd(165,215), 0.08));
  specks(gh, s, 42000, 0.45*px(s), 1.5*px(s), ()=> gray(rnd(88,168), 0.36));
  for(let i=0;i<40;i++){
    const cx = Math.random()*s, cy = Math.random()*s, r = rnd(35,110)*px(s), a0 = rnd(0,6);
    for(const ox of [-s, 0, s]) for(const oy of [-s, 0, s]){
      if(cx+ox+r < 0 || cx+ox-r > s || cy+oy+r < 0 || cy+oy-r > s) continue;
      gh.strokeStyle = gray(148, 0.08); gh.lineWidth = rnd(8,22)*px(s);
      gh.beginPath(); gh.arc(cx+ox, cy+oy, r, a0, a0+1.1); gh.stroke();
    }
  }
}, 1.1, false);
// ---- concreto (garagem, serviço, calçada): mosqueado, poros, marcas de desempenadeira ----
const T_CONC = pbr(TB, 2.0, (g, gh, gr, s)=>{
  g.fillStyle = '#a9a7a1'; g.fillRect(0,0,s,s);
  blotches(g, s, 110, 0.02, 0.12, ()=> gray(rnd(90,170), rnd(0.04,0.09)));
  specks(g, s, 4000, 0.5*px(s), 1.8*px(s), ()=> gray(rnd(50,90), 0.35));
  specks(gh, s, 4000, 0.5*px(s), 1.8*px(s), ()=> gray(20, 0.5));
  for(let i=0;i<50;i++){                                  // desempenadeira
    gh.strokeStyle = gray(170, 0.12); gh.lineWidth = rnd(10,30)*px(s);
    gh.beginPath(); gh.arc(Math.random()*s, Math.random()*s, rnd(40,160)*px(s), rnd(0,6), rnd(0,6)+1.2); gh.stroke();
  }
  blotches(gr, s, 80, 0.03, 0.14, ()=> gray(rnd(170,230), 0.25));
}, 1.4, true);
// ---- terra com grama rente (por baixo das lâminas instanciadas) ----
const T_GROUND = pbr(TS, 2.0, (g, gh, gr, s)=>{
  g.fillStyle = '#4f6e35'; g.fillRect(0,0,s,s);
  blotches(g, s, 60, 0.03, 0.12, ()=> rgb(110,92,58,rnd(0.10,0.25)));
  for(let i=0;i<16000;i++){
    const v = rnd(0.65,1.3), x = Math.random()*s, y = Math.random()*s;
    g.strokeStyle = rgb(70*v, 118*v, 48*v, 0.7); g.lineWidth = rnd(0.6,1.6)*px(s)*2;
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+rnd(-2,2), y-rnd(3,8)*px(s)*2); g.stroke();
  }
  specks(gh, s, 6000, 0.5, 2*px(s)*2, ()=> gray(rnd(60,200), 0.5));
}, 1.5, false);
// ---- telha portuguesa: capas abauladas com sombra de sobreposição ----
const T_ROOF = pbr(TS, 1.0, (g, gh, gr, s)=>{
  const cols = 5, rows = 3, w = s/cols, h = s/rows;
  for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
    const x = c*w, y = r*h, t = rnd(0.82, 1.10);
    const gc = g.createLinearGradient(x,0,x+w,0);
    gc.addColorStop(0, rgb(120*t,58*t,36*t)); gc.addColorStop(0.5, rgb(186*t,96*t,62*t)); gc.addColorStop(1, rgb(120*t,58*t,36*t));
    g.fillStyle = gc; g.fillRect(x,y,w,h);
    const gg = gh.createLinearGradient(x,0,x+w,0);
    gg.addColorStop(0, gray(50)); gg.addColorStop(0.5, gray(215)); gg.addColorStop(1, gray(50));
    gh.fillStyle = gg; gh.fillRect(x,y,w,h);
    g.fillStyle = rgb(40,16,8,0.40); g.fillRect(x, y+h*0.86, w, h*0.14);       // sombra da fiada de cima
    gh.fillStyle = gray(25); gh.fillRect(x, y+h*0.90, w, h*0.10);
  }
  blotches(g, s, 40, 0.02, 0.08, ()=> rgb(60,64,40,rnd(0.08,0.18)));          // limo / sujeira
}, 3.2, false);
// ---- veio de madeira p/ móveis (claro = carvalho, escuro = nogueira) ----
const T_OAK    = pbr(TS, 1.2, timber([188,143,95]), 0.78, true);
const T_WALNUT = pbr(TS, 1.2, timber([110,73,50]), 0.78, true);
const T_FABRIC = pbr(TS, 0.25, weave, 0.62, false);
const T_QUILT = pbr(TS, .445, (g,gh,gr,s)=>{
  weave(g,gh,gr,s);
  for(const [ctx,dark,light] of [[g,198,254],[gh,85,170]]){
    for(let i=-2;i<=2;i++) for(const sign of [-1,1]){
      const x=s*i/2;
      const line = ctx.createLinearGradient(x-.042*s,0,x+.042*s,0);
      line.addColorStop(0,gray(light,0)); line.addColorStop(.46,gray(dark,.66));
      line.addColorStop(.53,gray(dark,.78)); line.addColorStop(.65,gray(light,.51));
      line.addColorStop(1,gray(light,0));
      ctx.save(); ctx.transform(1,0,sign,1,0,0);
      ctx.fillStyle=line; ctx.fillRect(x-.042*s,0,.084*s,s); ctx.restore();
    }
  }
},1.6,false);
const T_ACCENT = pbr(TS,.21,(g,gh,gr,s)=>{
  weave(g,gh,gr,s);
  g.scale(s/256,s/256);
  for(let y=0;y<=256;y+=128) for(let x=0;x<=256;x+=128){
    for(const span of [26,44,54]){
      g.strokeStyle=span===44?'#f4debc':'#a85031'; g.lineWidth=span===44?6:3;
      g.beginPath(); g.moveTo(x-span,y); g.lineTo(x,y-span); g.lineTo(x+span,y);
      g.lineTo(x,y+span); g.closePath(); g.stroke();
    }
    g.fillStyle='#ffe1c6'; g.fillRect(x-6,y-6,12,12);
  }
},.74,false);
// ---- tapete de pelo ----
const T_RUG = pbr(TS, 0.5, (g, gh, gr, s)=>{
  g.fillStyle = gray(228); g.fillRect(0,0,s,s);
  specks(g, s, 14000, 0.5, 1.5*px(s)*2, ()=> gray(rnd(185,255), 0.6));
  specks(gh, s, 14000, 0.5, 1.5*px(s)*2, ()=> gray(rnd(40,220), 0.6));
}, 1.4, false);
// ---- tijolinho aparente (churrasqueira) ----
const T_BRICK = pbr(TS, 1.0, (g, gh, gr, s)=>{
  const rows = 16, cols = 5, h = s/rows, w = s/cols, m = Math.max(1.5, 7*px(s));
  g.fillStyle = '#cfc6b8'; g.fillRect(0,0,s,s);
  gh.fillStyle = gray(60); gh.fillRect(0,0,s,s);
  for(let r=0;r<rows;r++) for(let c=-1;c<=cols;c++){
    const x = c*w + (r%2 ? w/2 : 0) + m/2, y = r*h + m/2, t = rnd(0.8, 1.1);
    g.fillStyle = rgb(172*t, 86*t, 58*t); g.fillRect(x, y, w-m, h-m);
    gh.fillStyle = gray(rnd(180,215)); gh.fillRect(x, y, w-m, h-m);
  }
  specks(g, s, 3000, 0.5, 1.5, ()=> rgb(60,30,20,0.25));
  specks(gh, s, 3000, 0.5, 1.5, ()=> gray(rnd(80,200), 0.5));
}, 2.4, false);
// ---- granito preto com cristais ----
const T_GRANITE = pbr(TS, 0.6, (g, gh, gr, s)=>{
  g.fillStyle = '#2b2d31'; g.fillRect(0,0,s,s);
  const cols = ['#9c9a96','#5c5e63','#141518','#cfccc4','#3f4146'];
  specks(g, s, 12000, 0.5*px(s)*2, 1.8*px(s)*2, ()=> cols[(Math.random()*cols.length)|0]);
}, 0, false);
// ---- inox escovado ----
const T_BRUSH = pbr(TS, 0.5, (g, gh, gr, s)=>{
  g.fillStyle = gray(200); g.fillRect(0,0,s,s);
  gr.fillStyle = gray(95); gr.fillRect(0,0,s,s);
  for(let i=0;i<2200;i++){
    const y = Math.random()*s, v = rnd(165,240);
    g.fillStyle = gray(v, 0.35); g.fillRect(0, y, s, rnd(0.5,1.5));
    gr.fillStyle = gray(rnd(55,140), 0.4); gr.fillRect(0, y, s, rnd(0.5,1.5));
  }
}, 0, true);
// ---- pedra (pisantes) — o asfalto da rua é o T_ROAD, na seção da rua ----
const T_STONE = pbr(TS, 0.6, (g, gh, gr, s)=>{
  g.fillStyle = '#bcb5a5'; g.fillRect(0,0,s,s);
  blotches(g, s, 30, 0.05, 0.2, ()=> rgb(150,140,120,0.10));
  specks(g, s, 6000, 0.5, 1.6*px(s)*2, ()=> gray(rnd(90,220), 0.35));
  specks(gh, s, 6000, 0.5, 1.6*px(s)*2, ()=> gray(rnd(40,220), 0.5));
}, 1.4, false);
// ---- papel de parede infantil (nuvens + estrelas) ----
const T_KIDS = (()=>{
  const s = TS, c = cnv(s), g = c.getContext('2d');
  const grd = g.createLinearGradient(0,0,0,s);
  grd.addColorStop(0,'#bcdcf5'); grd.addColorStop(1,'#e6f2fb');
  g.fillStyle = grd; g.fillRect(0,0,s,s);
  const k = s/512;
  for(let i=0;i<9;i++){
    const x = Math.random()*s, y = rnd(s*0.05, s*0.85);
    g.fillStyle = 'rgba(255,255,255,.9)';
    [[-26,4,15],[-8,-6,20],[12,-4,18],[30,5,14]].forEach(([dx,dy,r])=>{
      g.beginPath(); g.arc(x+dx*k, y+dy*k, r*k, 0, 7); g.fill(); });
  }
  for(let i=0;i<44;i++){
    const x = Math.random()*s, y = Math.random()*s, r = rnd(3.5,7.5)*k;
    g.fillStyle = i%3 ? '#f6cf52' : '#f19aa8';
    g.beginPath();
    for(let j=0;j<10;j++){ const a = j*Math.PI/5 - Math.PI/2, rr = j%2 ? r*0.44 : r;
      g.lineTo(x+Math.cos(a)*rr, y+Math.sin(a)*rr); }
    g.closePath(); g.fill();
  }
  return tex(c, true, 1.2);
})();
// ---- tapete redondo colorido (UV 0..1 do disco) ----
const T_KIDRUG = (()=>{
  const c = cnv(256), g = c.getContext('2d');
  const cols = ['#b7805f','#ebd5ae','#839889','#f5e4c5','#cd995a','#faf2da'];
  for(let i=6;i>=1;i--){ g.fillStyle = cols[(6-i) % cols.length];
    g.beginPath(); g.arc(128,128,128*(i/6),0,7); g.fill(); }
  return tex(c, true);
})();
// ---- quadros abstratos ----
function artTex(pal){
  const c = cnv(768,512);
  landscape(c.getContext('2d'),pal);
  return tex(c, true);
}
const T_ART = [
  artTex(['#efe6d6','#c8734f','#33475a','#d9b26a','#8a9a7b']),
  artTex(['#1f2a33','#e0c08b','#9a4b3a','#5d7a8a']),
  artTex(['#f4f1ea','#2f5d7c','#e3a24a','#b9c7c9','#1d1f22']),
  artTex(['#d8dfe0','#6b8f71','#2e3b30','#e8d6a8']),
];
// ---- folha (recorte por alpha) e lâmina de grama ----
const T_LEAF = (()=>{
  const c = cnv(128), g = c.getContext('2d');
  g.clearRect(0,0,128,128);
  const grd = g.createLinearGradient(0,0,128,0);
  grd.addColorStop(0, '#d8e6c8'); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, '#cfdcbf');
  g.fillStyle = grd;
  g.beginPath(); g.moveTo(64, 4);
  g.bezierCurveTo(118, 34, 106, 98, 64, 124);
  g.bezierCurveTo(22, 98, 10, 34, 64, 4); g.fill();
  g.strokeStyle = 'rgba(90,110,60,.6)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(64,10); g.lineTo(64,120); g.stroke();
  g.lineWidth = 1.2;
  for(let i=0;i<5;i++){ const y = 30 + i*18;
    g.beginPath(); g.moveTo(64,y); g.lineTo(40,y-12); g.moveTo(64,y); g.lineTo(88,y-12); g.stroke(); }
  const t = tex(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
})();

// ------------------------------------------------------------
//  AO "assada": gradientes verticais (rodapé/teto) via uv1 = altura do mundo
//  e mapas por cômodo no piso/forro (cantos + pegada dos móveis).
//  aoMap só atenua a luz INDIRETA — sol e lâmpadas continuam diretos.
// ------------------------------------------------------------
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t*t*(3-2*t); };
function verticalAO(fn){
  const c = cnv(4, 512), g = c.getContext('2d');
  for(let py=0;py<512;py++){
    const y = (1 - py/511)*4 - 1;                // uv1.y = (y+1)/4  (flipY: topo do canvas = v 1)
    g.fillStyle = gray(fn(y)*255); g.fillRect(0, py, 4, 1);
  }
  const t = tex(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.channel = 1;
  return t;
}
const AO_WALL = verticalAO(y=> y < 0 ? 1 : y < 0.45 ? 0.58 + 0.42*smooth(y/0.45)
                         : y < 2.38 ? 1 : y <= H ? 1 - 0.30*smooth((y-2.38)/(H-2.38)) : 1);
const AO_SALA = verticalAO(y=> y < 0 ? 1 : y < 0.45 ? 0.58 + 0.42*smooth(y/0.45)
                         : y < H_SALA-0.32 ? 1 : y <= H_SALA ? 1 - 0.30*smooth((y-H_SALA+0.32)/0.32) : 1);
const AO_EXT  = verticalAO(y=> y < 0 ? 1 : y < 0.45 ? 0.62 + 0.38*smooth(y/0.45) : 1);   // fachada: só o pé
const AO_OBJ  = verticalAO(y=> y < -0.05 ? 1 : y < 0.32 ? 0.68 + 0.32*smooth((y+0.05)/0.37) : 1);

// ============================================================
//  CÉU (equiretangular com sol) + IBL
// ============================================================
// Na planta, +Z aponta para os fundos. No Three.js, ao olhar para -Z,
// +X fica à direita. Só convertemos Z na passagem da planta para a cena.
const sceneZ = z => -z;
const SUN_DIR = new THREE.Vector3(-10, 16, sceneZ(-21)).normalize();
const skyTex = (()=>{
  const W = HQ ? 2048 : 1024, Hh = W/2, c = cnv(W, Hh), g = c.getContext('2d');
  const grd = g.createLinearGradient(0,0,0,Hh);
  grd.addColorStop(0.00, '#15488a'); grd.addColorStop(0.31, '#3584cf');
  grd.addColorStop(0.46, '#96c6ed'); grd.addColorStop(0.500,'#f3ead7');
  grd.addColorStop(0.505,'#a69b86'); grd.addColorStop(0.62, '#867b66'); grd.addColorStop(1, '#5a5245');
  g.fillStyle = grd; g.fillRect(0,0,W,Hh);
  clouds(g,W,Hh);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
})();
scene.background = skyTex;
const PROBE_RES = HQ ? 128 : 64;
let hasIBL = false;
try {
  // Mesmo tamanho de cubo no exterior e nos cômodos evita recompilar os
  // materiais ao trocar o mapa de reflexão. O céu visível continua em alta.
  const skySample = cnv(4*PROBE_RES,2*PROBE_RES);
  skySample.getContext('2d').drawImage(skyTex.image,0,0,skySample.width,skySample.height);
  const skyLight = new THREE.CanvasTexture(skySample);
  skyLight.colorSpace = THREE.SRGBColorSpace;
  skyLight.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(skyLight).texture;
  skyLight.dispose();
  pmrem.dispose();
  hasIBL = true;
} catch(e){ /* sem IBL, as luzes diretas compensam */ }

// ------------------------------------------------------------
//  LUZES — sol com sombra + hemisfério baixo (o grosso do difuso vem do IBL/sondas)
// ------------------------------------------------------------
const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x7a6c58, hasIBL ? 0.22 : 1.1);
scene.add(hemi);
scene.add(new THREE.AmbientLight(0xffffff, hasIBL ? 0.03 : 0.35));
const sun = new THREE.DirectionalLight(0xffebcb, 3.65);
sun.target.position.set(5, 0, sceneZ(5));   // centro entre a casa e a rua
sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 30);
scene.add(sun); scene.add(sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(HQ ? 4096 : 1024, HQ ? 4096 : 1024);
// cobre o lote, a rua e os vizinhos imediatos (sombra das casas vizinhas na rua)
sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
sun.shadow.camera.top  =  27; sun.shadow.camera.bottom = -27;
sun.shadow.camera.near = 5;   sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 3;

// ------------------------------------------------------------
//  MATERIAIS (PBR)
// ------------------------------------------------------------
const std = o => new THREE.MeshStandardMaterial(o);
const withSet = (set, o) => Object.assign({ map:set.map, normalMap:set.normalMap || null,
  roughnessMap:set.roughnessMap || null }, o);

const matWall    = std(withSet(T_PLASTER, { roughness:0.92, normalScale:new THREE.Vector2(0.5,0.5), aoMap:AO_WALL }));
const matWallSala= matWall.clone(); matWallSala.aoMap = AO_SALA;                           // sombra do teto a 3,20
const matExt     = std(withSet(T_EXT,     { roughness:0.95, aoMap:AO_EXT }));
const matTileWall= std(withSet(T_BATHWL,  { roughness:1.0,  aoMap:AO_WALL }));
const matKids    = std({ map:T_KIDS, roughness:0.85, aoMap:AO_WALL });
const matMuro    = std(withSet(T_MURO,    { roughness:0.97, aoMap:AO_WALL }));
const matGable   = std(withSet(T_EXT,     { roughness:0.95, side:THREE.DoubleSide }));
const matTrim    = std({ color:0xf6f3ec, roughness:0.40, metalness:0.0, aoMap:AO_OBJ });   // rodapé/batente/caixilho
const matGlass   = std({ color:0x8297a0, roughness:0.055, metalness:0.38, transparent:true, opacity:0.12,
                         envMapIntensity:1.4, side:THREE.DoubleSide, depthWrite:false });
const matRoof    = std(withSet(T_ROOF,    { roughness:0.78 }));
const matClay    = std({ vertexColors:true, roughness:0.86, normalMap:T_MURO.normalMap });
const matFlashing= std({ color:0x3a3a37, roughness:0.42, metalness:0.56 });
const matBronze  = std({ color:0xc59a61, roughness:0.32, metalness:0.78 });
const matRidge   = std({ color:0x9a4f31, roughness:0.75 });
const matSoffit  = std({ color:0xeee8dc, roughness:0.8 });
const matWood    = std(withSet(T_OAK,     { roughness:0.55, aoMap:AO_OBJ }));
const matWoodDk  = std(withSet(T_WALNUT,  { roughness:0.50, aoMap:AO_OBJ }));
const matCedar   = std(withSet(T_OAK,     { color:0xd4b29a, roughness:0.70, aoMap:AO_OBJ }));
const matBasalt  = std(withSet(T_CONC,    { color:0x777771, roughness:0.81 }));
const matDoor    = std(withSet(T_OAK,     { color:0xf2e6d4, roughness:0.45, aoMap:AO_OBJ }));
const matCabinet = std({ color:0xf3f0e7, roughness:0.23, metalness:0.055, aoMap:AO_OBJ });   // laca branca
const matWhite   = std({ color:0xf7f7f4, roughness:0.08, metalness:0.0, aoMap:AO_OBJ });  // louça vitrificada
const matMetal   = std({ color:0xdfe3e8, roughness:0.12, metalness:1.0 });                 // cromado
const matSteel   = std(withSet(T_BRUSH,   { color:0xbac1c3, roughness:0.77, metalness:0.84, aoMap:AO_OBJ }));
const matDark    = std({ color:0x26292d, roughness:0.45, metalness:0.1, aoMap:AO_OBJ });
const matBlack   = std({ color:0x08090b, roughness:0.08, metalness:0.0 });                 // tela desligada
const matScreen  = std({ color:0x0c1520, roughness:0.15, emissive:0x6fa6d6, emissiveIntensity:0.55 });

const fabric = (c, o)=> std(withSet(T_FABRIC, Object.assign({ color:c, roughness:0.95, aoMap:AO_OBJ }, o)));
const matCush    = fabric(0x535448);
const matThrow   = fabric(0xc8734f);
const matQuilt   = std(withSet(T_QUILT,{color:0xfff5df,roughness:.96}));
const matBed     = fabric(0xf2f1ec);
const matSheet   = fabric(0xc6d1dd);
const matHead    = fabric(0xcab49a);
const matCurtain = fabric(0xe8e0d0, { side:THREE.DoubleSide });
const matKidCurt = fabric(0xe2ceaf, { side:THREE.DoubleSide });
const matGranite = std(withSet(T_GRANITE, { roughness:0.14, metalness:0.0, aoMap:AO_OBJ }));
const matSill    = std(withSet(T_GRANITE, { color:0xd8d2c8, roughness:0.25 }));            // soleira cinza-andorinha

const matStone   = std(withSet(T_STONE,   { roughness:0.9 }));
const matConcBox = std(withSet(T_CONC,    { roughness:1.0, aoMap:AO_OBJ }));
const matBrick   = std(withSet(T_BRICK,   { roughness:0.92, aoMap:AO_OBJ }));
const matSubway  = std(withSet(T_SUBWAY,  { roughness:1.0 }));
const matLamp    = std({ color:0xfff6e2, emissive:0xffe2b0, emissiveIntensity:2.2, roughness:0.4 });
const matTrunk   = std({ color:0x5d4330, roughness:0.95, aoMap:AO_OBJ });
const matPot     = std({ color:0xb8653d, roughness:0.85, aoMap:AO_OBJ });
const matSoil    = std({ color:0x3e3024, roughness:1.0 });
const matTire    = std({ color:0x18191b, roughness:0.9 });

const matArt     = T_ART.map(t=> std({ map:t, roughness:0.6 }));
const BOOKS = [0x8a3b32, 0x2f5d7c, 0xc9a24a, 0x3f6b46, 0x6b4d7a, 0xd8d0c0, 0x2b2f36]
  .map(c=> std({ color:c, roughness:0.7, aoMap:AO_OBJ }));

// ============================================================
//  GEOMETRIA — caixas com UV em METROS e quinas arredondadas
// ============================================================
// caixa arredondada (mesmo algoritmo do RoundedBoxGeometry dos exemplos do three)
function roundedBox(sx, sy, sz, r, seg){
  const n = seg*2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const pos = g.attributes.position, nor = g.attributes.normal;
  const bx = sx/2 - r, by = sy/2 - r, bz = sz/2 - r, half = 0.5/n;
  const v = new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    v.set(x - Math.sign(x)*half, y - Math.sign(y)*half, z - Math.sign(z)*half).normalize();
    pos.setXYZ(i, bx*Math.sign(x) + v.x*r, by*Math.sign(y) + v.y*r, bz*Math.sign(z) + v.z*r);
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = nor.needsUpdate = true;
  return mapBox(g, sx, sy, sz);
}
const _geo = {};
function boxGeo(sx, sy, sz, r, seg){
  r = Math.min(r || 0, sx/2, sy/2, sz/2) - 0.0002;
  if(r < 0.0015){ r = 0; seg = 0; }
  seg = seg || 1;
  const k = sx.toFixed(3)+'|'+sy.toFixed(3)+'|'+sz.toFixed(3)+'|'+r.toFixed(4)+'|'+seg;
  return _geo[k] || (_geo[k] = r ? roundedBox(sx, sy, sz, r, seg) : mapBox(new THREE.BoxGeometry(sx,sy,sz), sx, sy, sz));
}

const world = new THREE.Group();
scene.add(world);

// colisores AABB no plano XZ
const colliders = [];
const interactiveDoors = [];
const movingParts = [], aimWalls = [];
function addCollider(minx,maxx,minz,maxz){ const c={minx,maxx,minz,maxz,active:true}; colliders.push(c); return c; }
// pegadas no chão (alimentam a AO de contato dos pisos)
const footprints = [];
function addFoot(x0,x1,z0,z1,h){ if(h > 0.04 && (x1-x0) > 0.012 && (z1-z0) > 0.012) footprints.push({x0,x1,z0,z1,h}); }

function box(cx,cy,cz,sx,sy,sz,mat,collide,r,seg){
  const soft = mat.map === T_FABRIC.map || mat.map === T_ACCENT.map || mat === matQuilt;
  const cushioned = soft && r >= 0.019 && Math.min(sx,sy,sz)>=0.039;
  const geo = cushioned ? upholstery(sx,sy,sz,Math.min(r,sx/2,sy/2,sz/2),HQ) : boxGeo(sx,sy,sz,r,seg);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(cx,cy,cz);
  m.castShadow = true; m.receiveShadow = true;
  world.add(m);
  if(collide) addCollider(cx-sx/2, cx+sx/2, cz-sz/2, cz+sz/2);
  if(cy - sy/2 < 0.12 && cy + sy/2 > 0.02) addFoot(cx-sx/2, cx+sx/2, cz-sz/2, cz+sz/2, cy+sy/2);
  return m;
}

// cômodo (chave da sonda) que contém o ponto, com tolerância "margin"
function roomKeyAt(x, z, margin){
  let best = null, bd = 1e9;
  for(const r of INDOOR){
    const d = Math.max(r.x0-x, 0, x-r.x1, r.z0-z, z-r.z1);
    if(d <= margin && d < bd){ bd = d; best = r.k; }
  }
  return best ? PROBE[best] : null;
}

// ============================================================
//  PAREDES — cada face é uma meia-parede com o material do lado em que está
//  (reboco, azulejo, papel infantil ou fachada), cortada nos limites de cômodo
//  pra cada pedaço pegar a sonda de luz certa. Rodapé, batente, caixilho,
//  peitoril e soleira saem sozinhos.
// ============================================================
const WALL_Y0 = -0.12;
const BB_H = 0.10, BB_P = 0.014;   // rodapé: altura e saliência
const FR_P = 0.025, FR_W = 0.06;   // batente/caixilho: saliência e largura

function buildWall(x0,z0,x1,z1,h,ops,yb){
  const Y0 = yb === undefined ? WALL_Y0 : yb;
  const horiz = (x1-x0) >= (z1-z0);
  const len  = horiz ? x1-x0 : z1-z0;
  const base = horiz ? x0 : z0;
  const T    = horiz ? z1-z0 : x1-x0;
  const mid  = horiz ? (z0+z1)/2 : (x0+x1)/2;
  const house = h > 2.5;
  const cuts = house ? [...new Set(INDOOR.flatMap(r=> horiz ? [r.x0, r.x1] : [r.z0, r.z1]))]
    .map(v=> v-base).filter(v=> v > 0.01 && v < len-0.01).sort((a,b)=>a-b) : [];

  function piece(s,e,y0,y1,mat,collide,thick,off,room,shadow){
    if(e-s <= 0.002 || y1-y0 <= 0.002) return;
    const c = (s+e)/2, L = e-s, cy = (y0+y1)/2, sy = y1-y0, th = thick === undefined ? T : thick;
    const cross = mid + (off || 0);
    let cx,cz,sx,sz;
    if(horiz){ cx=base+c; cz=cross; sx=L; sz=th; } else { cz=base+c; cx=cross; sz=L; sx=th; }
    const m = new THREE.Mesh(boxGeo(sx,sy,sz), mat);
    m.position.set(cx,cy,cz);
    m.castShadow = shadow !== false; m.receiveShadow = true;
    if(room !== undefined) m.userData.room = room;
    if(collide && mat!==matGlass) aimWalls.push(new THREE.Box3(
      new THREE.Vector3(cx-sx/2,y0,-cz-sz/2),new THREE.Vector3(cx+sx/2,y1,-cz+sz/2)));
    world.add(m);
    if(collide && y0 < 1.7 && y1 > 0.15) addCollider(cx-sx/2,cx+sx/2,cz-sz/2,cz+sz/2);
  }
  const sideRoom = (sc, side)=>{
    const a = base + sc, b = mid + side*T/4;
    return horiz ? roomKeyAt(a, b, 0.12) : roomKeyAt(b, a, 0.12);
  };
  const matFor = room => room === null ? matExt
    : (room === 'wcsocial' || room === 'wcsuite') ? matTileWall
    : room === 'dorm2' ? matKids : room === 'sestar' ? matWallSala : matWall;
  // pedaço de parede dentro do bloco da sala -> sobe até H_SALA
  const tallAt = sc => house && (horiz ? inSala(base+sc, mid) : inSala(mid, base+sc));
  // alvenaria: duas meias-paredes (uma por face), cortadas nos limites de cômodo.
  // y1 === 'top' = até o topo da parede (H ou H_SALA, conforme o pedaço).
  function slab(s, e, y0, y1, collide, skirt){
    if(!house){ piece(s, e, y0, y1 === 'top' ? h : y1, matMuro, collide, T, 0, null); return; }
    const pts = [s, ...cuts.filter(c=> c > s+0.005 && c < e-0.005), e];
    for(let i=0;i<pts.length-1;i++){
      const a = pts[i], b = pts[i+1];
      const top = y1 === 'top' ? (tallAt((a+b)/2) ? H_SALA : h) : y1;
      for(const side of [-1, 1]){
        const room = sideRoom((a+b)/2, side);
        // Recorte só na metade interna da alvenaria, preservando a fachada.
        const social=room==='wcsocial' && x0===2.15 && !horiz && side===1;
        const suite=room==='wcsuite' && z0===15.74 && horiz && side===-1;
        if((social || suite) && y0<0 && top===(social?1.5:1.1)){
          const low=social?1.02:.71, high=low+.31;
          const left=(social?9.00:2.54)-base,right=(social?9.88:4.36)-base;
          piece(a,b,y0,low,matTileWall,true,T/2,side*T/4,room);
          piece(a,b,high,top,matTileWall,false,T/2,side*T/4,room);
          piece(a,Math.min(left,b),low,high,matTileWall,false,T/2,side*T/4,room);
          piece(Math.max(right,a),b,low,high,matTileWall,false,T/2,side*T/4,room);
          continue;
        }
        if(top > h + 0.01 && room !== 'sestar'){
          // lado de fora da sala: até o forro do cômodo vizinho é parede dele,
          // acima disso fica exposto por cima do telhado vizinho -> acabamento de fachada
          piece(a, b, y0, h, matFor(room), collide, T/2, side*T/4, room);
          piece(a, b, Math.max(y0, h), top, matExt, false, T/2, side*T/4, null);
        } else piece(a, b, y0, top, matFor(room), collide, T/2, side*T/4, room);
        if(skirt && room && room !== 'wcsocial' && room !== 'wcsuite')
          piece(a, b, 0.004, BB_H, matTrim, false, BB_P, side*(T/2+BB_P/2), room, false);
      }
    }
  }
  // canto arredondado de um vão (quarto de círculo vazado), uma peça por face da parede
  function archCorner(o, left){
    if(!horiz) return;                        // só usado em parede paralela a x
    const r = o.arch, yT = o.y1;
    const u = base + (left ? o.s : o.e);      // face do vão, em x de mundo
    const sh = new THREE.Shape();
    if(left){
      sh.moveTo(u, yT - r); sh.lineTo(u, yT + 0.002); sh.lineTo(u + r, yT + 0.002);
      sh.absarc(u + r, yT - r, r, Math.PI/2, Math.PI, false);
    } else {
      sh.moveTo(u, yT - r); sh.lineTo(u, yT + 0.002); sh.lineTo(u - r, yT + 0.002);
      sh.absarc(u - r, yT - r, r, Math.PI/2, 0, true);
    }
    for(const side of [-1, 1]){
      const room = sideRoom(left ? o.s + 0.05 : o.e - 0.05, side);
      const g = new THREE.ExtrudeGeometry(sh, { depth:T/2, bevelEnabled:false, curveSegments:16 });
      const m = new THREE.Mesh(g, matFor(room));
      m.position.z = mid + (side < 0 ? -T/2 : 0);
      m.castShadow = m.receiveShadow = true;
      m.userData.room = room;
      world.add(m);
    }
  }

  const norm = (ops||[]).map(o=>{
    const c = o.at - base;
    return { s:Math.max(0,c-o.w/2), e:Math.min(len,c+o.w/2), y0:o.y0, y1:o.y1, glass:!!o.glass, arch:o.arch||0, open:!!o.open };
  }).sort((a,b)=>a.s-b.s);

  // Anti-z-fighting (BUILD 19): batente/caixilho avançam 3 mm pra dentro do vão e
  // descem 3 mm abaixo da verga, cobrindo a face da alvenaria em vez de dividir o
  // mesmo plano com ela; soleira fica 7 mm acima do piso (antes era 1 mm = piscava).
  const IN = 0.003, SOL = 0.012;
  let cur = 0;
  for(const o of norm){
    slab(cur, o.s, Y0, 'top', true, true);
    if(o.y0 > 0.002) slab(o.s, o.e, Y0, o.y0, true, false);         // peitoril
    slab(o.s, o.e, o.y1, 'top', false, false);                      // verga

    if(o.glass && o.y0 > 0.002){
      // JANELA de correr: duas folhas com caixilho, marco, peitoril de granito
      const mx = (o.s+o.e)/2;
      // Cada folha ocupa metade do caixilho, sem duas camadas de vidro sobrepostas.
      piece(o.s, mx, o.y0, o.y1, matGlass, true, .008, -.025, null, false);
      piece(mx, o.e, o.y0, o.y1, matGlass, true, .008, .025, null, false);
      piece(o.s-FR_W, o.s+IN, o.y0-0.03, o.y1+0.03, matTrim, false, T+2*FR_P, 0, undefined, false);
      piece(o.e-IN, o.e+FR_W, o.y0-0.03, o.y1+0.03, matTrim, false, T+2*FR_P, 0, undefined, false);
      piece(o.s-FR_W, o.e+FR_W, o.y1-IN, o.y1+0.05, matTrim, false, T+2*FR_P, 0, undefined, false);
      piece(o.s-0.06, o.e+0.06, o.y0-0.03, o.y0+0.004, matSill, false, T+0.08, 0, undefined, false);
      piece(o.s+IN, o.e-IN, o.y0+0.004, o.y0+0.035, matTrim, false, 0.09, 0, undefined, false); // trilho
      piece(mx-0.025, mx+0.025, o.y0+0.035, o.y1-0.035, matTrim, false, 0.075, 0, undefined, false);
      piece(o.s+IN, o.e-IN, o.y1-0.035, o.y1-IN, matTrim, false, 0.09, 0, undefined, false);
    } else if(o.glass){
      // porta de correr de vidro de 2 folhas em trilhos paralelos (suíte e cozinha -> quintal)
      const mx = (o.s+o.e)/2;
      piece(o.s-FR_W, o.s+IN, 0, o.y1+0.03, matTrim, false, T+2*FR_P, 0, undefined, false);
      piece(o.e-IN, o.e+FR_W, 0, o.y1+0.03, matTrim, false, T+2*FR_P, 0, undefined, false);
      piece(o.s-FR_W, o.e+FR_W, o.y1-IN, o.y1+0.05, matTrim, false, T+2*FR_P, 0, undefined, false);
      // Trilhos inferior e superior (duplos) + soleira
      piece(o.s+IN, o.e-IN, SOL, 0.04, matTrim, false, 0.11, 0, undefined, false);
      piece(o.s+IN, o.e-IN, o.y1-0.032, o.y1-IN, matTrim, false, 0.11, 0, undefined, false);
      piece(o.s, o.e, WALL_Y0, SOL, matSill, false, T, 0, undefined, false);

      const matDoorTrim = matTrim.clone(); matDoorTrim.aoMap = null;
      const matDoorMetal = matMetal.clone(); matDoorMetal.aoMap = null;
      const span = o.e - o.s;
      const leafW = span / 2 + 0.012; // leve encontro central quando fechadas
      const leafH = o.y1 - 0.068;
      // Cada folha corre para o seu lado (esquerda e direita), deixando ~14 cm + puxador à mostra no trilho.
      const slideDist = Math.max(0.25, leafW - 0.14);
      const makeSlidingLeaf = (uCenter, trackOff, handleSide) => {
        const g = new THREE.Group();
        const wx = horiz ? base + uCenter : mid + trackOff;
        const wz = horiz ? mid + trackOff : base + uCenter;
        g.position.set(wx, 0.04, wz);
        const addPart = (su, sy, sv, pu, py, pv, mat) => {
          const sx = horiz ? su : sv, sz = horiz ? sv : su;
          const px = horiz ? pu : pv, pz = horiz ? pv : pu;
          const m = new THREE.Mesh(boxGeo(sx, sy, sz, 0.003, 1), mat);
          m.position.set(px, py, pz);
          m.castShadow = mat !== matGlass;
          m.receiveShadow = true;
          m.userData.noMerge = true;
          g.add(m);
        };
        const f = 0.046, th = 0.032;
        // Moldura perimetral da folha de correr
        addPart(f, leafH, th, -leafW/2 + f/2, leafH/2, 0, matDoorTrim);
        addPart(f, leafH, th,  leafW/2 - f/2, leafH/2, 0, matDoorTrim);
        addPart(leafW - 2*f, f, th, 0, f/2, 0, matDoorTrim);
        addPart(leafW - 2*f, f, th, 0, leafH - f/2, 0, matDoorTrim);
        // Painel de vidro translúcido
        addPart(leafW - 2*f, leafH - 2*f, 0.010, 0, leafH/2, 0, matGlass);
        // Puxador vertical nos dois lados perto do encontro central
        const hu = handleSide * (leafW/2 - 0.075);
        for(const s of [-1, 1]){
          addPart(0.014, 0.28, 0.014, hu, 1.02, s * 0.030, matDoorMetal);
          for(const dy of [-0.11, 0.11]) addPart(0.014, 0.014, 0.020, hu, 1.02 + dy, s * 0.019, matDoorMetal);
        }
        world.add(g);
        return g;
      };
      // Folha esquerda [s .. mx] corre para -u; folha direita [mx .. e] corre para +u.
      const leftClosedU  = o.s + leafW / 2;
      const rightClosedU = o.e - leafW / 2;
      const leftOpenU    = leftClosedU - slideDist;
      const rightOpenU   = rightClosedU + slideDist;
      const leftLeaf  = makeSlidingLeaf(o.open ? leftOpenU  : leftClosedU,  -0.018, +1);
      const rightLeaf = makeSlidingLeaf(o.open ? rightOpenU : rightClosedU, +0.018, -1);

      const doorCol = horiz
        ? addCollider(base + o.s, base + o.e, z0, z1)
        : addCollider(x0, x1, base + o.s, base + o.e);
      doorCol.active = !o.open;
      interactiveDoors.push({
        horiz, plane: mid, u0: base + o.s, u1: base + o.e, y0: SOL, y1: o.y1,
        leftLeaf, rightLeaf,
        leftClosed: base + leftClosedU,   leftOpen: base + leftOpenU,
        rightClosed: base + rightClosedU, rightOpen: base + rightOpenU,
        col: doorCol, target: o.open ? 1 : 0, t: o.open ? 1 : 0
      });
    } else if(house){
      piece(o.s, o.e, WALL_Y0, SOL, matSill, false, T, 0, undefined, false);             // soleira
      if(o.arch){
        archCorner(o, true); archCorner(o, false);
      } else if(o.e-o.s < 2.6){
        piece(o.s-FR_W, o.s+IN, 0, o.y1+FR_W, matTrim, false, T+2*FR_P, 0, undefined, false);
        piece(o.e-IN, o.e+FR_W, 0, o.y1+FR_W, matTrim, false, T+2*FR_P, 0, undefined, false);
        piece(o.s-FR_W, o.e+FR_W, o.y1-IN, o.y1+FR_W, matTrim, false, T+2*FR_P, 0, undefined, false);
      }
    }
    cur = o.e;
  }
  slab(cur, len, Y0, 'top', true, true);
}

for(const w of WALLS) buildWall(w[0],w[1],w[2],w[3],w[4],w[5],w[6]);

// ============================================================
//  PISOS / FORROS / TERRENO
// ============================================================

// quadrilátero com 4 alturas (rampa, calçada inclinada, rua). UV em metros.
function quad(x0,z0,x1,z1, y00,y10,y01,y11, mat){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    x0,y00,z0,  x1,y10,z0,  x0,y01,z1,  x1,y11,z1 ], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([ x0,z0, x1,z0, x0,z1, x1,z1 ], 2));
  g.setIndex([0,2,1, 1,2,3]);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; world.add(mesh);
  return mesh;
}
// Calçada: -0,02 no canto oeste, -0,30 no portão da garagem, -0,75 no portão social,
// -1,10 no canto leste -> rampa quase linear ao longo de x.
const sideY = x => -0.02 - 0.108*x;
const CALC = 2.00;
function garageApronY(x,z){
  return THREE.MathUtils.lerp(lotY(15)+.031,sideY(x)+.01,(z-OPP_Z)/2);
}
// Somente o corredor entre o portão e a porta da sala é rebaixado.
const yard = ROOMS.find(r=>r.k==='yard');
const entry = {
  x:socialGate.at, width:1.22, gateEnd:0.19, first:0.72, door:yard.z1,
  count:5, run:0.26, bottom:sideY(socialGate.at), top:0.006
};
const entryLeft = entry.x-entry.width/2, entryRight = entry.x+entry.width/2;
const entryRise = (entry.top-entry.bottom)/entry.count;
const entrySteps = Array.from({length:entry.count},(_,i)=>{
  const z = entry.first+i*entry.run;
  return { z, end:i===entry.count-1 ? entry.door : z+entry.run, y:entry.bottom+(i+1)*entryRise };
});
const overEntry = (x,z) => x>=entryLeft && x<=entryRight && z>=0 && z<=entry.door;

// A laje e o piso do jardim deixam o recorte livre até a cota do passeio.
box(5,-0.65,(entry.door+ZMAX)/2,10,0.50,ZMAX-entry.door,matConcBox,false);
for(const [left,right] of [[0,entryLeft],[entryRight,10]]){
  box((left+right)/2,-0.65,entry.door/2,right-left,0.50,entry.door,matConcBox,false);
}
const matCalc = std(withSet(T_CONC, { color:0xe4dfd4, roughness:1.0 }));

// ============================================================
//  RUA (BUILD 20): leito de 7 m em asfalto gasto (remendos, trincas, manchas
//  de óleo), sarjetas, guias de 15 cm, calçadas de concreto com juntas nos
//  dois lados, sem faixa central. Tudo acompanha o declive (sideY).
// ============================================================
const roadY = x => sideY(x) - 0.15;
const ST_Z0 = -9.0, OPP_Z = -11.0;           // borda do leito do outro lado · alinhamento dos lotes da frente
const RX0 = -17, RX1 = 85;
const T_ROAD = pbr(TB, 12, (g, gh, gr, s)=>{
  g.fillStyle = '#605d55'; g.fillRect(0,0,s,s);
  gr.fillStyle = gray(220); gr.fillRect(0,0,s,s);
  blotches(g, s, 60, 0.02, 0.10, ()=> gray(rnd(40,95), rnd(0.10,0.25)));
  for(let i=0;i<12;i++){                                     // remendos
    const x = Math.random()*s, y = Math.random()*s, w = rnd(0.03,0.12)*s, h = rnd(0.03,0.09)*s, v = Math.random() < 0.5 ? 50 : 84;
    wrapRect(s, x, y, w, h, (X,Y,W,Hh)=>{
      g.fillStyle = gray(v, .27); g.fillRect(X,Y,W,Hh);
      gh.strokeStyle = gray(50); gh.lineWidth = 2*px(s); gh.strokeRect(X,Y,W,Hh);
    });
  }
  specks(g, s, 90000, 0.3*px(s), 1.6*px(s), ()=> gray(rnd(40,150), 0.44));     // agregado
  specks(gh, s, 48000, 0.4*px(s), 1.3*px(s), ()=> gray(rnd(60,210), 0.5));
  for(let i=0;i<30;i++){                                     // trincas
    let x = Math.random()*s, y = Math.random()*s;
    g.strokeStyle = 'rgba(20,20,22,.31)'; gh.strokeStyle = gray(10);
    g.lineWidth = gh.lineWidth = rnd(1, 2.5)*px(s);
    g.beginPath(); gh.beginPath(); g.moveTo(x,y); gh.moveTo(x,y);
    for(let k=0;k<8;k++){ x += rnd(-30,30)*px(s); y += rnd(-30,30)*px(s); g.lineTo(x,y); gh.lineTo(x,y); }
    g.stroke(); gh.stroke();
  }
  blotches(g, s, 14, 0.008, 0.03, ()=> 'rgba(12,12,15,.40)');   // manchas de óleo
  blotches(gr, s, 40, 0.02, 0.10, ()=> gray(rnd(150,240), 0.3));
}, 0.32, true);
const T_SIDE = pbr(TS, 1.5, (g, gh, gr, s)=>{
  g.fillStyle = '#cdc7bb'; g.fillRect(0,0,s,s);
  blotches(g, s, 40, 0.04, 0.2, ()=> gray(rnd(150,215), 0.08));
  specks(g, s, 5000, 0.5, 1.4*px(s)*2, ()=> gray(rnd(100,190), 0.35));
  specks(gh, s, 5000, 0.5, 1.4*px(s)*2, ()=> gray(rnd(40,220), 0.5));
  const j = Math.max(2, 5*px(s)*2);                          // junta de dilatação a cada 1,50
  g.fillStyle = 'rgba(70,66,60,.43)'; g.fillRect(0,0,s,j); g.fillRect(0,0,j,s);
  gh.fillStyle = gray(20); gh.fillRect(0,0,s,j); gh.fillRect(0,0,j,s);
  blotches(g, s, 8, 0.03, 0.1, ()=> 'rgba(60,55,45,.12)');
}, 2.0, false);
// chapa/lambri vertical de portão (cinza claro: a cor vem do material)
const T_GATE = pbr(TS, 1.0, (g, gh, gr, s)=>{
  const n = 10, w = s/n;
  for(let i=0;i<n;i++){
    const gg = g.createLinearGradient(i*w,0,(i+1)*w,0);
    gg.addColorStop(0, gray(150)); gg.addColorStop(0.5, gray(228)); gg.addColorStop(1, gray(165));
    g.fillStyle = gg; g.fillRect(i*w, 0, w, s);
    const hh = gh.createLinearGradient(i*w,0,(i+1)*w,0);
    hh.addColorStop(0, gray(40)); hh.addColorStop(0.15, gray(200)); hh.addColorStop(0.85, gray(200)); hh.addColorStop(1, gray(40));
    gh.fillStyle = hh; gh.fillRect(i*w, 0, w, s);
  }
}, 2.5, false);
const decal = m => Object.assign(m, { polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 });
const matSide   = std(withSet(T_SIDE, {color:0xc3bdb3,roughness:0.95}));
const matCurb   = std(withSet(T_CONC, { color:0xdcd7cd, roughness:1.0, side:THREE.DoubleSide }));
const matRoad   = std(withSet(T_ROAD, { roughness:1.0 }));
const matGutter = decal(std(withSet(T_CONC, { color:0xc2bdb2, roughness:1.0 })));

const flat = (x0,z0,x1,z1,yf,mat)=> quad(x0,z0,x1,z1, yf(x0),yf(x1),yf(x0),yf(x1), mat);
// Poeira acumulada ao longo da sarjeta. Largura variável e grãos em escala de centímetros.
function gutterDust(){
  const c=cnv(2048,128), g=c.getContext('2d'), pixels=g.createImageData(c.width,c.height);
  let seed=2389;
  const noise=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let x=0;x<c.width;x++){
    const t=x/c.width*Math.PI*2;
    const spread=27+11*Math.sin(3*t)+7*Math.sin(8*t)+4*Math.sin(27*t)+3*Math.cos(53*t)+noise()*9;
    for(let y=0;y<128;y++){
      const i=4*(y*c.width+x),grain=noise(),v=122+grain*101;
      const fade=Math.max(0,1-y/(spread*(1+noise()*.94)));
      pixels.data.set([v,v*.89,v*.71,fade*(65+grain*134)],i);
    }
  }
  g.putImageData(pixels,0,0);
  const map=tex(c,true);
  map.wrapT=THREE.ClampToEdgeWrapping;
  return std({map,roughness:1,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
}
const dust=gutterDust();
for(const {z} of streets){
  const a=z-3.5,b=z+3.5;
  flat(RX0,a,RX1,b,roadY,matRoad);
  for(const [edge,sign] of [[a,-1],[b,1]]){
    flat(RX0,Math.min(edge,edge+sign*2),RX1,Math.max(edge,edge+sign*2),sideY,matSide);
    quad(RX0,edge,RX1,edge,sideY(RX0),sideY(RX1),roadY(RX0),roadY(RX1),matCurb);
    flat(RX0,Math.min(edge,edge-sign*.26),RX1,Math.max(edge,edge-sign*.26),x=>roadY(x)+.003,matGutter);
    if(z===-5.5){
      const strip=flat(RX0,Math.min(edge,edge-sign*1.28),RX1,Math.max(edge,edge-sign*1.28),x=>roadY(x)+.006,dust);
      const {position,uv}=strip.geometry.attributes;
      for(let i=0;i<4;i++)uv.setXY(i,position.getX(i)/(sign>0?18:21),1-Math.abs(position.getZ(i)-edge)/1.28);
    }
  }
}
streetscape({world,road:matRoad,curb:matCurb,paving:matSide,gutter:matGutter,soil:std(withSet(T_GROUND,{color:0xe2c584,roughness:1})),sideY,roadY});
// Serras e pastos ondulados reais de Divinolândia ao redor do bairro (com textura de pasto + relevo suave)
function terrainHeight(x,z){
  const inTownX = Math.max(0, Math.abs(x - 16) - 44);
  const inTownZ = Math.max(0, Math.abs(z - 14) - 36);
  const d = Math.hypot(inTownX, inTownZ);
  const blend = Math.min(1, Math.max(0, d-42) / 39);
  const wave = Math.sin(x*0.028 + 0.7)*Math.cos(z*0.024 - 0.4)*8.5
             + Math.sin(x*0.062 - z*0.048)*3.8
             + Math.cos(x*0.017 + z*0.021)*10.0;
  // A mata (-X) sobe suavemente e de forma orgânica atrás da curva da R. São Simão Pedro
  const baseY=sideY(Math.max(-54,Math.min(99,x)))-.54;
  const ridge=THREE.MathUtils.smoothstep(x,104,153)*(13+wave*.46)+THREE.MathUtils.smoothstep(x,142,184)*(12+wave*.51);
  return baseY+ridge+blend*blend*(3+Math.max(0,wave)*.42)+THREE.MathUtils.smoothstep(-x,57,96)*(6+wave*.33);
}
(function buildDivinolandiaHills(){
  const g = new THREE.PlaneGeometry(400,400,80,80);
  g.rotateX(-Math.PI/2);
  const p = g.attributes.position, uv = g.attributes.uv, col = [];
  const c = new THREE.Color();
  for(let i = 0; i < p.count; i++){
    const x = p.getX(i), z = p.getZ(i);
    uv.setXY(i, x * 0.08, z * 0.08);
    const h=terrainHeight(x,z);
    p.setY(i, h);
    const n = 0.5 + 0.5 * Math.sin(x*0.085 + z*0.065) * Math.cos(x*0.04 - z*0.05);
    c.setHSL(0.24 + n*0.045, 0.28 + n*0.14, 0.34 + n*0.10);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, std({ map: T_GROUND.map, vertexColors: true, roughness: 0.98 }));
  m.receiveShadow = true; m.userData.noMerge = true; m.userData.room = null;
  world.add(m);
})();

// pisos por cômodo — material definitivo (com AO) é montado depois dos móveis
const FLOORSET = {
  wood    : { set:T_WOOD,  rough:1.0 },
  tile    : { set:T_BATHFL,rough:1.0 },
  tileBig : { set:T_PORC,  rough:1.0 },
  paving  : { set:tileSet(TB,1.8,2,2,[184,176,162],'#877f72',{grout:3,rough:58,speck:6200}),rough:.94 },
  concrete: { set:T_CONC,  rough:1.0, color:0xd6d2c8 },
  grass   : { set:T_GROUND,rough:1.0 },
};
function floorGeo(w, d){
  const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv;
  g.setAttribute('uv1', uv.clone());                       // 0..1 -> mapa de AO do cômodo
  for(let i=0;i<uv.count;i++) uv.setXY(i, uv.getX(i)*w, uv.getY(i)*d);   // metros
  return g;
}
const floorMeshes = [], ceilMeshes = [], lampSpots = [];
const floorAreas = ROOMS.flatMap(r=>r===yard ? [{...yard,x1:entryLeft},{...yard,x0:entryRight}] : [r]);
for(const r of floorAreas){
  const w = r.x1-r.x0, d = r.z1-r.z0, f = FLOORSET[r.f];
  if(r.slope){
    const [ya, yb] = r.slope;
    const m = quad(r.x0,r.z0, r.x1,r.z1, ya+0.005,ya+0.005, yb+0.005,yb+0.005,
      std(withSet(f.set, { color:f.color || 0xffffff, roughness:f.rough })));
    m.userData.noMerge = true;
    continue;
  }
  const floor = new THREE.Mesh(floorGeo(w, d), matCalc);
  floor.rotation.x = -Math.PI/2;
  floor.position.set((r.x0+r.x1)/2, r.fy + 0.005, (r.z0+r.z1)/2);
  floor.receiveShadow = true; floor.userData.noMerge = true;
  world.add(floor); floorMeshes.push({ mesh:floor, r });
  if(r.indoor){
    const ch = r.ch || CEIL;                 // pé-direito do cômodo (sala = 3,20)
    const ceil = new THREE.Mesh(floorGeo(w, d), matCalc);
    ceil.rotation.x = Math.PI/2;
    ceil.position.set((r.x0+r.x1)/2, ch-0.01, (r.z0+r.z1)/2);
    ceil.receiveShadow = true; ceil.userData.noMerge = true;
    world.add(ceil); ceilMeshes.push({ mesh:ceil, r });
    const cx = (r.x0+r.x1)/2, cz = (r.z0+r.z1)/2;
    if(r.k==='jantar'||r.k==='sestar'||r.k==='suite'){
      lampSpots.push(new THREE.Vector3(cx,ch-.47,sceneZ(cz)));
      continue;
    }
    // plafon: aro + difusor leitoso
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.035,28), matTrim);
    ring.position.set(cx, ch-0.028, cz); world.add(ring);
    const dif = new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,0.012,28), matLamp);
    dif.position.set(cx, ch-0.05, cz); world.add(dif);
    lampSpots.push(new THREE.Vector3(cx, ch-0.22, sceneZ(cz)));
  }
}

// ============================================================
//  TELHADO DE DUAS ÁGUAS (telha cerâmica, 35%), cumeeira paralela à rua.
//  Beiral baixo de 0,80: a telha encosta no topo da parede (2,70) e desce até
//  2,42 na ponta — exatamente as "projeções de beiral" da planta.
//  Oitões (empenas) fecham as pontas sobre as paredes.
// ============================================================
const PITCH = 0.35, ROOF_T = 0.05;
// Cada água é definida pela CUMEEIRA (zc, yR); as pontas z0/z1 saem dela pela inclinação.
// Assim vários pedaços do mesmo telhado (cortados em x) mantêm a cumeeira contínua.
// BUILD 20: cada água = placa de telha + forro do beiral (2 malhas de material único,
// entram na fusão — antes era 1 malha multi-material = 6 draw calls por água).
function pitchedRoof(x0, x1, z0, z1, zc, yR, gables, gBase, gMat){
  const th = Math.atan(PITCH), c = Math.cos(th), s = Math.sin(th);
  const yS = yR - PITCH*(zc - z0), yN = yR - PITCH*(z1 - zc);
  const GB = gBase === undefined ? H : gBase;
  const xm = (x0+x1)/2, sx = x1-x0;
  const slope = (za, ya, zb, yb, sign)=>{
    const L = Math.hypot(zb-za, yb-ya), n = sign < 0 ? -s : s;
    if(!gMat){
      const m = new THREE.Mesh(clayTiles(x0,x1,za,ya,zb,yb,ROOF_T,HQ),matClay);
      m.userData.room=null;
      world.add(m);
      const z = sign<0 ? za : zb, y = sign<0 ? ya : yb;
      if(y < GB-0.01){
        box(xm,y-0.014,z,sx,0.10,0.047,matWoodDk,false,0.004).userData.room=null;
        box(xm,y+0.029,z+sign*0.017,sx,0.024,0.043,matFlashing,false,0.003).userData.room=null;
      }
    }
    for(const [mat, t, off] of [[gMat ? matRoof : matRidge, ROOF_T, ROOF_T/2], [matSoffit, 0.008, -0.006]]){
      const m = new THREE.Mesh(boxGeo(sx, t, L), mat);
      // normal da água: (0, cos, -sin) na água sul / (0, cos, +sin) na norte
      m.position.set(xm, (ya+yb)/2 + c*off, (za+zb)/2 + n*off);
      m.rotation.x = sign < 0 ? -th : th;
      m.castShadow = m.receiveShadow = true; m.userData.room = null;
      world.add(m);
    }
  };
  slope(z0, yS, zc, yR, -1);
  slope(zc, yR, z1, yN, +1);
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, sx, 12, 1, false, 0, Math.PI), matRidge);
  ridge.rotation.z = Math.PI/2; ridge.position.set(xm, yR + ROOF_T*0.6, zc);
  ridge.userData.room = null;
  world.add(ridge);
  // oitões: polígono convexo do topo da parede (H) até a face de baixo da telha
  const yAt = z => z <= zc ? yS + PITCH*(z - z0) : yN + PITCH*(z1 - z);
  for(const gb of gables){
    const pts = [[gb.za, GB], [gb.za, yAt(gb.za)]];
    if(gb.za < zc && zc < gb.zb) pts.push([zc, yR]);
    pts.push([gb.zb, yAt(gb.zb)], [gb.zb, GB]);
    const P = [], U = [], I = [];
    for(const [z,y] of pts){ P.push(gb.x, y, z); U.push(z, y); }
    for(let i=1;i<pts.length-1;i++) I.push(0, i, i+1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, gMat || matGable); m.castShadow = m.receiveShadow = true;
    m.userData.room = null;
    world.add(m);
  }
}
// BUILD 19: o beiral só existe onde o lado de fora é área aberta. Onde o telhado
// encontra outro bloco da casa, a água termina na linha da parede (antes o beiral
// do miolo entrava dentro da sala, do escritório e da suíte, abaixo do forro).
// Coberturas frontais de quatro águas em frontElevation.
// miolo (Dorm.02, WC social, cozinha): cumeeira contínua em z 8,07; beiral só sobre área aberta
// (sem cruzar os beirais do Dorm.1 em x 3,50..4,30 nem da suíte em x 1,35..2,15 e 6,35..7,15).
const MZ = 8.07, MY = 3.4945;
pitchedRoof(0.70, 1.35, 5.98, 11.14, MZ, MY, []);                                        // beiral oeste livre sobre corredor
pitchedRoof(1.35, 2.15, 5.98, 10.34, MZ, MY, [{x:1.50, za:5.98, zb:8.74}, {x:2.15, za:8.74, zb:10.34}]); // corredor ao sul, encontra beiral suíte ao norte
pitchedRoof(2.15, 3.50, 5.98, 10.34, MZ, MY, []);                                        // garagem ao sul, suíte ao norte
pitchedRoof(3.50, 6.35, 5.98, 10.34, MZ, MY, []);                                        // Dorm.1 ao sul, suíte ao norte
pitchedRoof(6.35, 7.15, 5.98, 10.34, MZ, MY, []);                                        // sala ao sul, encontra beiral suíte ao norte
pitchedRoof(7.15, 10.00, 5.98, 11.14, MZ, MY, [{x:10.00, za:5.98, zb:10.34}]);           // sala ao sul, serviço aberto ao norte
// fundos (suíte): ao sul encosta no miolo (z 10,34 a 2,70), beiral de 0,80 no quintal
pitchedRoof(1.35, 7.15, 10.34, 16.74, 13.14, 3.68,
  [{x:2.15, za:10.34, zb:15.94}, {x:6.35, za:10.34, zb:15.94}]);

// ============================================================
//  MOBÍLIA — TUDO EM TAMANHO REAL (medidas de catálogo)
// ============================================================
const BEV = 0.006;                     // chanfro padrão: pega luz na quina, como móvel de verdade
function furn(cx,cz,w,d,h,baseY,mat,collide,r,seg){
  return box(cx, baseY + h/2, cz, w, h, d, mat, collide, r === undefined ? BEV : r, seg);
}
// Peça "orientada": (nx,nz) = normal da FRENTE. u = ao longo da frente · v = profundidade (+ = frente)
function orient(cx, cz, nx, nz){
  const place = (u, v, su, sv, h, y, mat, col, r, seg)=> nz
    ? furn(cx+u, cz+v*nz, su, sv, h, y, mat, col, r, seg)
    : furn(cx+v*nx, cz+u, sv, su, h, y, mat, col, r, seg);
  return Object.assign(place,{cx,cz,nx,nz});
}

// ------------------------------------------------------------
//  HELPERS DE MODELAGEM — todos com Z em metros de MUNDO.
// ------------------------------------------------------------
function cyl(rt, rb, h, seg, mat, x, y, z, sx, sz){
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  if(sx) m.scale.set(sx, 1, sz === undefined ? sx : sz);
  m.castShadow = true; m.receiveShadow = true; world.add(m);
  const r = Math.max(rt, rb) * (sx || 1);
  if(y - h/2 < 0.10 && r > 0.02) addFoot(x-r, x+r, z-r, z+r, y+h/2);
  return m;
}
function sph(r, mat, x, y, z, sy){
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.position.set(x, y, z); if(sy) m.scale.y = sy;
  m.castShadow = true; m.receiveShadow = true; world.add(m); return m;
}

// ---- folhagem instanciada: folhas recortadas, cor variando por folha ----
const LEAVES = [];
function leaves(cx, cy, cz, rx, ry, rz, n, size, hue, light){
  hue = hue === undefined ? 0.27 : hue; light = light || 0.30;
  for(let i=0;i<n;i++){
    let x, y, z;
    do { x = rnd(-1,1); y = rnd(-1,1); z = rnd(-1,1); } while(x*x + y*y + z*z > 1);
    const shell = Math.pow(Math.hypot(x,y,z), 0.35);       // mais folhas perto da casca
    LEAVES.push({ x:cx + x*rx/shell*0.98, y:cy + y*ry/shell*0.98, z:cz + z*rz/shell*0.98,
      s: size*rnd(0.7, 1.3),
      c: new THREE.Color().setHSL(hue + rnd(-0.035,0.025), rnd(0.42,0.70), light*rnd(0.48,0.91)*(0.82+0.23*y)) });
  }
}
const matFoliage = std({vertexColors:true,side:THREE.DoubleSide,roughness:.56});
function clump(x,y,z,h,r){
  const leaves = new THREE.Mesh(foliage(h,r,Math.floor(x*123+z*73)),matFoliage);
  leaves.position.set(x,y,z);
  world.add(leaves);
}
// ---- vaso com planta (s=1 -> ~0,85 de altura) ----
function plant(cx, mz, s){
  s = s || 1;
  cyl(0.14*s, 0.10*s, 0.30*s, 20, matPot, cx, 0.15*s, mz);
  cyl(0.13*s, 0.13*s, 0.012, 20, matSoil, cx, 0.29*s, mz);
  cyl(0.149*s,0.145*s,0.023*s,28,matPot,cx,0.282*s,mz);
  cyl(0.145*s,0.144*s,0.007*s,28,matBronze,cx,0.262*s,mz);
  clump(cx,0.295*s,mz,0.59*s,0.26*s);
}
// ---- arbusto e árvore ----
// (gy = cota do chão onde a planta nasce; padrão = quintal da casa)
function shrub(x, z, r, gy, dens){
  gy = gy === undefined ? -0.04 : gy;
  leaves(x, gy + r*0.75, z, r, r*0.75, r, Math.round(260*r/0.3*(dens || 1)), 0.075, 0.26, 0.28);
}
function tree(x, z, hgt, gy, dens){
  gy = gy === undefined ? -0.04 : gy;
  const s = hgt/3.2, N = (HQ ? 1 : 0.5) * (dens || 1);
  cyl(0.06*s, 0.09*s, hgt*0.55, 12, matTrunk, x, gy + hgt*0.275, z);
  [[0.5,0.6,0.2],[-0.45,0.65,-0.1],[0.1,0.7,-0.45]].forEach(([dx,dy,dz])=>{
    const b = cyl(0.025*s, 0.04*s, 0.75*s, 8, matTrunk, x+dx*0.35*s, gy + hgt*0.55+0.2*s, z+dz*0.35*s);
    b.rotation.set(dz*0.9, 0, -dx*0.9);
  });
  leaves(x, gy + hgt*0.76, z, 0.95*s, 0.70*s, 0.95*s, Math.round(1600*N*s), 0.11, 0.27, 0.27);
  leaves(x+0.45*s, gy + hgt*0.66, z+0.25*s, 0.55*s, 0.45*s, 0.55*s, Math.round(500*N*s), 0.11, 0.25, 0.30);
  leaves(x-0.40*s, gy + hgt*0.70, z+0.30*s, 0.50*s, 0.45*s, 0.50*s, Math.round(450*N*s), 0.11, 0.28, 0.25);
}


// cadeira de escritório (assento a 47, encosto até 1,10). (bx,bz) = lado do encosto
function officeChair(cx, cz, bx, bz){
  for(let i=0;i<5;i++){ const a = i*Math.PI*2/5;
    const leg = furn(cx+Math.cos(a)*0.15, cz+Math.sin(a)*0.15, 0.30, 0.04, 0.03, 0.06, matDark, false, 0.01);
    leg.rotation.y = -a;
    cyl(0.025, 0.025, 0.05, 10, matDark, cx+Math.cos(a)*0.29, 0.025, cz+Math.sin(a)*0.29);
  }
  cyl(0.024, 0.024, 0.34, 12, matMetal, cx, 0.25, cz);
  furn(cx, cz, 0.48, 0.48, 0.08, 0.42, matCush, false, 0.035, 2);
  const ex = bx ? 0.07 : 0.46, ez = bz ? 0.07 : 0.46;
  furn(cx+bx*0.23, cz+bz*0.23, ex, ez, 0.56, 0.56, matCush, false, 0.03, 2);
  [-1,1].forEach(k=>{
    const ax = bz ? cx+k*0.25 : cx, az = bz ? cz : cz+k*0.25;
    furn(ax, az, bz?0.05:0.28, bz?0.28:0.05, 0.03, 0.66, matDark, false, 0.012);
    furn(ax, az, 0.03, 0.03, 0.18, 0.48, matDark, false, 0.008);
  });
}
// quadro na parede com passe-partout. (cx,mz) na face da parede; (nx,nz) = pra onde olha
function picture(cx, mz, w, h, y, nx, nz, art){
  furn(cx+nx*0.015, mz+nz*0.015, nz?w+0.06:0.03, nz?0.03:w+0.06, h+0.06, y, matWoodDk, false, 0.004);
  furn(cx+nx*0.031, mz+nz*0.031, nz?w:0.003, nz?0.003:w, h, y+0.03, matCabinet, false, 0);
  const print = new THREE.Mesh(new THREE.PlaneGeometry(w-0.10,h-0.10),art);
  print.position.set(cx+nx*0.036,y+0.03+h/2,mz+nz*0.036);
  print.rotation.y = Math.atan2(nx,nz);
  print.receiveShadow=true;
  world.add(print);
}
// torneira (bica apontando pra (nx,nz))
function faucet(cx, mz, y, nx, nz){
  cyl(0.022, 0.026, 0.05, 16, matMetal, cx, y+0.025, mz);
  cyl(0.014, 0.014, 0.22, 14, matMetal, cx, y+0.13, mz);
  const sp = cyl(0.011, 0.011, 0.16, 12, matMetal, cx+nx*0.075, y+0.235, mz+nz*0.075);
  sp.rotation.set(nz*Math.PI/2, 0, -nx*Math.PI/2);
  cyl(0.011, 0.011, 0.05, 12, matMetal, cx+nx*0.15, y+0.215, mz+nz*0.15);
  furn(cx-nx*0.03, mz-nz*0.03, nz?0.012:0.08, nz?0.08:0.012, 0.012, y+0.20, matMetal, false, 0.004);
}
// Agrupa a folha e suas ferragens antes de juntar as malhas estáticas.
function movable(first,label,x,y,z,pose,initial=0){
  const group=new THREE.Group();
  group.position.set(x,y,z);
  const control={label,group,t:initial,target:initial,
    pose:(t,person)=>pose(group,t*t*(3-2*t),person)!==false};
  for(const mesh of world.children.slice(first)){
    mesh.position.sub(group.position);
    mesh.userData.noMerge=true;
    group.add(mesh);
    movingParts.push(mesh);
  }
  group.control=control;
  world.add(group);
  control.pose(initial);
  interactiveDoors.push(control);
}

function cabinet(first,x,z,nx,nz,w,y,h,handle,mat,label){
  const P=orient(x,z,nx,nz);
  if(!handle){
    const depth=.31;
    P(0,-depth/2,w-.048,depth,.012,y+.021,matWood,false);
    for(const s of [-1,1]) P(s*(w/2-.031),-depth/2,.014,depth,h*.61,y+.03,mat,false);
    P(0,-depth+.008,w-.06,.016,h*.61,y+.03,mat,false);
    movable(first,'gaveta',x,y,z,(group,t)=>{
      group.position.set(x+nx*t*.29,y,z+nz*t*.29);
    });
  }else{
    const hinge=-handle*w/2;
    movable(first,label || 'porta do armário',x+(nz?hinge:0),y,z+(nx?hinge:0),(group,t)=>{
      group.rotation.y=t*handle*(nx-nz)*1.48;
    });
  }
}

// Laterais, fundo, tampo e prateleiras deixam o interior livre.
function carcass(x,z,nx,nz,w,d,h,y,mat,solid=true,shelves=1){
  const P=orient(x,z,nx,nz);
  P(0,-d+.009,w,.018,h,y,mat,false);
  for(const side of [-1,1])P(side*(w/2-.009),-d/2,.018,d,h,y,mat,false);
  for(let i=0;i<=shelves+1;i++)P(0,-d/2,w-.036,d,.016,y+i*(h-.016)/(shelves+1),mat,false);
  if(solid){
    const a=(nx?d:w)/2,b=(nz?d:w)/2;
    addCollider(x-nx*d/2-a,x-nx*d/2+a,z-nz*d/2-b,z-nz*d/2+b);
  }
}

function cabDoors(cx, mz, w, h, y, n, nx, nz, mat){
  const dw = w/n;
  for(let i=0;i<n;i++){
    const first=world.children.length;
    const off = -w/2 + dw*(i+0.5);
    const px_ = nz ? cx+off : cx, pz = nz ? mz : mz+off;
    furn(px_+nx*0.009, pz+nz*0.009, nz?dw-0.004:0.018, nz?0.018:dw-0.004, h-0.006, y+0.003, mat, false, 0.004);
    const P = orient(px_,pz,nx,nz);
    const rail = Math.min(.057,dw*.122);
    for(const sign of [-1,1]){
      P((dw/2-rail/2-.005)*sign,.022,rail,.012,h-.011,y+.005,mat,false,.003);
      P(0,.022,dw-rail*2-.01,.012,rail,y+.005+(sign>0?h-rail-.011:0),mat,false,.003);
    }
    const hoff = (i%2===0?1:-1) * (dw/2-rail/2-.006);
    const pull = Math.min(.17,h*.36);
    P(hoff,.055,.015,.016,pull,y+(h-pull)/2,matBronze,false,.005);
    for(const k of [-1,1]) P(hoff,.039,.012,.027,.014,y+h/2+k*(pull*.38),matBronze,false,.003);
    cabinet(first,px_,pz,nx,nz,dw,y,h,Math.sign(hoff),mat);
  }
}
// Gavetas empilhadas. (cx,mz) = FACE FRONTAL.
function drawers(cx, mz, w, h, y, n, nx, nz, mat){
  const dh = h/n;
  for(let i=0;i<n;i++){
    const first=world.children.length;
    furn(cx+nx*0.009, mz+nz*0.009, nz?w-0.006:0.018, nz?0.018:w-0.006, dh-0.006, y+i*dh+0.003, mat, false, 0.004);
    const length = Math.min(0.16,w*0.4), front = orient(cx,mz,nx,nz);
    front(0,.046,length,.016,.014,y+i*dh+dh*.62,matBronze,false,.004);
    for(const s of [-1,1]) front(s*length*.39,.032,.012,.028,.012,y+i*dh+dh*.62,matBronze,false,.003);
    cabinet(first,cx,mz,nx,nz,w,y+i*dh,dh,0,mat);
  }
}
// toalha dobrada numa barra
function towel(cx, mz, y, w, nx, nz, mat){
  furn(cx+nx*0.04, mz+nz*0.04, nz?w:0.018, nz?0.018:w, 0.018, y, matMetal, false, 0.006);
  [-1,1].forEach(k=> furn(cx+(nz?k*w/2:nx*0.02), mz+(nz?nz*0.02:k*w/2), 0.02, 0.02, 0.02, y, matMetal, false, 0.006));
  furn(cx+nx*0.045, mz+nz*0.045, nz?w*0.78:0.035, nz?0.035:w*0.78, 0.50, y-0.49, mat, false, 0.012, 2);
}
// estante aberta (carcaça + prateleiras; os livros reais do escritório são colocados em rooms.js).
function bookcase(cx, cz, w, d, h, shelves, nx, nz){
  const P = orient(cx, cz, nx, nz);
  P(0, -d/2+0.008, w, 0.016, h, 0, matWood, true);
  P(-w/2+0.009, 0, 0.018, d, h, 0, matWood, false);
  P( w/2-0.009, 0, 0.018, d, h, 0, matWood, false);
  const gap = (h-0.018)/shelves;
  for(let i=0;i<=shelves;i++) P(0, 0, w-0.036, d-0.016, 0.018, i*gap, matWood, false);
}
// folha de porta aberta a 90°: dobradiça em (hx,hz), folha corre na direção (dx,dz)
function doorLeaf(hx, hz, dx, dz, w, h, turn){
  const first=world.children.length;
  const cx = hx + dx*w/2, cz = hz + dz*w/2;
  furn(cx, cz, dx ? w : 0.035, dz ? w : 0.035, h-0.01, 0.005, matDoor, false, 0.004);
  const kx = hx + dx*(w-0.075), kz = hz + dz*(w-0.075);
  [-1,1].forEach(side=>{
    const ox = dz ? side*0.045 : 0, oz = dx ? side*0.045 : 0;
    furn(kx+ox+dx*0.04, kz+oz+dz*0.04, dx?0.12:0.016, dz?0.12:0.016, 0.016, 1.04, matMetal, false, 0.006);
    furn(kx+ox*0.7, kz+oz*0.7, dx?0.05:0.012, dz?0.05:0.012, 0.05, 1.025, matMetal, false, 0.004);
  });
  for(const y of [0.24,1.04,1.86]){
    cyl(0.012,0.012,0.105,12,matMetal,hx+dx*0.005,y,hz+dz*0.005);
  }
  for(const y of [0.31,0.34,1.76,1.79]){
    furn(cx,cz,dx?w-0.02:0.037,dz?w-0.02:0.037,0.004,y,matWoodDk,false,0);
  }
  const blocks=Array.from({length:10},()=>addCollider(0,0,0,0));
  movable(first,'porta',hx,0,hz,(group,t,person)=>{
    const angle=turn*(1-t)*Math.PI/2;
    const ux=(dx*Math.cos(angle)+dz*Math.sin(angle))*w/blocks.length;
    const uz=(dz*Math.cos(angle)-dx*Math.sin(angle))*w/blocks.length;
    const a=Math.abs(ux)/2+.018,b=Math.abs(uz)/2+.018;
    if(person && blocks.some((_,i)=>Math.abs(person.x-hx-(i+.5)*ux)<a+person.radius &&
      Math.abs(person.z-hz-(i+.5)*uz)<b+person.radius))return false;
    group.rotation.y=angle;
    blocks.forEach((block,i)=>{
      const x=hx+(i+.5)*ux,z=hz+(i+.5)*uz;
      Object.assign(block,{minx:x-a,maxx:x+a,minz:z-b,maxz:z+b});
    });
  },1);
}
// cortina com pregas (seno), presa num varão. Paralela a x (axis 'x') ou a z.
const _curtGeo = {};
function curtain(a0, a1, c, axis, top, bottom, mat){
  const w = a1-a0, h = top-bottom, folds = Math.max(3, Math.round(w/0.09));
  const k = w.toFixed(2)+'|'+h.toFixed(2);
  let g = _curtGeo[k];
  if(!g){
    g = new THREE.PlaneGeometry(w, h, folds*10, 22);
    const {position:p,uv} = g.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), t=1-uv.getY(i), u=uv.getX(i);
      const phase = (u*folds + 0.09*Math.sin(u*13+t*3)*t)*Math.PI*2;
      p.setXYZ(i, x*(0.91+0.09*t), p.getY(i)+0.014*Math.cos(phase)*t*t,
        Math.sin(phase)*(0.032+0.006*Math.cos(phase*0.35)) + 0.009*t*Math.sin(u*15));
      uv.setXY(i,x*1.35,(1-t)*h);
    }
    g.computeVertexNormals(); _curtGeo[k] = g;
  }
  const m = new THREE.Mesh(g, mat);
  if(axis === 'x') m.position.set((a0+a1)/2, (top+bottom)/2, c);
  else { m.position.set(c, (top+bottom)/2, (a0+a1)/2); m.rotation.y = Math.PI/2; }
  m.castShadow = true; m.receiveShadow = true; world.add(m);
  return m;
}
function curtainRod(a0, a1, c, axis, y){
  const r = cyl(0.012, 0.012, a1-a0, 12, matDark, axis==='x' ? (a0+a1)/2 : c, y, axis==='x' ? c : (a0+a1)/2);
  if(axis === 'x') r.rotation.z = Math.PI/2; else r.rotation.x = Math.PI/2;
}
// interruptor / tomada (placa 4×2"): (nx,nz) = pra onde a placa olha
function plate(x, z, y, nx, nz, outlet){
  furn(x+nx*0.006, z+nz*0.006, nz?0.075:0.012, nz?0.012:0.075, 0.12, y-0.06, matTrim, false, 0.003);
  if(outlet) cyl(0.018, 0.018, 0.004, 14, matDark, x+nx*0.013, y, z+nz*0.013).rotation.set(nz?Math.PI/2:0, 0, nx?Math.PI/2:0);
  else furn(x+nx*0.013, z+nz*0.013, nz?0.025:0.004, nz?0.004:0.025, 0.04, y-0.02, matCabinet, false, 0.002);
}

// ---- louças (Z em metros de MUNDO). (wx,wz) = direção da parede onde a caixa encosta ----
// bacia 37×50, caixa acoplada 38×17, assento a 42 cm, topo da caixa a 79 cm
function toilet(cx, mz, wx, wz){
  wx = wx || 0; wz = (wx === 0 && !wz) ? -1 : (wz || 0);
  const lx = wz ? 1.0 : 1.34, lz = wz ? 1.34 : 1.0;
  cyl(0.115, 0.145, 0.24, 24, matWhite, cx - wx*0.03, 0.12, mz - wz*0.03, lx*0.78, lz*0.78);
  cyl(0.185, 0.155, 0.17, 32, matWhite, cx, 0.315, mz, lx, lz);
  cyl(0.195, 0.195, 0.03, 32, matWhite, cx, 0.415, mz, lx, lz);
  cyl(0.185, 0.185, 0.02, 32, matWhite, cx + wx*0.10, 0.44, mz + wz*0.10, lx*0.98, lz*0.98);
  furn(cx + wx*0.28, mz + wz*0.28, wz?0.38:0.17, wz?0.17:0.38, 0.40, 0.36, matWhite, false, 0.03, 2);
  furn(cx + wx*0.28, mz + wz*0.28, wz?0.40:0.19, wz?0.19:0.40, 0.03, 0.76, matWhite, false, 0.012, 2);
  cyl(0.03, 0.03, 0.012, 18, matMetal, cx + wx*0.28, 0.795, mz + wz*0.28);
}


// ============================================================
//  PORTAS — folhas abertas a 90°, do jeito que a planta desenha o giro
// ============================================================
doorLeaf(6.03, 10.34,  0,  1, 0.80, 2.10, -1);    // suíte
doorLeaf(4.53, 14.73, -1,  0, 0.80, 2.10, -1);    // WC suíte
doorLeaf(4.83, 10.01, -1,  0, 0.70, 2.10, -1);    // WC social
doorLeaf(4.83,  6.11, -1,  0, 0.80, 2.10, 1);    // Dorm.02
doorLeaf(6.37,  5.80,  0, -1, 0.80, 2.10, 1);    // Dorm.1
// Dobradiças no lado do escritório. A folha gira para dentro, sem varrer a escada.
function hingedEntrance(){
  const leaf=new THREE.Group(), width=.968, count=12;
  leaf.position.set(6.916,0,2.178);
  world.add(leaf);
  // A folha móvel fica fora da fusão das malhas estáticas. Recria a coordenada
  // vertical de oclusão depois de orientar cada peça no espaço da porta.
  function part(x,y,z,w,h,d,material){
    const m=new THREE.Mesh(boxGeo(w,h,d,.003),material);
    m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;
    m.userData.noMerge=true;
    leaf.add(m);
    return m;
  }
  part(width/2,1.103,0,width,2.158,.041,matWoodDk);
  for(let i=0;i<14;i++){
    part((i+.5)*width/14,1.103,-.024,2.153,width/14-.002,.009,matCedar).rotation.z=Math.PI/2;
  }
  for(const y of [.23,1.1,1.98])cyl(.012,.012,.116,12,matBronze,6.916,y,2.178);
  for(const side of [-1,1]){
    part(.88,1.04,side*.036,.049,.18,.02,matBronze);
    part(.88,1.08,side*.061,.023,.024,.053,matBronze);
    part(.825,1.08,side*.084,.135,.024,.022,matBronze);
    part(.88,1.005,side*.049,.013,.028,.01,matDark);
  }
  for(const m of leaf.children){
    if(!m.material.aoMap)continue;
    m.updateMatrix();
    const geo=m.geometry.clone(),pos=geo.attributes.position;
    m.geometry=geo;
    const uv=new THREE.BufferAttribute(new Float32Array(pos.count*2),2);
    const v=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(m.matrix);
      uv.setXY(i,.5,(v.y+1)/4);
    }
    geo.setAttribute('uv1',uv);
  }
  // Caixas curtas acompanham o arco sem bloquear o retângulo inteiro do giro.
  const segments=Array.from({length:count},()=>addCollider(0,0,0,0));
  function pose(t,person){
    const angle=t*t*(3-2*t)*Math.PI/2;
    const dx=Math.cos(angle)*width/count,dz=Math.sin(angle)*width/count;
    const rx=dx/2+.022,rz=dz/2+.022;
    const {x,z}=leaf.position;
    if(person){
      for(let i=0;i<count;i++){
        if(Math.abs(person.x-x-(i+.5)*dx)<rx+person.radius &&
           Math.abs(person.z-z-(i+.5)*dz)<rz+person.radius)return false;
      }
    }
    leaf.rotation.y=-angle;
    segments.forEach((c,i)=>{
      const cx=x+(i+.5)*dx,cz=z+(i+.5)*dz;
      c.minx=cx-rx;c.maxx=cx+rx;c.minz=cz-rz;c.maxz=cz+rz;
    });
    return true;
  }
  pose(0);
  interactiveDoors.push({horiz:true,plane:leaf.position.z,u0:6.9,u1:7.9,y1:2.2,
    leaf,pose,t:0,target:0});
}
hingedEntrance();
doorLeaf(0.50,  6.00,  0,  1, 0.80, 2.10, 1);    // garagem -> corredor

// ---- interruptores e tomadas (ao lado do batente, no lado da maçaneta) ----
[[5.47,5.794,1.10,0,-1],[5.47,5.986,1.10,0,1],[8.05,2.206,1.10,0,1],[5.12,10.346,1.10,0,1],
 [4.844,7.03,1.10,-1,0],[4.844,9.21,1.10,-1,0],[4.544,13.88,1.10,-1,0],[6.72,5.986,1.10,0,1]]
  .forEach(([x,z,y,nx,nz])=> plate(x,z,y,nx,nz,false));
[[6.696,3.75,0.30,1,0],[5.90,2.206,0.30,0,1],[4.506,3.70,0.30,1,0],[9.794,7.95,1.10,-1,0],
 [9.794,9.10,1.10,-1,0],[2.95,13.136,0.30,0,-1],[4.30,13.136,0.30,0,-1],[9.794,4.80,0.30,-1,0]]
  .forEach(([x,z,y,nx,nz])=> plate(x,z,y,nx,nz,true));

// ============================================================
//  GARAGEM (x 0,20–4,30 · z 0,19–5,80) — rampa de 1,20 a 25% na entrada
// ============================================================
// ---- carro (sedã compacto 4,34 × 1,73 × 1,46, entre-eixos 2,60, roda 62 cm) ----
// Montado num Group local (comprimento no eixo z local) -> dá pra girar (yaw) e
// inclinar (pitch, rua em declive). A fusão usa matrixWorld, então funciona igual.
const matGlassCar = std({ color:0x223039, roughness:0.12, metalness:0.52, envMapIntensity:1.25 });
const matTail  = std({ color:0xb3261e, roughness:0.2, emissive:0x400000 });
const matHeadL = std({ color:0xf2f4f5, roughness:0.05, metalness:0.3 });
const carPaint = c => new THREE.MeshPhysicalMaterial({ color:c, metalness:0.55, roughness:0.32, clearcoat:1.0, clearcoatRoughness:0.05 });
function car(cx, y, cz, yaw, pitch, paint){
  const g = new THREE.Group();
  g.position.set(cx, y, cz); g.rotation.set(pitch || 0, yaw || 0, 0, 'YXZ');
  world.add(g);
  const P = (x,z,w,d,h,y0,mat,r,seg)=>{
    const m = new THREE.Mesh(boxGeo(w,h,d,r,seg), mat);
    m.position.set(x, y0+h/2, z); m.castShadow = m.receiveShadow = true; g.add(m);
    return m;
  };
  P(0, 0,      1.73, 4.20, 0.42, 0.28, paint, 0.12, 3);       // carroceria
  P(0,-1.45,   1.68, 1.25, 0.10, 0.64, paint, 0.06, 2);       // capô
  P(0, 1.62,   1.66, 0.95, 0.10, 0.64, paint, 0.06, 2);       // tampa traseira
  const cabin = P(0,0.12,1.59,2.68,0.56,0.705,matGlassCar,0.09,4);
  cabin.geometry=cabin.geometry.clone();
  const p=cabin.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)/0.56+0.5;
    p.setXYZ(i,p.getX(i)*(1-0.145*t),p.getY(i),p.getZ(i)*(1-0.45*t));
  }
  cabin.geometry.computeVertexNormals();
  P(0,0.12,1.395,1.54,0.085,1.235,paint,0.04,4);
  P(0,-2.12,   1.70, 0.10, 0.22, 0.26, matDark, 0.04, 2);     // para-choques
  P(0, 2.12,   1.70, 0.10, 0.22, 0.26, matDark, 0.04, 2);
  P(0,-2.128,0.852,0.068,0.208,0.461,matDark,0.03,3);
  for(let i=0;i<6;i++) P(0,-2.166,0.79-0.009*i,0.013,0.009,0.49+i*0.028,matSteel,0.004);
  P(0,-2.162,1.16,0.032,0.124,0.31,matBlack,0.016);
  P(0,-2.184,0.401,0.015,0.121,0.375,matHeadL,0.005);
  P(0,-2.17,0.079,0.027,0.071,0.543,matMetal,0.013);
  [-1,1].forEach(k=>{
    P(k*0.607,-2.114,0.39,0.085,0.146,0.516,matDark,0.038,3);
    P(k*0.607,-2.157,0.344,0.016,0.021,0.617,matHeadL,0.005);
    for(const d of [-0.078,0.065]){
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(.041,.041,.024,20),matMetal);
      ring.rotation.x=Math.PI/2; ring.position.set(k*(.61+d),.569,-2.155); g.add(ring);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(.033,14,10),matHeadL);
      lens.position.set(k*(.61+d),.569,-2.154); g.add(lens);
    }
    P(k*0.68,-2.17,0.188,0.024,0.036,0.348,matSteel,0.012);
    P(k*0.813,0.1,0.018,2.4,0.04,0.705,matSteel,0.006);
    const pillar=P(k*0.737,0.15,0.043,0.092,0.556,0.718,matDark,0.014);
    pillar.rotation.z=k*0.19;
    for(const end of [-1,1]){
      const post=P(k*0.725,0.12+end*1.009,0.055,0.08,0.80,0.592,paint,0.022,2);
      post.rotation.set(-end*0.83,0,k*0.235);
      P(k*0.865,end*0.54+0.46,0.026,0.177,0.024,0.602,matSteel,0.008);
    }
    P(k*0.62, 2.14, 0.30, 0.04, 0.09, 0.58, matTail, 0.015);
    P(k*0.90,-0.85, 0.12, 0.08, 0.08, 0.98, paint, 0.03);     // retrovisores
  });
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>{
    for(const [r, h, mat, sg] of [[0.31,0.20,matTire,32],[0.21,0.21,matSteel,32],[0.187,0.215,matDark,32],[0.062,0.23,matSteel,20]]){
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, sg), mat);
      w.position.set(a*0.78, 0.31, b*1.30); w.rotation.z = Math.PI/2;
      w.castShadow = w.receiveShadow = true; g.add(w);
    }
    for(let spoke=0;spoke<5;spoke++){
      P(a*0.892,b*1.30,0.018,0.38,0.025,0.297,matSteel,0.006).rotation.x=spoke*Math.PI/5;
    }
  });
  return g;
}

(function(){
  const CX = 2.21, CZ = 3.50;
  addFoot(CX-.86,CX+.86,CZ-1.88,CZ+1.88,.45);
  addCollider(CX-.86,CX+.86,CZ-1.89,CZ+1.89);
  const byd=dolphinMini({boxGeo,cnv,tex,tire:matTire,alloy:matSteel,red:matTail});
  byd.position.set(CX,-.02,CZ);
  world.add(byd);
  // O basculante é montado com os outros elementos da fachada.
  // bancada de ferramentas na parede leste: 1,20 × 0,55, tampo a 0,90
  const P = orient(4.025, 4.20, -1, 0);
  P(0, 0, 1.20, 0.55, 0.04, 0.86, matWood, true);
  [-1,1].forEach(k=> P(k*0.57, 0, 0.05, 0.50, 0.86, 0, matSteel, false));
  P(0, -0.12, 1.10, 0.30, 0.02, 0.20, matWood, false);
  P(0, -0.13, 1.20, 0.30, 0.02, 1.50, matWood, false);
  P(0, -0.26, 1.20, 0.012, 0.60, 0.92, matDark, false, 0);           // painel perfurado

})();

// ============================================================
// Fachada da placa LSR. Cotas em metros, com o passeio inclinado sob os dois portões.
const frontGates=[];
const facadeLight=[];
(function frontElevation(){
  const plaster=std(withSet(T_MURO,{color:0xe3cbb0,roughness:.94}));
  const white=std({color:0xfffaf3,roughness:.42,metalness:.14});
  const reveal=std({color:0x9d8874,roughness:.85});
  const B=(x,y,z,w,h,d,m=plaster,r=.004)=>box(x,y,z,w,h,d,m,false,r);
  function wall(a,b,base,top,solid=true){
    B((a+b)/2,(base+top)/2,.095,b-a,top-base,.19,plaster,.002);
    if(solid)addCollider(a,b,0,.19);
  }
  wall(0,.36,-1.31,2.5);
  wall(.36,3.97,-1.31,-.32,false);
  wall(.36,3.97,1.99,2.5,false);
  wall(3.97,5.05,-1.31,2.5);
  wall(5.05,6.55,-1.31,-.045);
  wall(5.05,6.55,1.93,2.5,false);
  wall(6.55,6.88,-1.31,2.5);
  wall(6.88,7.88,1.38,1.92,false);
  // Portão social recolhido entre as duas faces do muro, com guia superior.
  wall(7.88,8.96,-1.31,entry.bottom,false);
  wall(7.88,8.96,1.397,1.92,false);
  for(const z of [.018,.172])B(8.42,(entry.bottom+1.397)/2,z,1.08,1.397-entry.bottom,.036);
  addCollider(7.88,8.96,0,.19);
  // Abertura na linha de visada da sala, acima do medidor e ao lado do número.
  wall(8.96,9.85,-1.31,.58);
  wall(8.96,9.85,1.72,1.92,false);
  wall(9.85,10,-1.31,1.92);
  for(const x of [8.977,9.833])B(x,1.15,.095,.035,1.14,.2,white);
  for(let i=0;i<=5;i++){
    B(9.405,.594+i*.222,.092,.83,.023,.06,white).rotation.x=-.23;
  }
  B(7.925,1.398,.095,2.05,.031,.107,matFlashing);
  B(7.925,entry.bottom+.004,.095,2.05,.012,.092,matSteel);
  B(5.8,-.026,.085,1.51,.046,.26,matStone);
  // Marquises com pingadeira, junta de sombra e forro.
  for(const [a,b,y] of [[-.07,7.06,2.5],[6.79,10.04,1.92]]){
    const x=(a+b)/2,w=b-a;
    B(x,y-.012,-.075,w,.156,.54);
    B(x,y+.081,-.074,w+.036,.035,.57,matStone);
    B(x,y+.049,-.352,w+.02,.013,.014,reveal);
    B(x,y-.092,-.16,w-.05,.013,.306,matSoffit);
  }
  // Folhas com frisos centrais e réguas vazadas nas duas extremidades.
  function gate(x,w,base,top,garage){
    const h=top-base;
    for(const s of [-1,1]){
      if(!garage && s===1){
        for(const z of [.009,.181])B(x+.524,base+h/2,z,.062,h+.045,.039,white);
      }else B(x+s*(w/2+.024),base+h/2,.055,.062,h+.045,.16,white);
    }
    B(x,top+.019,.055,w+.11,.066,.16,white);
    const leaf=new THREE.Group();
    world.add(leaf);
    leaf.position.set(x,top,garage ? .082 : .095);
    const part=(u,v,width,height,depth,m=white,dz=0)=>{
      const piece=B(u,v-h,dz,width,height,depth,m,.002);
      piece.userData.noMerge=true;
      leaf.add(piece);
    };
    for(const s of [-1,1])part(s*(w/2-.041),h/2,.064,h,.061);
    const n=26,step=h/n;
    const bars=new THREE.InstancedMesh(boxGeo(w-.14,step,.044,.002),white,n);
    const transform=new THREE.Matrix4();
    for(let j=0;j<n;j++){
      const open=(j>=1&&j<=5)||(j>=n-6&&j<n-1);
      transform.makeScale(1,open ? .53 : .944,1);
      transform.setPosition(0,(j+.5)*step-h,0);
      bars.setMatrixAt(j,transform);
    }
    bars.castShadow=bars.receiveShadow=true;
    leaf.add(bars);
    if(!garage){
      part(-.394,1.03,.044,.23,.009,matBronze,-.029);
      part(-.394,1.03,.023,.172,.005,matFlashing,-.035);
    }
    const collider=addCollider(x-w/2,x+w/2,.025,.15);
    frontGates.push({leaf,collider,x,w,garage,t:0});
  }
  gate(2.165,3.61,-.293,1.99,true);
  gate(entry.x,1,entry.bottom+.018,1.38,false);

  // Pele superior, janelas de veneziana e painel de madeira na entrada.
  B(7.05,3.54,2.1,5.51,1.69,.23);
  for(const x of [4.38,9.9])B(x,3.51,4.09,.185,1.62,3.94);
  B(7.05,3.55,5.93,5.55,1.54,.13);
  for(const x of [5.5,9.01]){
    // Bandeira superior fixa e venezianas recolhidas nas laterais do vão envidraçado.
    B(x,3.042,1.951,.98,1.198,.054,reveal);
    for(let i=0;i<16;i++)B(x-.42+i*.056,3.042,1.91,.052,1.172,.042,matCurtain);
    for(const side of [-1,1]){
      for(let i=0;i<3;i++)B(x+side*(.436-.016*i),1.707,1.925,.014,1.37,.073,matCurtain);
    }
    for(const s of [-1,1])B(x+s*.49,2.31,1.9,.06,2.75,.127,white);
    for(const y of [.97,2.42,3.65])B(x,y,1.898,1,.061,.128,white);
  }
  for(let i=0;i<32;i++){
    const x=6.29+(i+.5)*.067,base=x>6.86&&x<7.94 ? 2.21 : 0;
    B(x,(4.25+base)/2,1.931,4.25-base,.065,.068,i%5===1?matWoodDk:matCedar).rotation.z=Math.PI/2;
  }
  // Telhado de quatro águas, com as telhas de barro aparadas nos espigões.
  function hip(x0,x1,z0,z1,y,pitch){
    const cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,d=z1-z0;
    // Mesma inclinação nas quatro faces, cumeeira paralela ao lado longo.
    const run=Math.min(w,d)/2,rise=run*pitch,rx=w/2-run,rz=d/2-run;
    function cap(a,b){
      const axis=b.clone().sub(a),mid=a.clone().lerp(b,.5);
      if(axis.lengthSq()<.0001)return;
      const ridge=cyl(.069,.069,axis.length()+.06,16,matRidge,mid.x,mid.y,mid.z);
      ridge.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    }
    const top=y+rise+.068;
    cap(new THREE.Vector3(cx-rx,top,cz-rz),new THREE.Vector3(cx+rx,top,cz+rz));
    B(cx,y-.07,cz,w,.14,d,matSoffit);
    B(cx,y-.004,cz,w+.052,.043,d+.052,white);
    for(let k=0;k<4;k++){
      const span=k%2?d:w,offset=k%2?rx:rz;
      const geo=clayTiles(-span/2,span/2,-run,y,0,y+rise,.035,HQ);
      const pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const limit=span/2-run-pos.getZ(i);
        pos.setX(i,THREE.MathUtils.clamp(pos.getX(i),-limit,limit));
      }
      geo.computeVertexNormals();
      const mesh=new THREE.Mesh(geo,matClay);
      mesh.rotation.y=k*Math.PI/2;
      mesh.position.set(cx-offset*Math.sin(mesh.rotation.y),0,cz-offset*Math.cos(mesh.rotation.y));
      mesh.castShadow=mesh.receiveShadow=true;
      world.add(mesh);
      const sx=k<2?-1:1,sz=k===0||k===3?-1:1;
      cap(new THREE.Vector3(cx+sx*w/2,y+.069,cz+sz*d/2),
          new THREE.Vector3(cx+sx*rx,top,cz+sz*rz));
    }
  }
  hip(3.52,10,1.19,6.12,4.4,.43);
  hip(.04,4.3,.18,5.98,3.14,.39);
  // Rufos no encontro com o volume alto e calha entre águas opostas.
  B(7.09,2.907,6.032,5.76,.264,.054,matFlashing);
  B(4.29,3.182,4.008,.095,.188,3.942,matFlashing);
  function gutter(x0,x1,y,z){
    const w=x1-x0,mid=(x0+x1)/2;
    B(mid,y,z,w,.026,.232,matFlashing);
    for(const side of [-1,1])B(mid,y+.045,z+side*.106,w,.1,.017,matFlashing);
  }
  gutter(.7,10,2.818,5.998);
  gutter(1.35,7.15,2.752,10.34);
  // Apoios laterais e viga acima do basculante.
  for(const x of [.18,4.175]){
    B(x,1.48,.315,.22,3.06,.222);
    B(x,2.61,3.07,.183,.82,5.52);
  }
  B(2.17,2.75,.315,4.19,.51,.222);
  B(2.17,2.876,5.88,4.2,.26,.16);
  B(9.83,2.15,1.78,.09,4.44,.086,white);
  B(7.4,2.246,1.887,1.12,.107,.056,matWoodDk);

  // Interfone, caixa de correspondência, ventilação, medidor e câmeras.
  B(8.2,.39,-.04,.162,.25,.08,matFlashing);
  B(8.2,.4,-.086,.125,.216,.02,matBlack);
  B(8.2,.34,-.101,.055,.04,.013,white);
  B(8.18,.075,-.028,.235,.135,.062,matBronze);
  B(8.18,.104,-.061,.178,.014,.006,matBlack);
  B(9.04,-.23,-.024,.47,.37,.05,matStone);
  for(let i=0;i<10;i++)B(9.04,-.366+i*.03,-.053,.195,.016,.01,matDark);
  B(9.74,.35,-.02,.284,.465,.044,matFlashing);
  B(9.74,.37,-.047,.19,.302,.021,matBlack);
  B(9.74,.45,-.062,.13,.082,.017,matSteel);
  for(const [x,y] of [[.12,2.24],[9.86,1.67]]){
    B(x,y,-.061,.083,.07,.146,white);
    sph(.056,white,x,y-.041,-.134);
    sph(.031,matBlack,x,y-.061,-.177);
  }
  // Projeções de luz sobre o reboco, sem aumentar a quantidade de luzes por pixel.
  function decalPlane(canvas,x,y,z,w,h,glow=false){
    const map=tex(canvas,true);
    map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;
    const mat=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:THREE.DoubleSide,
      blending:glow?THREE.AdditiveBlending:THREE.NormalBlending});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
    mesh.position.set(x,y,z);
    mesh.userData.noMerge=true;
    world.add(mesh);
    if(glow)facadeLight.push(mat);
  }
  const c=cnv(256,256),ctx=c.getContext('2d');
  for(let j=0;j<256;j++){
    const f=j/256;
    const a=Math.min(1,1.25*(1-f)**1.65);
    const radius=17+120*f;
    const grad=ctx.createRadialGradient(128,j,0,128,j,radius);
    grad.addColorStop(0,'rgba(255,164,63,'+a+')');
    grad.addColorStop(1,'rgba(255,121,21,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,j,256,1);
  }
  for(const [x,y,z] of [[1.38,2.39,0],[3.32,2.39,0],[5.8,2.39,0],[7.38,1.81,0],[5.5,4.24,1.99],[9,4.24,1.99]]){
    cyl(.046,.046,.018,16,matLamp,x,y,z-.215);
    decalPlane(c,x,y-.263,z-.012,1.16,.58,true);
  }
  for(const x of [6.83,7.87]){
    B(x,3.36,1.85,.085,.2,.112,matFlashing);
    for(const s of [-1,1]){
      B(x,3.36+s*.097,1.85,.075,.016,.104,matLamp);
      decalPlane(c,x,3.36+s*.43,1.889,.83,-s*.68,true);
    }
  }
  for(const halo of [true,false]){
    const sign=cnv(256,640),g=sign.getContext('2d');
    g.font='bold 166px Arial';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=halo?'#ffcb76':'#342823';
    if(halo){g.shadowColor='#ffa031';g.shadowBlur=38;}
    for(let i=0;i<3;i++)for(let j=0;j<(halo?9:1);j++)g.fillText('166'[i],128,159+i*164);
    decalPlane(sign,8.66,.63,halo?-.014:-.034,.45,1.125,halo);
  }
  // Árvore de vários fustes no recorte do muro e faixa de lírios na calçada.
  B(5.63,.017,.91,1.95,.047,1.24,matSoil);
  for(let i=-1;i<=1;i++){
    const stem=cyl(.017,.034,1.53,10,matCedar,6.08+i*.088,.78,.73+i*.07);
    stem.rotation.z=-i*.15;
    leaves(6.08+i*.133,1.89-Math.abs(i)*.14,.75+i*.08,.309,.68,.295,HQ?1400:650,.086,.244,.245);
  }
  addCollider(5.94,6.22,.56,.9);
  for(let i=0;i<9;i++)clump(4.89+i*.203,.045,.43,.24,.19);
  // Piso intertravado até a guia, acompanhando a inclinação da rua.
  const paving=pbr(TS,1.2,(g,gh,gr,s)=>{
    g.fillStyle='#564e44';g.fillRect(0,0,s,s);
    const w=s/6,h=s/12;
    for(let row=0;row<12;row++)for(let i=-1;i<6;i++){
      const x=(i+(row%2)*.5)*w,y=row*h;
      g.fillStyle=gray(153+12*Math.sin(14*i+row*2.24));
      g.fillRect(x+1,y+1,w-2,h-2);
      gh.fillStyle=gray(192);gh.fillRect(x+2,y+2,w-4,h-4);
    }
    specks(g,s,35000,.5,1.4,()=>gray(rnd(30,180),.32));

  },1.1,false);
  flat(0,-2,10,0,x=>sideY(x)+.009,std(withSet(paving,{roughness:.96,color:0xe9dfca})));
  for(const [a,b] of [[4.08,6.79],[8.04,9.89]]){
    for(let i=0;i<16;i++){
      const x=a+(i+.5)*(b-a)/16;
      B(x,sideY(x)+.012,-.135,(b-a)/16+.003,.033,.284,matSoil,0);
      clump(x,sideY(x)+.026,-.14,.27+.36*Math.cos(i*.64)**4,.34);
    }
  }
})();

function updateFacade(dt,player,day){
  for(const mat of facadeLight)mat.opacity=.19+.81*(1-day);
  let moving=false;
  for(const gate of frontGates){
    const {leaf,collider,x,w,garage}=gate;
    const near=Math.abs(player.x-x)<w/2+.48 && Math.abs(player.z)<(garage?2.55:1.8);
    const t=THREE.MathUtils.clamp(gate.t+(near?1:-1)*dt*(garage?1.36:2.1),0,1);
    if(t===gate.t)continue;
    gate.t=t;
    const eased=t*t*(3-2*t);
    if(garage)leaf.rotation.x=-Math.PI/2*eased;
    else leaf.position.x=x+.966*eased;
    if(garage)collider.active=eased<.98;
    else{
      collider.minx=leaf.position.x-w/2;
      collider.maxx=leaf.position.x+w/2;
    }
    moving=true;
  }
  return moving;
}

// A escada desce da soleira da sala até o patamar do portão, dentro do lote.
(function buildEntrySteps(){
  const {x,width,run,bottom,gateEnd,first,door} = entry;
  const slab = 0.036, lip = 0.018;
  // Concordância com o declive transversal da calçada só na espessura do muro.
  quad(entryLeft,0,entryRight,gateEnd,sideY(entryLeft),sideY(entryRight),bottom,bottom,matSill);
  box(x,bottom-.035,(gateEnd+first+lip)/2,width,.07,first+lip-gateEnd,matStone,false,.004);
  for(const side of [-1,1]){
    const edge=x+side*width/2;
    box(edge+side*.38,-.031,1.09,.76,.076,1.76,matSoil,false);
    box(edge+side*.018,bottom/2,1.09,.036,.016-bottom,1.76,matBasalt,false);
    for(let i=0;i<9;i++){
      clump(edge+side*(.145+.05*Math.sin(i)),.006,.325+i*.19,.25+.14*Math.cos(i)**2,.155);
      clump(edge+side*.49,.006,.34+i*.18,.45+.44*Math.sin(i*1.32)**2,.28);
    }
  }
  const led=std({color:0xffe2a4,emissive:0xff870e,emissiveIntensity:4});
  const wash=cnv(16,128),ctx=wash.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,128);
  gradient.addColorStop(0,'rgba(255,158,34,.81)');
  gradient.addColorStop(1,'rgba(255,137,34,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,16,128);
  const washMap=new THREE.CanvasTexture(wash);
  washMap.colorSpace=THREE.SRGBColorSpace;
  const amber=new THREE.MeshBasicMaterial({map:washMap,transparent:true,toneMapped:false,
    depthWrite:false,side:THREE.DoubleSide});
  for(const {z,end,y} of entrySteps){
    const back = end<door ? end+lip : end;
    const depth = back-z;
    const baseHeight = y-slab-bottom;
    box(x,bottom+baseHeight/2,(z+lip+back)/2,width-0.026,baseHeight,depth-lip,matBasalt,false,0.003);
    box(x,y-slab/2,(z+back)/2,width,slab,depth,matStone,false,0.005,2);
    box(x,y-slab-.007,z+.003,width-.055,.019,.011,led,false,.002);
    const glow=new THREE.Mesh(new THREE.PlaneGeometry(width-.04,entryRise-slab),amber);
    glow.position.set(x,y-(entryRise+slab)/2,z+lip-.002);
    world.add(glow);
    const pool=new THREE.Mesh(new THREE.PlaneGeometry(width-.05,.115),amber);
    pool.rotation.x=Math.PI/2;
    pool.position.set(x,y-entryRise+.002,z-.048);
    world.add(pool);
    for(const setback of [0.029,0.044]){
      box(x,y+0.0006,z+setback,width-0.075,0.0015,0.005,matBasalt,false);
    }
  }
})();

// ============================================================
//  HOME OFFICE — Dorm.1 (x 4,50–6,51 · z 2,20–5,80)
// ============================================================
(function(){
  // --- ESTAÇÃO 1: sob a janela da frente ---
  furn(5.50, 2.50, 1.20, 0.60, 0.025, 0.725, matWood, true, 0.004);
  furn(4.915, 2.50, 0.03, 0.58, 0.725, 0, matWood, false);
  furn(6.085, 2.50, 0.03, 0.58, 0.725, 0, matWood, false);
  carcass(5.85,2.73,0,1,.4,.5,.6,.02,matCabinet,false,0);
  drawers(5.85, 2.73, 0.40, 0.60, 0.02, 3, 0, 1, matCabinet);
  furn(5.50, 2.33, 0.22, 0.16, 0.015, 0.75, matDark, false, 0.005);       // monitor 24"
  furn(5.50, 2.31, 0.035, 0.03, 0.16, 0.765, matDark, false, 0.005);
  furn(5.50, 2.33, 0.545, 0.025, 0.325, 0.90, matDark, false, 0.006);
  furn(5.50, 2.344, 0.525, 0.004, 0.305, 0.91, matScreen, false, 0);
  furn(5.50, 2.62, 0.44, 0.14, 0.02, 0.75, matDark, false, 0.006);        // teclado
  furn(5.86, 2.62, 0.06, 0.10, 0.03, 0.75, matDark, false, 0.012);        // mouse
  cyl(0.06, 0.07, 0.015, 18, matDark, 5.05, 0.757, 2.36);                 // luminária articulada
  cyl(0.008, 0.008, 0.40, 8, matMetal, 5.05, 0.96, 2.36);
  cyl(0.05, 0.07, 0.10, 18, matDark, 5.10, 1.15, 2.42);
  furn(5.25, 2.66, 0.20, 0.27, 0.02, 0.75, matCabinet, false, 0.004);     // caderno
  cyl(0.04, 0.035, 0.10, 18, matWhite, 6.00, 0.80, 2.32);                 // caneca
  officeChair(5.50, 3.12, 0, 1);
  // --- ESTAÇÃO 2: parede oeste ---
  furn(4.80, 4.00, 0.60, 1.20, 0.025, 0.725, matWood, true, 0.004);
  furn(4.80, 3.415, 0.58, 0.03, 0.725, 0, matWood, false);
  furn(4.80, 4.585, 0.58, 0.03, 0.725, 0, matWood, false);
  furn(4.64, 4.00, 0.16, 0.22, 0.015, 0.75, matDark, false, 0.005);
  furn(4.62, 4.00, 0.03, 0.035, 0.16, 0.765, matDark, false, 0.005);
  furn(4.64, 4.00, 0.025, 0.545, 0.325, 0.90, matDark, false, 0.006);
  furn(4.654, 4.00, 0.004, 0.525, 0.305, 0.91, matScreen, false, 0);
  furn(4.92, 4.00, 0.14, 0.44, 0.02, 0.75, matDark, false, 0.006);
  furn(4.92, 4.36, 0.10, 0.06, 0.03, 0.75, matDark, false, 0.012);
  furn(4.75, 4.42, 0.45, 0.20, 0.45, 0, matDark, true, 0.01);             // gabinete
  officeChair(5.45, 4.00, 1, 0);
  // --- estante, planta, quadro ---
  bookcase(4.65, 5.25, 0.80, 0.30, 1.80, 5, 1, 0);
  plant(6.20, 2.55, 0.85);
  picture(6.51, 4.20, 0.50, 0.40, 1.40, -1, 0, matArt[1]);
  // Persiana recolhida acima da linha dos olhos.
  furn(5.50, 2.29, 1.08, 0.08, 0.08, 2.52, matCabinet, false, 0.02);
  furn(5.50, 2.30, 1.04, 0.006, 0.12, 2.37, matCurtain, false, 0);
})();

// ============================================================
//  SALA DE ESTAR (x 6,69–9,80 · z 2,20–5,80)
// ============================================================
(function socialRooms(){
  const sage=std({color:0x56634d,roughness:.44});
  const cream=std({color:0xeadcc2,roughness:.65});
  const gold=std({color:0xd69c49,roughness:.28,metalness:.69});
  const walnut=std(withSet(T_OAK,{color:0x976d53,roughness:.5}));
  const marble=std(withSet(T_PORC,{color:0xfff9ef,roughness:.85}));
  const glow=std({color:0xfff5c6,emissive:0xffab49,emissiveIntensity:4.8});
  const flax=fabric(0xd0b68c);
  const tube=(points,r,mat)=>{
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(path,24,r,8,false),mat);
    world.add(mesh);
  };
  const pot=(x,y,z,s)=>{
    cyl(.093*s,.069*s,.144*s,20,matPot,x,y+.072*s,z);
    cyl(.095*s,.095*s,.014*s,20,gold,x,y+.14*s,z);
    clump(x,y+.146*s,z,.315*s,.166*s);
  };
  // Frentes com molduras e puxadores de latão, medidas a partir da face do gabinete.
  function panel(P,u,y,w,h,mat,knob=0){
    const first=world.children.length;
    P(u,0,w-.005,.021,h-.005,y+.002,mat,false,.003);
    for(const side of [-1,1]){
      P(u+side*(w/2-.025),.015,.043,.014,h-.009,y+.004,mat,false,.003);
      P(u,.015,w-.094,.014,.041,y+h/2+side*(h/2-.025)-.02,mat,false,.003);
    }
    P(u+knob*(w/2-.062),.039,knob ? .026 : .118,.038,.023,y+h*.53,gold,false,.007);
    const {cx,cz,nx,nz}=P;
    cabinet(first,cx+(nz?u:0),cz+(nx?u:0),nx,nz,w,y,h,knob,mat);
  }

  function ceiling(tx,tz,width,depth,height){
    const lift=height-2.70;
    // Lustre de seis braços e rosácea no eixo da mesa.
    for(const [r,y,h,m] of [[.211,2.675,.03,cream],[.135,2.648,.026,cream],[.081,2.628,.027,gold],[.012,2.406,.44,gold],[.052,2.159,.164,gold]]){
      cyl(r,r,h,36,m,tx,y+lift,tz);
    }
    sph(.067,gold,tx,2.049+lift,tz);
    for(let i=0;i<6;i++){
      const dx=Math.cos(i*Math.PI/3),dz=Math.sin(i*Math.PI/3);
      const pt=(r,y)=>[tx+r*dx,y+lift,tz+r*dz];
      tube([pt(.025,2.11),pt(.146,2.08),pt(.318,2.048),pt(.376,2.124),pt(.376,2.177)],.012,gold);
      tube([pt(.019,2.36),pt(.064,2.21),pt(.146,2.08)],.006,gold);
      cyl(.043,.031,.054,16,gold,...pt(.376,2.181));
      cyl(.049,.084,.15,28,glow,...pt(.376,2.277));
      cyl(.085,.085,.008,28,gold,...pt(.376,2.203));
    }
    // Sanca e spots embutidos.
    for(const s of [-1,1]){
      for(const [h,w,y] of [[.093,.06,2.584],[.033,.116,2.636],[.027,.183,2.665]]){
        box(tx+s*(width/2-w/2),y+lift,tz,w,h,depth,cream,false,.005);
        box(tx,y+lift,tz+s*(depth/2-w/2),width-2*w,h,w,cream,false,.005);
      }
      for(const z of [tz-depth*.36,tz-depth*.12,tz+depth*.12,tz+depth*.36]){
        cyl(.063,.064,.012,20,gold,tx+s*(width/2-.62),2.68+lift,z);
        cyl(.049,.049,.008,20,glow,tx+s*(width/2-.62),2.672+lift,z);
      }
    }
  }

  function livingRoom(){
    // Tapete de trama clara com cercadura floral e medalhões repetidos.
    function carpet(){
      const c=cnv(TB),g=c.getContext('2d');
      g.scale(TB/760,TB/1000);
      g.fillStyle='#d6b891';g.fillRect(0,0,760,1000);
      const ink='#745342',rust='#ab6846',sage='#7e7756',ivory='#ebd6ab';
      function flower(x,y,size,col){
        g.save();g.translate(x,y);g.fillStyle=col;
        for(let i=0;i<8;i++){
          g.rotate(Math.PI/4);
          g.beginPath();g.ellipse(0,size*.58,size*.186,size*.40,0,0,Math.PI*2);g.fill();
        }
        g.fillStyle=ivory;g.beginPath();g.arc(0,0,size*.23,0,Math.PI*2);g.fill();g.restore();
      }
      for(const [inset,width,col] of [[8,12,ink],[20,7,rust],[46,40,sage],[46,34,ink],[70,5,ink],[78,7,ivory],[85,3,rust],[105,2,sage]]){
        g.strokeStyle=col;g.lineWidth=width;g.strokeRect(inset,inset,760-2*inset,1000-2*inset);
      }
      for(const side of [46,714])for(let j=0;j<25;j++)flower(side,48+j*37.65,15,j%2?ivory:rust);
      for(const side of [46,954])for(let j=1;j<18;j++)flower(46+j*37.1,side,15,j%2?ivory:rust);
      for(let i=-3;i<=3;i++)for(let j=-5;j<=5;j++){
        const x=380+i*78,y=500+j*72;
        g.save();g.translate(x,y);g.rotate(Math.PI/4);
        g.lineWidth=2;g.strokeStyle=ivory;g.strokeRect(-24,-24,48,48);
        g.strokeStyle=sage;g.strokeRect(-21,-21,42,42);g.restore();
        flower(x,y,18,(i+j)%2?rust:sage);
        flower(x+39,y+36,9,ivory);
      }
      for(let i=0;i<75000;i++){
        g.fillStyle=i%2?'#4b392029':'#ffffea30';
        g.fillRect(Math.random()*760,Math.random()*1000,2.5,1.4);
      }
      const geo=new THREE.PlaneGeometry(2.12,2.88);
      const mat=std({map:tex(c,true),normalMap:T_RUG.normalMap,roughness:1});
      const rug=new THREE.Mesh(geo,mat);
      rug.rotation.x=-Math.PI/2;rug.position.set(8.29,.013,4);world.add(rug);
    }
    carpet();
    const linen=fabric(0xf8ebd4),olive=fabric(0x505532),moss=fabric(0x77764b),brick=fabric(0x9e4932);
    const print=std(withSet(T_ACCENT,{color:0xeee3ca,roughness:.93}));
    const S=orient(9.34,4,-1,0);
    S(0,0,2.16,.82,.20,.105,linen,true,.05,3);
    S(0,-.315,2.14,.19,.54,.29,linen,false,.065,3);
    for(const side of [-1,1]){
      for(const v of [-.3,.3]) S(side*.95,v,.063,.063,.124,.008,walnut,false,.009);
      S(side*.997,0,.161,.823,.40,.242,linen,false,.074,3);
    }
    for(const i of [-1,0,1]){
      S(i*.61,.074,.605,.664,.16,.30,linen,false,.062,3);
      S(i*.61,-.19,.604,.197,.44,.445,linen,false,.081,3).rotation.z=-.115;
    }
    for(const [u,m,a] of [[-.73,moss,-.23],[-.40,brick,.16],[.33,print,-.21],[.71,olive,.22]]){
      const pillow=S(u,.008,.426,.156,.411,.452,m,false,.077,3);
      pillow.rotation.set(a,-a,-.24);
    }

    // Poltronas de madeira com assentos verdes voltados para a mesa.
    for(const side of [-1,1]){
      // Deixa passagem entre o encosto da poltrona e a janela.
      const z=side<0 ? 3.055 : 5.21,x=8.245;
      const P=orient(x,z,0,-side);
      P(0,0,.59,.566,.073,.284,walnut,true,.03);
      P(0,.016,.545,.538,.126,.348,olive,false,.052);
      P(0,-.242,.594,.098,.537,.32,walnut,false,.048).rotation.x=side*.115;
      P(0,-.192,.55,.112,.488,.355,olive,false,.05).rotation.x=side*.115;
      P(0,-.086,.392,.111,.203,.46,moss,false,.049).rotation.x=side*.17;
      for(const k of [-1,1]){
        for(const v of [-.213,.208]) P(k*.246,v,.036,.04,.31,.013,walnut,false,.008).rotation.z=-k*.068;
        tube([[x+k*.267,.31,z-side*.21],[x+k*.29,.541,z-side*.217],
          [x+k*.29,.594,z],[x+k*.276,.62,z+side*.231]],.023,walnut);
        P(k*.288,-.01,.025,.414,.155,.374,olive,false,.011);
      }
    }

    // Mesa oval, bandeja, livros e velas.
    const tx=8.235;
    for(const [r,y,h,m] of [[.279,.367,.052,walnut],[.273,.338,.013,gold],[.238,.297,.068,walnut]]){
      cyl(r,r,h,64,m,tx,y,4,1,2.02);
    }
    addCollider(tx-.274,tx+.274,3.45,4.55);
    for(const a of [-1,1])for(const b of [-1,1])cyl(.027,.018,.287,16,walnut,tx+a*.155,.153,4+b*.30);
    for(let i=0;i<2;i++)furn(tx,3.97,.223,.169,.024,.393+i*.024,i?cream:matWoodDk,false,.003).rotation.y=i*.15;
    cyl(.136,.13,.021,32,gold,tx,.405,4.241);
    pot(tx,.417,4.241,.87);
    function candle(x,y,z){
      cyl(.042,.042,.084,20,cream,x,y+.042,z);
      sph(.009,glow,x,y+.103,z,2.06);
    }
    candle(tx-.051,.393,3.689);candle(tx+.047,.393,3.721);
    // Painéis de parede, rack, TV e aparador atrás do sofá.
    function molding(x,z,w,y,h,n){
      const P=orient(x,z,n,0);
      for(const k of [-1,1]){
        P(k*w/2,.012,.026,.024,h,y,cream,false,.005);
        P(0,.012,w,.024,.025,y+(k>0?h:0),cream,false,.005);
      }
    }
    function lamp(x,z,y){
      cyl(.087,.105,.042,24,gold,x,y+.021,z);
      cyl(.013,.019,.305,16,gold,x,y+.179,z);
      sph(.054,gold,x,y+.144,z,1.39);
      cyl(.102,.147,.201,32,glow,x,y+.391,z);
      cyl(.148,.149,.007,32,gold,x,y+.292,z);
    }
    // A folha aberta da porta ocupa a parede da TV até z=3,22.
    const tvZ=4.31;
    for(const [x,n] of [[6.694,1],[9.796,-1]]){
      molding(x,n>0?tvZ:4,1.91,.667,1.827,n);
      if(n<0)for(const s of [-1,1])molding(x,4+s*1.354,.619,.216,2.278,n);
      box(x+n*.021,2.641,4,.042,.04,3.60,cream,false,.005);
    }
    function playstation5(x,y,z,rotY){
      const g=new THREE.Group();
      g.position.set(x,y,z);
      g.rotation.y=rotY;
      const psWhite=std({color:0xf3f5f8,roughness:.28,metalness:.04});
      const psGloss=std({color:0x0e1016,roughness:.12,metalness:.20});
      const psMatte=std({color:0x1b1d24,roughness:.62,metalness:.08});
      const psLed=std({color:0xa8e4ff,emissive:0x389bff,emissiveIntensity:3.0,roughness:.2});
      const psPort=std({color:0x050608,roughness:.4,metalness:.5});
      const add=(geo,mat,px,py,pz,rx=0,ry=0,rz=0)=>{
        const m=new THREE.Mesh(geo,mat);
        m.position.set(px,py,pz);
        if(rx||ry||rz)m.rotation.set(rx,ry,rz);
        m.castShadow=true;m.receiveShadow=true;
        g.add(m);
        return m;
      };
      // Circular matte-black vertical stand.
      add(new THREE.CylinderGeometry(.070,.076,.012,32),psMatte,0,.006,0);
      add(new THREE.CylinderGeometry(.058,.066,.005,24),psGloss,0,.014,0);
      // Curved glossy-black inner core (arched top silhouette in YZ, extruded along X).
      const coreShape=new THREE.Shape();
      coreShape.moveTo(-.112,0);
      coreShape.lineTo(.112,0);
      coreShape.lineTo(.116,.315);
      coreShape.quadraticCurveTo(.112,.356,.068,.360);
      coreShape.lineTo(-.068,.360);
      coreShape.quadraticCurveTo(-.112,.356,-.116,.315);
      coreShape.closePath();
      const coreGeo=new THREE.ExtrudeGeometry(coreShape,{depth:.048,bevelEnabled:true,bevelThickness:.006,bevelSize:.005,bevelSegments:3});
      coreGeo.translate(0,0,-.024);
      coreGeo.rotateY(Math.PI/2);
      add(coreGeo,psGloss,0,.014,0);
      // Recessed upper vent fins along both sides of the inner core.
      for(const s of [-1,1]){
        add(new THREE.BoxGeometry(.005,.185,.214),psMatte,s*.029,.265,0);
        // Iconic blue-white LED light strips tucked into the front-upper collar seams.
        add(new THREE.BoxGeometry(.004,.165,.006),psLed,s*.028,.274,.114,0,0,-s*.055);
      }
      // Sculpted white dual-shell faceplates with signature flared top V-collar wings.
      function makePlate(side){
        const sh=new THREE.Shape();
        sh.moveTo(-.120,0);
        sh.lineTo(.120,0);
        sh.lineTo(.132,.345);
        sh.quadraticCurveTo(.134,.382,.118,.386);
        sh.quadraticCurveTo(.045,.364,0,.362);
        sh.quadraticCurveTo(-.045,.364,-.118,.386);
        sh.quadraticCurveTo(-.134,.382,-.132,.345);
        sh.closePath();
        const geo=new THREE.ExtrudeGeometry(sh,{depth:.009,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:2});
        geo.translate(0,0,-.0045);
        geo.rotateY(Math.PI/2);
        // Gently flare the faceplate outward near the top and add the disc-drive bulge on the +X side.
        const pos=geo.attributes.position;
        for(let i=0;i<pos.count;i++){
          const py=pos.getY(i),pz=pos.getZ(i);
          const t=Math.max(0,Math.min(1,py/.386));
          let flare=side*(.002+t*t*.014+Math.pow(Math.abs(pz)/.134,2)*t*.006);
          if(side>0){
            const dy=(py-.15)/.14,dz=(pz-.015)/.105;
            const bulge=Math.max(0,1-dy*dy-dz*dz);
            flare+=bulge*bulge*.018;
          }
          pos.setX(i,pos.getX(i)+flare);
        }
        geo.computeVertexNormals();
        return geo;
      }
      add(makePlate(-1),psWhite,-.033,.014,0);
      add(makePlate(1),psWhite,.033,.014,0);
      // Disc-drive slot on the front-right edge.
      add(new THREE.BoxGeometry(.003,.118,.006),psPort,.044,.152,.122);
      // Front USB-A, USB-C ports and power/eject micro-buttons on the glossy spine.
      add(new THREE.BoxGeometry(.012,.005,.003),psPort,0,.130,.121);
      add(new THREE.BoxGeometry(.009,.004,.003),psPort,0,.114,.121);
      add(new THREE.BoxGeometry(.004,.014,.003),psMatte,0,.076,.120);
      add(new THREE.BoxGeometry(.004,.010,.003),psMatte,0,.056,.120);

      // DualSense wireless controller resting beside the PS5 on the rack.
      const pad=new THREE.Group();
      pad.position.set(-.115,.014,.015);
      pad.rotation.y=.28;
      const padd=(geo,mat,px,py,pz,rx=0,ry=0,rz=0)=>{
        const m=new THREE.Mesh(geo,mat);
        m.position.set(px,py,pz);
        if(rx||ry||rz)m.rotation.set(rx,ry,rz);
        m.castShadow=true;m.receiveShadow=true;
        pad.add(m);
      };
      // Central body + matte-black lower bridge + touchpad.
      padd(boxGeo(.084,.026,.056,.010,2),psWhite,0,.008,-.004);
      padd(boxGeo(.070,.022,.034,.008,2),psMatte,0,.003,.016);
      padd(boxGeo(.046,.004,.026,.002,1),psWhite,0,.021,-.010);
      for(const s of [-1,1]){
        // Glowing blue-white touchpad light bar edges.
        padd(new THREE.BoxGeometry(.0025,.003,.024),psLed,s*.024,.021,-.010);
        // Angled ergonomic side grips.
        padd(new THREE.CapsuleGeometry(.014,.044,6,12),psWhite,s*.050,.003,.016,Math.PI/2-.22,0,-s*.34);
        // Analog thumbsticks.
        padd(new THREE.CylinderGeometry(.008,.009,.010,14),psMatte,s*.020,.022,.012);
        padd(new THREE.CylinderGeometry(.0095,.0085,.003,14),psMatte,s*.020,.028,.012);
        // L1/R1 shoulder bumpers.
        padd(boxGeo(.024,.009,.010,.003,1),psMatte,s*.042,.014,-.032);
      }
      // D-pad (left) and four face buttons (right).
      padd(new THREE.BoxGeometry(.016,.003,.005),psMatte,-.040,.022,-.008);
      padd(new THREE.BoxGeometry(.005,.003,.016),psMatte,-.040,.022,-.008);
      for(const [dx,dz] of [[0,-.007],[0,.007],[-.007,0],[.007,0]]){
        padd(new THREE.CylinderGeometry(.0032,.0032,.003,10),psMatte,.040+dx,.022,-.008+dz);
      }
      g.add(pad);
      world.add(g);
    }
    const rack=orient(6.986,tvZ,1,0);
    carcass(6.97,tvZ,1,0,2.055,.27,.407,.083,walnut);
    furn(6.86,tvZ,.334,2.103,.047,.49,walnut,false,.009);
    for(let j=0;j<4;j++)panel(rack,(j-1.5)*.506,.103,.506,.371,walnut,j%2?-1:1);
    for(const s of [-1,1]){
      furn(6.85,tvZ+s*.937,.239,.067,.085,0,walnut,false);
      pot(6.91,.537,tvZ+s*.624,.61);
    }
    playstation5(6.835,.537,tvZ+.83,Math.PI/2+.18);
    rack(0,-.242,1.476,.066,.855,.786,matDark,false,.013);
    rack(0,-.203,1.44,.012,.815,.806,matBlack,false,.004);
    rack(0,-.054,.91,.09,.061,.537,matDark,false,.019);
    picture(9.795,4,1.323,.777,1.357,-1,0,matArt[0]);
    curtainRod(8.239,9.716,2.288,'x',2.68);
    curtain(8.25,8.52,2.318,'x',2.65,.02,matCurtain);
    curtain(9.502,9.726,2.318,'x',2.65,.02,matCurtain);
    plant(9.49,5.49,1.12);
    plant(9.485,2.645,.88);
    ceiling(8.245,4,3.11,3.60,H_SALA);
  }

  livingRoom();

  // Jantar e cozinha
  // Bancada contínua à direita. A geladeira fica junto ao arco.
  const right=orient(9.194,0,-1,0);
  carcass(9.22,8.46,-1,0,3.32,.58,.855,.035,sage,true,0);
  furn(9.49,8.46,.64,3.33,.046,.89,marble,false,.008);
  right(8.46,.004,3.3,.023,.082,0,matDark,false);
  const backsplash=std({color:0xf0dfbf,roughness:.33});
  furn(9.784,8.46,.024,3.32,.68,.936,cream,false);
  // Rejunte diagonal fino sobre a pedra clara.
  for(let i=0;i<18;i++)for(let j=0;j<7;j++){
    const z=6.87+i*.184+j%2*.092;
    if(z>6.90&&z<10.02) furn(9.769,z,.008,.128,.128,.940+j*.092,backsplash,false,.002).rotation.x=Math.PI/4;
  }
  // Portas, gavetas, forno e lava-louças sob a bancada.
  for(const [z,w] of [[7.00,.40],[7.99,.38],[9.945,.35]]){
    for(let i=0;i<3;i++)panel(right,z,.09+.265*i,w,.265,sage);
  }
  for(const k of [-1,1])panel(right,8.675+k*.2475,.09,.495,.795,sage,-k);
  for(const [z,w,oven] of [[7.50,.60,false],[9.47,.59,true]]){
    const first=world.children.length;
    right(z,.003,w-.01,.043,.65,.095,matSteel,false,.007);
    right(z,.075,w-.09,.032,.03,.704,matSteel,false,.008);
    for(const side of [-1,1])right(z+side*(w/2-.073),.051,.022,.055,.025,.705,matSteel,false);
    if(oven)right(z,.029,.54,.022,.524,.164,matBlack,false,.012);
    movable(first,oven?'forno':'lava-louças',9.194,.095,z,(group,t)=>{group.rotation.z=t*1.49;});
    for(const side of [-1,1])right(z+side*(w/2-.01),-.293,.02,.56,.78,.095,matDark,false);
    right(z,-.564,w,.02,.78,.095,matDark,false);
    for(const y of [.245,.475])for(let i=0;i<12;i++)right(z+(i-5.5)*.044,-.277,.009,.48,.009,y,matMetal,false);
    right(z,.003,w-.01,.043,.13,.745,matSteel,false);
    right(z,.03,w-.033,.017,.107,.752,matBlack,false);
    right(z,.046,.115,.01,.035,.79,matScreen,false);
    if(oven){
      for(const sign of [-1,1])cyl(.024,.024,.034,20,matMetal,9.136,.808,z+sign*.193).rotation.z=Math.PI/2;
    }
  }
  furn(9.48,9.47,.478,.57,.012,.936,matBlack,false);
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=9.48+a*.111,z=9.47+b*.139;
    cyl(.066,.066,.014,24,matSteel,x,.956,z);
    cyl(.049,.049,.014,24,matDark,x,.969,z);
    for(const angle of [0,Math.PI/2])box(x,.981,z,.184,.014,.009,matDark,false).rotation.y=angle;
  }
  furn(9.47,8.675,.426,.646,.008,.936,matMetal,false,.003);
  furn(9.47,8.675,.396,.61,.009,.937,matSteel,false,.004);
  tube([[9.726,.94,8.675],[9.726,1.20,8.675],[9.61,1.30,8.675],[9.497,1.24,8.675],[9.497,1.18,8.675]],.014,gold);
  cyl(.024,.029,.075,20,gold,9.726,.97,8.675);
  pot(9.61,.937,7.25,.9);
  for(const [z,h] of [[8.03,.195],[8.16,.143]]){
    cyl(.055,.055,h,20,matWhite,9.68,.936+h/2,z);
    cyl(.057,.057,.019,20,walnut,9.68,.945+h,z);
  }
  // Aéreos, nicho aberto e iluminação sob o armário.
  carcass(9.45,8.135,-1,0,2.67,.35,.97,1.576,sage,false,2);
  const upper=orient(9.435,0,-1,0);
  for(let i=0;i<6;i++)panel(upper,6.8+(i+.5)*.445,1.576,.445,.961,sage,i%2?-1:1);
  furn(9.615,9.803,.335,.656,.97,1.576,walnut,false);
  furn(9.44,9.803,.033,.58,.91,1.604,matWoodDk,false);
  for(let j=0;j<3;j++){
    const y=1.593+j*.303;
    furn(9.46,9.80,.212,.637,.024,y,walnut,false);
    for(let k=0;k<3;k++)cyl(.059,.054,.128+k*.018,18,k%2?matPot:matWhite,9.396,y+.089+k*.009,9.612+k*.182);
  }
  furn(9.583,8.46,.392,3.335,.057,2.545,sage,false);
  furn(9.56,8.46,.106,3.28,.014,1.561,glow,false);
  furn(9.6,9.47,.376,.57,.033,1.535,matSteel,false);
  // Geladeira inox de duas portas e gaveta inferior.
  carcass(9.134,6.39,-1,0,.802,.66,2.01,0,matWhite,true,3);
  for(const side of [-1,1]){
    const first=world.children.length;
    furn(9.102,6.39+side*.201,.061,.392,1.405,.588,matSteel,false,.024,3);
    furn(9.03,6.39+side*.05,.036,.024,.734,.876,matMetal,false,.01);
    for(const y of [.9,1.57])furn(9.054,6.39+side*.05,.06,.018,.019,y,matMetal,false);
    cabinet(first,9.102,6.39+side*.201,-1,0,.392,.588,1.405,-side,matSteel,'geladeira');
  }
  const freezer=world.children.length;
  furn(9.104,6.39,.062,.791,.524,.045,matSteel,false,.019);
  furn(9.039,6.39,.035,.623,.028,.471,matMetal,false,.009);
  cabinet(freezer,9.104,6.39,-1,0,.791,.045,.524,0,matSteel);
  carcass(9.13,6.39,-1,0,.802,.664,.555,2.015,sage,false);
  for(const k of [-1,1])panel(orient(9.11,0,-1,0),6.39+k*.20,2.016,.40,.54,sage,-k);

  // Ponto de café entre as portas do dormitório e do banheiro.
  const coffee=orient(5.655,8.06,1,0);
  carcass(5.64,8.06,1,0,1.4,.58,.86,.04,walnut);
  furn(5.369,8.06,.61,1.43,.045,.90,marble,false);
  for(let i=0;i<4;i++){
    panel(coffee,(i-1.5)*.35,.104,.35,.594,walnut,i%2?-1:1);
    panel(coffee,(i-1.5)*.35,.70,.35,.193,walnut);
  }
  furn(5.083,8.06,.04,1.40,1.57,.945,matWoodDk,false);
  for(const s of [-1,1])furn(5.244,8.06+s*.676,.352,.048,1.578,.945,walnut,false);
  const wineGlassMat=std({color:0xdce6ec,roughness:.06,metalness:.25,transparent:true,opacity:.32,envMapIntensity:1.5,depthWrite:false});
  const wineGreen=std({color:0x1b3322,roughness:.14,metalness:.12});
  const wineDark=std({color:0x171419,roughness:.12,metalness:.14});
  const wineRed=std({color:0x5a101b,roughness:.16,metalness:.08});
  function wineBottle(x,y,z,mat,capMat){
    cyl(.035,.037,.185,20,mat,x,y+.092,z);
    cyl(.014,.035,.046,20,mat,x,y+.208,z);
    cyl(.013,.013,.068,16,mat,x,y+.264,z);
    cyl(.0365,.0365,.068,20,cream,x,y+.098,z);
    cyl(.014,.014,.030,16,capMat,x,y+.292,z);
  }
  function wineGoblet(x,y,z){
    cyl(.028,.031,.005,18,wineGlassMat,x,y+.003,z);
    cyl(.0035,.0035,.082,12,wineGlassMat,x,y+.046,z);
    cyl(.034,.018,.046,20,wineGlassMat,x,y+.108,z);
    cyl(.031,.034,.044,20,wineGlassMat,x,y+.153,z);
  }
  for(let j=0;j<=3;j++){
    const y=1.472+j*.339;
    furn(5.243,8.06,.375,1.41,.034,y,walnut,false);
    furn(5.386,8.06,.028,1.298,.012,y-.012,glow,false);
    if(j===3)break;
    if(j===0){
      // Prateleira inferior (altura dos olhos): garrafas de vinho à esquerda + fileira de taças de vinho à direita.
      for(let i=0;i<5;i++){
        const bx=5.21+(i%2?-.038:.036), bz=7.50+i*.112;
        wineBottle(bx,y+.034,bz,i%2?wineGreen:wineDark,i%3===0?wineRed:gold);
      }
      for(let i=0;i<5;i++){
        wineGoblet(5.26,y+.034,8.14+i*.108);
      }
    } else if(j===1){
      // Prateleira do meio: potes/vasinho à esquerda + trio de garrafas e taças à direita.
      pot(5.245,y+.034,7.56,.64);
      for(let i=0;i<2;i++){
        const h=i?.17:.13, z=7.76+i*.18;
        cyl(.062,.057,h,20,i?cream:sage,5.24,y+.034+h/2,z);
        cyl(.064,.064,.016,20,gold,5.24,y+.034+h+.008,z);
      }
      for(let i=0;i<3;i++) wineBottle(5.22+(i===1?.034:-.02),y+.034,8.14+i*.108,i===1?wineDark:wineGreen,i===1?gold:wineRed);
      for(let i=0;i<2;i++) wineGoblet(5.27,y+.034,8.50+i*.11);
    } else {
      for(let i=0;i<6;i++){
        const z=7.545+.206*i;
        if(i===2){pot(5.245,y+.034,z,.64);continue;}
        const h=[.135,.18,.115][(i+j)%3];
        cyl(.067,.061,h,20,[cream,matPot,sage][(i+2*j)%3],5.24,y+.034+h/2,z);
        cyl(.068,.068,.017,20,gold,5.24,y+h+.077,z);
      }
    }
  }
  furn(5.355,8.274,.347,.34,.363,.945,matBlack,false,.037,3);
  furn(5.53,8.274,.036,.298,.096,1.189,matSteel,false,.009);
  furn(5.562,8.274,.139,.306,.022,.95,matSteel,false);
  for(const s of [-1,1]){
    cyl(.041,.035,.077,24,matWhite,5.563,1.011,8.274+s*.066);
    cyl(.011,.011,.049,12,gold,5.565,1.172,8.274+s*.066);
  }
  pot(5.40,.945,7.576,.93);
  for(let i=0;i<3;i++)cyl(.046,.038,.104,20,cream,5.49,.998,7.787+.115*i);
  // Mesa no sentido do quintal com oito cadeiras de encosto curvo.
  const tx=7.43,tz=8.06;
  furn(tx,tz,.96,1.82,.062,.738,walnut,true,.027,3);
  furn(tx,tz,.85,1.71,.078,.66,walnut,false);
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=tx+.393*a,z=tz+.78*b;
    cyl(.047,.028,.673,16,walnut,x,.34,z);
    cyl(.033,.032,.067,16,gold,x,.043,z);
  }
  function seat(x,z,nx,nz){
    const P=orient(x,z,nx,nz);
    P(0,0,.416,.419,.042,.378,walnut,true,.017);
    P(0,0,.414,.404,.062,.418,flax,false,.028);
    for(const a of [-1,1]) for(const b of [-1,1])P(a*.176,b*.168,.033,.033,.389,0,walnut,false,.009);
    P(0,.184,.366,.039,.293,.509,flax,false,.018);
    const point=(u,y)=>[x+nx*.19+nz*u,y,z+nz*.19+nx*u];
    tube([point(-.191,.388),point(-.19,.76),point(-.136,.821),point(0,.836),point(.136,.821),point(.19,.76),point(.191,.388)],.018,walnut);
    for(let i=-6;i<=6;i++)P(i*.027,.205,.005,.004,.284,.512,walnut,false,0);
    for(let i=0;i<10;i++)P(0,.206,.35,.004,.005,.52+i*.029,walnut,false,0);
  }
  for(const k of [-1,1]){
    for(const offset of [-.57,0,.57])seat(tx+k*.635,tz+offset,k,0);
    seat(tx,tz+k*1.039,0,k);
  }
  cyl(.216,.212,.024,40,matWoodDk,tx,.812,tz);
  pot(tx,.824,tz,1.16);
  for(let i=0;i<9;i++){
    const x=tx+.102*Math.sin(i*2.4),z=tz+.109*Math.cos(i*2.4),y=1.262+.055*Math.cos(i);
    tube([[tx,.973,tz],[x,1.156,z],[x,y,z]],.003,sage);
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3;
      const petal=sph(.016,i%2?cream:matPot,x+.014*Math.cos(a),y,z+.014*Math.sin(a),.67);
      petal.rotation.z=.38*Math.sin(i);
    }
    sph(.011,gold,x,y+.008,z);
  }
  ceiling(tx,tz,4.74,4.16,H);
  // Moldura do arco e cortinas recolhidas na saída para o quintal.
  for(const z of [5.777,6.003]){
    for(const s of [-1,1]){
      box(7.97+s*1.249,.90,z,.098,1.80,.048,cream,false,.007);
      for(const y of [.135,1.74])box(7.97+s*1.249,y,z,.129,.065,.072,cream,false,.005);
    }
    for(const offset of [.014,.072]){
      const r=.30+offset;
      const pts=[];
      for(let i=0;i<=32;i++){
        const a=Math.PI*i/32;
        pts.push([7.97+(i<=16?-.90:.90)-r*Math.cos(a),1.8+r*Math.sin(a),z]);
        if(i===16)pts.push([8.87,1.8+r,z]);
      }
      for(let i=1;i<pts.length;i++){
        const [x0,y0]=pts[i-1],[x1,y1]=pts[i];
        box((x0+x1)/2,(y0+y1)/2,z,Math.hypot(x1-x0,y1-y0)+.006,.054,.045,cream,false).rotation.z=Math.atan2(y1-y0,x1-x0);
      }
    }
  }
  curtainRod(6.59,9.29,10.016,'x',2.46);
  for(const [a,b] of [[6.55,6.986],[8.979,9.19]])curtain(a,b,10.012,'x',2.44,.024,matCurtain);
  plant(6.47,9.856,.84);
  for(const x of [7.21,8.85]){
    cyl(.176,.127,.339,28,matPot,x,.153,10.65);
    cyl(.183,.182,.033,28,matPot,x,.31,10.65);
    clump(x,.318,10.65,.92,.312);
    clump(x,.32,10.65,.55,.327);
  }
})();

// ============================================================
//  KIDS ROOM — Dorm.02 (x 1,70–4,85 · z 5,98–8,55)
// ============================================================
(function(){
  const kBlue = std({ color:0x7f9e96, roughness:0.55, aoMap:AO_OBJ });
  const kRed  = std({ color:0xc27b58, roughness:0.55, aoMap:AO_OBJ });
  const kYel  = std({ color:0xe0b668, roughness:0.55, aoMap:AO_OBJ });
  const kGrn  = std({ color:0x819c69, roughness:0.55, aoMap:AO_OBJ });
  const kFur  = fabric(0xb98a5e);
  const kQuiltB = fabric(0x7f9e96), kQuiltR = fabric(0xc27b58);
  // --- BELICHE 2,00 × 1,00 × 1,60 (x 2,82–4,82, z 7,55–8,53) ---
  const bx = 3.82, bz = 8.04;
  [[2.855,7.585],[2.855,8.495],[4.785,7.585],[4.785,8.495]].forEach(([x,z])=>
    furn(x, z, 0.07, 0.07, 1.60, 0, matWood, false, 0.01));
  [[0.22, kQuiltB],[1.10, kQuiltR]].forEach(([y, quilt])=>{
    furn(bx, bz, 1.93, 0.91, 0.03, y, matWood, true);
    furn(bx, 7.585, 1.93, 0.03, 0.12, y, matWood, false);
    furn(bx, 8.495, 1.93, 0.03, 0.12, y, matWood, false);
    furn(bx, bz, 1.88, 0.88, 0.14, y+0.03, matBed, false, 0.04, 3);
    furn(bx+0.15, bz, 1.56, 0.91, 0.04, y+0.15, quilt, false, 0.02, 2);
    furn(bx-0.72, bz, 0.40, 0.58, 0.10, y+0.16, matBed, false, 0.045, 3);
  });
  furn(4.10, 7.585, 1.40, 0.03, 0.10, 1.48, matWood, false);
  [3.40, 4.10].forEach(x=> furn(x, 7.585, 0.04, 0.03, 0.30, 1.22, matWood, false));
  [2.95, 3.33].forEach(x=> furn(x, 7.555, 0.04, 0.04, 1.40, 0.0, matWood, false, 0.008));
  [0.32, 0.60, 0.88, 1.16].forEach(y=> furn(3.14, 7.555, 0.38, 0.035, 0.03, y, matWood, false, 0.006));
  // --- ESCRIVANINHA infantil 0,90 × 0,50, tampo a 0,62 ---
  const D = orient(1.95, 7.30, 1, 0);
  D(0, 0, 0.90, 0.50, 0.025, 0.60, matCabinet, true, 0.006);
  D(-0.435, 0, 0.03, 0.48, 0.60, 0, matCabinet, false);
  D( 0.435, 0, 0.03, 0.48, 0.60, 0, matCabinet, false);
  D(0.25, -0.02, 0.36, 0.44, 0.22, 0.36, kYel, false, 0.01);
  furn(2.00, 7.10, 0.30, 0.22, 0.012, 0.625, matCabinet, false, 0.003);
  [[0.12,kRed],[0.14,kBlue],[0.16,kGrn]].forEach(([h,m],i)=>
    cyl(0.005, 0.005, h, 6, m, 1.80, 0.625+h/2, 7.55+i*0.025));
  furn(2.48, 7.30, 0.34, 0.34, 0.03, 0.29, kGrn, false, 0.01);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=> furn(2.48+a*0.14, 7.30+b*0.14, 0.03, 0.03, 0.29, 0, kGrn, false, 0.008));
  furn(2.64, 7.30, 0.03, 0.34, 0.30, 0.32, kGrn, false, 0.01);
  // --- GUARDA-ROUPA 1,20 × 0,55 × 1,90 ---
  carcass(2.7,6.53,0,1,1.2,.55,1.9,0,matCabinet,true,3);
  cabDoors(2.70, 6.53, 1.20, 1.84, 0.04, 2, 0, 1, kBlue);
  // --- BAÚ de brinquedos ---
  furn(3.69, 6.18, 0.62, 0.40, 0.40, 0, kRed, true, 0.02);
  furn(3.69, 6.18, 0.64, 0.42, 0.05, 0.40, kYel, false, 0.02);
  // --- TAPETE redondo + brinquedos ---
  const rug = new THREE.Mesh(new THREE.CircleGeometry(0.60, 48), std({ map:T_KIDRUG, normalMap:T_RUG.normalMap, roughness:1.0 }));
  rug.rotation.x = -Math.PI/2; rug.position.set(3.30, 0.012, 7.00); rug.receiveShadow = true; world.add(rug);
  [[3.10,6.85,kRed],[3.18,6.82,kBlue],[3.14,6.84,kYel]].forEach(([x,z,m],i)=> furn(x, z, 0.06, 0.06, 0.06, 0.012+i*0.06, m, false, 0.006));
  sph(0.11, kGrn, 3.65, 0.122, 7.20);
  const tx = 3.05, tz = 7.20;
  sph(0.08, kFur, tx, 0.092, tz); sph(0.06, kFur, tx, 0.21, tz);
  sph(0.022, kFur, tx-0.045, 0.265, tz); sph(0.022, kFur, tx+0.045, 0.265, tz);
  sph(0.03, kFur, tx-0.09, 0.11, tz); sph(0.03, kFur, tx+0.09, 0.11, tz);
  picture(4.85, 7.22, 0.30, 0.40, 1.30, -1, 0, matArt[3]);
  // --- MÓBILE + estrelas ---
  [[3.10,7.00,kRed],[3.30,6.90,kYel],[3.50,7.05,kBlue]].forEach(([x,z,m],i)=>{
    box(x, 2.45-i*0.04, z, 0.004, 0.30, 0.004, matDark, false);
    sph(0.05, m, x, 2.28-i*0.04, z);
  });
  [[2.25,6.40],[3.60,6.60],[2.55,7.80],[4.30,7.20],[2.05,7.00]].forEach(([x,z])=>
    cyl(0.04, 0.04, 0.006, 6, matLamp, x, CEIL-0.016, z));
  // --- cortinas na janela oeste ---
  curtainRod(6.30, 8.28, 1.77, 'z', 2.40);
  curtain(6.32, 6.72, 1.79, 'z', 2.37, 0.95, matKidCurt);
  curtain(7.86, 8.26, 1.79, 'z', 2.37, 0.95, matKidCurt);
})();

// ============================================================
//  SUÍTE MASTER — quarto 3,80 × 2,80 + nicho/closet 1,40 × 2,60
// ============================================================
const renderSuiteMirror = buildSuite({
  world,box,furn,cyl,sph,clump,plant,curtain,picture,tex,cnv,std,fabric,cabinet,carcass,drawers,
  linen:matHead,duvet:matQuilt,oak:matWood,walnut:matWoodDk,brass:matBronze,
  light:matLamp,books:BOOKS,hq:HQ
});

// ============================================================
// Folha de correr no trilho interno, recolhida atrás do vidro fixo.
function showerDoor(x,z,w,horizontal){
  const first=world.children.length;
  const P=orient(x,z,horizontal?0:1,horizontal?1:0);
  P(0,0,w,.009,1.89,.024,matGlass,false);
  P(w/2-.009,0,.018,.016,1.89,.024,matBronze,false);
  P(w/2-.072,0,.032,.066,.042,1.04,matMetal,false,.007);
  const col=addCollider(0,0,0,0);
  const rx=horizontal ? w/2 : .006,rz=horizontal ? .006 : w/2;
  movable(first,'box',x,0,z,(group,t,person)=>{
    const cx=x-(horizontal?w*t:0),cz=z-(horizontal?0:w*t);
    if(person && Math.abs(person.x-cx)<rx+person.radius && Math.abs(person.z-cz)<rz+person.radius)return false;
    group.position.set(cx,0,cz);
    Object.assign(col,{minx:cx-rx,maxx:cx+rx,minz:cz-rz,maxz:cz+rz});
  },1);
}

//  WC SUÍTE (x 2,35–4,55 · z 13,34–15,74)
// ============================================================
(function(){
  furn(3.45, 15.29, 2.20, 0.90, 0.02, 0, matStone, false, 0);           // piso do box
  furn(3.10, 14.84, 1.50, 0.008, 1.90, 0.02, matGlass, true, 0);          // vidro fixo
  showerDoor(4.19,14.865,.72,true);
  furn(3.45, 14.84, 2.20, 0.025, 0.025, 1.92, matMetal, false, 0.006);
  furn(2.36, 14.84, 0.02, 0.025, 1.90, 0.02, matMetal, false, 0.006);
  cyl(0.012, 0.012, 0.40, 10, matMetal, 2.38, 2.00, 15.30);               // chuveiro
  const arm = cyl(0.01, 0.01, 0.18, 10, matMetal, 2.47, 2.19, 15.30); arm.rotation.z = Math.PI/2;
  cyl(0.10, 0.10, 0.02, 32, matMetal, 2.58, 2.17, 15.30);
  cyl(0.035, 0.035, 0.05, 16, matMetal, 2.37, 1.20, 15.30).rotation.z = Math.PI/2;
  cyl(.012,.012,.40,10,matMetal,4.52,2,15.30);
  cyl(.01,.01,.18,10,matMetal,4.43,2.19,15.30).rotation.z=Math.PI/2;
  cyl(.10,.10,.02,32,matMetal,4.32,2.17,15.30);
  cyl(.035,.035,.05,16,matMetal,4.53,1.20,15.30).rotation.z=Math.PI/2;
  toilet(2.72, 14.33, -1, 0);
  furn(2.37, 13.95, 0.02, 0.12, 0.10, 0.65, matMetal, false, 0.004);

  towel(2.37, 13.66, 1.30, 0.45, 1, 0, matSheet);
})();

// ============================================================
//  WC SOCIAL (x 2,35–4,85 · z 8,74–10,14)
// ============================================================
(function(){
  furn(2.775, 9.44, 0.85, 1.40, 0.02, 0, matStone, false, 0);
  furn(3.20, 9.17, 0.008, 0.86, 1.90, 0.02, matGlass, true, 0);
  showerDoor(3.175,9.86,.56,false);
  furn(3.20, 9.44, 0.025, 1.40, 0.025, 1.92, matMetal, false, 0.006);
  cyl(0.012, 0.012, 0.40, 10, matMetal, 2.78, 2.00, 8.76);
  const arm = cyl(0.01, 0.01, 0.18, 10, matMetal, 2.78, 2.19, 8.85); arm.rotation.x = Math.PI/2;
  cyl(0.10, 0.10, 0.02, 32, matMetal, 2.78, 2.17, 8.96);
  toilet(3.77, 9.11, 0, -1);

  furn(3.40, 8.76, 0.12, 0.02, 0.10, 0.65, matMetal, false, 0.004);
  towel(3.60, 10.14, 1.30, 0.45, 0, -1, matThrow);
})();

// ============================================================
//  ÁREA DE SERVIÇO (pátio aberto x 6,35–9,80 · z 10,34–15,94)
// ============================================================
(function(){
  const T = orient(6.65, 10.85, 1, 0);
  carcass(6.94,10.85,1,0,.55,.58,.8,0,matCabinet);
  cabDoors(6.94, 10.85, 0.55, 0.76, 0.02, 1, 1, 0, matCabinet);
  T(0, 0, 0.60, 0.62, 0.06, 0.80, matWhite, false, 0.015);
  T(0, 0.04, 0.46, 0.40, 0.005, 0.861, matDark, false, 0);
  T(0, -0.21, 0.52, 0.14, 0.08, 0.86, matWhite, false, 0.01);
  faucet(6.38, 10.85, 1.00, 1, 0);
  // máquina de lavar frontal 0,60 × 0,60 × 0,85
  furn(6.65,11.702,.54,.56,.05,-.02,matDark,false);
  furn(6.65,10.85,.53,.52,.04,-.02,matDark,false);
  furn(6.65, 11.70, 0.60, 0.60, 0.85, 0.02, matWhite, true, 0.02, 2);
  const washer=world.children.length;
  const port = cyl(0.20, 0.20, 0.03, 36, matSteel, 6.96, 0.42, 11.70); port.rotation.z = Math.PI/2;
  const glass = cyl(0.15, 0.15, 0.035, 36, matBlack, 6.965, 0.42, 11.70); glass.rotation.z = Math.PI/2;
  cabinet(washer,6.96,11.70,1,0,.4,.22,.4,1,matWhite,"lavadora");
  furn(6.953, 11.70, 0.008, 0.56, 0.10, 0.74, matDark, false, 0.004);
  furn(6.96, 11.85, 0.01, 0.06, 0.04, 0.77, matScreen, false, 0);
  furn(6.50, 11.30, 0.30, 1.40, 0.025, 1.55, matWood, false);


  plant(9.40, 15.55, 1.1);
})();

// -- Churrasqueira de tijolinho no muro leste do pátio (porte de fogão 0,66 × 0,95)
(function(){
  const CX = 9.47, CZ = 13.475;
  const matEmber = std({ color:0x401008, emissive:0xff5a1e, emissiveIntensity:2.5, roughness:0.9 });
  furn(CX, CZ,        0.66, 0.95, 0.86, 0.00, matBrick, true, 0.004);
  furn(CX, CZ,        0.72, 1.01, 0.04, 0.86, matGranite, false, 0.006);
  furn(CX, CZ-0.42,   0.66, 0.11, 0.62, 0.90, matBrick, false, 0.004);
  furn(CX, CZ+0.42,   0.66, 0.11, 0.62, 0.90, matBrick, false, 0.004);
  furn(CX+0.28, CZ,   0.11, 0.95, 0.62, 0.90, matBrick, false, 0.004);
  furn(CX-0.05, CZ,   0.50, 0.70, 0.06, 0.90, matDark,  false, 0);
  furn(CX-0.05, CZ,   0.46, 0.64, 0.02, 0.96, matEmber, false, 0);
  for(let i=0;i<12;i++) furn(CX-0.05, CZ-0.33+i*0.06, 0.52, 0.006, 0.006, 1.03, matMetal, false, 0); // grelha
  furn(CX, CZ,        0.72, 1.01, 0.26, 1.52, matBrick, false, 0.004);
  furn(CX, CZ,        0.34, 0.36, 0.62, 1.78, matBrick, false, 0.004);
  furn(CX, CZ,        0.46, 0.48, 0.08, 2.40, matBrick, false, 0.004);
  [-0.25, 0, 0.25].forEach((d,i)=> box(CX-0.02 - i*0.03, 1.26, CZ+d, 0.55, 0.008, 0.008, matMetal, false));
  furn(CX, 14.45, 0.66, 0.90, 0.86, 0.0, matBrick, true, 0.004);
  furn(CX, 14.45, 0.72, 0.96, 0.04, 0.86, matGranite, false, 0.006);
})();

// ============================================================
//  VIZINHANÇA (BUILD 20) — casas dos dois lados, da frente e de trás.
//  Lote padrão de bairro 10 × 20, recuo frontal de 2 m, térrea (2,85–3,15)
//  ou sobrado (5,75), muro de 1,90–2,30 com portão de garagem 3,60 e social
//  1,00. Cada lote é um platô no nível da rua em declive (lotY), com arrimo.
//  Gerado com semente fixa: a rua é sempre a mesma.
// ============================================================
const lotY = xc => sideY(xc) + 0.56;            // o nosso lote (centro x 5) dá 0
(function(){
  let seed = 20261006;
  const R = ()=>{ seed = (seed*16807) % 2147483647; return (seed-1)/2147483646; };
  const pick = a => a[(R()*a.length)|0];
  const range = (a,b)=> a + R()*(b-a);
  const EXT = [0xf3ead9, 0xdcc9a6, 0xbfd3d9, 0xeacba2, 0xc9d3b9, 0xe9e4dc, 0xd8b9a8, 0xb8c4cf, 0xf0d9c4]
    .map(c=>{ const m = matExt.clone(); m.color.setHex(c); m.aoMap = null; return m; });
  const EXTG = EXT.map(m=>{ const g = m.clone(); g.side = THREE.DoubleSide; return g; });
  const MUROS = [0xd9d2c4, 0xc9c1b2, 0xe6e0d4, 0xbdb4a3]
    .map(c=>{ const m = matMuro.clone(); m.color.setHex(c); m.aoMap = null; return m; });
  const GATES = [0x3a3d42, 0x5a4636, 0xe8e6e0, 0x2f4a3a, 0x6d7278]
    .map(c=> std({ map:T_GATE.map, normalMap:T_GATE.normalMap, color:c, roughness:0.45, metalness:0.35 }));
  const nGlass = std({ color:0x1d2830, roughness:0.06, metalness:0.0, envMapIntensity:1.3 });
  const FRAMES = [std({ color:0xf3f1ec, roughness:0.4 }), std({ color:0x9aa0a6, roughness:0.35, metalness:0.6 }),
                  std({ color:0x3b3026, roughness:0.5 })];
  const pave = std(withSet(T_CONC, { color:0xd2cdc2, roughness:1.0 }));
  const lawn = std(withSet(T_GROUND, { roughness:1.0 }));

  const scrubSoil = std(withSet(T_CONC,{color:0xb59a79,roughness:1}));
  // Textura de blocos de concreto cinza aparente (3 fiadas) para a muretinha dos terrenos vazios.
  const blockGray = (()=>{
    const c = cnv(256, 128), g = c.getContext('2d');
    g.fillStyle = '#979288'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(55,52,47,0.65)'; g.lineWidth = 3;
    for(let row = 0; row < 3; row++){
      const y = Math.round(row * 42.6);
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
      const off = (row % 2) * 32;
      for(let x = off; x < 256; x += 64){
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 43); g.stroke();
      }
    }
    return std({ map: tex(c, true, 0.8), roughness: 0.96 });
  })();
  // Textura de pedra bege em mosaico (pilar da casa #167 em frente).
  const beigeStone = (()=>{
    const c = cnv(256, 256), g = c.getContext('2d');
    g.fillStyle = '#bfb49c'; g.fillRect(0, 0, 256, 256);
    const cols = ['#d5cbb5','#c5b89e','#b4a68b','#dcd3bf','#a89b82'];
    for(let r = 0; r < 8; r++){
      let x = (r % 2) ? -18 : 0;
      while(x < 256){
        const w = 36 + ((r * 17 + x) % 28);
        g.fillStyle = cols[(r * 5 + x) % cols.length];
        g.fillRect(x + 2, r * 32 + 2, w - 4, 28);
        x += w;
      }
    }
    return std({ map: tex(c, true, 0.9), roughness: 0.86 });
  })();
  // Textura de revestimento cerâmico bege com círculos (muro do sobrado ao lado de #167).
  const circleTile = (()=>{
    const c = cnv(256, 256), g = c.getContext('2d');
    g.fillStyle = '#d3bea3'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(130,104,78,0.32)'; g.lineWidth = 2;
    for(let y = 0; y < 256; y += 64) for(let x = 0; x < 256; x += 64){
      g.strokeRect(x, y, 64, 64);
      g.fillStyle = 'rgba(240,224,200,0.28)';
      g.beginPath(); g.arc(x + 32, y + 32, 22, 0, Math.PI * 2); g.fill();
      g.stroke();
    }
    return std({ map: tex(c, true, 0.85), roughness: 0.72 });
  })();
  const terracottaWall = std(withSet(T_EXT, { color:0xb76762, roughness:0.94, aoMap:null }));
  const peachWall  = std(withSet(T_EXT,   { color:0xe8d3b8, roughness:0.94, aoMap:null }));
  const creamWall  = std(withSet(T_EXT,   { color:0xeee8dc, roughness:0.94, aoMap:null }));
  const oldGrayWall= std(withSet(T_MURO,  { color:0xa8a39a, roughness:0.97, aoMap:null }));
  const whiteMetal = std({ color:0xf1f1ee, roughness:0.35, metalness:0.35 });
  const greenGlass = std({ color:0x6fa89c, roughness:0.08, metalness:0.2, transparent:true, opacity:0.42, side:THREE.DoubleSide });
  const yellowBox  = std({ color:0xd8b238, roughness:0.5 });
  // Helper para plaquinha numérica real de fachada (#156, #167, etc.).
  const housePlaque = (num, x, y, z, rotY = 0) => {
    const c = cnv(128, 64), g = c.getContext('2d');
    g.fillStyle = '#33363a'; g.fillRect(0, 0, 128, 64);
    g.strokeStyle = '#d6d8dc'; g.lineWidth = 4; g.strokeRect(4, 4, 120, 56);
    g.fillStyle = '#f5f6f8'; g.font = '800 38px system-ui,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(num, 64, 34);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), std({ map: tex(c, true), roughness: 0.4 }));
    m.position.set(x, y, z); m.rotation.y = rotY;
    m.scale.x=-1;
    m.userData.noMerge = true;
    world.add(m);
  };

  // Terreno vazio real acompanhando exatamente o declive sideY(x) (sem degrau artificial) + muretinha de blocos cinza ~40 cm.
  function emptyLot(x0, zs, dz, w = 10){
    const x1 = x0 + w;
    const za = zs, zb = zs + dz * 20;
    const zMin = Math.min(za, zb), zMax = Math.max(za, zb);
    const y0 = sideY(x0) + 0.04, y1 = sideY(x1) + 0.04;
    if(x0===-14)flat(x0,-2,x1,0,x=>sideY(x)+.009,scrubSoil);
    const top=dz>0?0:.45;
    quad(x0,zMin,x1,zMax,y0-top,y1-top,y0-.45+top,y1-.45+top,scrubSoil);
    // Touceiras de capim seco, com maior densidade junto à mureta.
    const blades=[],colors=[],tint=new THREE.Color();
    for(let i=0;i<w*(HQ?660:205);i++){
      const x=range(x0,x1),v=.19+19.75*R()**1.4,z=zs+dz*v,y=sideY(x)+.03-.45*v/20;
      const patch=.47+.2*Math.sin(.64*x+.44*z)+.14*Math.cos(1.43*x-z*.52)+.19*R();
      const h=(.05+patch**2*.51)*range(.55,1.35);
      tint.setHSL(.105+.13*patch,range(.26,.52),range(.29,.52));
      for(let j=0;j<4;j++){
        const a=j*1.59+i,dx=.018*Math.cos(a),dd=.018*Math.sin(a);
        blades.push(x-dx,y,z-dd,x+dx,y,z+dd,x+.063+dd*6,y+h*range(.56,1),z-dx*5);
        for(const k of [.32,.4,1.12])colors.push(tint.r*k,tint.g*k,tint.b*k);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const grass=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    grass.userData.noMerge=true;grass.receiveShadow=true;world.add(grass);
    // Muretinha contínua de blocos cinza (~40 cm acima da calçada) seguindo o declive exato da rua
    const len = Math.hypot(w, y1 - y0);
    const ang = Math.atan2(y1 - y0, w);
    const curb = new THREE.Mesh(boxGeo(len, 0.42, 0.15, 0.003, 1), blockGray);
    curb.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.18, zs + dz * 0.08);
    curb.rotation.z = ang;
    curb.castShadow = true; curb.receiveShadow = true;
    world.add(curb);
    const dens = HQ ? 0.65 : 0.35;
    const count = Math.round(w * .86);
    if(x0===-14){
      for(let i=0;i<62;i++){
        const x=range(-13.92,-.18),z=range(.25,2.65);
        if(x<-7 && i%3)continue;
        clump(x,sideY(x)+.028-.0225*z,z,range(.19,.68),range(.15,.49));
      }
    }
    for(let i = 0; i < count; i++){
      const lx = x0 + range(0.5, w - 0.5), lz = zs + dz * range(0.8, 17.5);
      const u = (lx - x0) / w;
      const ly = THREE.MathUtils.lerp(y0, y1, u) - 0.45 * (Math.abs(lz - zs) / 20);
      const r = lx > -7 ? range(0.34, 0.58) : range(0.20, 0.36);
      shrub(lx, lz, r, ly - 0.02, dens);
    }
  }

  // As fachadas são definidas numa grade de 10 unidades, escalada à testada do lote.
  function lot(x0, zs, dz, opt){
    const width=opt.width??10;
    const X=u=>x0+u*width/10;
    const gy = lotY(X(5));
    const lowY = sideY(X(10))-.6;
    // caixa em coordenadas do lote: u = 0..10 (x), v = 0..20 (da rua pra dentro)
    const B = (u0,u1,v0,v1,y0,y1,mat,r)=>{
      const za = zs + dz*v0, zb = zs + dz*v1;
      return box(X((u0+u1)/2), (y0+y1)/2, (za+zb)/2, X(u1)-X(u0), y1-y0, Math.abs(zb-za), mat, false, r);
    };
    // ---- casa ----
    const depth = opt.depth || range(9.5, 13.0);
    const two = opt.two !== undefined ? opt.two : (opt.lowHouse ? false : R() < 0.28);
    // Casa #156 (vizinha da churrasqueira, x0=10): térrea moderna de platibanda baixa (~altura do nosso muro).
    const hh = opt.hh || (opt.lowHouse ? Math.max(2.45, 2.15 - gy) : (two ? 5.85 : range(2.85, 3.15)));
    const gapL = opt.gapL !== undefined ? opt.gapL : R() < 0.5;
    const ua = gapL ? 1.4 : 0.2, ub = gapL ? 9.8 : 8.6;
    const v0 = opt.v0 || 2.0, v1 = v0 + depth;
    const ei = (R()*EXT.length)|0;
    const wallMat = opt.wallMat || EXT[ei];
    const gableMat = opt.wallMat ? Object.assign(opt.wallMat.clone(), { side: THREE.DoubleSide }) : EXTG[ei];
    const mm = opt.muroMat || pick(MUROS);
    // terreno (arrimo) + piso cimentado + gramado no fundo
    B(0.005, 9.995, 0.01, 19.99, lowY, gy, MUROS[0], 0);
    B(0.2, 9.8, 0.19, v1+0.3, gy, gy+0.012, pave, 0);
    B(0.2, 9.8, v1+0.3, 19.8, gy, gy+0.02, lawn, 0);
    B(ua, ub, v0, v1, gy-0.05, gy+hh, wallMat, 0);
    // telhado de duas águas ou platibanda moderna
    const zA = Math.min(zs+dz*v0, zs+dz*v1), zB = Math.max(zs+dz*v0, zs+dz*v1);
    const zc = (zA+zB)/2, OV = 0.55;
    if(opt.longEaves){
      // A cumeeira acompanha a divisa comprida e o beiral fica de frente para o terreno.
      const left=X(ua)-.39,right=X(ub)+.55,center=(left+right)/2;
      const first=world.children.length;
      pitchedRoof(-zB-.48,-zA+.44,left,right,center,gy+hh+PITCH*(center-left),
        [-zA,-zB].map(x=>({x,za:X(ua),zb:X(ub)})),gy+hh,gableMat);
      const turn=new THREE.Matrix4().makeRotationY(Math.PI/2);
      for(let i=first;i<world.children.length;i++)world.children[i].applyMatrix4(turn);
      B(ub+.49,ub+.57,v0-.44,v1+.48,gy+hh-.115,gy+hh+.032,creamWall,.005);
    }else if(opt.lowHouse){
      // Casa #156: platibanda limpa creme + telhado baixo recuado (altura quase rente ao nosso muro).
      B(ua, ub, v0, v1, gy+hh, gy+hh+0.34, creamWall, 0.004);
      B(ua+0.25, ub-0.25, v0+0.3, v1-0.3, gy+hh+0.12, gy+hh+0.38, matRoof, 0);
      // Friso horizontal e janelinha estreita na fachada lateral encostada no nosso muro
      B(0.16, 0.22, v0+0.4, v0+1.3, gy+hh-0.55, gy+hh-0.22, nGlass, 0);
    } else {
      pitchedRoof(X(Math.max(0.2, ua-OV)), X(Math.min(9.8, ub+OV)), zA-OV, zB+OV, zc, gy+hh+PITCH*(zc-zA),
        [{x:X(ua)-0.003, za:zA, zb:zB}, {x:X(ub)+0.003, za:zA, zb:zB}], gy+hh, gableMat);
    }
    // ---- esquadrias: marco + vidro escuro + encontro das folhas + peitoril ----
    const fr = opt.frameMat || pick(FRAMES);
    const win = (face, a, y0, w, h, isDoor)=>{
      let x, z, nx = 0, nz = 0;
      if(face === 'front'){ x=X(a); z=zs+dz*v0; nz=-dz; }
      else if(face === 'back'){ x=X(a); z=zs+dz*v1; nz=dz; }
      else { z=zs+dz*a; x=X(face==='left'?ua:ub); nx=face==='left'?-1:1; }
      const put = (off, ww, h2, th, yb, mat)=>{
        if(nz) box(x, yb+h2/2, z + nz*off, ww, h2, th, mat, false, 0.004);
        else   box(x + nx*off, yb+h2/2, z, th, h2, ww, mat, false, 0.004);
      };
      put(0.02, w+0.10, h+0.10, 0.04, y0-0.05, fr);
      put(0.035, w, h, 0.012, y0, isDoor ? matWoodDk : nGlass);
      if(!isDoor){
        put(0.045, 0.04, h, 0.02, y0, fr);
        put(0.05, w+0.20, 0.04, 0.10, y0-0.06, MUROS[2]);
      }
    };
    const mid = (ua+ub)/2;
    win('front', gapL ? ua+1.0 : ub-1.0, gy, 0.90, 2.10, true);
    win('front', mid, gy+1.0, 1.20, 1.10);
    win('front', gapL ? ub-1.3 : ua+1.3, gy+1.0, 1.20, 1.10);
    if(two){
      [ua+1.5, mid, ub-1.5].forEach(a=> win('front', a, gy+3.85, 1.20, 1.10));
      if(opt.balcony){
        // Sacada coberta com guarda-corpo de vidro esverdeado e pilares sustentando a laje/beiral.
        B(ua+0.4, ub-0.4, v0-1.05, v0, gy+3.10, gy+3.24, wallMat, 0.005);
        B(ua+0.45, ub-0.45, v0-1.02, v0-0.98, gy+3.24, gy+4.22, greenGlass, 0);
        B(ua+0.45, ub-0.45, v0-1.04, v0-0.96, gy+4.20, gy+4.26, whiteMetal, 0.003);
        B(ua+0.4, ub-0.4, v0-1.08, v0, gy+5.75, gy+5.92, wallMat, 0.005);
        for(const px of [ua+0.55, ub-0.55]) B(px-0.12, px+0.12, v0-1.04, v0-0.80, gy+3.24, gy+5.75, wallMat, 0.004);
      }
    }
    for(let v = v0+2.5; v < v1-1.0; v += 3.2){
      if(opt.longEaves)win('right',v,gy+1.87,1.24,.57);
      else win(gapL ? 'left' : 'right', v, gy+1.1, 1.0, 1.0);
      if(two) win(gapL ? 'left' : 'right', v, gy+3.95, 1.0, 1.0);
    }
    win('back', ua+2.0, gy+1.0, 1.20, 1.10); win('back', ub-2.0, gy+1.6, 0.60, 0.50);
    // ---- muro da frente com portão da garagem e social ----
    const mh = opt.mh || range(1.95, 2.25);
    const low = opt.lowFence ?? false;
    const gate = opt.gateMat || pick(GATES);
    const gL = opt.gL !== undefined ? opt.gL : R() < 0.5;
    const holes = opt.holes || (gL ? [[0.4, 4.4], [5.4, 6.4]] : [[3.2, 4.2], [5.4, 9.4]]);
    let cu = 0;
    for(const [a, b] of holes.concat([[10, 10]])){
      if(a - cu > 0.01){
        if(low){
          B(cu, a, 0, 0.19, lowY, gy+1.15, mm, 0.006);
          for(let t=cu+.04;t<a;t+=.12)B(t,t+.023,.073,.101,gy+1.15,gy+mh,gate,0);
          B(cu,a,.062,.11,gy+mh-.05,gy+mh,gate,.002);
        } else B(cu, a, 0, 0.19, lowY, gy+mh, mm, 0.006);
        B(cu, a, -0.015, 0.205, gy+(low ? 1.15 : mh), gy+(low ? 1.19 : mh+0.04), MUROS[2], 0.006);
      }
      if(b > a){
        B(a, b, 0, 0.19, lowY, gy, mm, 0);
        if(opt.openGarage && b-a>3){cu=b;continue;}
        if(opt.stonePillar && b-a<2){
          // Folha social entreaberta para dentro, com chapa inferior e barras.
          const angle=.86;
          const panel=(u,y,w,h)=>{
            const part=box(X(a)+u*Math.cos(angle),gy+y,zs-.11-u*Math.sin(angle),w,h,.048,whiteMetal,false,.004);
            part.rotation.y=angle;
          };
          panel(.57,.55,1.12,.86);
          for(const y of [.13,1,2.28])panel(.57,y,1.13,.054);
          for(const u of [.036,1.105])panel(u,1.22,.058,2.23);
          for(let j=1;j<9;j++)panel(.036+.118*j,1.63,.022,1.28);
          B(.94,2.31,.05,1.72,gy,gy+.103,creamWall,.005);
        }else if(opt.horizGate){
          // Portão branco de ripas horizontais (como o #156 ao lado da nossa casa!)
          const gh = Math.min(2.2, mh + 0.04);
          B(a, a + 0.09, 0.06, 0.12, gy, gy + gh, whiteMetal, 0.004);
          B(b - 0.09, b, 0.06, 0.12, gy, gy + gh, whiteMetal, 0.004);
          const slats = Math.max(8, Math.round(gh / 0.12));
          for(let k = 0; k <= slats; k++){
            const y = gy + 0.06 + ((gh - 0.12) * k) / slats;
            B(a + 0.04, b - 0.04, 0.07, 0.11, y - 0.025, y + 0.025, whiteMetal, 0.002);
          }
        } else if(opt.barGate){
          // Portão branco de grades verticais vazadas (como o #167 em frente na R. São Felipe!)
          const gh = opt.stonePillar?2.34:Math.min(2.2,mh+.04);
          B(a, b, 0.06, 0.12, gy, gy + 0.34, whiteMetal, 0.004);
          B(a, b, 0.06, 0.12, gy + gh - 0.22, gy + gh, whiteMetal, 0.004);
          B(a, a + 0.10, 0.06, 0.12, gy, gy + gh, whiteMetal, 0.004);
          B(b - 0.10, b, 0.06, 0.12, gy, gy + gh, whiteMetal, 0.004);
          const bars = Math.max(4, Math.round((b - a) / 0.14));
          for(let k = 1; k < bars; k++){
            const u = a + ((b - a) * k) / bars;
            B(u - 0.016, u + 0.016, 0.075, 0.105, gy + 0.34, gy + gh - 0.22, whiteMetal, 0.002);
          }
          if(opt.stonePillar && b-a>4){
            B(b-1.08,b-.09,.062,.119,gy+.33,gy+1.04,whiteMetal,.005);
            B(a,b,-.03,.02,gy+gh,gy+gh+.09,whiteMetal,.004);
          }
          // Chapa superior oposta à chapa inferior.
          if(opt.stonePillar && b-a>4) B(a + 0.10, a + 1.05, 0.065, 0.115, gy + gh - 0.85, gy + gh - 0.22, whiteMetal, 0.002);
        } else {
          B(a, b, 0.07, 0.12, gy, gy+Math.min(2.2, mh+0.05), gate, 0.004);
        }
      }
      cu = b;
    }
    if(opt.stonePillar){
      // Pilar largo de pedra bege entre o portão social (direita) e o portão de garagem (esquerda) da #167 + rampa cinza-escuro.
      const px0 = opt.pillarX !== undefined ? opt.pillarX : 2.35;
      B(px0, px0 + 1.05, -0.04, 0.26, gy, gy+2.68, beigeStone, 0.006);
      // Varanda coberta, viga e nicho envidraçado da entrada.
      B(.14,9.89,.12,4.22,gy+2.91,gy+3.012,creamWall,.007);
      B(3.38,9.91,-.04,.38,gy+2.83,gy+3.12,mm,.006);
      B(.01,3.4,.004,.366,gy+2.84,gy+3.11,creamWall,.004);
      B(2.26,3.64,-.068,.32,gy+2.48,gy+3.64,beigeStone,.006);
      B(.04,9.93,-.114,.04,gy+2.38,gy+2.49,whiteMetal,.004);
      B(2.44,3.35,-.075,-.047,gy+.46,gy+2.38,nGlass,.004);
      B(2.44,3.35,-.24,.02,gy+.47,gy+.53,beigeStone,.002);
      cyl(.11,.076,.205,14,creamWall,X(2.9),gy+.635,zs+.159);
      clump(X(2.9),gy+.732,zs+.163,.49,.204);
      B(2.44,3.35,-.282,-.269,gy+.53,gy+2.38,greenGlass,0);
      B(3.41,3.61,-.067,.19,gy,gy+2.44,whiteMetal,.005);
      B(9.38,9.6,-.067,.19,gy,gy+2.44,whiteMetal,.005);
      B(.82,1.03,-.067,.19,gy,gy+2.44,whiteMetal,.005);
      B(9.57,9.88,.04,.35,gy+2.4,gy+2.9,mm,.005);
      B(6.2,6.31,.04,.13,gy+2.42,gy+2.94,matMetal,.005);
      cyl(.074,.134,.145,12,matBronze,X(6.25),gy+2.665,zs+.081);
      for(const y of [.38,2.104])B(3.69,9.31,.034,.072,gy+y,gy+y+.042,whiteMetal,.002);
      const darkConc = std(withSet(T_CONC, { color: 0x6c7175, roughness: 0.92 }));
      // Cunha de acesso entre a soleira horizontal e a calçada em declive.
      const ramp=new THREE.PlaneGeometry(10,2,16,8);
      ramp.rotateX(-Math.PI/2);
      const {position,uv}=ramp.attributes;
      for(let i=0;i<position.count;i++){
        const x=x0+5+position.getX(i),v=1+position.getZ(i);
        position.setXYZ(i,x,THREE.MathUtils.lerp(gy,sideY(x),v/2)+.013,zs+v);
        uv.setXY(i,x,zs+v);
      }
      ramp.computeVertexNormals();
      const driveway=new THREE.Mesh(ramp,darkConc);
      driveway.receiveShadow=true;world.add(driveway);
      quad(x0+10,zs,x0+10,zs+2,gy,gy,sideY(x0+10),sideY(x0+10),matCurb);
      B(3.58,9.48,.38,4.22,gy+2.887,gy+2.91,matDark,0);
      B(3.58,9.48,4.13,4.16,gy,gy+2.64,oldGrayWall,0);
      B(2.36,3.54,-.096,-.084,gy,gy+.47,mm,0);
      B(2.36,3.54,-.096,-.084,gy+2.39,gy+2.59,mm,0);
    }
    // ---- divisas ----
    if(!opt.noLeft) B(0, 0.2, 0.19, 19.8, lowY, gy+2.2, mm, 0);
    if(opt.back)    B(0, 10, 19.8, 20, lowY, gy+2.2, mm, 0);
    if(opt.longEaves){
      B(9.82,10,.18,19.8,lowY,gy+1.62,peachWall,.004);
      B(9.79,10.03,.18,19.8,gy+1.62,gy+1.67,creamWall,.004);
    }
    // ---- plantas: arbustos no recuo, árvore no fundo ----
    const dens = HQ ? 0.6 : 0.35;
    shrub(X(range(1.0, 3.0)), zs + dz*1.1, range(0.30, 0.45), gy, dens);
    shrub(X(opt.openGarage ? range(.7, 1.25) : range(6.5, 9.0)), zs + dz*1.2, range(0.28, 0.42), gy, dens);
    if(opt.grove){
      // Bosque denso de árvores altas atrás da casa bege isolada na curva leste.
      for(const [ox, oz, h] of [[2.5, 16.5, 6.2], [5.8, 17.8, 7.0], [8.5, 16.2, 5.8], [1.2, 19.2, 6.5]]){
        tree(X(ox), zs + dz*oz, h, gy, 0.75);
      }
    } else if(HQ && v1 + 3.0 < 19.0 && R() < 0.55){
      tree(X(range(2.5, 7.5)), zs + dz*(v1 + range(2.0, 3.5)), range(3.5, 5.0), gy, 0.5);
    }
  }

  // ---- RUA SÃO FELIPE (Divinolândia - SP): lado da nossa casa (sul, zs = 0, dz = +1) ----
  // Entre a casa e a última térrea da subida ficam cerca de 14 m livres.
  emptyLot(-14,0,1,14);
  lot(-24,0,1,{wallMat:peachWall,muroMat:peachWall,gateMat:GATES[1],two:false,hh:3.28,depth:11,gapL:false,back:true,grove:true,lowFence:false,longEaves:true});
  // x=10..20: casa #156 (vizinha da churrasqueira — térrea moderna creme de platibanda baixa + portão branco horizontal)
  lot(10, 0, 1, { noLeft: true, back: true, lowHouse: true, wallMat: creamWall, muroMat: creamWall, gateMat: whiteMetal, horizGate: true, gL: true, depth: 12.2 });
  // Pilar cinza #156 com plaquinha "156" + calçada cerâmica bege + árvore jovem frondosa + lixeirinha branca aramada
  {
    const sy156 = sideY(10.3);
    box(10.22, sy156 + 1.15, 0.08, 0.45, 2.30, 0.24, oldGrayWall, false, 0.005);
    housePlaque('156', 10.22, sy156 + 1.55, -0.048, Math.PI);
    const beigeTile = std(withSet(T_CONC, { color: 0xd9c6a3, roughness: 0.85 }));
    flat(10, -CALC, 20, 0, x => sideY(x) + 0.012, beigeTile);
    box(13.0, sideY(13.0) + 0.015, -1.35, 0.78, 0.024, 0.78, matSoil, false, 0);
    tree(13.0,-1.35,4.3,sideY(13.0),1.55);
    for(const [x,z] of [[13,-1.35],[21.2,-9.8],[25.9,-1.2]])addCollider(x-.12,x+.12,z-.12,z+.12);
    // Lixeirinha branca aramada (cesto vazado de barras finas, como na foto real da #156)
    const bx = 10.7, by = sideY(bx), bz = -1.42;
    cyl(0.018, 0.018, 0.92, 8, whiteMetal, bx, by + 0.46, bz);
    for(const dy of [0.92, 1.16]){
      box(bx, by + dy, bz - 0.16, 0.50, 0.016, 0.016, whiteMetal, false, 0);
      box(bx, by + dy, bz + 0.16, 0.50, 0.016, 0.016, whiteMetal, false, 0);
      box(bx - 0.25, by + dy, bz, 0.016, 0.016, 0.32, whiteMetal, false, 0);
      box(bx + 0.25, by + dy, bz, 0.016, 0.016, 0.32, whiteMetal, false, 0);
    }
    for(let k = -2; k <= 2; k++){
      box(bx + k * 0.10, by + 1.04, bz - 0.16, 0.012, 0.24, 0.012, whiteMetal, false, 0);
      box(bx + k * 0.10, by + 1.04, bz + 0.16, 0.012, 0.24, 0.012, whiteMetal, false, 0);
    }
  }
  // Limites aproximados na imagem aérea, medidos a partir do lote marcado.
  lot(20,0,1,{width:8,back:true,two:false,wallMat:peachWall,horizGate:true});
  lot(28,0,1,{width:8,back:true,two:false,wallMat:creamWall,muroMat:creamWall,gateMat:whiteMetal});
  emptyLot(36,0,1,8);
  for(const x of [44,52,68,81])lot(x,0,1,{width:x===81?7:8,back:true,two:false});
  emptyLot(60,0,1,8);
  emptyLot(76,0,1,5);

  // ---- RUA SÃO FELIPE: outro lado da rua (norte, zs = OPP_Z, dz = -1) ----
  // x=0..10: casa #167 bem em frente — portão largo de garagem à esquerda, pilar de pedra bege, portão social, plaquinha "167" e parabólica!
  lot(0, OPP_Z, -1, {
    wallMat: terracottaWall, muroMat: terracottaWall, gateMat: whiteMetal, barGate: true,
    holes: [[1.0, 2.2], [3.6, 9.4]], pillarX: 2.4,
    two:false,mh:2.4,stonePillar:true,v0:4.2,depth:9,hh:3.36
  });
  {
    const gy167 = lotY(5);
    housePlaque('167',.52,gy167+2.19,OPP_Z+.021,0);
    // Antena parabólica branca no telhado da #167 (visível na foto real!)
    cyl(.018,.018,.92,8,matMetal,3.8,gy167+4.16,OPP_Z-5.2);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI*2, 0, Math.PI*0.42), whiteMetal);
    dish.position.set(3.8, gy167 + 4.65, OPP_Z - 5.2);
    dish.rotation.set(0.95, 0.4, 0);
    dish.userData.noMerge = true;
    world.add(dish);
  }
  // Lote de esquina em frente ao terreno vazio: sobrado bege-creme com sacada coberta de vidro verde e muro de cerâmica com círculos + gradil branco
  lot(-16, OPP_Z, -1, { width:16, holes:[[2.14,2.94],[3.32,6.47]], hh:5.45, wallMat: peachWall, muroMat: circleTile, gateMat: whiteMetal, barGate: true, two: true, balcony: true, lowFence: true, mh: 2.25, gL: false, depth: 11.5 });
  // x=10..20: casa à esquerda de #167 com muro cinza envelhecido + caixinha amarela de luz + poste norte + cipreste denso
  lot(10,OPP_Z,-1,{wallMat:creamWall,muroMat:oldGrayWall,gateMat:GATES[1],two:false,mh:2.05,
    holes:[[3.35,4.32],[5.55,9.54]],openGarage:true,v0:5.05,depth:10.5});
  {
    const cy = lotY(11.3), syN = sideY(10.2);
    for(const dx of [-.67,.12,.83]){
      for(let j=0;j<5;j++){
        const r=.52-.086*j;
        leaves(11.84+dx*(1+j*.08),cy+2.25+.54*j,OPP_Z-.95,r,.68,r,HQ?410:175,.17,.29,.19);
      }
    }
    // Escurecimento irregular do reboco sob a capa do muro.
    const canvas=cnv(512,256),ctx=canvas.getContext('2d');
    for(let i=0;i<850;i++){
      const x=range(0,512),h=range(16,84)*(.9+.4*Math.cos(x*.12));
      const grad=ctx.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,'#291f17aa');grad.addColorStop(1,'#493f2400');
      ctx.fillStyle=grad;ctx.fillRect(x,0,range(.4,3.1),h);
    }
    const stain=new THREE.Mesh(new THREE.PlaneGeometry(3.16,2),std({map:tex(canvas,true),transparent:true,depthWrite:false}));
    stain.position.set(11.6,lotY(15)+1.048,OPP_Z+.006);world.add(stain);
    // Caixinha amarela de medição + hidrômetro no muro cinza + poste norte (como em real_north_167.png!)
    box(10.35, syN + 1.48, OPP_Z + 0.04, 0.22, 0.28, 0.10, yellowBox, false, 0.004);
    box(11.05, syN + 0.92, OPP_Z + 0.03, 0.30, 0.24, 0.06, whiteMetal, false, 0.004);
    cyl(0.08, 0.13, 9.8, 12, oldGrayWall, 10.18, syN + 4.9, OPP_Z + 0.22);
    cyl(0.06, 0.09, 2.4, 8, matTrunk, 11.3, cy + 1.2, OPP_Z - 1.1);
    for(let k = 0; k < 6; k++){
      const yk = cy + 1.6 + k * 0.56;
      const rk = 0.72 - k * 0.09;
      leaves(11.3 + (k%2 ? 0.12 : -0.12), yk, OPP_Z - 1.1 + (k%3 - 1)*0.10, rk, 0.52, rk, HQ ? 520 : 220, 0.12, 0.30, 0.19);
    }
  }
  lot(20,OPP_Z,-1,{muroMat:oldGrayWall,gateMat:whiteMetal,two:false,depth:10.5});
  {
    const base=lotY(15),cx=17.55;
    for(const x of [15.53,19.57]){
      box(x,base+1.22,OPP_Z-2.42,.21,2.53,5.12,oldGrayWall,false,.006);
      box(x,base+1.15,OPP_Z-.14,.105,2.31,.072,matDark,false);
    }
    box(cx,base+2.49,OPP_Z-2.4,4.33,.276,5.24,oldGrayWall,false);
    box(cx,base+1.2,OPP_Z-4.98,3.9,2.4,.06,matBasalt,false);
    const angle=.62;
    function gatePanel(d,y,w,h,depth,mat){
      const gate=box(cx,base+2.29-d*Math.sin(angle)+y*Math.cos(angle),
        OPP_Z-.18+d*Math.cos(angle)+y*Math.sin(angle),w,h,depth,mat,false,.008);
      gate.rotation.x=angle;
    }
    gatePanel(.44,0,3.82,.046,2.16,whiteMetal);
    for(const d of [-.6,.16,1.41])gatePanel(d,.014,3.86,.086,.064,whiteMetal);
    for(let i=0;i<17;i++)gatePanel(-.55+i*.123,.027,3.79,.014,.018,matTrim);
    const apron=std(withSet(T_CONC,{color:0xa39988,roughness:.96}));
    for(let i=0;i<8;i++){
      const a=15.45+i*4.21/8,b=a+4.21/8;
      quad(a,OPP_Z,b,ST_Z0,garageApronY(a,OPP_Z),garageApronY(b,OPP_Z),garageApronY(a,ST_Z0),garageApronY(b,ST_Z0),apron);
    }
    addCollider(15.62,19.46,OPP_Z,OPP_Z+1.09);
  }
  tree(21.2,OPP_Z+1.2,6.75,sideY(21.2),1.55);
  for(const [dx,dz,h,r] of [[-1.45,0,4.42,2.23],[.65,.2,3.54,2.14],[1.33,-.36,5.55,2.24],
    [-1.13,-.28,6.22,2.07],[.58,.14,6.76,1.9],[.32,1.04,4.95,2.06]]){
    leaves(21.2+dx,sideY(21.2)+h,OPP_Z+1.2+dz,r,r*.95,r,HQ?2800:1000,.205,.263,.19);
  }
  tree(25.9,-1.2,2.47,sideY(25.9),1.2);
  // Continuação lateral do lote de esquina até a transversal.
  flat(-22.5,-30.5,-16,-11,x=>sideY(x)+.02,lawn);
  for(let i=0;i<3;i++){
    const x=-22.25+i*2.5;
    box(x,sideY(x)+.42,-11.1,2.5,1.34,.19,circleTile,false);
    for(let j=0;j<19;j++)box(x-1.18+j*.13,sideY(x)+1.5,-11.1,.022,.82,.022,whiteMetal,false);
    box(x,sideY(x)+1.92,-11.1,2.5,.05,.05,whiteMetal,false);
  }
  emptyLot(30,OPP_Z,-1,13);
  for(const x of [43,51,59,67,75])lot(x,OPP_Z,-1,{width:8,two:false});
  // Placa de rua preta na esquina leste (R. São Felipe / R. São Simão Pedro)
  {
    const sx = -22.1, sy = sideY(sx);
    cyl(0.025, 0.025, 2.6, 8, matDark, sx, sy + 1.3, -1.55);
    const c=cnv(512,112),g=c.getContext('2d');
    g.fillStyle='#26303b';g.fillRect(0,0,512,112);
    g.strokeStyle='#faf5eb';g.lineWidth=4;g.strokeRect(5,5,502,102);
    g.fillStyle='#fff';g.textAlign='center';g.font='bold 62px Arial';g.fillText('R. São Felipe',256,78);
    const face=std({map:tex(c,true),roughness:.65});
    box(sx,sy+2.48,-1.55,.93,.211,.036,matDark,false,.004);
    for(const k of [-1,1]){
      const plaque=new THREE.Mesh(new THREE.PlaneGeometry(.92,.2),face);
      plaque.position.set(sx,sy+2.48,-1.55+.02*k);plaque.rotation.y=k===1?0:Math.PI;
      plaque.scale.x=-1;plaque.userData.noMerge=true;world.add(plaque);
    }
  }
  hillsideForest({world,ground:terrainHeight,cnv,tex,cyl,bark:matTrunk,hq:HQ});
  // Horizonte do vale. Volumes leves para a ocupação distante, sem interiores.
  const crown=std({vertexColors:true,roughness:1});
  function thicket(x,y,z,size){
    const base=range(.228,.291),color=new THREE.Color();
    for(let i=0;i<8;i++){
      const geo=new THREE.IcosahedronGeometry(size*range(.36,.72),1);
      const pos=geo.attributes.position,colors=[];
      for(let j=0;j<pos.count;j++){
        const a=pos.getX(j),b=pos.getY(j),c=pos.getZ(j);
        const noise=Math.sin(6*a+4*c)*Math.cos(8*b-3*c);
        const scale=1+.26*noise;
        pos.setXYZ(j,a*scale,b*scale,c*scale);
        color.setHSL(base,.34,.12+.064*noise+.11*b/size);
        colors.push(color.r,color.g,color.b);
      }
      geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,crown);
      m.position.set(x+range(-.59,.59)*size,y+range(.18,.63)*size,z+range(-.57,.57)*size);
      m.scale.y=range(.78,1.21);world.add(m);
    }
  }
  for(let row=0;row<6;row++)for(let i=0;i<15;i++){
    const x=106+row*7+range(-1.4,1.4),z=-43+i*5.5+range(-1,1);
    const y=terrainHeight(x,z)+range(-.6,.38);
    if(row===0||R()<(row<3 ? .67:.29)){
      thicket(x,y-.47,z,range(1.25,3.32));
      continue;
    }
    const w=range(3.6,5.1),h=range(1.75,3.18);
    box(x,y+h/2-1.8,z,4.7,h+3.6,w,pick(EXT),false,0);
    for(const k of [-1,1]){
      box(x,y+h+.19,z+k*w*.25,5.14,.18,w*.58,matRidge,false,0).rotation.x=k*.32;
      box(x-2.36,y+h-1.13,z+k*.92,.036,.78,.84,nGlass,false,0);
    }
  }
  // Rua São Tiago e fundos da São Felipe.
  for(const x of [-10,0,10,20,40,50,60,70]){
    const y=lotY(x+5);
    box(x+5,y+1.26,-49,8.55,3.86,9.75,pick(EXT),false);
    pitchedRoof(x+.35,x+9.65,-54.3,-43.7,-49,y+4.92,[],y+3.19,EXTG[1]);
    box(x+5,y+2,-44.11,3.8,1.05,.04,nGlass,false);
    box(x+5,y+.68,-41.64,10,2.6,.19,pick(MUROS),false);
    box(x+3,y+1,-41.53,4,2.03,.06,pick(GATES),false);
  }
  for(let i=0;i<90;i++){
    const x=range(-28,83),z=range(21,33);
    clump(x,sideY(x)-.08,z,range(.32,1.32),.45);
  }
  // ---- FUNDOS (R. das Sennas) ----
  for(const [hx, hz] of [[-31,52],[47,52],[58,52],[70,52]]){
    const hy = lotY(hx + 5) - 0.6;
    box(hx+4.5,hy-.58,hz,10,1.16,13.9,pave,false);
    box(hx + 4.5, hy + 2.9, hz, 9.2, 5.8, 8.0, creamWall, false, 0.01);
    box(hx + 4.5, hy + 5.95, hz, 9.6, 0.35, 8.4, oldGrayWall, false, 0.01);
    box(hx + 4.5, hy + 3.8, hz - 4.02, 4.6, 1.5, 0.06, nGlass, false, 0);
    box(hx + 4.5, hy + 1.2, hz - 4.02, 3.8, 2.2, 0.06, whiteMetal, false, 0.01);
    box(hx + 4.5, hy + 1.0, hz - 6.2, 10.0, 2.0, 0.18, MUROS[2], false, 0.006);
  }

  // arrimo sob o nosso muro leste: o vizinho da direita (#156) está ~1 m mais baixo
  box(9.895, -0.985, 10.0925, 0.19, 1.73, 19.805, matMuro, false);

  // ============================================================
  //  POSTES DE CONCRETO + FIAÇÃO (parando na esquina leste em x=-26 como na R. São Felipe real)
  // ============================================================
  const matPole  = std(withSet(T_CONC, { color:0xbcb8b0, roughness:0.9 }));
  const matWire  = std({ color:0x18191b, roughness:0.6 });
  const matInsul = std({ color:0x9fb6a4, roughness:0.2 });
  const POLES = [-22.7, 9.60, 40.2, 71.0, 86.5];
  const PZ = -1.70;
  for(const px_ of POLES){
    const b = sideY(px_);
    cyl(0.085, 0.14, 10.5, 12, matPole, px_, b + 5.25, PZ);
    box(px_, b+9.75, PZ, 0.10, 0.10, 2.0, matPole, false, 0.01);                 // cruzeta
    [-0.85, 0, 0.85].forEach(d=> cyl(0.035, 0.05, 0.16, 10, matInsul, px_, b+9.88, PZ+d));
    box(px_+0.10, b+7.25, PZ, 0.05, 0.75, 0.08, matMetal, false, 0.006);         // armação secundária
    box(px_, b+5.42, PZ-0.10, 0.18, 0.28, 0.06, matDark, false, 0.01);           // suporte de telecom
    box(px_, b+8.42, PZ-0.75, 0.05, 0.05, 1.50, matPole, false, 0.01);           // braço da luminária
    box(px_, b+8.36, PZ-1.55, 0.28, 0.07, 0.52, matDark, false, 0.02);           // luminária LED
    box(px_, b+8.32, PZ-1.55, 0.22, 0.008, 0.42, matCabinet, false, 0);
  }
  cyl(0.30, 0.30, 0.95, 18, matSteel, 9.60, sideY(9.60) + 8.15, PZ + 0.42);     // transformador
  box(9.60, sideY(9.60) + 8.70, PZ + 0.42, 0.62, 0.06, 0.20, matSteel, false, 0.01);
  const wire = (ax,ay,az, bx,by,bz, sag, r, mat)=>{
    const A = new THREE.Vector3(ax,ay,az), Bv = new THREE.Vector3(bx,by,bz);
    const C = A.clone().lerp(Bv, 0.5); C.y -= sag*2;
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, C, Bv), 28, r, 5, false), mat);
    m.castShadow = false; m.receiveShadow = false; m.userData.room = null; world.add(m);
  };
  for(let i=0;i<POLES.length-1;i++){
    const a = POLES[i], b = POLES[i+1], ya = sideY(a), yb = sideY(b);
    [-0.85, 0, 0.85].forEach(d=> wire(a, ya+9.96, PZ+d, b, yb+9.96, PZ+d, 0.35, 0.007, matWire));
    [7.55, 7.35, 7.15, 6.95].forEach(h=> wire(a+0.12, ya+h, PZ, b+0.12, yb+h, PZ, 0.45, 0.009, matWire));
    [5.55, 5.44, 5.33].forEach((h,k)=> wire(a, ya+h, PZ-0.10-k*0.03, b, yb+h, PZ-0.10-k*0.03, 0.60, 0.012, matWire));
  }
  // ramal de entrada: mastro no padrão (1,60 -> 4,20) e o cabo vindo do poste
  cyl(0.025, 0.025, 2.60, 10, matMetal, 9.58, 2.90, 0.30);
  cyl(0.05, 0.03, 0.10, 10, matDark, 9.58, 4.25, 0.30);
  wire(9.72, sideY(9.60)+7.35, PZ, 9.58, 4.22, 0.30, 0.25, 0.008, matWire);

  // ---- carro estacionado sob a grande árvore descendo a rua (como no Street View) + bueiros ----
  const tilt = Math.atan(0.108);
  car(19.5,roadY(19.5),-7.95,Math.PI/2,tilt,carPaint(0x42494c));
  car(46,roadY(46),-7.98,Math.PI/2,tilt,carPaint(0xdddeda));
  car(53,roadY(53),-7.94,Math.PI/2,tilt,carPaint(0xa02e32));
  for(const x of [19.5,46,53])addCollider(x-2.17,x+2.17,-8.84,-7.06);
  for(const x of POLES)addCollider(x-.11,x+.11,PZ-.11,PZ+.11);
  for(const x of [5,33]){
    const y=roadY(x),z=-5.5;
    cyl(.32,.32,.018,32,matDark,x,y-.006,z).rotation.z=-tilt;
    cyl(.288,.288,.012,32,oldGrayWall,x,y+.002,z).rotation.z=-tilt;
    for(let i=-5;i<=5;i++){
      const d=i*.043;
      box(x+d,y+.008-d*.108,z,.015,.005,2*Math.sqrt(.065-d*d),matDark,false).rotation.z=-tilt;
    }
  }
  for(const x of [-8,10,39]){
    box(x,roadY(x)+.005,-2.18,.81,.012,.29,matDark,false).rotation.z=-tilt;
    for(let i=-7;i<=7;i++)box(x+i*.05,roadY(x+i*.05)+.014,-2.18,.019,.011,.274,oldGrayWall,false);
  }
})();

// ============================================================
//  CORREDOR LATERAL + QUINTAL (área permeável)
// ============================================================
(function(){
  for(let i=0;i<5;i++)furn(.87,6.256+i*.552,1,.54,.03,-.04,matStone,false,.006);
  for(let i=0;i<12;i++){
    const z=9.04+i*.60;
    furn(1.615,z,1.067,.595,.03,-.04,matStone,false,.003);
    if(i)clump(.74,-.04,z,.32+.15*Math.cos(i)**2,.21);
  }
  furn(.675,9.04,.815,.595,.03,-.04,matStone,false,.003);
  // Árvore realista do quintal: casca PBR, raízes aparentes, tronco e galhos orgânicos em 3 níveis e copa de raminhos instanciados.
  (function backyardTree(tx, tz, hgt, gy = -0.04){
    // Semente determinística para a árvore ser sempre natural e consistente.
    let s = 918273;
    const pr = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const prng = (a, b) => a + pr() * (b - a);

    // 1. Textura PBR procedural de casca real com fissuras verticais e manchas sutis de líquen.
    const T_BARK = pbr(TS, 0.75, (g, gh, gr, sz) => {
      g.fillStyle = '#5a4636'; g.fillRect(0, 0, sz, sz);
      gh.fillStyle = '#808080'; gh.fillRect(0, 0, sz, sz);
      gr.fillStyle = '#e0e0e0'; gr.fillRect(0, 0, sz, sz);
      for(let i = 0; i < 420; i++){
        const x = pr() * sz, y = pr() * sz;
        const w = 1.5 + pr() * 5.0, h = 24 + pr() * 95;
        const dark = pr() < 0.55;
        const cCol = dark ? `rgba(38,27,19,${0.25 + pr()*0.45})` : `rgba(122,99,78,${0.18 + pr()*0.32})`;
        const hCol = dark ? `rgba(32,32,32,${0.4 + pr()*0.45})` : `rgba(218,218,218,${0.3 + pr()*0.4})`;
        wrapRect(sz, x, y, w, h, (rx, ry, rw, rh) => {
          g.fillStyle = cCol; g.fillRect(rx, ry, rw, rh);
          gh.fillStyle = hCol; gh.fillRect(rx, ry, rw, rh);
        });
      }
      // Manchas sutis de líquen/musgo acinzentado-esverdeado
      for(let i = 0; i < 45; i++){
        const x = pr() * sz, y = pr() * sz, r = 4 + pr() * 14;
        g.fillStyle = `rgba(108,118,86,${0.10 + pr()*0.16})`;
        g.beginPath(); g.ellipse(x, y, r, r * 0.65, pr() * Math.PI, 0, Math.PI * 2); g.fill();
      }
    }, 3.2, true);
    const matBark = std(withSet(T_BARK, { roughness: 0.92, metalness: 0.02 }));

    // 2. Helper de galho cônico orgânico ao longo de curva CatmullRom com UVs em metros.
    function makeBranch(points, r0, r1, tSegs, rSegs, flareBase = false){
      const curve = new THREE.CatmullRomCurve3(points);
      const frames = curve.computeFrenetFrames(tSegs, false);
      const len = curve.getLength();
      const pos = [], nrm = [], uv = [], idx = [];
      const v = new THREE.Vector3(), n = new THREE.Vector3();
      for(let i = 0; i <= tSegs; i++){
        const u = i / tSegs;
        const p = curve.getPointAt(u);
        const N = frames.normals[i], B = frames.binormals[i];
        let rad = THREE.MathUtils.lerp(r0, r1, Math.pow(u, 0.85));
        if(flareBase && u < 0.28) rad += r0 * 0.52 * Math.pow(1 - u / 0.28, 2.2);
        for(let j = 0; j <= rSegs; j++){
          const a = (j / rSegs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          // Relevo orgânico sutil de raiz na base + irregularidade natural do tronco
          const lobe = (flareBase && u < 0.30) ? (1 + 0.16 * Math.pow(1 - u / 0.30, 1.8) * Math.cos(a * 5 + 0.7)) : (1 + 0.04 * Math.sin(a * 3 + u * 9));
          n.set(0, 0, 0).addScaledVector(N, ca).addScaledVector(B, sa).normalize();
          v.copy(p).addScaledVector(n, rad * lobe);
          pos.push(v.x, v.y, v.z);
          nrm.push(n.x, n.y, n.z);
          uv.push((j / rSegs) * Math.max(0.25, r0 * 5.2), u * len * 1.15);
        }
      }
      const stride = rSegs + 1;
      for(let i = 0; i < tSegs; i++){
        for(let j = 0; j < rSegs; j++){
          const a = i * stride + j, b = (i + 1) * stride + j, c = b + 1, d = a + 1;
          idx.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, matBark);
      mesh.castShadow = true; mesh.receiveShadow = true;
      world.add(mesh);
      return curve;
    }

    // 3. Base de terra/canteiro suave + 6 raízes aparentes entrando no gramado.
    cyl(0.32, 0.38, 0.055, 24, matSoil, tx, gy + 0.015, tz);
    addCollider(tx - 0.18, tx + 0.18, tz - 0.18, tz + 0.18);
    for(let i = 0; i < 6; i++){
      const a = (i / 6) * Math.PI * 2 + prng(-0.22, 0.22);
      const len = prng(0.30, 0.44);
      const dx = Math.cos(a), dz = Math.sin(a);
      makeBranch([
        new THREE.Vector3(tx + dx * 0.06, gy + 0.22, tz + dz * 0.06),
        new THREE.Vector3(tx + dx * len * 0.52, gy + 0.08, tz + dz * len * 0.52),
        new THREE.Vector3(tx + dx * len, gy - 0.02, tz + dz * len)
      ], 0.052, 0.014, 7, 7);
    }

    // 4. Tronco principal levemente sinuoso e afilado.
    const forkY = gy + hgt * 0.40;
    const trunkPts = [
      new THREE.Vector3(tx, gy - 0.02, tz),
      new THREE.Vector3(tx - 0.03, gy + hgt * 0.15, tz + 0.02),
      new THREE.Vector3(tx + 0.02, gy + hgt * 0.29, tz - 0.02),
      new THREE.Vector3(tx - 0.01, forkY, tz + 0.01)
    ];
    const trunkCurve = makeBranch(trunkPts, 0.135, 0.088, 14, 12, true);
    const forkPt = trunkCurve.getPoint(1);

    // 5. Galhos primários (5), secundários (15) e raminhos (42) com pontas registradas para a copa.
    const canopyAnchors = [];
    const primaryAngles = [0.25, 1.48, 2.75, 3.98, 5.22];
    for(let i = 0; i < primaryAngles.length; i++){
      const a = primaryAngles[i] + prng(-0.18, 0.18);
      // Encurta levemente os galhos voltados para os muros (+X=9.80, +Z=19.79) para não atravessarem o muro.
      const dx = Math.cos(a), dz = Math.sin(a);
      const px = -dz, pz = dx; // perpendicular para dar curva orgânica lateral
      const wallClamp = (dx > 0.35 || dz > 0.35) ? 0.80 : 1.0;
      const reach = prng(0.72, 0.96) * wallClamp;
      const rise = prng(0.84, 1.14);
      const bend = prng(-0.14, 0.14);
      // Escalonamento vertical na saída do tronco para uma forquilha natural sem emenda.
      const p0 = trunkCurve.getPoint(0.76 + (i / (primaryAngles.length - 1)) * 0.22);
      const p1 = new THREE.Vector3(p0.x + dx * reach * 0.38 + px * bend, p0.y + rise * 0.26, p0.z + dz * reach * 0.38 + pz * bend);
      const p2 = new THREE.Vector3(p0.x + dx * reach * 0.78 - px * bend * 0.5, p0.y + rise * 0.68, p0.z + dz * reach * 0.78 - pz * bend * 0.5);
      const p3 = new THREE.Vector3(p0.x + dx * reach, p0.y + rise, p0.z + dz * reach);
      const bCurve = makeBranch([p0, p1, p2, p3], 0.054, 0.022, 12, 8);
      canopyAnchors.push({ p: p3, r: 0.34 });

      // 3 galhos secundários por galho primário
      for(let j = 0; j < 3; j++){
        const u = 0.45 + j * 0.24;
        const sp0 = bCurve.getPoint(u);
        const sa = a + (j - 1) * 0.78 + prng(-0.22, 0.22);
        const sdx = Math.cos(sa), sdz = Math.sin(sa);
        const sClamp = (sp0.x + sdx * 0.5 > 9.45 || sp0.z + sdz * 0.5 > 19.45) ? 0.65 : 1.0;
        const sReach = prng(0.36, 0.56) * sClamp;
        const sRise = prng(0.30, 0.56);
        const sp1 = new THREE.Vector3(sp0.x + sdx * sReach * 0.55, sp0.y + sRise * 0.55, sp0.z + sdz * sReach * 0.55);
        const sp2 = new THREE.Vector3(sp0.x + sdx * sReach, sp0.y + sRise, sp0.z + sdz * sReach);
        const sCurve = makeBranch([sp0, sp1, sp2], 0.026, 0.010, 6, 6);
        canopyAnchors.push({ p: sp2, r: 0.32 });

        // 2 a 3 raminhos finos por galho secundário
        for(let k = 0; k < 3; k++){
          const tu = 0.50 + k * 0.23;
          const tp0 = sCurve.getPoint(tu);
          const ta = sa + (k - 1) * 0.85 + prng(-0.25, 0.25);
          const tReach = prng(0.18, 0.30);
          const tRise = prng(0.10, 0.28);
          const tp1 = new THREE.Vector3(tp0.x + Math.cos(ta) * tReach, tp0.y + tRise, tp0.z + Math.sin(ta) * tReach);
          makeBranch([tp0, tp1], 0.011, 0.004, 4, 5);
          canopyAnchors.push({ p: tp1, r: 0.26 });
        }
      }
    }
    // Galho central coroando o topo da copa
    const topEnd = new THREE.Vector3(forkPt.x + 0.04, gy + hgt * 0.90, forkPt.z - 0.03);
    makeBranch([forkPt, new THREE.Vector3(forkPt.x - 0.04, gy + hgt * 0.66, forkPt.z + 0.04), topEnd], 0.052, 0.016, 8, 8);
    canopyAnchors.push({ p: topEnd, r: 0.42 });

    // 6. Textura detalhada de raminho composto (7 folhas com nervuras e variação de tom) + geometria 3D cruzada.
    const sprigCnv = cnv(256, 256), sg = sprigCnv.getContext('2d');
    sg.strokeStyle = '#3c4d26'; sg.lineWidth = 4; sg.lineCap = 'round';
    sg.beginPath(); sg.moveTo(128, 244); sg.quadraticCurveTo(125, 130, 128, 32); sg.stroke();
    const drawLeaf = (lx, ly, ang, len, wid, shade) => {
      sg.save(); sg.translate(lx, ly); sg.rotate(ang);
      const grd = sg.createLinearGradient(0, 0, 0, -len);
      grd.addColorStop(0, `rgb(${Math.round(78*shade)},${Math.round(118*shade)},${Math.round(52*shade)})`);
      grd.addColorStop(1, `rgb(${Math.round(126*shade)},${Math.round(168*shade)},${Math.round(78*shade)})`);
      sg.fillStyle = grd;
      sg.beginPath();
      sg.moveTo(0, 0);
      sg.bezierCurveTo(-wid, -len * 0.28, -wid * 0.85, -len * 0.76, 0, -len);
      sg.bezierCurveTo(wid * 0.85, -len * 0.76, wid, -len * 0.28, 0, 0);
      sg.fill();
      sg.strokeStyle = 'rgba(215,235,165,0.42)'; sg.lineWidth = 1.6;
      sg.beginPath(); sg.moveTo(0, -3); sg.lineTo(0, -len * 0.90); sg.stroke();
      sg.restore();
    };
    const sprigLeaves = [
      [128, 206, -0.95, 76, 30, 0.90], [128, 198,  0.92, 74, 29, 0.94],
      [127, 152, -0.82, 84, 33, 1.00], [128, 146,  0.80, 82, 32, 0.98],
      [127, 102, -0.62, 76, 30, 1.05], [128,  96,  0.60, 74, 29, 1.02],
      [128,  60,  0.02, 72, 29, 1.12]
    ];
    for(const L of sprigLeaves) drawLeaf(...L);
    const T_SPRIG = tex(sprigCnv, true);

    // Geometria 3D de raminho: 2 planos curvos cruzados (aspecto volumoso de qualquer ângulo).
    const makeCurvedCard = (rotY, tiltX) => {
      const g = new THREE.PlaneGeometry(0.28, 0.30, 2, 3);
      const p = g.attributes.position;
      for(let i = 0; i < p.count; i++){
        const px = p.getX(i), py = p.getY(i);
        p.setZ(i, -py * py * 0.42 - Math.abs(px) * 0.14);
      }
      g.rotateX(tiltX); g.rotateY(rotY);
      g.computeVertexNormals();
      return g;
    };
    const cA = makeCurvedCard(0, 0.18), cB = makeCurvedCard(Math.PI * 0.48, -0.14);
    const sprigGeo = new THREE.BufferGeometry();
    const concatAttr = (name, itemSize) => {
      const a = cA.attributes[name].array, b = cB.attributes[name].array;
      const out = new Float32Array(a.length + b.length);
      out.set(a, 0); out.set(b, a.length);
      sprigGeo.setAttribute(name, new THREE.BufferAttribute(out, itemSize));
    };
    concatAttr('position', 3); concatAttr('normal', 3); concatAttr('uv', 2);
    const idxA = cA.index.array, idxB = cB.index.array, off = cA.attributes.position.count;
    const idxOut = new Uint16Array(idxA.length + idxB.length);
    idxOut.set(idxA, 0);
    for(let i = 0; i < idxB.length; i++) idxOut[idxA.length + i] = idxB[i] + off;
    sprigGeo.setIndex(new THREE.BufferAttribute(idxOut, 1));

    // 7. InstancedMesh de raminhos distribuídos nas sub-copas com iluminação orgânica por altura/raio.
    const perAnchor = HQ ? 28 : 14;
    const total = canopyAnchors.length * perAnchor;
    const matSprig = std({ map: T_SPRIG, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62 });
    const im = new THREE.InstancedMesh(sprigGeo, matSprig, total);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const crownCenter = new THREE.Vector3(tx, gy + hgt * 0.72, tz);
    let idx = 0;
    for(const anc of canopyAnchors){
      for(let i = 0; i < perAnchor; i++){
        let ox, oy, oz;
        do { ox = prng(-1, 1); oy = prng(-0.85, 1); oz = prng(-1, 1); } while(ox*ox + oy*oy + oz*oz > 1);
        const px = Math.min(9.58, anc.p.x + ox * anc.r * 1.15);
        const py = anc.p.y + oy * anc.r * 0.88;
        const pz = Math.min(19.58, anc.p.z + oz * anc.r * 1.15);
        dummy.position.set(px, py, pz);
        // Orienta os raminhos apontando radialmente para fora da copa com variação orgânica
        const outDir = new THREE.Vector3(px - crownCenter.x, py - crownCenter.y + 0.35, pz - crownCenter.z).normalize();
        dummy.lookAt(px + outDir.x, py + outDir.y, pz + outDir.z);
        dummy.rotateZ(prng(0, Math.PI * 2));
        dummy.rotateX(prng(-0.55, 0.55));
        const sc = prng(0.76, 1.28);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
        // Folhas internas/baixas mais escuras, topo e bordas iluminados pelo sol
        const hNorm = THREE.MathUtils.clamp((py - (gy + hgt * 0.45)) / (hgt * 0.62), 0, 1);
        const outer = THREE.MathUtils.clamp(Math.hypot(px - crownCenter.x, pz - crownCenter.z) / 1.1, 0, 1);
        const shade = 0.52 + hNorm * 0.38 + outer * 0.16 + prng(-0.10, 0.10);
        col.setRGB(
          THREE.MathUtils.clamp(shade * prng(0.86, 1.04), 0.25, 1.15),
          THREE.MathUtils.clamp(shade * prng(0.96, 1.08), 0.30, 1.18),
          THREE.MathUtils.clamp(shade * prng(0.78, 0.94), 0.22, 1.05)
        );
        im.setColorAt(idx, col);
        idx++;
      }
    }
    im.count = idx;
    im.castShadow = true; im.receiveShadow = true;
    im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: T_SPRIG, alphaTest: 0.42 });
    world.add(im);
  })(8.40, 18.40, 3.55);
  box(5.0, -0.02, 19.54, 9.40, 0.06, 0.50, matSoil, false);
  for(let i=0;i<11;i++) shrub(0.65 + i*0.86, 19.50, 0.24 + (i%3)*0.04);
  for(let i=0;i<10;i++) clump(1.05+i*.86,.01,19.53,.53+.31*Math.abs(Math.cos(i)),.365);
  for(const z of [11.67,12.14,12.52,13.06,13.67,14.24]) clump(.48,-.03,z,.67+.24*Math.sin(z*7),.27);
  for(const [z,h] of [[11.1,2.16],[11.86,1.81],[12.55,2.32]]){
    leaves(.426,h*.5,z,.216,h*.5,.51,850,.096,.265,.36);
  }
  const matBloom = [std({ color:0xd9556b, roughness:0.7 }), std({ color:0xe8c341, roughness:0.7 }), std({ color:0xf3efe6, roughness:0.7 })];
  for(let i=0;i<40;i++) sph(0.03, matBloom[i%3], rnd(0.5, 9.5), rnd(0.30, 0.48), 19.30 + rnd(-0.05, 0.12));
  [[1.0,17.2,0.30],[1.29,18.64,0.26],[0.6,15.2,0.28],[0.5,10.4,0.24]].forEach(([x,z,r])=> shrub(x,z,r));
})();

// ============================================================
const renderBathMirrors=finishRooms({
  world,box,furn,orient,cyl,sph,clump,plant,picture,tex,cnv,std,fabric,faucet,drawers,cabDoors,cabinet,carcass,
  oak:matWood,walnut:matWoodDk,brass:matBronze,light:matLamp,black:matDark,metal:matMetal,
  white:matWhite,stone:matStone,linen:matHead,quilt:matQuilt,books:BOOKS,art:matArt,
  sheet:matSheet,throwMat:matThrow,hq:HQ
});

//  GRAMA INSTANCIADA (lâminas curvas com gradiente da base pra ponta)
// ============================================================
(function(){
  const g = new THREE.PlaneGeometry(0.03, 1, 1, 4);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position, col = [];
  for(let i=0;i<p.count;i++){
    const y = p.getY(i);
    p.setX(i, p.getX(i) * (1 - y*0.9));
    p.setZ(i, y*y*0.22);
    const v = 0.45 + 0.55*y; col.push(v, v, v);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const nr = g.attributes.normal;
  for(let i=0;i<nr.count;i++) nr.setXYZ(i, 0, 1, 0);      // normal pra cima: grama "acende" como o chão
  const areas = [{x0:0.22,x1:2.13,z0:8.76,z1:15.92}, {x0:0.22,x1:9.78,z0:15.96,z1:19.28}];
  const tot = areas.reduce((s,a)=> s + (a.x1-a.x0)*(a.z1-a.z0), 0);
  const N = HQ ? 22000 : 8000;
  const mat = std({ vertexColors:true, roughness:0.8, side:THREE.DoubleSide });
  const im = new THREE.InstancedMesh(g, mat, N);
  const o = new THREE.Object3D(), c = new THREE.Color();
  let n = 0, guard = 0;
  while(n < N && guard++ < N*4){
    let r = Math.random()*tot, a = areas[0];
    for(const ar of areas){ const s = (ar.x1-ar.x0)*(ar.z1-ar.z0); if(r < s){ a = ar; break; } r -= s; }
    const x = rnd(a.x0, a.x1), z = rnd(a.z0, a.z1);
    if(onSidePath(x,z))continue;
    if(x>2.05 && x<6.25 && z>16.23 && z<19.18)continue;
    if(z>16 && z<17.1 && x>6.25 && x<8.16)continue;
    if(Math.hypot(x-8.40, z-18.40) < 0.14) continue;                                 // tronco
    o.position.set(x, -0.04, z);
    o.rotation.set(rnd(-0.15,0.15), Math.random()*Math.PI*2, 0);
    const h = rnd(0.05, 0.13) * (z > 15.9 && z < 16.8 ? 0.8 : 1);
    o.scale.set(rnd(0.8, 1.5), h, 1);
    o.updateMatrix(); im.setMatrixAt(n, o.matrix);
    c.setHSL(rnd(0.22, 0.30), rnd(0.45, 0.65), rnd(0.22, 0.36)); im.setColorAt(n, c);
    n++;
  }
  im.count = n;
  im.receiveShadow = true; im.castShadow = false;
  world.add(im);
})();

// ---- folhas: um único InstancedMesh pra todas as plantas ----
(function(){
  if(!LEAVES.length) return;
  const mat = std({ map:T_LEAF, alphaTest:0.26, side:THREE.DoubleSide, roughness:0.65 });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, LEAVES.length);
  const o = new THREE.Object3D();
  LEAVES.forEach((L, i)=>{
    o.position.set(L.x, L.y, L.z);
    o.rotation.set(rnd(0, Math.PI), rnd(0, Math.PI*2), rnd(0, Math.PI));
    o.scale.set(L.s*0.6, L.s, 1);
    o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, L.c);
  });
  im.castShadow = true; im.receiveShadow = true;
  im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking:THREE.RGBADepthPacking, map:T_LEAF, alphaTest:0.26 });
  world.add(im);
})();

// ============================================================
//  FINALIZAÇÃO: AO dos pisos/forros · material por cômodo · fusão · sondas
// ============================================================
const probeMats = {};            // chave da sonda -> materiais que recebem o envMap dela
const _roomMat = {};
function roomMat(mat, key){
  const k = mat.uuid + '|' + key;
  let m = _roomMat[k];
  if(!m){ m = mat.clone(); _roomMat[k] = m; (probeMats[key] = probeMats[key] || []).push(m); }
  return m;
}
// mapa de AO de um retângulo: cantos escuros + sombra suave sob os móveis
function rectAO(r, withFeet){
  const PPM = 40, W = Math.max(8, Math.min(256, Math.round((r.x1-r.x0)*PPM))),
        Hh = Math.max(8, Math.min(256, Math.round((r.z1-r.z0)*PPM)));
  const c = cnv(W, Hh), g = c.getContext('2d');
  const sx = W/(r.x1-r.x0), sz = Hh/(r.z1-r.z0);
  g.fillStyle = '#fff'; g.fillRect(0,0,W,Hh);
  const edge = (x0,y0,x1,y1)=>{
    const grd = g.createLinearGradient(x0,y0,x1,y1);
    grd.addColorStop(0, 'rgba(0,0,0,.42)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0,0,W,Hh);
  };
  const e = 0.38;
  edge(0,0, e*sx,0); edge(W,0, W-e*sx,0); edge(0,0, 0,e*sz); edge(0,Hh, 0,Hh-e*sz);
  if(withFeet) for(const f of footprints){
    if(f.x1 < r.x0 || f.x0 > r.x1 || f.z1 < r.z0 || f.z0 > r.z1) continue;
    const str = Math.min(0.5, 0.12 + f.h*0.22), spread = Math.min(0.22, 0.03 + f.h*0.08);
    for(let k=5;k>=0;k--){
      const ex = spread*k/5;
      g.fillStyle = 'rgba(0,0,0,'+(str/4.5).toFixed(3)+')';
      g.fillRect((f.x0-ex-r.x0)*sx, (f.z0-ex-r.z0)*sz, (f.x1-f.x0+2*ex)*sx, (f.z1-f.z0+2*ex)*sz);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.channel = 1;
  return t;
}
// O PlaneGeometry deitado tem v=1 em z0 (piso) e v=1 em z1 (forro); o canvas
// tem z0 no topo -> piso usa direto; forro é simétrico (só cantos), tanto faz.
for(const { mesh, r } of floorMeshes){
  const f = FLOORSET[r.f];
  const m = std(withSet(f.set, { color:f.color || 0xffffff, roughness:f.rough, aoMap:rectAO(r, true), aoMapIntensity:1.0 }));
  mesh.material = m;
  if(r.indoor) (probeMats[PROBE[r.k]] = probeMats[PROBE[r.k]] || []).push(m);
}
for(const { mesh, r } of ceilMeshes){
  const m = std({ color:0xf8f6f1, roughness:0.95, aoMap:rectAO(r, false), aoMapIntensity:1.0 });
  mesh.material = m;
  (probeMats[PROBE[r.k]] = probeMats[PROBE[r.k]] || []).push(m);
}

// ---- fusão: todas as malhas estáticas viram 1 malha por material ----
// (material já trocado pela versão "do cômodo"; uv1 = altura do mundo p/ a AO vertical)
(function mergeWorld(){
  world.updateMatrixWorld(true);
  const groups = new Map(), list = [];
  const v = new THREE.Vector3(), nv3 = new THREE.Vector3(), nm = new THREE.Matrix3();
  world.traverse(o=>{ if(o.isMesh && !o.isInstancedMesh) list.push(o); });
  for(const o of list){
    if(o.parent.control && o.material.aoMap){
      const geo=o.geometry=o.geometry.clone(),pos=geo.attributes.position;
      const uv=new THREE.BufferAttribute(new Float32Array(pos.count*2),2);
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        uv.setXY(i,.5,(v.y+1)/4);
      }
      geo.setAttribute('uv1',uv);
    }
    if(!Array.isArray(o.material) && o.material.isMeshStandardMaterial && (!o.userData.noMerge || o.parent.control)){
      let room = o.userData.room;
      if(room === undefined){
        if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        o.geometry.boundingBox.getCenter(v).applyMatrix4(o.matrixWorld);
        room = roomKeyAt(v.x, v.z, 0.03);
      }
      if(room) o.material = roomMat(o.material, room);
    }
    if(o.userData.noMerge || Array.isArray(o.material)) continue;
    let g = groups.get(o.material);
    if(!g) groups.set(o.material, g = []);
    g.push(o);
  }
  for(const [mat, meshes] of groups){
    let nVert = 0, nIdx = 0;
    for(const o of meshes){
      const geo = o.geometry;
      nVert += geo.attributes.position.count;
      nIdx += geo.index ? geo.index.count : geo.attributes.position.count;
    }
    const P = new Float32Array(nVert*3), N = new Float32Array(nVert*3),
          U = new Float32Array(nVert*2), U1 = new Float32Array(nVert*2), I = new Uint32Array(nIdx);
    const colors = mat.vertexColors ? new Float32Array(nVert*3) : null;
    let vo = 0, io = 0;
    for(const o of meshes){
      const geo = o.geometry, pa = geo.attributes.position, na = geo.attributes.normal, ua = geo.attributes.uv;
      if(colors) colors.set(geo.attributes.color.array,vo*3);
      nm.getNormalMatrix(o.matrixWorld);
      for(let i=0;i<pa.count;i++){
        v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
        const j = (vo+i)*3, k = (vo+i)*2;
        P[j] = v.x; P[j+1] = v.y; P[j+2] = v.z;
        nv3.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
        N[j] = nv3.x; N[j+1] = nv3.y; N[j+2] = nv3.z;
        U[k] = ua ? ua.getX(i) : 0; U[k+1] = ua ? ua.getY(i) : 0;
        U1[k] = 0.5; U1[k+1] = (v.y + 1)/4;
      }
      if(geo.index){ const ix = geo.index.array; for(let q=0;q<ix.length;q++) I[io+q] = ix[q] + vo; io += ix.length; }
      else { for(let q=0;q<pa.count;q++) I[io+q] = vo + q; io += pa.count; }
      vo += pa.count;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    mg.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    mg.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    mg.setAttribute('uv1', new THREE.BufferAttribute(U1, 2));
    if(colors) mg.setAttribute('color',new THREE.BufferAttribute(colors,3));
    mg.setIndex(new THREE.BufferAttribute(I, 1));
    mg.computeBoundingSphere(); mg.computeBoundingBox();
    const mm = new THREE.Mesh(mg, mat);
    mm.castShadow = !mat.transparent; mm.receiveShadow = true;
    world.add(mm);
    for(const o of meshes) o.parent.remove(o);
  }
  for(const k in _geo) delete _geo[k];      // malhas originais já viraram lixo
})();

// A fusão usa matrixWorld. Aplicar só depois dela para que as malhas
// fundidas, as instâncias e os pisos recebam a mesma transformação uma vez.
world.scale.z = sceneZ(1);
world.updateMatrixWorld(true);
const daylight = {value:1};
illuminateRooms(probeMats, sceneZ, daylight);

// ============================================================
//  LUMINÁRIAS DINÂMICAS — N luzes fixas que "pulam" pras lâmpadas mais
//  próximas do jogador (o número de luzes nunca muda: zero recompilação).
// ============================================================
const NL = HQ ? 4 : 2, LAMP_I = 1.85;
const lamps = [];
for(let i=0;i<NL;i++){
  const l = new THREE.PointLight(0xffd7a6, 0, 6.5, 2);
  l.castShadow = false; scene.add(l);
  lamps.push({ l, spot:-1, k:0 });
}

// ============================================================
//  SONDAS DE LUZ POR CÔMODO (reflexo + luz rebatida)
//  Cada cômodo fotografa o próprio entorno num cubo HDR; esse cubo vira o
//  envMap dos materiais do cômodo. Duas passadas = duas "rebatidas" de luz:
//  o interior deixa de ser iluminado pelo céu através das paredes.
// ============================================================
async function bakeProbes(){
  let rt, cam, pmrem;
  // No mobile usa sempre 8 bits (UnsignedByteType) e 1 passada com pausa por cômodo:
  // evita NaN em HalfFloatType / PMREM e GPU watchdog timeout (tela preta em Adreno/Poco/iOS).
  const ext = renderer.extensions;
  const hdr = HQ && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  try {
    rt = new THREE.WebGLCubeRenderTarget(PROBE_RES, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType });
    cam = new THREE.CubeCamera(0.05, 40, rt);
    pmrem = new THREE.PMREMGenerator(renderer);
  } catch(e){ return; }
  if(HQ){
    try { await renderer.compileAsync(scene,camera); } catch(e){ /* segue com compilação sob demanda */ }
  }
  scene.add(cam);
  const centers = {};
  for(const r of INDOOR){
    const key = PROBE[r.k];
    if(!centers[key]) centers[key] = new THREE.Vector3((r.x0+r.x1)/2, 1.30, sceneZ((r.z0+r.z1)/2));
  }
  const envs = {};
  const passes = HQ ? 2 : 1;
  try {
    for(let pass=0; pass<passes; pass++){
      for(const key in centers){
        cam.position.copy(centers[key]);
        cam.update(renderer, scene);
        const out = pmrem.fromCubemap(rt.texture);
        const old = envs[key]; envs[key] = out;
        for(const m of (probeMats[key] || [])){ m.envMap = out.texture; m.needsUpdate = true; }
        if(old) old.dispose();
        if(!HQ) await new Promise(r => requestAnimationFrame(r));
      }
    }
  } catch(e){
    // Fallback de luz ambiente caso o driver mobile falhe ao gerar sondas.
    hemi.intensity = Math.max(hemi.intensity, 0.95);
  } finally {
    scene.remove(cam); rt.dispose(); pmrem.dispose();
    renderer.setRenderTarget(null);
  }
}
await bakeProbes();
if(new URLSearchParams(location.search).has('frente'))document.getElementById('time').value=1095;
const clock = setupSunlight({scene,world,renderer,skyTex,sun,hemi,daylight,initial:SUN_DIR,canvas});

// ============================================================
//  JOGADOR / CONTROLES
// ============================================================
const player = { x:entry.x, z:-1, yaw:0, pitch:0, eye:1.6, radius:0.24, lift:0 };
// Vista opcional a partir do asfalto, olhando para o alto da rua (−X).
if(new URLSearchParams(location.search).has('subida')){
  Object.assign(player, {x:18, z:-4.4, yaw:-Math.PI/2, pitch:Math.atan(0.108)});
} else if(new URLSearchParams(location.search).has('escada')){
  Object.assign(player, {z:2.60,yaw:Math.PI,pitch:-0.84});
} else if(new URLSearchParams(location.search).has('cozinha')){
  Object.assign(player, {x:7.72,z:4.48,yaw:-.04,pitch:-.082});
} else if(new URLSearchParams(location.search).has('sala')){
  Object.assign(player, {x:7.34,z:5.54,yaw:2.52,pitch:-.29});
} else if(new URLSearchParams(location.search).has('suite')){
  Object.assign(player, {x:5.87,z:11.87,yaw:-1.63,pitch:-.046});
} else {
  const views={
    mata:[-27,-5.5,-Math.PI/2,.12],rua:[4,-5.55,-1.57,.045],descida:[5,-5.5,1.57,-.12],frente:[5,-6.16,0,-.029],
    janelaSala:[9.18,2.61,3.055,-.16],janelaEscritorio:[5.35,3.39,3.145,-.11],
    telhado:[-3,-5,.72,-.67],
    esquina:[-28,-5.34,1.47,-.13],fachada:[10,-8,-.52,.077],
    quintal:[6.88,16.71,-1.005,-.14], escritorio:[6,5.48,-2.65,-.23],
    garagem:[.89,-.58,.34,-.296], infantil:[4.53,6.65,-1.08,-.28],
    lavanderia:[8.86,12.74,-2.13,-.23], churrasqueira:[7.18,13.53,1.87,-.22],
    penteadeira:[4.84,11.93,1.57,-.36], bancada:[6.51,9.65,1.96,-.17],
    boxSocial:[4.01,9.45,-1.57,-.23], boxSuite:[3.4,14.12,0,-.28],
    lateral:[1.21,9.48,.09,-.38], degraus:[7.38,.44,0,-.94],
    banho:[3.98,14.45,-2.94,-.36], social:[3.49,9.79,2.5,-.22]
  };
  const query=new URLSearchParams(location.search);
  for(const [key,[x,z,yaw,pitch]] of Object.entries(views)){
    if(query.has(key)){Object.assign(player,{x,z,yaw,pitch});break;}
  }
}
// Vista elevada da placa apenas até o primeiro passo.
let facadePreview=new URLSearchParams(location.search).has('frente');
if(facadePreview)player.lift=1.32;
if(new URLSearchParams(location.search).has('telhado'))player.lift=13;
let started = false;
let noclip = false;

function roomAt(x,z){
  for(const r of ROOMS){ if(x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1) return r; }
  return null;
}
function floorYAt(x,z){
  if(onSidePath(x,z))return -.01;
  if(overEntry(x,z)){
    for(let i=entrySteps.length-1;i>=0;i--) if(z>=entrySteps[i].z) return entrySteps[i].y;
    return THREE.MathUtils.lerp(sideY(x),entry.bottom,Math.min(1,z/entry.gateEnd));
  }
  const pavement=streetAt(x,z);
  if(pavement){
    if(x>=15.45 && x<=19.66 && z>=OPP_Z && z<=ST_Z0)return garageApronY(x,z);
    if(x>=0 && x<=10 && z>=OPP_Z && z<=ST_Z0){
      return THREE.MathUtils.lerp(lotY(5),sideY(x),(z-OPP_Z)/2)+.013;
    }
    return pavement.road?roadY(x):sideY(x);
  }
  if(z < 0){
    if(z >= -CALC || (z <= ST_Z0 && z >= OPP_Z)) return sideY(x);        // calçadas
    if(z > ST_Z0) return roadY(x);                                       // leito da rua
    return lotY(Math.round(x/10)*10) + 0.012;                            // lotes do outro lado
  }
  if(x < 0 || x > 10 || z > ZMAX) return lotY(Math.floor(x/10)*10 + 5) + 0.012;   // lotes vizinhos
  const r = roomAt(x,z);
  if(!r) return 0.0;
  if(r.k==='backyard'){
    if(x>=2.05 && x<=6.25 && z>=16.23 && z<=19.18)return .017;
    if(x>6.25 && x<8.16 && z>=16.024 && z<=17.074)return .009;
  }
  if(r.slope) return r.slope[0] + (z-r.z0)/(r.z1-r.z0)*(r.slope[1]-r.slope[0]);
  return r.fy;
}
// A sola apoia na pedra. A altura dos olhos muda gradualmente ao transpor a quina.
function walkingYAt(x,z){
  const halfStride=0.11;
  if(overEntry(x,z) && z>=entry.first-halfStride){
    for(const [i,step] of entrySteps.entries()){
      if(Math.abs(z-step.z)>halfStride) continue;
      const lower=i===0 ? entry.bottom : entrySteps[i-1].y;
      return THREE.MathUtils.lerp(lower,step.y,smooth((z-step.z+halfStride)/(2*halfStride)));
    }
  }
  return floorYAt(x,z);
}
function roomNameAt(x,z){
  if(overEntry(x,z) && z>=entry.first) return 'Front Steps';
  const r = roomAt(x,z);
  if(r) return r.name;
  const street=streetAt(x,z);
  if(street)return street.road?street.name:'Sidewalk';
  if(z < 0 && (z >= -CALC || (z <= ST_Z0 && z >= OPP_Z))) return 'Sidewalk';
  if(z < 0 && z > ST_Z0) return 'Street';
  if(z < 0 || x < 0 || x > 10 || z > ZMAX) return "Neighbor's Lot";
  return 'Outside';
}

function resolve(px,pz,dx,dz){
  const r = player.radius;
  let nx = px+dx, nz = pz+dz;
  if(!noclip){
    for(const c of colliders){
      if(c.active === false) continue;
      if(nx > c.minx-r && nx < c.maxx+r && pz > c.minz-r && pz < c.maxz+r){
        nx = dx > 0 ? Math.min(nx, c.minx-r) : Math.max(nx, c.maxx+r);
      }
    }
    for(const c of colliders){
      if(c.active === false) continue;
      if(nx > c.minx-r && nx < c.maxx+r && nz > c.minz-r && nz < c.maxz+r){
        nz = dz > 0 ? Math.min(nz, c.minz-r) : Math.max(nz, c.maxz+r);
      }
    }
  }
  if(!noclip){
    const canWalk=(x,z)=>streetAt(x,z)||(x>=.25&&x<=9.75&&z>=0&&z<=ZMAX-.25);
    if(!canWalk(nx,nz)){
      if(canWalk(px,nz))nx=px;
      else if(canWalk(nx,pz))nz=pz;
      else return [px,pz];
    }
  }
  return [Math.max(-60,Math.min(100,nx)),Math.max(-45,Math.min(46,nz))];
}

// ---- teclado ----
const keys = {};
addEventListener('keydown', e=>{ keys[e.code]=true; });
addEventListener('keyup',   e=>{ keys[e.code]=false; });

// ---- mouse look (pointer lock no desktop) ----
function captureMouse(){
  if(isTouch || !document.hasFocus() || document.pointerLockElement===canvas) return;
  // O navegador pode negar a captura se a aba perder o foco durante a abertura.
  canvas.requestPointerLock?.()?.catch(()=>{ /* o próximo clique tenta de novo */ });
}
canvas.addEventListener('click', ()=>{ if(started) captureMouse(); });
document.addEventListener('mousemove', e=>{
  if(document.pointerLockElement === canvas){
    player.yaw   += e.movementX * 0.0022;
    player.pitch -= e.movementY * 0.0022;
    clampPitch();
  }
});
function clampPitch(){ player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch)); }

// ---- toque: joystick esquerdo (mover) + arrasto direito (olhar) ----
const stick = { active:false, id:-1, ox:0, oy:0, dx:0, dy:0 };
const look  = { active:false, id:-1, lx:0, ly:0 };
const stickEl = document.getElementById('stick');
const nubEl   = document.getElementById('nub');

function onTouchStart(e){
  for(const t of e.changedTouches){
    if(t.clientX < window.innerWidth*0.45 && !stick.active){
      stick.active=true; stick.id=t.identifier; stick.ox=t.clientX; stick.oy=t.clientY; stick.dx=0; stick.dy=0;
      stickEl.style.display='block';
      stickEl.style.left=(t.clientX-60)+'px'; stickEl.style.top=(t.clientY-60)+'px';
      nubEl.style.left='30px'; nubEl.style.top='30px';
    } else if(!look.active){
      look.active=true; look.id=t.identifier; look.lx=t.clientX; look.ly=t.clientY;
    }
  }
  e.preventDefault();
}
function onTouchMove(e){
  for(const t of e.changedTouches){
    if(stick.active && t.identifier===stick.id){
      let dx=t.clientX-stick.ox, dy=t.clientY-stick.oy;
      const max=55, len=Math.hypot(dx,dy);
      if(len>max){ dx=dx/len*max; dy=dy/len*max; }
      stick.dx=dx/max; stick.dy=dy/max;
      nubEl.style.left=(30+dx)+'px'; nubEl.style.top=(30+dy)+'px';
    } else if(look.active && t.identifier===look.id){
      player.yaw   += (t.clientX-look.lx) * 0.0045;
      player.pitch -= (t.clientY-look.ly) * 0.0045;
      clampPitch();
      look.lx=t.clientX; look.ly=t.clientY;
    }
  }
  e.preventDefault();
}
function onTouchEnd(e){
  for(const t of e.changedTouches){
    if(stick.active && t.identifier===stick.id){ stick.active=false; stick.dx=0; stick.dy=0; stickEl.style.display='none'; }
    if(look.active && t.identifier===look.id){ look.active=false; }
  }
}
canvas.addEventListener('touchstart', onTouchStart, {passive:false});
canvas.addEventListener('touchmove',  onTouchMove,  {passive:false});
canvas.addEventListener('touchend',   onTouchEnd);
canvas.addEventListener('touchcancel',onTouchEnd);

// ============================================================
//  HUD
// ============================================================
const roomEl = document.getElementById('room');
let roomTimer;
function showRoom(name){
  if(roomEl.textContent===name)return;
  roomEl.textContent=name;
  roomEl.classList.add('visible');
  clearTimeout(roomTimer);
  roomTimer=setTimeout(()=>roomEl.classList.remove('visible'),1800);
}
const toastEl = document.getElementById('toast');
let toastT = 0;
function flash(msg){ toastEl.textContent = msg; toastEl.style.display='block'; toastT = 2.2; }

function setNoclip(v){
  noclip = v;
  flash(noclip ? 'walls: no collision' : 'walls: solid');
}
function lift(d){
  player.lift = Math.max(0, Math.min(14, player.lift + d));
  flash('eye +' + player.lift.toFixed(1) + ' m');
}
// ---- qualidade: sombras liga/desliga + exposição ciclável ----
let shadowsOn = true;
// O mapa só muda com o horário. Alternar a recepção conserva os shaders.
const receivers = [];
world.traverse(o=>{ if(o.isMesh && o.receiveShadow) receivers.push(o); });
function setShadows(v){
  shadowsOn = v;
  for(const object of receivers) object.receiveShadow = v;
  flash('shadows ' + (v ? 'on' : 'off'));
}
const EXPO = [0.75, 0.88, 1.00, 1.15, 1.32];
let expoI = 2;
function cycleExposure(){
  expoI = (expoI + 1) % EXPO.length;
  flash('exposure ' + EXPO[expoI].toFixed(2));
}

const walker=createWalker(player,resolve,walkingYAt,surfaceAt);
function onSidePath(x,z){
  return z>=8.74 && z<15.94 && x>=(z<9.34?.267:1.08) && x<=2.15;
}
function surfaceAt(x,z){
  if(overEntry(x,z) && z>=entry.first-.13)return 'stairs';
  if(streetAt(x,z)?.road)return 'asphalt';
  const room=roomAt(x,z);
  if(room?.k==='backyard'){
    if(x>=2.05 && x<=6.25 && z>=16.23 && z<=19.18)return 'deck';
    if(x>6.25 && x<8.16 && z<=17.074)return 'stone';
  }
  if(onSidePath(x,z))return 'stone';
  if((room?.k==='sestar' && Math.abs(x-8.29)<1.06 && Math.abs(z-4)<1.44)
    || (room?.k==='dorm2' && Math.hypot(x-3.3,z-7)<.6))return 'rug';
  if(room?.f==='wood'||room?.f==='grass')return room.f;
  return room?.indoor ? 'tile' : 'stone';
}
addEventListener('blur',()=>{
  for(const code in keys)keys[code]=false;
  stick.active=look.active=false;
  stickEl.style.display='none';
  walker.stop();
});
// ---- Interações pela mira, tecla E ou botão ----
const interactEl = document.getElementById('interact');
const interactTextEl = document.getElementById('interactText');
const crosshairEl = document.getElementById('crosshair');
let currentAimedDoor = null;

const aimRay=new THREE.Raycaster(), wallHit=new THREE.Vector3();
function findAimedDoor(dir){
  if(!started) return null;
  let best = null, bestDist = 3.6;
  aimRay.set(camera.position,dir);
  for(const wall of aimWalls){
    if(aimRay.ray.intersectBox(wall,wallHit))bestDist=Math.min(bestDist,wallHit.distanceTo(camera.position));
  }
  aimRay.far=bestDist;
  const hit=aimRay.intersectObjects(movingParts,false)[0];
  if(hit){best=hit.object.parent.control;bestDist=hit.distance;}
  for(const d of interactiveDoors){
    if(d.group)continue;
    if(d.leaf && player.z<0 && frontGates[1].t<.93)continue;
    // A mira também alcança a folha quando está junto à parede.
    if(d.leaf){
      const a=-d.leaf.rotation.y, nx=-Math.sin(a),nz=Math.cos(a);
      const x=camera.position.x-d.leaf.position.x,z=sceneZ(camera.position.z)-d.plane;
      const dz=sceneZ(dir.z),den=nx*dir.x+nz*dz;
      if(Math.abs(den)>.001){
        const dist=-(x*nx+z*nz)/den;
        const u=(x+dist*dir.x)*nz-(z+dist*dz)*nx;
        const y=camera.position.y+dist*dir.y;
        if(dist>.12 && dist<bestDist && u>=-.04 && u<=1 && y>0 && y<d.y1){
          best=d;bestDist=dist;
        }
      }
    }
    let t, hitU;
    if(d.horiz){
      const dirZ = sceneZ(dir.z); // direção em Z de mundo
      if(Math.abs(dirZ) < 0.04) continue;
      t = (d.plane - sceneZ(camera.position.z)) / dirZ;
      if(t < 0.15 || t > bestDist) continue;
      hitU = camera.position.x + t * dir.x;
    } else {
      if(Math.abs(dir.x) < 0.04) continue;
      t = (d.plane - camera.position.x) / dir.x;
      if(t < 0.15 || t > bestDist) continue;
      hitU = sceneZ(camera.position.z + t * dir.z);
    }
    const hitY = camera.position.y + t * dir.y;
    if(hitU >= d.u0 - 0.18 && hitU <= d.u1 + 0.18 && hitY >= -0.05 && hitY <= d.y1 + 0.20){
      best = d;
      bestDist = t;
    }
  }
  return best;
}
function toggleDoor(d){
  if(!d) return;
  d.target = d.target ? 0 : 1;
}
if(interactEl){
  const onInteract = e => { e.preventDefault(); e.stopPropagation(); if(currentAimedDoor) toggleDoor(currentAimedDoor); };
  interactEl.addEventListener('click', onInteract);
  interactEl.addEventListener('touchstart', onInteract, { passive: false });
}

addEventListener('keydown', e=>{
  if(!started || e.repeat) return;
  switch(e.code){
    case 'KeyE': if(currentAimedDoor) toggleDoor(currentAimedDoor); break;
    case 'KeyM': flash(walker.toggleSound()?'footsteps on':'footsteps off'); break;
    case 'KeyN': setNoclip(!noclip); break;
    case 'KeyT': clock.focus(); break;
    case 'KeyG': setShadows(!shadowsOn); break;
    case 'KeyB': cycleExposure(); break;
    case 'KeyR': lift(+0.8); break;
    case 'KeyF': lift(-0.8); break;
  }
});



// ============================================================
//  LOOP
// ============================================================
let last;
let adapt = 1.0;                       // adaptação do olho (sobe dentro de casa)
// À noite as arandelas e os pendentes externos usam o mesmo conjunto de luzes móveis.
const firstExterior=lampSpots.length;
for(const [x,y,z] of [[3.27,1.96,17.75],[4.15,1.85,17.75],[5.03,1.96,17.75],
  [9.46,1.58,12.2],[6.73,1.51,11.3],[.54,1.59,2],[.54,1.59,4.5],
  [3.95,1.42,4.2],[1.38,2.26,-.32],[3.32,2.26,-.32],[5.8,2.26,-.32],[7.38,1.66,-.32],[6.08,.32,.51],[7.35,3.4,1.53],[.52,1.42,9.65],[.52,1.42,15.32]]){
  lampSpots.push(new THREE.Vector3(x,y,sceneZ(z)));
}
const _lampOrder = lampSpots.map((p,i)=> i);
function updateLamps(dt,indoor){
  const P = camera.position;
  _lampOrder.sort((a,b)=> lampSpots[a].distanceToSquared(P) - lampSpots[b].distanceToSquared(P));
  const want = _lampOrder.filter(i=>i<firstExterior || (!indoor && daylight.value<1)).slice(0,NL);
  for(const L of lamps){
    if(L.spot >= 0 && want.includes(L.spot)){ L.k = Math.min(1, L.k + dt*3); }
    else {
      L.k -= dt*4;
      if(L.k <= 0){
        L.k = 0;
        const free = want.find(s=> !lamps.some(o=> o.spot === s));
        L.spot = free === undefined ? -1 : free;
        if(L.spot >= 0) L.l.position.copy(lampSpots[L.spot]);
      }
    }
    const atFront=L.spot>=firstExterior && L.l.position.z>0;
    const gain=L.spot<firstExterior ? 1 : (atFront ? .58 : 1.15)*(1-daylight.value);
    L.l.intensity = LAMP_I * L.k * gain;
  }
}

const renderView = makeView(renderer,scene,camera,HQ);
window.render_game_to_text = () => JSON.stringify({
  build:BUILD, started, room:roomNameAt(player.x,player.z), player,
  axes:'meters, +x downhill, +z towards backyard, y up', shadows:shadowsOn, walls:!noclip,
  time:clock.time(), exposure:renderer.toneMappingExposure, walking:walker.status(),
  aimedDoor: !!currentAimedDoor,
  suiteDoorOpen: interactiveDoors[0] ? interactiveDoors[0].target === 1 : false
});

function tick(now){
  // O primeiro timestamp do RAF pode anteceder a compilação dos shaders.
  const elapsed = Math.max(0,(now-(last ?? now))/1000);
  const dt = Math.min(elapsed,.05);
  last = now;

  if(started){
    let mf=0, ms=0;
    if(keys['KeyW']||keys['ArrowUp'])    mf += 1;
    if(keys['KeyS']||keys['ArrowDown'])  mf -= 1;
    if(keys['KeyD']||keys['ArrowRight']) ms += 1;
    if(keys['KeyA']||keys['ArrowLeft'])  ms -= 1;
    if(stick.active){ mf -= stick.dy; ms += stick.dx; }
    if(facadePreview && (mf || ms)){
      facadePreview=false;
      player.lift=0;
    }
    walker.move(dt,mf,ms,keys.ShiftLeft||keys.ShiftRight);
  }
  const pose=walker.pose;
  camera.position.x=player.x+Math.cos(player.yaw)*pose.sway;
  camera.position.z=sceneZ(player.z-Math.sin(player.yaw)*pose.sway);
  camera.position.y=pose.height+pose.bob;
  const dir = new THREE.Vector3(
    Math.sin(player.yaw)*Math.cos(player.pitch),
    Math.sin(player.pitch),
    sceneZ(Math.cos(player.yaw)*Math.cos(player.pitch))
  );
  camera.lookAt(camera.position.x+dir.x, camera.position.y+dir.y, camera.position.z+dir.z);
  camera.rotateZ(pose.roll);

  // olho se adapta: dentro de casa abre ~1,6× (com a vista lá fora estourando, como na vida real)
  const here = roomAt(player.x, player.z);
  const indoor = !!(here && here.indoor) && player.lift < 0.5;
  adapt += ((indoor ? 1.6 : 1.0) - adapt) * Math.min(1, dt*1.2);
  renderer.toneMappingExposure = EXPO[expoI] * adapt;
  clock.update();
  updateLamps(dt,indoor);

  if(toastT > 0 && (toastT -= dt) <= 0) toastEl.style.display = 'none';
  if(started)showRoom(roomNameAt(player.x,player.z));

  // Avanço em passos curtos para conferir as colisões durante o giro.
  let doorsMoving = updateFacade(elapsed,player,daylight.value);
  for(const d of interactiveDoors){
    if(d.pose){
      if(d.t===d.target)continue;
      const next=THREE.MathUtils.clamp(d.target, d.t-elapsed*1.28, d.t+elapsed*1.28);
      const steps=Math.ceil(Math.abs(next-d.t)*36);
      const from=d.t;
      for(let i=1;i<=steps;i++){
        const t=THREE.MathUtils.lerp(from,next,i/steps);
        if(!d.pose(t,player))break;
        d.t=t;
        doorsMoving=true;
      }
      continue;
    }
    if(Math.abs(d.t - d.target) > 0.001){
      const step = dt * 2.2;
      d.t = d.t < d.target ? Math.min(d.target, d.t + step) : Math.max(d.target, d.t - step);
      const ease = d.t * d.t * (3 - 2 * d.t);
      const lPos = THREE.MathUtils.lerp(d.leftClosed, d.leftOpen, ease);
      const rPos = THREE.MathUtils.lerp(d.rightClosed, d.rightOpen, ease);
      if(d.horiz){
        d.leftLeaf.position.x = lPos;
        d.rightLeaf.position.x = rPos;
      } else {
        d.leftLeaf.position.z = lPos;
        d.rightLeaf.position.z = rPos;
      }
      d.col.active = d.t < 0.55;
      doorsMoving = true;
    }
  }
  if(doorsMoving && shadowsOn) renderer.shadowMap.needsUpdate = true;

  currentAimedDoor = findAimedDoor(dir);
  if(crosshairEl){
    crosshairEl.classList.toggle('visible', started && !isTouch);
    crosshairEl.classList.toggle('active', !!currentAimedDoor);
  }
  if(interactEl){
    interactEl.classList.toggle('visible', !!currentAimedDoor);
    if(currentAimedDoor && interactTextEl){
      const action=currentAimedDoor.target?'Fechar':'Abrir';
      interactTextEl.textContent=action+' '+(currentAimedDoor.label || (currentAimedDoor.leaf?'porta de entrada':'porta de correr'));
    }
  }

  renderSuiteMirror(renderer,scene,camera);
  renderBathMirrors(renderer,scene,camera);
  renderView();
  requestAnimationFrame(tick);
}

// ---- start ----
const overlay = document.getElementById('overlay');
function startGame(){
  if(started) return;
  started = true;
  overlay.style.display='none';
  captureMouse();
  walker.enableAudio();
}
const startButton=document.getElementById('startbtn');
startButton.addEventListener('click', startGame);
startButton.textContent='Enter the house';
startButton.disabled=false;
overlay.addEventListener('click', startGame);

addEventListener('resize', ()=>{
  fitFov();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

camera.position.set(player.x, floorYAt(player.x, player.z) + player.eye, sceneZ(player.z));
document.getElementById('build').textContent = 'BUILD '+BUILD;
requestAnimationFrame(tick);

import * as THREE from 'three';
import { CITY_HALF, ROAD_CENTERS, ROAD_WIDTH, SIDEWALK_WIDTH } from './config.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createTextures(mobile) {
  const facadeSpecs = [
    { wall: '#c97b49', trim: '#522c17', lit: '#ffe394', dark: '#232b3a', awning: '#d62828', accent: '#e09662' },
    { wall: '#b84945', trim: '#4b1b1c', lit: '#ffd285', dark: '#212633', awning: '#f4a261', accent: '#cf615c' },
    { wall: '#467391', trim: '#1d3447', lit: '#ccf2ff', dark: '#17212e', awning: '#e9c46a', accent: '#5d8dad' },
    { wall: '#5b8262', trim: '#273c2b', lit: '#ecffb8', dark: '#1d2922', awning: '#e76f51', accent: '#729c7a' },
    { wall: '#ab925e', trim: '#4a3d22', lit: '#fff0b3', dark: '#26231d', awning: '#2a9d8f', accent: '#c2a974' },
    { wall: '#7c5c8c', trim: '#362142', lit: '#ffcff8', dark: '#211929', awning: '#ff007f', accent: '#9673a8' },
  ];

  const facades = facadeSpecs.map((spec) => createFacadeBundle(spec));

  return {
    ground: createGroundTexture(mobile),
    facades,
    hospitalFacade: createHospitalFacadeBundle(),
    policeFacade: createPoliceFacadeBundle(),
    glow: createGlow(),
    barrel: createBarrelTexture(),
    crate: createCrateTexture(),
    ramp: createRampTexture(),
    splatter: createSplatterTexture(),
    scorch: createScorchTexture(),
    blobShadow: createBlobShadowTexture(),
    roofSign: createNeonSignTexture('ENTREGA', '#ffdd00', '#181005', '#ff9900'),
    barSign: createNeonSignTexture('BAR DO ZÉ', '#1a0624', '#ff3be8', '#ff2bd6'),
    postoSign: createNeonSignTexture('POSTO EXPLOSÃO', '#240b02', '#ffdd33', '#ff4d00'),
    fogosSign: createNeonSignTexture('FÁBRICA DE FOGOS', '#290404', '#ffee44', '#ff1e00'),
    policeSign: createNeonSignTexture('DELEGACIA', '#0c1c38', '#ffffff', '#2288ff'),
    hospitalSign: createNeonSignTexture('HOSPITAL SÃO PAU', '#f4f7fa', '#e01b24', '#ff3344'),
    mercadoSign: createNeonSignTexture('MERCADÃO 24H', '#211404', '#ffdd22', '#ff8800'),
  };
}

function createGroundTexture(mobile) {
  const size = mobile ? 2048 : Math.min(4096,Math.max(2048,2**Math.ceil(Math.log2(window.innerWidth*2))));
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const worldSpan = CITY_HALF * 2;
  const s = (v) => ((v + CITY_HALF) / worldSpan) * size;
  const len = (v) => (v / worldSpan) * size;

  // Base dos quarteirões (gramado urbano + concreto com textura rica)
  ctx.fillStyle = '#444839';
  ctx.fillRect(0, 0, size, size);

  // Manchas sutis de variação orgânica no solo
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const sz = 2 + Math.random() * 5;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Praça central (jardim vivo + calçadão de pedra concêntrico)
  ctx.fillStyle = '#374432';
  ctx.fillRect(s(-21), s(-21), len(42), len(42));
  ctx.strokeStyle = '#606345';
  ctx.lineWidth = len(0.7);
  ctx.strokeRect(s(-20.2), s(-20.2), len(40.4), len(40.4));

  // Calçadão circular em mosaico na praça
  ctx.fillStyle = '#cfc5b0';
  ctx.beginPath();
  ctx.arc(s(0), s(0), len(14.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9c917d';
  ctx.lineWidth = len(0.6);
  ctx.beginPath();
  ctx.arc(s(0), s(0), len(11.5), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#b7ab94';
  ctx.beginPath();
  ctx.arc(s(0), s(0), len(7.2), 0, Math.PI * 2);
  ctx.fill();

  // Pátio do Posto Explosão (concreto industrial + faixas de abastecimento)
  ctx.fillStyle = '#69686b';
  ctx.fillRect(s(50), s(-82), len(32), len(32));
  ctx.strokeStyle = '#ff6600';
  ctx.lineWidth = len(0.45);
  ctx.strokeRect(s(52), s(-80), len(28), len(28));

  // Pátio do Mercadão Popular (paralelepípedo quente)
  ctx.fillStyle = '#8f7d64';
  ctx.fillRect(s(-82), s(50), len(32), len(32));
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1;
  for (let gx = -82; gx <= -50; gx += 2) {
    ctx.beginPath(); ctx.moveTo(s(gx), s(50)); ctx.lineTo(s(gx), s(82)); ctx.stroke();
  }
  for (let gz = 50; gz <= 82; gz += 2) {
    ctx.beginPath(); ctx.moveTo(s(-82), s(gz)); ctx.lineTo(s(-50), s(gz)); ctx.stroke();
  }

  // Calçadas com ladrilhos e sombra no meio-fio
  const swTotal = ROAD_WIDTH + SIDEWALK_WIDTH * 2;
  ctx.fillStyle = '#aba69c';
  for (const rc of ROAD_CENTERS) {
    ctx.fillRect(s(rc - swTotal / 2), 0, len(swTotal), size);
    ctx.fillRect(0, s(rc - swTotal / 2), size, len(swTotal));
  }

  // Linhas de rejunte nas calçadas
  ctx.strokeStyle = 'rgba(0,0,0,0.13)';
  ctx.lineWidth = 1;
  for (let p = -CITY_HALF; p <= CITY_HALF; p += 3.2) {
    ctx.beginPath(); ctx.moveTo(s(p), 0); ctx.lineTo(s(p), size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, s(p)); ctx.lineTo(size, s(p)); ctx.stroke();
  }

  // Meio-fio destacado com borda clara + sombra interna no asfalto
  const curb = ROAD_WIDTH + 0.9;
  ctx.fillStyle = '#c8c4bc';
  for (const rc of ROAD_CENTERS) {
    ctx.fillRect(s(rc - curb / 2), 0, len(curb), size);
    ctx.fillRect(0, s(rc - curb / 2), size, len(curb));
  }

  // Asfalto escuro profundo com aspecto úmido/urbano
  ctx.fillStyle = '#252c36';
  for (const rc of ROAD_CENTERS) {
    ctx.fillRect(s(rc - ROAD_WIDTH / 2), 0, len(ROAD_WIDTH), size);
    ctx.fillRect(0, s(rc - ROAD_WIDTH / 2), size, len(ROAD_WIDTH));
  }

  // Trilhos desgastados de pneus ao longo das faixas (dá profundidade e realismo!)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (const rc of ROAD_CENTERS) {
    ctx.fillRect(s(rc - 4.4), 0, len(2.0), size);
    ctx.fillRect(s(rc + 2.4), 0, len(2.0), size);
    ctx.fillRect(0, s(rc - 4.4), size, len(2.0));
    ctx.fillRect(0, s(rc + 2.4), size, len(2.0));
  }

  // Sarjeta / sombra encostada no meio-fio
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  const gut = len(0.65);
  for (const rc of ROAD_CENTERS) {
    ctx.fillRect(s(rc - ROAD_WIDTH / 2), 0, gut, size);
    ctx.fillRect(s(rc + ROAD_WIDTH / 2) - gut, 0, gut, size);
    ctx.fillRect(0, s(rc - ROAD_WIDTH / 2), size, gut);
    ctx.fillRect(0, s(rc + ROAD_WIDTH / 2) - gut, size, gut);
  }

  // Granulado fino do asfalto + manchas de óleo
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Faixas duplas amarelas tracejadas + bordas brancas contínuas
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = Math.max(1.5, len(0.22));
  for (const rc of ROAD_CENTERS) {
    for (const off of [-ROAD_WIDTH / 2 + 0.7, ROAD_WIDTH / 2 - 0.7]) {
      ctx.beginPath(); ctx.moveTo(s(rc + off), 0); ctx.lineTo(s(rc + off), size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, s(rc + off)); ctx.lineTo(size, s(rc + off)); ctx.stroke();
    }
  }

  ctx.strokeStyle = '#f7c52a';
  ctx.lineWidth = Math.max(2, len(0.32));
  ctx.setLineDash([len(3.8), len(3.2)]);
  for (const rc of ROAD_CENTERS) {
    ctx.beginPath(); ctx.moveTo(s(rc - 0.25), 0); ctx.lineTo(s(rc - 0.25), size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s(rc + 0.25), 0); ctx.lineTo(s(rc + 0.25), size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, s(rc - 0.25)); ctx.lineTo(size, s(rc - 0.25)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, s(rc + 0.25)); ctx.lineTo(size, s(rc + 0.25)); ctx.stroke();
  }
  ctx.setLineDash([]);

  // Cruzamentos limpos, faixas de retenção e faixas de pedestres nítidas
  for (const rx of ROAD_CENTERS) {
    for (const rz of ROAD_CENTERS) {
      ctx.fillStyle = '#282e38';
      ctx.fillRect(s(rx - ROAD_WIDTH / 2), s(rz - ROAD_WIDTH / 2), len(ROAD_WIDTH), len(ROAD_WIDTH));

      // Tampa de bueiro sutil no centro do cruzamento
      ctx.fillStyle = '#323640';
      ctx.beginPath();
      ctx.arc(s(rx), s(rz), len(0.75), 0, Math.PI * 2);
      ctx.fill();

      // Faixas de pedestres
      ctx.fillStyle = 'rgba(237, 234, 213, 0.72)';
      const half = ROAD_WIDTH / 2;
      for (let i = 0; i < 6; i++) {
        const off = -half + 1.15 + i * 2.15;
        ctx.fillRect(s(rx + off), s(rz - half - 2.6), len(1.15), len(2.2));
        ctx.fillRect(s(rx + off), s(rz + half + 0.4), len(1.15), len(2.2));
        ctx.fillRect(s(rx - half - 2.6), s(rz + off), len(2.2), len(1.15));
        ctx.fillRect(s(rx + half + 0.4), s(rz + off), len(2.2), len(1.15));
      }
    }
  }

  // Arcos de pneus nos cruzamentos, abrasão da tinta e remendos do pavimento.
  for (const rx of ROAD_CENTERS) {
    for (const rz of ROAD_CENTERS) {
      ctx.save();
      ctx.translate(s(rx),s(rz));
      ctx.rotate(Math.PI*.5*Math.floor(Math.random()*4));
      for (const offset of [-.96,.96]) {
        ctx.strokeStyle = '#10121c6d';
        ctx.lineWidth = len(.39);
        ctx.beginPath();
        ctx.arc(len(8),len(8),len(8+offset),Math.PI,Math.PI*1.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.fillStyle = '#11192445';
  for (let i=0; i<32000; i++) {
    ctx.fillRect(Math.random()*size,Math.random()*size,Math.random()*4+1,Math.random()*4+1);
  }

  // Faixa de alerta perimetral zebrada
  ctx.strokeStyle = '#ffae00';
  ctx.lineWidth = len(1.1);
  ctx.strokeRect(len(0.8), len(0.8), size - len(1.6), size - len(1.6));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createFacadeBundle({ wall, trim, lit, dark, awning, accent }) {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const em = makeCanvas(512, 512);
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  // Gradiente vertical arquitetônico (mais escuro na base por sujeira/oclusão)
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, accent);
  g.addColorStop(0.72, wall);
  g.addColorStop(1, trim);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Juntas horizontais de concreto / alvenaria
  for (let y = 0; y < 400; y += 16) {
    ctx.fillStyle = y % 96 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 512, y % 96 === 0 ? 5 : 2);
  }
  // Pilastras verticais nas bordas
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 0, 22, 512);
  ctx.fillRect(490, 0, 22, 512);

  // Térreo comercial
  ctx.fillStyle = trim;
  ctx.fillRect(0, 396, 512, 116);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(0, 392, 512, 5);

  // 4 andares x 4 janelas detalhadas com moldura, peitoril e persianas
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 38 + col * 114;
      const wy = 24 + row * 92;
      const ww = 76;
      const wh = 62;
      const isLit = ((row * 7 + col * 5 + wall.charCodeAt(1)) % 3) === 0;

      // Sombra projetada da moldura
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(wx - 4, wy - 4, ww + 10, wh + 10);

      // Moldura clara
      ctx.fillStyle = '#303138';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Vidro
      ctx.fillStyle = isLit ? lit : dark;
      ctx.fillRect(wx, wy, ww, wh);

      if (isLit) {
        // Gradiente interno quente + mapa emissivo!
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, '#ffffff');
        wg.addColorStop(0.5, lit);
        wg.addColorStop(1, '#d98a2b');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);

        ectx.fillStyle = lit;
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      } else {
        // Reflexo diagonal do céu no vidro escuro
        ctx.fillStyle = 'rgba(180,220,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + ww * 0.65, wy);
        ctx.lineTo(wx, wy + wh * 0.8);
        ctx.closePath();
        ctx.fill();
      }

      // Divisórias da janela (caixilho)
      ctx.fillStyle = '#252932';
      ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh * 0.52, ww, 4);

      for (let k=0;k<(row+col*2)%6;k++) {
        ctx.fillStyle = '#363535b9';
        ctx.fillRect(wx,wy+4*k,ww,2);
        ectx.fillStyle = '#000';
        ectx.fillRect(wx,wy+4*k,ww,2);
      }
      ectx.clearRect(wx+ww/2-2,wy,4,wh);
      ectx.clearRect(wx,wy+wh*.52,ww,4);
      // Peitoril saliente
      ctx.fillStyle = '#6d665d';
      ctx.fillRect(wx - 6, wy + wh + 2, ww + 12, 6);
    }
  }

  // Toldo listrado no térreo + vitrines luminosas
  for (let x = 22; x < 490; x += 28) {
    ctx.fillStyle = ((x - 22) / 28) % 2 === 0 ? awning : '#f5f5f5';
    ctx.fillRect(x, 400, 28, 22);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(22, 422, 468, 7);

  // Vitrines acesas
  const shops = [[44, 434, 178, 66], [290, 434, 178, 66]];
  for (const [sx, sy, sw, sh] of shops) {
    ctx.fillStyle = '#633616';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(sx + 8, sy + 6, 36, sh - 12);
    ctx.strokeStyle = '#1f232b';
    ctx.lineWidth = 4;
    ctx.strokeRect(sx, sy, sw, sh);
    const lighting = ectx.createLinearGradient(sx,sy,sx,sy+sh);
    lighting.addColorStop(0,'#ffdf86');
    lighting.addColorStop(1,'#421f0a');
    ectx.fillStyle = lighting;
    ectx.fillRect(sx + 3, sy + 3, sw - 6, sh - 6);
    for (const layer of [ctx,ectx]) {
      layer.fillStyle = '#090e10';
      for(let i=1;i<5;i++) layer.fillRect(sx+sw*i/5,sy,4,sh);
      layer.fillRect(sx,sy+13,sw,3);
      for(let i=0;i<18;i++) layer.fillRect(sx+i*9+8,sy+sh-7-14*Math.random(),8,20);
    }
  }
  // Porta central
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(236, 438, 40, 72);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createHospitalFacadeBundle() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const em = makeCanvas(512, 512);
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#f5f8fb');
  g.addColorStop(1, '#ced8e3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#b4c4d4';
  ctx.fillRect(0, 404, 512, 108);

  // Janelas clínicas azul-ciano acesas
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 38 + col * 114;
      const wy = 32 + row * 112;
      ctx.fillStyle = '#2d5575';
      ctx.fillRect(wx - 3, wy - 3, 78, 66);
      ctx.fillStyle = '#9ee4ff';
      ctx.fillRect(wx, wy, 72, 60);
      ectx.fillStyle = '#44aadd';
      ectx.fillRect(wx + 2, wy + 2, 68, 56);
    }
  }

  // Grande cruz vermelha luminosa
  ctx.fillStyle = '#e51924';
  ctx.fillRect(226, 112, 60, 176);
  ctx.fillRect(168, 170, 176, 60);
  ectx.fillStyle = '#ff1a2a';
  ectx.fillRect(226, 112, 60, 176);
  ectx.fillRect(168, 170, 176, 60);

  // Entrada de emergência
  ctx.fillStyle = '#e51924';
  ctx.fillRect(156, 408, 200, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 18px Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMERGÊNCIA', 256, 427);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createPoliceFacadeBundle() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const em = makeCanvas(512, 512);
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3a5378');
  g.addColorStop(1, '#1c2a42');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#f5c528';
  ctx.fillRect(0, 382, 512, 16);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 38 + col * 114;
      const wy = 34 + row * 108;
      ctx.fillStyle = '#111a29';
      ctx.fillRect(wx - 4, wy - 4, 78, 66);
      ctx.fillStyle = (row + col) % 2 === 0 ? '#a8d8ff' : '#314c6b';
      ctx.fillRect(wx, wy, 70, 58);
      if ((row + col) % 2 === 0) {
        ectx.fillStyle = '#66b2ff';
        ectx.fillRect(wx + 2, wy + 2, 66, 54);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createGlow() {
  const c = makeCanvas(128,128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#ffffffff');
  g.addColorStop(.15,'#ffffff88');
  g.addColorStop(.48,'#ffffff24');
  g.addColorStop(1,'#ffffff00');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(c);
}

function createBarrelTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#9e0e0e');
  g.addColorStop(0.5, '#e81c1c');
  g.addColorStop(1, '#9e0e0e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Faixa de perigo amarela/preta
  ctx.fillStyle = '#ffcf00';
  ctx.fillRect(0, 42, 128, 44);
  ctx.fillStyle = '#141418';
  for (let x = -32; x < 160; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x + 11, 42);
    ctx.lineTo(x + 26, 86);
    ctx.lineTo(x + 15, 86);
    ctx.closePath();
    ctx.fill();
  }
  // Aros metálicos do tambor
  ctx.fillStyle = '#5c0606';
  ctx.fillRect(0, 14, 128, 7);
  ctx.fillRect(0, 107, 128, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrateTexture() {
  const c = makeCanvas(256,256);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,'#c29257');
  grad.addColorStop(.05,'#dfae74');
  grad.addColorStop(.85,'#c18a50');
  grad.addColorStop(1,'#805730');
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,256,256);
  ctx.fillStyle = '#e6ac57';
  ctx.fillRect(103,0,50,256);
  ctx.fillStyle = '#975c24';
  ctx.fillRect(127,0,2,256);
  ctx.strokeStyle = '#855732';
  ctx.lineWidth = 4;
  ctx.strokeRect(0,0,256,256);
  for (let i=0;i<2500;i++) {
    ctx.fillStyle = Math.random()>.55 ? '#492d2155' : '#fcdbaf52';
    ctx.fillRect(Math.random()*256,Math.random()*256,1,1.5);
  }
  ctx.translate(128,100);
  ctx.rotate(-.045);
  ctx.fillStyle = '#eee2c9';
  ctx.fillRect(-45,-45,90,86);
  ctx.fillStyle = '#221916';
  ctx.font = 'bold 16px Arial';
  ctx.fillText('PRIORITY',-38,-26);
  for (let i=-37; i<37; i+=4) ctx.fillRect(i,-16,Math.random()*3+1,26);
  ctx.fillRect(-37,18,58,3);
  ctx.fillRect(-37,27,35,3);
  ctx.font = 'bold 28px Arial';
  ctx.fillText('↑↑',-104,115);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRampTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252932';
  ctx.fillRect(0, 0, 256, 512);

  for(let y=0;y<512;y+=8) {
    ctx.fillStyle='#14181f';
    ctx.fillRect(0,y,256,2);
    ctx.fillStyle='#404651';
    ctx.fillRect(0,y+2,256,1);
  }
  for(let x=32;x<256;x+=48) {
    ctx.fillStyle='#10151e';
    ctx.fillRect(x,0,3,512);
    ctx.fillStyle='#81868c';
    for(let y=6;y<512;y+=32) ctx.fillRect(x-4,y,2,3);
  }

  // Chevrons brilhantes de salto
  for (let y = 40; y < 480; y += 108) {
    ctx.fillStyle = '#ffdd00';
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(222, y + 66);
    ctx.lineTo(184, y + 66);
    ctx.lineTo(128, y + 26);
    ctx.lineTo(72, y + 66);
    ctx.lineTo(34, y + 66);
    ctx.closePath();
    ctx.fill();
  }
  // Bordas zebradas laranja/preto
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#ff5500' : '#141418';
    ctx.fillRect(0, y, 22, 32);
    ctx.fillRect(234, y, 22, 32);
  }

  for(let i=0;i<9000;i++) {
    ctx.fillStyle = i%3 ? '#25202840' : '#c1beaa21';
    ctx.fillRect(256*Math.random(),512*Math.random(),1,1+5*Math.random());
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSplatterTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Centro denso com variação orgânica de tonalidade
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 80);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.75, 'rgba(235,235,235,0.95)');
  g.addColorStop(1, 'rgba(200,200,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  const blobs = [
    [82, 92, 34], [174, 102, 36], [102, 176, 35], [166, 168, 28],
    [60, 144, 22], [194, 140, 20], [128, 56, 26], [42, 106, 14],
    [212, 82, 12], [140, 214, 14], [74, 200, 12], [194, 198, 10],
    [52, 178, 9], [204, 174, 8], [164, 52, 11], [90, 48, 10],
  ];
  for (const [bx, by, r] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScorchTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(8,6,6,0.98)');
  g.addColorStop(0.55, 'rgba(18,14,12,0.75)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlobShadowTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.36)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function createNeonSignTexture(text, bg, fg, glow) {
  const c = makeCanvas(512, 112);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 112);

  // Moldura neon brilhante
  ctx.shadowColor = glow;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = glow;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 496, 96);

  // Texto com brilho
  ctx.fillStyle = fg;
  ctx.font = '900 44px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 58);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

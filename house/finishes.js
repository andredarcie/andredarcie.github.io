import * as THREE from 'three';

const tau = Math.PI*2;
const clamp = t => Math.max(0,Math.min(1,t));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = x => x*x*(3-2*x);

function random(seed) {
  return () => {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    return seed / 4294967296;
  };
}

const rand = random(3892);
const field = Float32Array.from({length:256*256},rand);
function noise(x,y,period=256) {
  const i = Math.floor(x), j = Math.floor(y);
  const x0 = i & (period-1), x1 = (i+1) & (period-1);
  const a = (j & 255)*256, b = ((j+1)&255)*256;
  const u = smooth(x-i), v = smooth(y-j);
  return mix(mix(field[a+x0],field[a+x1],u), mix(field[b+x0],field[b+x1],u), v);
}

// Altura, porosidade e albedo compartilham os veios e as emendas.
export function timber(base, floor=false) {
  return (g, gh, gr, size) => {
    const color = g.createImageData(size,size), height = gh.createImageData(size,size);
    const rough = gr.createImageData(size,size);
    const r = random(base[0]);
    const rows = floor ? 12 : 1;
    for(let y=0;y<size;y++){
      const v = y/size*rows, row = Math.floor(v);
      const across = v-row, stagger = field[row+15];
      for(let x=0;x<size;x++){
        const u = x/size, board = (u*2+stagger)%2, along = board%1;
        const index = floor ? row*2+Math.floor(board) : 0;
        const grainX = floor ? along+index*2 : u;
        const phase = grainX*tau;
        const grainY = (floor ? across : v*6)+4*index;
        const wave = Math.sin(phase)*0.13 + Math.sin(phase*2+grainY)*0.035;
        const knot = Math.hypot((along-0.5)*2.25, across-0.42);
        const bend = floor && index%3===0 ? Math.max(0,0.34-knot)**2 : 0;
        const f = grainY+wave+bend*2+0.048*noise(u*8,grainY*4,8);
        const ring = Math.sin(f*63 + 9*noise(u*4,f*6,4));
        const pores = noise(u*32,f*110,32);
        const detail = noise(u*8,f*35,8);
        const shade = (noise(u*4,f*4,4)-0.5)*23 + (detail-0.5)*15 + (pores-0.5)*16
                    + (r()-0.5)*12 - Math.max(0,ring)**6*9 - bend*350;
        const edge = floor ? clamp(Math.min(across,1-across,along*6,(1-along)*6)*88) : 1;
        const value = shade + (field[index+31]-0.5)*(floor?31:0);
        const p = (y*size+x)*4;
        for(let k=0;k<3;k++){
          color.data[p+k] = (base[k]+value)*(0.48+edge*0.52);
          height.data[p+k] = 98+edge*30+shade*.32;
          rough.data[p+k] = (floor?100:184)-shade*.66+pores*24+(1-edge)*75;
        }
        color.data[p+3] = height.data[p+3] = rough.data[p+3] = 255;
      }
    }
    g.putImageData(color,0,0); gh.putImageData(height,0,0); gr.putImageData(rough,0,0);
  };
}

export function weave(g,gh,gr,size) {
  const r = random(85);
  const color = g.createImageData(size,size), height = gh.createImageData(size,size);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const i = (x+y*size)*4;
    const thread = Math.sin(x*tau/4)*Math.sin(y*tau/4);
    const dye = field[x%256]+field[y%256]-1;
    const fiber = (r()-.5)*24+dye*17+thread*11;
    for(let k=0;k<3;k++){
      color.data[i+k] = 234+fiber;
      height.data[i+k] = 128+fiber*1.3;
    }
    color.data[i+3] = height.data[i+3] = 255;
  }
  g.putImageData(color,0,0); gh.putImageData(height,0,0);
}

// UV em metros na face da caixa, inclusive após arredondar ou estofar as quinas.
export function mapBox(g, w, h, d) {
  const {position:p,uv} = g.attributes;
  const {widthSegments:x, heightSegments:y, depthSegments:z} = g.parameters;
  const sides = [(y+1)*(z+1),(x+1)*(z+1),(x+1)*(y+1)];
  let i=0;
  for(let face=0;face<6;face++){
    const end = i+sides[face>>1], sign = face%2===0 ? 1 : -1;
    for(;i<end;i++){
      const u = face<2 ? d/2-sign*p.getZ(i) : w/2+(face<4 ? 1 : sign)*p.getX(i);
      const v = face===2 || face===3 ? d/2-sign*p.getZ(i) : h/2+p.getY(i);
      uv.setXY(i,u,v);
    }
  }
  return g;
}

// Arredonda as bordas e afunda o tecido junto à costura. A capa cabe na caixa original.
export function upholstery(w,h,d,r,hq) {
  const half = [w/2,h/2,d/2], slim = half.indexOf(Math.min(...half));
  const steps = half.map((_,i)=>i===slim ? 8 : (hq ? 24 : 14));
  const geo = new THREE.BoxGeometry(2,2,2,...steps);
  const p = geo.attributes.position;
  const a = (slim+1)%3, b = (slim+2)%3;
  const base = half.map(x=>Math.max(0,x-r));
  const coord = [], n = new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    coord[0]=p.getX(i); coord[1]=p.getY(i); coord[2]=p.getZ(i);
    const u = coord[a], v = coord[b];
    const radial = Math.max(Math.abs(u),Math.abs(v));
    const edge = Math.abs(u)>Math.abs(v) ? v : u;
    const flat = Math.pow(1-u*u,0.5)*Math.pow(1-v*v,0.5);
    const crease = Math.sin(23*edge+Math.sin(7*edge)+radial*4);
    const quilt = half[slim]<0.035;
    const rise = quilt ? 0.72+0.19*Math.cos(u*26+Math.sin(6*v))*Math.cos(v*20)
                       : 0.74+0.26*flat;
    for(let k=0;k<3;k++){
      const t = coord[k], e = Math.max(0,(Math.abs(t)-0.69)/0.31);
      coord[k] = base[k]*Math.max(-1,Math.min(1,t/0.69)) + Math.sign(t)*r*e;
      n.setComponent(k,Math.sign(t)*e);
    }
    const bulge = r*(1/n.length()-1);
    for(let k=0;k<3;k++) coord[k]+=bulge*n.getComponent(k);
    const wrinkle = clamp((radial-0.36)*2)*Math.sin(radial*8)*crease;
    coord[slim] *= rise + 0.051*wrinkle;
    p.setXYZ(i,...coord);
  }
  geo.computeVertexNormals();
  return mapBox(geo,w,h,d);
}

// Gravura de serras, água e mata. Cada quadro recebe a paleta do cômodo.
export function landscape(g, palette) {
  const [sky, terra, ink, sun, pine=ink] = palette;
  const r = random(ink.charCodeAt(3)*19+sky.charCodeAt(1));
  g.fillStyle = sky; g.fillRect(0,0,768,512);
  const sx = 215+r()*342;
  g.fillStyle=sun; g.beginPath(); g.arc(sx,147,74,0,tau); g.fill();
  const ridge = (layer,base,tone,opacity) => {
    g.globalAlpha = opacity;
    g.fillStyle = tone;
    g.beginPath(); g.moveTo(0,512);
    for(let x=0;x<=768;x++){
      const y = base + noise(x/146,layer)*124 + noise(x/46,layer)*30 + noise(x/9,layer)*7 + r()*3;
      g.lineTo(x,y);
    }
    g.lineTo(768,512); g.fill();
  };
  ridge(4,86,terra,.38); ridge(14,143,terra,.84);
  ridge(7,184,pine,.74); ridge(26,208,ink,.86);
  g.globalAlpha = 1; g.fillStyle=sky; g.fillRect(0,335,768,177);
  for(let i=0;i<4000;i++){
    const x = r()*768, y = r()*177;
    g.fillStyle = Math.abs(x-sx)<26+r()*43 ? sun : (i%3===0?pine:ink);
    g.globalAlpha = .08+r()*.25; g.fillRect(x,334+y,8+r()*67,1+r()*2);
  }
  ridge(17,345,ink,1);
  for(let i=0;i<130;i++){
    const x = r()*768, y = 495-r()*57;
    const h = 14+r()*217*Math.pow(Math.abs(x-387)/387,3);
    g.fillStyle=i%4===0 ? pine:ink;
    g.fillRect(x,y-h,2,h);
    for(let j=0;j<36;j++){
      const t = r(), w = (0.3+r())*t*h*.13;
      g.beginPath(); g.moveTo(x,y-h+t*h-6); g.lineTo(x-w,y-h+t*h+3); g.lineTo(x+w,y-h+t*h+5); g.fill();
    }
  }
  g.globalAlpha=.13;
  for(let i=0;i<36000;i++){
    g.fillStyle = i%2 ? sky : ink;
    g.fillRect(r()*768,r()*512,1+r()*3,1);
  }
}

// Telha cerâmica. O perfil cruza a canaleta, sobe na capa e termina
// na canaleta seguinte. A aba inferior de cada fiada cobre a de baixo.
export function clayTiles(x0,x1,za,ya,zb,yb,thickness,hq) {
  const rows = Math.round(Math.hypot(zb-za,yb-ya)/0.335);
  const cols = Math.round((x1-x0)/0.20);
  const profile = hq ? [0,.11,.34,.41,.47,.58,.72,.86,.94,.975,1] : [0,.28,.41,.56,.72,.9,1];
  const p=[], uv=[], colors=[], indices=[];
  const up = yb>ya, step = profile.length;
  const r = random(Math.floor(za*110+x0*683));
  for(let row=0;row<rows;row++) for(let col=0;col<cols;col++){
    const tint = new THREE.Color(0xc56a42).offsetHSL((r()-.5)*.026,(r()-.5)*.085,(r()-.5)*.069);
    const first = p.length/3;
    for(const [v,lift,shade] of [[0,-.005,.48],[.003,.018,.91],[.89,.004,1],[1,.001,.65]]){
      const t = (row+v)/rows, z = mix(za,zb,up?t:1-t);
      for(const u of profile){
        const x = mix(x0,x1,(col+u)/cols);
        const arc = Math.sqrt(Math.max(0,1-((u-.7)/.3)**2));
        const y = mix(ya,yb,up?t:1-t) + thickness + lift + .047*arc;
        p.push(x,y,z);
        uv.push(x,z);
        const tone = shade * (.72+.28*arc+.045*r());
        colors.push(tint.r*tone,tint.g*tone,tint.b*tone);
      }
    }
    for(let j=0;j<3;j++) for(let i=0;i<step-1;i++){
      const a=first+j*step+i, b=a+step;
      if(up) indices.push(a,b,a+1,b,b+1,a+1);
      else indices.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

// Camadas de cúmulos contínuas na emenda do panorama.
export function clouds(g,width,height){
  const h = height/2;
  const sky = g.getImageData(0,0,width,h);
  const d = sky.data;
  for(let y=0;y<h;y++){
    const v = y/h;
    const far = 4.7/(1.27-v);
    const alpha = clamp((1-v)*13)*clamp(v*2.1);
    for(let x=0;x<width;x++){
      const u = x/width;
      const wind = noise(u*32,far*3,32)*.32 + noise(u*128,far*12,128)*.075;
      let n = 0;
      for(let layer=0;layer<5;layer++){
        const f = 1<<layer;
        n += (noise((u*16+wind)*f,(far+wind)*f,16*f)-.5)/f;
      }
      const density = smooth(clamp((n-.145)*3.3))*alpha;
      const bloom = 1-clamp((n-.29)*1.95)*.19;
      const p = (x+y*width)*4;
      d[p]   = mix(d[p],250*bloom,density);
      d[p+1] = mix(d[p+1],247*bloom,density);
      d[p+2] = mix(d[p+2],248*bloom,density);
    }
  }
  g.putImageData(sky,0,0);
}

// Touceira de folhas lanceoladas. O vinco central e as pontas pendentes
// acompanham a curvatura de cada folha, sem planos transparentes.
export function foliage(height,radius,seed) {
  const r = random(seed), pos=[], uv=[], colors=[], index=[];
  const steps=9;
  for(let i=0;i<28;i++){
    const angle = i*2.4+r()*0.27, a = Math.cos(angle), b=Math.sin(angle);
    const h = height*(0.82+0.28*r())*(1-i/51), reach = radius*(0.19+i/30)*(.78+r()*.26);
    const tint = new THREE.Color().setHSL(.212+r()*.11,.42+r()*.26,.095+r()*.13);
    const width = radius*(.075+r()*.065);
    const first = pos.length/3;
    for(let k=0;k<=steps;k++){
      const u = k/steps, y = h*(1.65*u-.69*u*u-.41*u**6*i/28);
      const span = reach*u**1.3, cross = width*(.02+Math.sin(u*Math.PI)**.82);
      for(let j=-1;j<=1;j++){
        pos.push(span*a-j*b*cross,y+Math.abs(j)*cross*.32,span*b+j*a*cross);
        const light = (.27+u*.98)*(1+j*.17);
        colors.push(tint.r*light,tint.g*light,tint.b*light);
        uv.push((j+1)/2,u);
        if(k && j<1){
          const n = first+k*3+j+1;
          index.push(n-3,n-2,n,n,n-2,n+1);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

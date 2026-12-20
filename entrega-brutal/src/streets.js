import * as THREE from 'three';
import { ROAD_CENTERS } from './config.js';

export function highRiseMaterial() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 768;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c1723';
  ctx.fillRect(0,0,c.width,c.height);
  for (let y=0; y<768; y+=20) {
    const brightness = Math.random();
    ctx.fillStyle = '#243044';
    ctx.fillRect(0,y,256,2);
    for (let x=0; x<256; x+=16) {
      ctx.fillStyle = Math.random()>.63 ? '#1e3042' : '#384554';
      ctx.fillRect(x+1,y+3,13,14);
      if (Math.random()+brightness*.5 > .98) {
        ctx.fillStyle = ['#eda05f','#fff7b1','#ffd674','#729ab8'][Math.floor(Math.random()*4)];
        ctx.fillRect(x+2,y+4,12,4+Math.random()*9);
        ctx.fillStyle = '#3b2821';
        ctx.fillRect(x+7,y+4,1,13);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
}

function marquee(word,color) {
  const c = document.createElement('canvas');
  c.width=192; c.height=1024;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#090e18';
  ctx.fillRect(0,0,c.width,c.height);
  ctx.shadowColor=color;
  ctx.shadowBlur=18;
  ctx.lineWidth=7;
  ctx.strokeStyle=color;
  ctx.strokeRect(10,10,172,1004);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  const height=928/word.length;
  ctx.font='900 '+Math.min(148,height*1.03)+'px Arial';
  ctx.fillStyle=color;
  for(let i=0;i<word.length;i++) {
    const y=52+height*(i+.5);
    ctx.fillText(word[i],96,y,138);
    ctx.fillText(word[i],96,y,138);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
  mat.color.multiplyScalar(2.4);
  return mat;
}

// A mesma copa instanciada em várias escalas e rotações. Cada folíolo acompanha
// a curva da haste, com as pontas pendendo para os dois lados.
function palmCrown() {
  const points = [], colors = [];
  for (let i=0; i<15; i++) {
    const angle = i*2.4, dx = Math.sin(angle), dz = Math.cos(angle);
    const length = 2.35 + Math.sin(i*8)*.48 + i*.066;
    const tilt = 2.4 - i*.29;
    const tint = new THREE.Color(i%3 ? 0x1c422e : 0x3c562f);
    function addPoint(t, width, droop, intensity) {
      const r = length*t;
      points.push(dx*r-dz*width, Math.sin(t*Math.PI)*1.08+t*tilt-droop,dz*r+dx*width);
      colors.push(tint.r*intensity,tint.g*intensity,tint.b*intensity);
    }
    for (let j=0;j<14;j++) {
      const f = j/14;
      const size = .12+.48*Math.sin(f*Math.PI);
      for (const side of [-1,1]) {
        addPoint(f,0,0,.55);
        addPoint(f+.11,0,0,.68);
        addPoint(f+.185,size*side,size*.92,1.22);
        addPoint(f,0,0,.55);
        addPoint(f+.185,size*side,size*.92,1.22);
        addPoint(f+.075,size*.86*side,size*.51,.85);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export function dressStreets(city) {
  const dark = 0x20242a;
  const solids = [], lights = [];
  const dummy = new THREE.Object3D();
  function block(x,y,z,w,h,d,color,lit=false) {
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    (lit ? lights : solids).push([dummy.matrix.clone(),new THREE.Color(color)]);
  }
  function batch(list,mat) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),mat,list.length);
    list.forEach(([m,c],i) => {
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,c);
    });
    mesh.receiveShadow = true;
    city.group.add(mesh);
  }

  // Marquises, persianas de metal, frisos e varandas com guarda-corpo.
  for (const [idx,b] of city.colliders.entries()) {
    if (b.h < 9 || b.isWall) continue;
    const x = (b.minX+b.maxX)/2, z = (b.minZ+b.maxZ)/2;
    const w = b.maxX-b.minX, d = b.maxZ-b.minZ;
    const neon = [0xff8d27,0xff4044,0x55e8ff,0xffbb5a,0x42ffd2][idx%5];
    const base = b.h*.215;
    block(x,base,z,w+.95,.32,d+.95,dark);
    block(x,base-.165,z,w+.98,.065,d+.98,neon,true);
    block(x,b.h+.68,z,w+.83,.1,d+.83,0x56616b);
    for (let i=1; i<=4; i++) {
      const y=b.h*(1-(i*92+1)/512);
      block(x,y,z,w+.29,.115,d+.29,0x333742);
      if ((idx+i)%3===1) continue;
      for (const side of [-1,1]) {
        const bz=z+side*(d/2+.37), bx=x+side*(w/2+.37);
        const offset=(i%2-.5)*.42;
        block(x+w*offset,y,bz,w*.44,.14,.84,0x31323a);
        block(x+w*offset,y+.72,bz+side*.39,w*.44,.085,.08,dark);
        block(bx,y,z+d*offset,.84,.14,d*.44,0x31323a);
        block(bx+side*.39,y+.72,z+d*offset,.08,.085,d*.44,dark);
        for (let j=-2; j<=2;j++) {
          block(x+w*(offset+j*.107),y+.36,bz+side*.39,.056,.72,.056,dark);
          block(bx+side*.39,y+.36,z+d*(offset+j*.107),.056,.72,.056,dark);
        }
      }
    }
    if (idx%2===0) {
      block(b.maxX-.5,b.h*.59,b.maxZ+.6,.81,b.h*.53,1.05,dark);
      for (let j=0;j<5;j++) block(b.maxX-.5,b.h*(.4+j*.09),b.maxZ+1.14,.62,.12,.08,neon,true);
    }
  }

  // O letreiro tem duas faces para quem vem de cada lado da avenida.
  const signs = [
    [-1,-1,'HOTEL','#ff3e57'],[1,-1,'OFICINA','#37dcff'],
    [-1,1,'LANCHES','#ffae22'],[1,1,'CINEMA','#ff5065'],
  ];
  const signFace = new THREE.PlaneGeometry(1.88,9.5);
  for (const [sx,sz,word,color] of signs) {
    const face = marquee(word,color);
    const x = 18.6*sx, z = sz === 1 ? 32.6 : -21.4;
    block(x,8,z,2,9.7,.44,0x141924);
    for(const side of [-1,1]) {
      block(19.94*sx,8+side*3.79,z,1.7,.19,.19,dark);
      const sign = new THREE.Mesh(signFace,face);
      sign.rotation.y=side>0 ? 0 : Math.PI;
      sign.position.set(x,8,z+.235*side);
      city.group.add(sign);
    }
  }
  const trees=[];
  for (const z of [-66,-22,22,66]) {
    for (const x of [-66,-22,22,66]) {
      for (const side of [-1,1]) {
        block(x+side*14.85,.064,z,.34,.128,29.62,0xa5957c);
        block(x,.064,z+side*14.85,29.62,.128,.34,0xa5957c);
        const tx = x + side*12.72;
        trees.push([tx,z+8.95],[tx,z-8.6]);
      }
    }
  }
  for (const edge of [-101,101]) {
    for (let t=-90;t<=90;t+=18) trees.push([edge,t],[t,edge]);
  }
  const spots = trees.filter(([x,z])=>!city.isInsideBuilding(x,z,.56));
  const leaves = new THREE.InstancedMesh(palmCrown(),
    new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}),spots.length);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.29,1,8),
    new THREE.MeshStandardMaterial({color:0x533729,roughness:.91}),spots.length);
  spots.forEach(([x,z],i)=>{
    const h = 6.8+((i*13)%9)*.57;
    const lean = .07*Math.sin(i*3.85);
    dummy.position.set(x-h*lean/2,h/2,z);
    dummy.rotation.set(0,0,lean);
    dummy.scale.set(1,h,1); dummy.updateMatrix();
    trunks.setMatrixAt(i,dummy.matrix);
    dummy.position.set(x-h*lean,h,z);
    dummy.rotation.set(0,i*2.38,0);
    dummy.scale.setScalar(.65+.032*(i%10)); dummy.updateMatrix();
    leaves.setMatrixAt(i,dummy.matrix);
  });
  trunks.castShadow = leaves.castShadow = true;
  city.group.add(trunks,leaves);
  dummy.rotation.set(0,0,0);
  // Floreiras baixas em torno das palmeiras da praça.
  const garden = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:.96}),8*52);
  let count = 0;
  for (const sx of [-1,1]) {
    for (const sz of [-1,1]) {
      for (const tz of [13,31]) {
        const x = sx*9.3, z = sz*tz;
        block(x,.165,z,2.65,.33,1.65,0x4a4542);
        block(x,.325,z,2.74,.096,1.79,0x938675);
        for(let i=0; i<52; i++) {
          dummy.position.set(x+Math.sin(i*4)*1.06,.47+Math.sin(i*2)*.15,z+Math.cos(i*.37)*.64);
          dummy.scale.set(.31,.22+(i%7)*.044,.36);
          dummy.rotation.y = i;
          dummy.updateMatrix();
          garden.setMatrixAt(count,dummy.matrix);
          garden.setColorAt(count++,new THREE.Color([0x243824,0x365235,0x51602b,0x33411c][i%4]));
        }
      }
    }
  }
  garden.castShadow = garden.receiveShadow = true;
  city.group.add(garden);
  dummy.rotation.set(0,0,0);
  const cables = [];
  for (const axis of [0,1]) {
    for (const center of ROAD_CENTERS) {
      if (axis && Math.abs(center) === 44) continue;
      const edge = center + (axis ? -8.36 : 8.36);
      const point = (t,y,k) => axis ? [t,y,edge+k] : [edge+k,y,t];
      for (let t=-110;t<=110;t+=44) {
        block(...point(t,4.86,0),.162,9.72,.162,dark);
        block(...point(t,9.19,0),axis ? .14 : 2.55, .14, axis ? 2.55 : .14,dark);
        block(...point(t,6.74,.19),.46,.93,.45,0x46525c);
        for (const k of [-1,.6,1]) {
          block(...point(t,9.35,k),.09,.32,.09,dark);
          if (t===110) continue;
          for (let i=0;i<14;i++) {
            for (const frac of [i/14,(i+1)/14]) {
              cables.push(...point(t+44*frac,9.46-Math.sin(frac*Math.PI)*(1.43+.43*k),k));
            }
          }
        }
      }
    }
  }
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position',new THREE.Float32BufferAttribute(cables,3));
  city.group.add(new THREE.LineSegments(wire,new THREE.LineBasicMaterial({color:0x171721,transparent:true,opacity:.75})));
  batch(solids,new THREE.MeshStandardMaterial({roughness:.6,metalness:.25}));
  batch(lights,new THREE.MeshBasicMaterial({toneMapped:false}));
}

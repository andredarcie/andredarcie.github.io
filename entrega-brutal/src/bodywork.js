import * as THREE from 'three';

// Uma seção por altura, com largura, traseira, dianteira e raio dos cantos.
export function coachwork(sections) {
  const positions = [], indices = [];
  for (const [y, width, back, front, radius] of sections) {
    for (const [x,z,angle] of [
      [width-radius, front-radius, 0], [radius-width, front-radius, 1],
      [radius-width, back+radius, 2], [width-radius, back+radius, 3],
    ]) {
      for (let i = 0; i <= 4; i++) {
        const a = (angle + i/4)*Math.PI/2;
        positions.push(x+radius*Math.cos(a),y,z+radius*Math.sin(a));
      }
    }
  }
  const end = (sections.length-1)*20;
  for (let j = 0; j < end; j++) {
    const k = j%20 === 19 ? j-19 : j+1;
    indices.push(j,j+20,k,k,j+20,k+20);
  }
  for (let i = 1; i < 19; i++) indices.push(0,i,i+1,end,end+i+1,end+i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function plate() {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffefd1'; ctx.fillRect(0,0,384,128);
  ctx.fillStyle = '#185699'; ctx.fillRect(0,0,384,29);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 25px Arial';
  ctx.fillText('B R A S I L',192,24);
  ctx.fillStyle = '#0c141e'; ctx.font = '900 97px Arial';
  ctx.fillText('BRU7AL',192,115,353);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
}

export function buildBody(car) {
  const body = car.bodyGroup = new THREE.Group();
  car.group.add(body);
  const alloy = (color,roughness,metalness) =>
    new THREE.MeshStandardMaterial({ color,roughness,metalness });
  const paint = car.paintMat = new THREE.MeshPhysicalMaterial({
    color:0xffb200, roughness:.31, metalness:.23, clearcoat:.86, clearcoatRoughness:.13,
  });
  const trim = alloy(0x10121b,.44,.32);
  const carbon = alloy(0x090e16,.68,.08);
  const glass = new THREE.MeshPhysicalMaterial({
    color:0x163345, metalness:.45, roughness:.13, clearcoat:1, clearcoatRoughness:.1,
  });
  const chrome = alloy(0xb2bcc4,.19,.81);
  const straps = alloy(0xff4109,.55,.22);
  const led = car.tailMat = new THREE.MeshBasicMaterial({color:0xff1824,toneMapped:false});
  const white = new THREE.MeshBasicMaterial({color:0xe5fbff});
  function add(geo,mat,x=0,y=0,z=0,parent=body) {
    const m = new THREE.Mesh(geo,mat);
    m.position.set(x,y,z);
    m.castShadow = !mat.transparent && !mat.isMeshBasicMaterial;
    m.receiveShadow = m.castShadow;
    parent.add(m);
    return m;
  }
  const cube = new THREE.BoxGeometry();
  function box(mat,w,h,d,x,y,z,parent) {
    const m = add(cube,mat,x,y,z,parent);
    m.scale.set(w,h,d);
    return m;
  }
  function rod(mat,a,b,r=.034) {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const mid = new THREE.Vector3(...a).addScaledVector(dir,.5);
    const bar = add(new THREE.CylinderGeometry(r,r,dir.length(),8),mat,mid.x,mid.y,mid.z);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
  }

  add(coachwork([[.16,.94,-2.17,2.21,.24],[.26,1.13,-2.24,2.29,.23],
    [.45,1.14,-2.2,2.24,.2],[.49,1.1,-2.15,2.18,.25]]),carbon);
  add(coachwork([[.33,1.04,-2.11,2.21,.21],[.46,1.13,-2.22,2.24,.18],
    [.57,1.155,-2.25,2.23,.2],[.6,1.155,-2.25,2.23,.2],
    [.71,1.12,-2.2,2.2,.18],[.95,1.15,-2.19,2.18,.21],
    [1.02,1.14,-2.16,2.14,.22],[1.105,1.03,-2.09,1.93,.22],
    [1.12,.93,-2.05,1.86,.18]]),paint);
  add(coachwork([[1.1,1,-1.7,1.36,.24],[1.16,.98,-1.64,1.3,.24],
    [1.58,.81,-.83,.61,.18],[1.63,.77,-.76,.54,.19]]),glass);
  add(coachwork([[1.575,.818,-.86,.61,.17],[1.64,.79,-.79,.59,.18],
    [1.665,.73,-.73,.54,.18]]),paint);

  car.hoodPivot = new THREE.Group();
  car.hoodPivot.position.set(0,1.12,1.18);
  body.add(car.hoodPivot);
  box(paint,1.7,.06,.94,0,.002,.47,car.hoodPivot);
  box(trim,.68,.094,.47,0,.07,.27,car.hoodPivot);
  car.bloodMat = new THREE.MeshStandardMaterial({
    color:0xaf0011,transparent:true,opacity:0,roughness:.14,depthWrite:false,map:car.textures.splatter,
  });
  box(car.bloodMat,1.75,.009,.94,0,.04,.47,car.hoodPivot);
  box(car.bloodMat,1.95,.61,.01,0,.73,2.254);
  box(carbon,2.09,.295,.084,0,.844,-2.191);
  box(trim,2.15,.04,.108,0,.675,-2.18);
  box(carbon,2,.31,.09,0,.82,2.21);
  box(trim,.693,.256,.086,0,.505,-2.246);
  const tag = add(new THREE.PlaneGeometry(.61,.2),plate(),0,.506,-2.292);
  tag.rotation.y = Math.PI;
  for (const sign of [-1,1]) {
    box(chrome,.11,.031,.03,sign*.049,.85,-2.244).rotation.z = .32*sign;
    box(chrome,.072,.019,.03,sign*.031,.81,-2.244).rotation.z = .32*sign;
  }
  const heater = alloy(0x263646,.35,.45);
  for (let i=0;i<8;i++) {
    const t = (i+.5)/8;
    box(heater,1.56-.19*t,.006,.009,0,1.16+t*.42,-1.645+t*.81);
  }
  box(led,.76,.026,.045,0,1.57,-.862);
  box(trim,2.12,.049,.198,0,1.218,-2.074);
  box(carbon,2.16,.05,.034,0,1.244,-2.163);
  for (let i=-2;i<=2;i++) box(trim,.033,.154,.28,i*.17,.247,-2.195);
  car.headBeams = [];
  car.tailGlowMat = new THREE.MeshBasicMaterial({
    map:car.textures.glow, color:0xff2738, opacity:.45, transparent:true,
    blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false,
  });
  for (const s of [-1,1]) {
    box(trim,.31,.014,.65,s*.201,1.123,-1.741);
    box(trim,.31,.014,1.29,s*.201,1.665,-.096);
    box(trim,.31,.014,.94,s*.201,.036,.47,car.hoodPivot);
    box(trim,.31,.087,.024,s*.201,1.053,-2.133).rotation.x = .69;
    rod(paint,[s*.888,1.11,-1.62],[s*.727,1.61,-.752],.072);
    rod(paint,[s*.893,1.1,1.291],[s*.735,1.59,.563],.052);
    rod(trim,[s*.985,1.12,-.26],[s*.807,1.61,-.26],.057);
    box(trim,.2,.072,.166,s*1.01,1.185,.8);
    box(paint,.193,.126,.247,s*1.165,1.229,.83);
    box(glass,.178,.108,.021,s*1.165,1.224,.7);
    box(carbon,.074,.13,.102,s*.766,1.157,-2.048).rotation.x = -.36;
    box(trim,.039,.128,.237,s*1.052,1.221,-2.063);
    box(carbon,.08,.153,1.97,s*1.12,.32,0);
    box(trim,.032,.07,.23,s*1.14,.964,-.38);
    for (const z of [-1.35,1.35]) {
      const flare = new THREE.TorusGeometry(.489,.092,6,24,Math.PI);
      const arch = add(flare,trim,s*1.12,.411,z);
      arch.rotation.y = Math.PI/2;
    }
    const headlights = new THREE.Group();
    body.add(headlights);
    car.headBeams.push(headlights);
    for (const x of [.56,.855]) {
      add(new THREE.TorusGeometry(.108,.02,8,22),white,s*x,.839,2.267,headlights);
    }
    for (const y of [.777,.929]) box(led,.695,.041,.024,s*.656,y,-2.244);
    for (const x of [.333,.657,.98]) box(led,.036,.164,.024,s*x,.853,-2.244);
    for (let i=0;i<8;i++) box(trim,.029,.114,.01,s*(.389+i*.076),.851,-2.241);
    const halo = add(new THREE.PlaneGeometry(1.84,.78),car.tailGlowMat,s*.656,.84,-2.291);
    halo.rotation.y = Math.PI;
    for (const [mat,r,z] of [[chrome,.134,-2.25],[carbon,.103,-2.267]]) {
      add(new THREE.CylinderGeometry(r,r,.29,24),mat,s*.55,.359,z).rotation.x = Math.PI/2;
    }
    for (let i=0;i<3;i++) box(trim,.032,.124,.071,s*(.753+.075*i),.53,-2.221).rotation.z = -.23;
    box(trim,.074,.12,1.51,s*.614,1.693,-.1);
    box(carbon,1.737,.059,.082,0,1.768,s*.702-.1);
    box(trim,.056,.103,1.451,s*.824,1.873,-.106);
  }
  box(carbon,1.706,.065,1.48,0,1.758,-.1);
  const cargo = car.cargoVisual = new THREE.Group();
  body.add(cargo);
  const paper = new THREE.MeshStandardMaterial({map:car.textures.crate,roughness:.85});
  for (const [x,w,h,z,d] of [[-.438,.676,.49,-.13,1.12],[.318,.805,.638,-.099,1.28]]) {
    box(paper,w,h,d,x,1.797+h/2,z,cargo);
    const tie = x + Math.sign(x)*.148;
    box(straps,.066,.022,d+.023,tie,1.801+h,z,cargo);
    for (const s of [-1,1]) {
      box(straps,.066,h+.072,.021,tie,1.766+h/2,z+s*(d/2+.008),cargo);
    }
    box(chrome,.102,.107,.035,tie,1.98,z-d/2-.022,cargo);
    box(trim,.06,.054,.04,tie,1.98,z-d/2-.025,cargo);
  }
  box(trim,1.689,.044,.038,0,1.884,-.809);
}

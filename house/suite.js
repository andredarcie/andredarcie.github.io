import * as THREE from 'three';

export function buildSuite({world,box,furn,cyl,sph,clump,plant,curtain,picture,tex,cnv,
  std,fabric,cabinet,carcass,drawers,linen,duvet,oak,walnut,brass,light,books,hq}){
  const olive=fabric(0x767048), flax=fabric(0xcabb9d), pillow=fabric(0xfff7e6);
  const ivory=std({color:0xede0c8,roughness:.65});
  const cx=3.80;
  const curve=(points,r,mat)=>{
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    world.add(new THREE.Mesh(new THREE.TubeGeometry(path,28,r,8,false),mat));
  };
  function molding(x,z,w,y,h){
    for(const k of [-1,1]){
      box(x+k*w/2,y+h/2,z,.024,h,.027,ivory,false,.005);
      box(x,y+h/2+k*h/2,z,w,.024,.027,ivory,false,.005);
    }
  }
  // Gravuras botânicas em papel cru, com nervuras e pigmento irregular.
  function botanical(variant){
    const c=cnv(384,512),g=c.getContext('2d');
    g.fillStyle='#ede2c7';g.fillRect(0,0,384,512);
    g.strokeStyle='#765739';g.lineWidth=4;
    g.beginPath();g.moveTo(142,481);g.quadraticCurveTo(215,292,184,54);g.stroke();
    for(let i=0;i<9;i++){
      const t=i/8;
      g.save();g.translate(187+8*Math.sin(4*t),359-t*230);
      g.rotate(i===8?-.04:(i%2?1:-1)*(1.22-.67*t+variant*.13));
      const len=118+30*Math.cos(i*3.6+variant);
      g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-42,-38,-26,-95,0,-len);
      g.bezierCurveTo(33,-80,34,-40,0,0);
      g.fillStyle=['#777345','#505636','#99915d','#7c663c'][(i+variant)%4];g.fill();
      g.clip();g.strokeStyle='#d6bd82';g.lineWidth=1.3;
      g.beginPath();g.moveTo(0,0);g.lineTo(0,-len);
      for(let j=0;j<14;j++)for(const k of [-1,1]){
        g.moveTo(0,-9*j);g.lineTo(28*k,-9*j-22);
      }
      g.stroke();g.restore();
    }
    return std({map:tex(c,true),roughness:.94});
  }
  // Cama queen, com a cabeceira na parede esquerda de quem olha para a janela.
  furn(cx,11.46,1.58,1.98,.27,.07,linen,true,.052,3);
  furn(cx,11.46,1.58,1.98,.255,.34,pillow,false,.073,3);
  for(const k of [-1,1])for(const s of [-1,1])
    cyl(.039,.032,.084,16,walnut,cx+k*.72,.042,11.46+s*.92);
  furn(cx,10.403,1.736,.11,1.249,.025,linen,false,.048,3);
  for(let i=-4;i<=4;i++){
    furn(cx+i*.192,10.456,.191,.118,1.075,.223,linen,false,.049,3);
  }
  molding(cx,10.354,1.894,1.389,1.005);
  for(const k of [-1,1]){
    picture(cx+.302*k,10.344,.452,.638,1.535,0,1,botanical(k>0?1:0));
    const back=furn(cx+.365*k,10.672,.716,.201,.597,.583,pillow,false,.095,3);
    back.rotation.set(-.24,k*.076,k*.052);
    const cushion=furn(cx+.298*k,10.859,.55,.174,.423,.60,olive,false,.081,3);
    cushion.rotation.set(-.28,k*.116,k*.061);
  }
  furn(cx,10.991,.52,.145,.246,.63,flax,false,.069,3).rotation.x=-.19;
  for(let i=-11;i<=11;i++){
    const x=cx+i*.02;
    curve([[x, .66,11.039],[x+.012,.737,11.055],[x-.005,.827,11.075]],.002,linen);
  }
  // Malhas contínuas com dobras e caimento até as laterais do colchão.
  function cover(z0,z1,half,base,mat,throwBlanket){
    const geo=new THREE.PlaneGeometry(1,1,hq?96:52,hq?54:30);
    const {position,uv}=geo.attributes;
    function drape(u,v){
      const x=(u*2-1)*half,z=z0+(z1-z0)*v;
      const edge=Math.max(0,Math.abs(x)-.746),foot=Math.max(0,z-12.374);
      const waves=Math.sin(34*z+Math.sin(10*x))+.42*Math.cos(65*z+7*x);
      const folds=.007*waves+.004*Math.cos(23*x+Math.sin(z*11));
      const px=Math.sign(x)*(Math.min(Math.abs(x),.746)+.089*(1-Math.exp(-edge*13))+edge*.04+edge*waves*.045);
      const pz=Math.min(z,12.374)+.105*(1-Math.exp(-foot*12))+foot*.09;
      const y=base+folds-Math.hypot(edge,foot)**1.24;
      return [cx+px,y,pz];
    }
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=1-uv.getY(i);
      position.setXYZ(i,...drape(u,v));
      uv.setXY(i,u*half*2,(1-v)*(z1-z0));
    }
    geo.computeVertexNormals();
    const textile=mat.clone(); textile.side=THREE.DoubleSide;
    world.add(new THREE.Mesh(geo,textile));
    if(throwBlanket) for(const u of [0,1])for(let i=1;i<36;i++){
      const [x,y,z]=drape(u,i/36);
      cyl(.003,.004,.065+.012*Math.sin(i),6,olive,x,y-.03,z);
    }
  }
  cover(10.95,12.86,1.129,.653,duvet,false);
  cover(10.974,11.267,1.133,.679,pillow,false);
  cover(11.814,12.33,1.185,.686,olive,true);
  // Criados-mudos e arandelas a 1,50 m.
  for(const k of [-1,1]){
    const x=cx+k*1.13;
    molding(x,10.355,.294,.784,1.61);
    furn(x,10.57,.45,.40,.043,.567,oak,true);
    furn(x,10.57,.435,.388,.032,.113,oak,false);
    for(const a of [-1,1])furn(x+a*.202,10.57,.031,.383,.555,.014,oak,false);
    const first=world.children.length;
    furn(x,10.772,.359,.016,.13,.402,oak,false,.004);
    sph(.014,brass,x,.47,10.796);
    cabinet(first,x,10.772,0,1,.359,.402,.13,0,oak);
    for(let j=0;j<2;j++)furn(x,10.63,.245,.174,.034,.146+j*.034,books[j+2],false,.004);
    cyl(.075,.058,.11,20,walnut,x,.665,10.545);
    clump(x,.72,10.545,.196,.122);
    cyl(.085,.085,.028,32,brass,x,1.46,10.386).rotation.x=Math.PI/2;
    cyl(.012,.012,.185,12,brass,x,1.46,10.481).rotation.x=Math.PI/2;
    cyl(.018,.022,.156,20,brass,x,1.51,10.573);
    cyl(.073,.126,.192,36,light,x,1.658,10.573);
    cyl(.128,.128,.007,36,brass,x,1.564,10.573);
  }
  // Molduras, cortina dupla, sanca, quatro spots e pendente de linho.
  for(const x of [2.853,4.385])molding(x,13.126,.545,.165,2.265);
  molding(3.615,13.126,.911,.165,2.265);
  for(const s of [-1,1]){
    for(const [w,y,h] of [[.062,2.567,.069],[.113,2.624,.051],[.174,2.672,.044]]){
      box(4.25+s*(1.90-w/2),y,11.74,w,h,2.80,ivory,false,.005);
      box(4.25,y,11.74+s*(1.40-w/2),3.8-w*2,h,w,ivory,false,.005);
    }
    for(const k of [-1,1]){
      cyl(.068,.065,.013,24,brass,4.25+s*1.24,2.677,11.74+k*.934);
      cyl(.046,.047,.009,24,light,4.25+s*1.24,2.668,11.74+k*.934);
    }
  }
  for(const [r,h,y,m] of [[.104,.024,2.67,brass],[.012,.265,2.534,brass],[.265,.196,2.308,light],
    [.271,.014,2.410,brass],[.271,.015,2.208,brass],[.25,.009,2.198,light],[.028,.085,2.123,brass]]){
    cyl(r,r,h,48,m,4.25,y,11.74);
  }
  for(let i=0;i<6;i++){
    const pt=(r,y)=>[4.25+r*Math.cos(i*Math.PI/3),y,11.74+r*Math.sin(i*Math.PI/3)];
    curve([pt(0,2.117),pt(.169,2.152),pt(.26,2.207)],.007,brass);
  }
  const voile=fabric(0xfff9ea,{transparent:true,opacity:.51,depthWrite:false,side:THREE.DoubleSide});
  const drape=fabric(0xbaa384,{side:THREE.DoubleSide});
  for(const [a,b] of [[10.45,10.93],[12.54,13.04]])curtain(a,b,2.488,'z',2.57,.022,drape);
  for(const [a,b] of [[10.71,11.36],[12.11,12.76]])curtain(a,b,2.403,'z',2.55,.026,voile);
  plant(2.786,12.837,1.21);

  // Closet aberto na lateral direita do corredor do banheiro.
  const front=5.587;
  furn(6.112,14.414,.055,2.412,2.52,.015,walnut,false);
  for(const z of [13.236,14.366,15.582]){
    furn(5.85,z,.544,.043,2.52,.014,oak,true);
  }
  for(const y of [.048,.78,2.038,2.483])furn(5.85,14.41,.55,2.386,.044,y,oak,false);
  for(const z of [13.80,14.97]){
    carcass(5.604,z,-1,0,1.067,.529,.72,.068,walnut,true,0);
    for(let i=0;i<3;i++){
      const y=.08+i*.23,first=world.children.length;
      furn(front,z,.034,1.053,.217,y,oak,false);
      furn(front-.031,z,.024,.23,.019,y+.116,brass,false);
      cabinet(first,front,z,-1,0,1.053,y,.217,0,oak);
    }
    furn(5.665,z,.034,1.05,.012,2.025,light,false);
    cyl(.014,.014,1.123,14,brass,5.835,1.894,z).rotation.x=Math.PI/2;
    for(let j=0;j<8;j++){
      const p=z-.432+j*.123,mat=[olive,pillow,flax,linen][(j+1)%4];
      curve([[5.646,1.677,p],[5.835,1.79,p],[6.029,1.677,p]],.013,oak);
      curve([[5.835,1.775,p],[5.835,1.903,p],[5.804,1.893,p]],.005,brass);
      const length=.606+.18*Math.sin(j*3.72);
      furn(5.834,p,.37,.082,length,1.69-length,mat,false,.036,2);
      for(const k of [-1,1])furn(5.833+k*.186,p,.073,.079,.398,1.267,mat,false,.029,2).rotation.z=k*.132;
    }
    for(const k of [-1,1])for(let i=0;i<3;i++)
      furn(5.83,z+k*.266,.403,.412,.078,2.085+i*.08,i===1?flax:pillow,false,.033);
  }
  for(const x of [4.784,5.563])box(x,1.112,13.16,.063,2.224,.084,oak,false,.004);
  box(5.173,2.25,13.16,.842,.082,.084,oak,false,.006);
  box(5.864,1.285,13.174,.555,2.56,.064,oak,false);
  box(5.174,2.475,13.175,.842,.37,.06,ivory,false);
  // Penteadeira suspensa entre o giro da porta e a passagem do closet.
  const z=11.93;
  carcass(5.77,z,-1,0,1.17,.37,.147,.621,oak,true,0);
  for(const s of [-1,1])drawers(5.77,z+s*.29,.575,.14,.624,1,-1,0,oak);
  furn(5.943,z,.401,1.21,.031,.768,ivory,false,.008);
  cyl(.173,.166,.353,36,flax,5.61,.207,z);
  cyl(.179,.179,.025,36,brass,5.61,.036,z);
  cyl(.184,.184,.07,36,linen,5.61,.411,z);
  for(const [r,x,mat] of [[.421,6.131,light],[.406,6.113,brass]])
    cyl(r,r,.023,72,mat,x,1.39,z).rotation.z=Math.PI/2;
  for(let i=0;i<3;i++){
    const h=.093+i*.027;
    cyl(.031,.034,h,24,[olive,ivory,flax][i],5.945,.799+h/2,z-.495+i*.093);
    cyl(.014,.014,.027,16,brass,5.945,.812+h,z-.495+i*.093);
  }
  cyl(.065,.055,.124,28,walnut,5.98,.861,z+.45);
  clump(5.98,.92,z+.45,.23,.125);
  const circle=new THREE.CircleGeometry(.389,72).translate(0,.389,0);
  const vanity=wallMirror(world,circle,6.098,z,1.001,.389,.778,1,10.34,13.14,hq,true);
  const full=archedMirror(world,brass,hq);
  return (...args)=>{full(...args);vanity(...args);};
}

// Câmara virtual atrás do espelho. A projeção assimétrica acompanha os olhos
// e o plano de corte coincide com o vidro, sem mostrar o banheiro atrás dele.
function archedMirror(world,brass,hq){
  const x=3.615,z=13.096,base=.271,r=.35,h=1.80;
  const outline=(radius,bottom)=>{
    const shape=new THREE.Shape();
    shape.moveTo(-radius,bottom);shape.lineTo(-radius,h-r);
    shape.absarc(0,h-r,radius,Math.PI,0,true);
    shape.lineTo(radius,bottom);shape.closePath();
    return shape;
  };
  const frame=new THREE.Mesh(new THREE.ExtrudeGeometry(outline(r+.026,-.026),{
    depth:.022,bevelThickness:.004,bevelSize:.004,bevelSegments:3
  }),brass);
  frame.position.set(x,base,z+.009);world.add(frame);
  const geo=new THREE.ShapeGeometry(outline(r,0),36);
  const {position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/(2*r)+.5,p.getY(i)/h);
  return wallMirror(world,geo,x,z,base,r,h,1,2.25,6.32,hq);
}

export function wallMirror(world,geo,x,z,base,r,h,side,xMin,xMax,hq,lateral=false){
  const height=hq?Math.round(h*540):Math.round(h*220);
  const target=new THREE.WebGLRenderTarget(Math.round(height*2*r/h),height);
  const mirror=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:target.texture,color:0xf6ece0}));
  mirror.rotation.y=lateral?-Math.PI/2:side>0?Math.PI:0;mirror.position.set(x,base,z);
  mirror.userData.noMerge=true;world.add(mirror);
  const reflected=new THREE.PerspectiveCamera();
  reflected.rotation.y=lateral?Math.PI/2:mirror.rotation.y;
  const frustum=new THREE.Frustum(), matrix=new THREE.Matrix4();
  return (renderer,scene,camera)=>{
    const eye=camera.position,d=lateral?x-eye.x:side*(eye.z+z);
    const along=lateral?-eye.z:eye.x;
    if(d<.075 || d>3.2 || along<xMin || along>xMax || eye.y>2.7)return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!frustum.intersectsObject(mirror))return;
    if(lateral)reflected.position.set(x+d,eye.y,eye.z);
    else reflected.position.set(eye.x,eye.y,-z-side*d);
    const center=lateral?eye.z+z:side*(eye.x-x);
    reflected.projectionMatrix.makePerspective(center-r,center+r,base+h-eye.y,base-eye.y,d,32);
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert();
    const previous=renderer.getRenderTarget();
    mirror.visible=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,reflected);
    renderer.setRenderTarget(previous);
    mirror.visible=true;
  };
}

import * as THREE from 'three';

// Hatch voltado para a rua (-Z), dimensões em metros no sistema da planta.
export function dolphinMini({boxGeo,cnv,tex,tire,alloy,red}){
  const group=new THREE.Group();
  const pearl=new THREE.MeshPhysicalMaterial({color:0xf6f5f0,roughness:.25,metalness:.18,clearcoat:1,clearcoatRoughness:.105});
  const glass=new THREE.MeshPhysicalMaterial({color:0x172331,roughness:.13,metalness:.42,clearcoat:1});
  const trim=new THREE.MeshStandardMaterial({color:0x15191c,roughness:.43});
  const led=new THREE.MeshStandardMaterial({color:0xe9f8ff,emissive:0xc1e8ff,emissiveIntensity:.72});
  function mesh(geometry,material,x=0,y=0,z=0){
    const m=new THREE.Mesh(geometry,material);
    m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;
    group.add(m);
    return m;
  }
  function part(x,y,z,w,h,d,m,r=.005){
    return mesh(boxGeo(w,h,d,r,3),m,x,y,z);
  }
  function line(points,r,m){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    mesh(new THREE.TubeGeometry(curve,Math.max(8,points.length*3),r,8,false),m);
  }
  // Seções horizontais com raios distintos no capô e na traseira.
  function shell(rows,m){
    const vertices=[],indices=[],steps=64;
    rows.forEach(([y,w,front,back,rx,rf,rb],j)=>{
      for(let i=0;i<steps;i++){
        const a=i*Math.PI*2/steps,c=Math.cos(a),s=Math.sin(a);
        const x=Math.sign(c)*(w-rx*(1-Math.abs(c)));
        const z=s<0?front+rf*(1+s):back-rb*(1-s);
        vertices.push(x,y,z);
      }
      if(j)for(let i=0;i<steps;i++){
        const a=(j-1)*steps+i,b=(j-1)*steps+(i+1)%steps;
        indices.push(a,a+steps,b,b,a+steps,b+steps);
      }
    });
    const top=(rows.length-1)*steps;
    for(let i=1;i<steps-1;i++)indices.push(top,top+i+1,top+i);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);geo.computeVertexNormals();mesh(geo,m);
  }
  shell([
    [.155,.771,-1.79,1.79,.29,.30,.24],[.216,.834,-1.864,1.855,.32,.31,.23],
    [.466,.851,-1.89,1.89,.32,.31,.23],[.706,.86,-1.87,1.876,.32,.38,.23],
    [.786,.853,-1.812,1.858,.33,.43,.27],[.855,.826,-1.559,1.845,.32,.41,.26],
    [.941,.801,-1.094,1.795,.29,.36,.27],[.966,.773,-1.005,1.736,.25,.28,.23]
  ],pearl);
  shell([
    [.938,.807,-1.097,1.799,.287,.36,.28],[.999,.795,-1.033,1.779,.262,.33,.278],
    [1.417,.689,-.401,1.545,.246,.263,.24],[1.493,.664,-.26,1.459,.254,.265,.243],
    [1.511,.63,-.19,1.41,.251,.26,.24]
  ],glass);
  shell([[1.477,.671,-.285,1.543,.238,.25,.195],[1.519,.67,-.235,1.528,.239,.26,.2],
    [1.56,.582,-.128,1.409,.222,.24,.22],[1.58,.382,.085,1.18,.188,.208,.199]],pearl);
  part(0,1.497,1.539,1.307,.051,.185,trim,.024);
  part(0,1.47,1.631,.486,.019,.018,red);
  part(0,.84,1.849,1.202,.125,.035,glass,.016);
  part(0,.866,1.872,1.226,.027,.019,red);
  part(0,.218,0,1.62,.145,3.25,trim,.04);
  part(0,.338,-1.877,1.022,.241,.045,trim,.022);
  for(let i=0;i<4;i++)part(0,.249+i*.046,-1.901,.969,.012,.01,glass,.004);
  function badge(y,z,w,h,text,plate=false){
    const c=cnv(768,240),g=c.getContext('2d');
    if(plate){g.fillStyle='#15191e';g.fillRect(0,0,768,240);}
    g.fillStyle=plate?'#f6fafc':'#23272a';
    g.font=plate?'bold 83px Arial':'900 220px Arial';
    g.textAlign='center';g.textBaseline='middle';
    g.save();g.translate(384,131);g.scale(plate?1:1.54,1);
    g.fillText(text,0,0);g.restore();
    const mat=new THREE.MeshBasicMaterial({map:tex(c,true),alphaTest:.36,side:THREE.DoubleSide});
    mesh(new THREE.PlaneGeometry(w,h),mat,0,y,z).scale.x=z>0?-1:1;
  }
  badge(.722,-1.876,.225,.069,'BYD');
  badge(.421,-1.914,.407,.123,'DOLPHIN MINI',true);
  badge(.701,1.895,.241,.075,'BYD');
  badge(.471,1.902,.4,.118,'DOLPHIN MINI',true);
  for(const s of [-1,1]){
    const stroke=(points,r,m)=>line(points.map(([x,y,z])=>[s*x,y,z]),r,m);
    stroke([[.501,.786,-1.813],[.547,.844,-1.566],[.56,.94,-1.092]],.004,alloy);
    const lamp=part(s*.569,.715,-1.841,.391,.118,.097,glass,.032);
    lamp.rotation.y=-s*.29;lamp.rotation.z=s*.166;
    stroke([[.392,.701,-1.944],[.552,.729,-1.899],[.703,.764,-1.854],[.764,.789,-1.763]],.013,led);
    for(const x of [.514,.612])part(s*x,.705+(x-.514)*.16,-1.912+(x-.514)*.29,.066,.024,.016,alloy).rotation.y=-s*.29;
    const inlet=part(s*.66,.434,-1.852,.117,.292,.054,trim,.026);
    inlet.rotation.y=-s*.41;inlet.rotation.z=-s*.29;
    stroke([[.572,.259,-1.892],[.708,.342,-1.848],[.771,.502,-1.779]],.014,trim);
    for(let i=0;i<3;i++)part(s*(.633+i*.013),.384+i*.041,-1.887+i*.005,.064,.01,.016,alloy);
    stroke([[.521,.865,1.867],[.72,.897,1.804],[.825,.929,1.56]],.036,red);
    stroke([[.761,.948,-.883],[.719,1.254,-.415],[.651,1.474,-.128],[.609,1.514,.086]],.032,pearl);
    stroke([[.797,.954,.299],[.752,1.226,.304],[.675,1.492,.316]],.039,trim);
    stroke([[.793,.968,1.408],[.733,1.183,1.171],[.667,1.491,1.316]],.061,pearl);
    stroke([[.798,.946,-.749],[.807,.961,.36],[.791,1.038,1.402]],.012,trim);
    for(const z of [-.854,.234,1.044]){
      stroke([[.805,.932,z],[.856,.718,z],[.855,.476,z-.041],[.834,.281,z-.106]],.003,trim);
    }
    for(const z of [.036,.879])part(s*.843,.845,z,.028,.039,.171,alloy,.013);
    part(s*.855,.241,0,.058,.119,2.484,trim,.021);
    part(s*.885,.254,0,.011,.014,2.01,alloy);
    part(s*.85,1.015,-.659,.173,.044,.061,trim,.019);
    part(s*.941,1.07,-.691,.197,.109,.135,glass,.05);
    part(s*.944,1.092,-.711,.193,.073,.111,pearl,.034);
    part(s*.949,1.062,-.762,.144,.012,.013,led);
    for(const z of [-1.25,1.25]){
      const disc=(r,x,w,m)=>{
        const wheel=mesh(new THREE.CylinderGeometry(r,r,w,48),m,s*x,.305,z);
        wheel.rotation.z=Math.PI/2;
      };
      const arch=Array.from({length:17},(_,i)=>[.852,.305+.324*Math.sin(i*Math.PI/16),z+.324*Math.cos(i*Math.PI/16)]);
      stroke(arch,.019,trim);
      disc(.305,.787,.183,tire);
      disc(.211,.88,.011,alloy);disc(.199,.887,.011,glass);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5;
        for(const k of [-1,1]){
          const b=a+k*.185;
          part(s*.898,.305+.114*Math.cos(b),z+.114*Math.sin(b),.014,.165,.029,alloy,.005).rotation.x=b+k*.162;
        }
      }
      disc(.057,.901,.025,alloy);disc(.035,.915,.008,trim);
    }
  }
  return group;
}

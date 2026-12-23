import * as THREE from 'three';

// A planta da casa é a origem. A subida segue -X. Estimativas em metros pela imagem aérea.
export const streets=[
  {name:'Rua São Tiago',z:-36},
  {name:'Rua São Felipe',z:-5.5},
  {name:'Rua das Sennas',z:39.5}
];
const half=3.5, sidewalk=2;
const curbRadius=(west,z,sign)=>!west && z===-5.5 && sign<0 ? 5.65 : 3.2;
const cornerX=z=>-31-.32*Math.max(z,0)+.12*Math.max(-11-z,0);
export function streetAt(x,z){
  if(z < -45 || z > 46)return null;
  const west=x>85;
  const delta=west?94-x:x-cornerX(z);
  const nearest=streets.find(s=>Math.abs(z-s.z)<=half+sidewalk);
  if(delta < -6 || (!nearest && delta>6))return null;
  let road=Math.abs(delta)<=4 || (nearest && delta>0 && Math.abs(z-nearest.z)<=half);
  if(!road && delta>4){
    const junction=streets.find(s=>Math.abs(z-s.z)<half+curbRadius(west,s.z,Math.sign(z-s.z)));
    if(junction){
      const radius=curbRadius(west,junction.z,Math.sign(z-junction.z));
      const offset=Math.abs(z-junction.z)-half;
      const end=junction.z+Math.sign(z-junction.z)*(half+radius);
      const dx=west?94-x:x-cornerX(end);
      road=dx<4+radius-Math.sqrt(radius**2-(radius-offset)**2);
    }
  }
  return {road:!!road,name:nearest&&delta>4 ? nearest.name : west?'Rua São Mateus':'Rua São Simão Pedro'};
}

// Faixas paralelas usam as mesmas seções para o asfalto, a guia e o passeio.
export function streetscape({world,road,curb,paving,gutter,soil,roadY,sideY}){
  for(const west of [false,true])junctions(west);
  function junctions(west){
    const spine=west?()=>-94:cornerX;
    function strip(pairs,material){
      const xyz=[],uv=[],indices=[];
      pairs.forEach(([a,b],i)=>{
        for(const [u,y,z] of west?[b,a]:[a,b]){
          const x=west?-u:u;
          xyz.push(x,y,z);uv.push(x,z);
        }
        if(i){const n=i*2;indices.push(n-2,n,n-1,n-1,n,n+1);}
      });
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.setIndex(indices);geo.computeVertexNormals();
      const mesh=new THREE.Mesh(geo,material);
      mesh.receiveShadow=true;world.add(mesh);
    }
    const point=(x,z,h=0)=>[x,roadY(west?-x:x)+h,z];
    const cuts=[-63,-11,0,54];
    const band=(a,b,h=0)=>cuts.map(z=>[point(spine(z)+a,z,h),point(spine(z)+b,z,h)]);
    strip(band(-4,4),road);
    strip(band(-6,-4,.15),paving);
    strip(band(-4,-3.74,.003),gutter);
    strip(cuts.map(z=>[point(spine(z)-4,z),point(spine(z)-4,z,.15)]),curb);
    const ends=[];
    for(const {z:center} of streets){
      const join=west?-85:-17;
      const rows=[center-half,center+half];
      strip(rows.map(z=>[point(spine(z)+4,z),point(join,z)]),road);
      for(const sign of [-1,1]){
        const radius=curbRadius(west,center,sign);
        const edge=center+sign*half;
        const arc=[];
        const end=edge+sign*radius;
        const startX=spine(end)+4+radius;
        for(let i=0;i<=16;i++){
          const a=i*Math.PI/32,z=edge+sign*radius*(1-Math.cos(a));
          arc.push([startX-radius*Math.sin(a),z]);
        }
        strip(arc.map(([x,z])=>[point(spine(z)+4,z),point(x,z)]).sort((a,b)=>a[0][2]-b[0][2]),road);
        const line=[[join,edge],...arc];
        strip(line.map(([x,z])=>[point(x,z),point(x,z,.15)]),curb);
        strip(line.map(([x,z],i)=>{
          const a=Math.max(0,i-1)*Math.PI/32;
          const pair=[point(x,z,.003),point(x-.26*Math.sin(a),z-sign*.26*Math.cos(a),.003)];
          return sign>0?pair.reverse():pair;
        }),gutter);
        const walk=line.map(([x,z],i)=>{
          const a=Math.max(0,i-1)*Math.PI/32;
          return [point(x,z,.15),point(x+2*Math.sin(a),z+sign*2*Math.cos(a),.15)];
        });
        strip(sign>0?walk:walk.reverse(),paving);
        ends.push(end);
      }
    }
    ends.unshift(-63);ends.push(54);
    for(let i=0;i<ends.length;i+=2){
      const zs=[ends[i],...cuts.filter(z=>z>ends[i]&&z<ends[i+1]),ends[i+1]];
      strip(zs.map(z=>[point(spine(z)+4,z,.15),point(spine(z)+6,z,.15)]),paving);
      strip(zs.map(z=>[point(spine(z)+4,z),point(spine(z)+4,z,.15)]),curb);
      strip(zs.map(z=>[point(spine(z)+3.74,z,.003),point(spine(z)+4,z,.003)]),gutter);
    }
    if(!west){
      for(const [a,b,right] of [[-30.5,-11,-20],[0,20,-24],[20,34,88]]){
        strip([a,b].map(z=>[[spine(z)+6,sideY(spine(z)+6)-.04,z],[right,sideY(right)-.04,z]]),soil);
      }
    }
  }
}

// Mata na encosta além da transversal. Uma textura de galhos é compartilhada
// pelas copas e pelo sub-bosque, com volumes e alturas diferentes em cada faixa.
export function hillsideForest({world,ground,cnv,tex,cyl,bark,hq}){
  let seed=167;
  const rand=()=>((seed=seed*16807%2147483647)-1)/2147483646;
  const range=(a,b)=>a+rand()*(b-a);
  const atlas=cnv(256),g=atlas.getContext('2d');
  for(let i=0;i<67;i++){
    const a=range(0,Math.PI*2),r=range(3,100);
    const u=128+r*Math.cos(a),v=128+r*Math.sin(a);
    g.strokeStyle='#555043';g.lineWidth=1.1;
    g.beginPath();g.moveTo(128,154);g.lineTo(u,v);g.stroke();
    for(let j=0;j<64;j++){
      const t=range(0,Math.PI*2),d=range(0,28);
      const light=Math.floor(range(55,95)-v*.105);
      g.fillStyle='hsl(75,14%,'+light+'%)';
      g.beginPath();g.ellipse(u+d*Math.cos(t),v+.81*d*Math.sin(t),range(2,6),range(1,3),t,0,Math.PI*2);g.fill();
    }
  }
  const material=new THREE.MeshLambertMaterial({map:tex(atlas,true),side:THREE.DoubleSide,alphaTest:.34});
  // Folhas orientadas para o céu, independentemente da face vista pelo observador.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 leafUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nleafUV=uv;');
    shader.fragmentShader='varying vec2 leafUV;\n'+shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec2 d=leafUV*2.-1.;
        vec3 upward=mat3(viewMatrix)*vec3(0.,1.,0.);
        normal=normalize(upward*.84+vec3(.58*d.x,.62*d.y,.48)+normal*.12);
      `);
  };
  const template=new THREE.Object3D(),color=new THREE.Color();
  const rows=hq?8:6,columns=32,lobes=hq?21:13;
  const crowns=new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,rows*columns*lobes*2+3*columns*7);
  let index=0;
  for(let row=0;row<rows;row++){
    for(let i=0;i<columns;i++){
      const z=-61+i*3.95+range(-1.6,1.6);
      const x=cornerX(z)-range(8.6,11.5)-row*4.6;
      const y=ground(x,z)-.24;
      const h=row===0?range(1.65,3.4):range(5.9,11.7)+Math.min(4,row*.65);
      const radius=row===0?2.04:range(2.4,3.65);
      const hue=range(.212,.303),light=range(.22,.36);
      if(row>0){
        cyl(.047,.016*h,h*.79,7,bark,x,y+h*.395,z);
        if(row<4){
          for(let k=0;k<7;k++){
            const angle=range(0,Math.PI*2),s=range(1.7,3.8);
            template.position.set(x+Math.cos(angle)*1.64,y+range(.5,3.2),z+Math.sin(angle)*1.8);
            template.scale.set(s,s,1);template.rotation.set(.34,angle,0);
            template.updateMatrix();
            color.setHSL(hue,.5,light*.54);
            crowns.setMatrixAt(index,template.matrix);crowns.setColorAt(index++,color);
          }
        }
        for(const side of [-1,1]){
          const limb=cyl(.032,.097,h*.32,6,bark,x,y+h*.535,z+side*h*.073);
          limb.rotation.x=side*.49;
        }
      }
      for(let j=0;j<lobes;j++){
        const a=j*2.4+row,offset=Math.sqrt(j/lobes);
        const size=radius*range(.83,1.28);
        const height=h-radius*(offset*offset+range(.06,1.01));
        template.position.set(x+Math.sin(a)*radius*offset,y+height,z+Math.cos(a)*radius*offset);
        template.scale.set(size,size*range(.76,1.3),1);
        color.setHSL(hue+range(-.028,.028),range(.38,.62),light*(1.05-.49*offset));
        for(let k=0;k<2;k++){
          template.rotation.set(range(-.92,.92),a+k*Math.PI/2,range(-.9,.9));
          template.updateMatrix();
          crowns.setMatrixAt(index,template.matrix);crowns.setColorAt(index++,color);
        }
      }
    }
  }
  crowns.receiveShadow=true;
  world.add(crowns);
}

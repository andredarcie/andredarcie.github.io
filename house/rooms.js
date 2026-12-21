import * as THREE from 'three';
import { wallMirror } from './suite.js';

export function finishRooms({
  world,box,furn,orient,cyl,sph,clump,plant,picture,tex,cnv,std,fabric,faucet,drawers,cabDoors,
  oak,walnut,brass,light,black,metal,white,stone,linen,quilt,books,art,sheet,throwMat,hq
}){
  const moss=fabric(0x728064),cream=fabric(0xf9ecd3);
  const sage=std({color:0x879481,roughness:.65}),ivory=std({color:0xede4d4,roughness:.61});
  const mirrors=[];
  function pot(x,z,y,s=1){
    cyl(.085*s,.063*s,.135*s,24,sage,x,y+.0675*s,z);
    cyl(.09*s,.09*s,.014*s,24,brass,x,y+.128*s,z);
    clump(x,y+.13*s,z,.235*s,.134*s);
  }
  function bottle(x,z,y,h,mat){
    cyl(.031,.033,h*.78,20,mat,x,y+h*.39,z);
    cyl(.017,.031,h*.1,20,mat,x,y+h*.83,z);
    cyl(.017,.017,h*.12,18,brass,x,y+h*.94,z);
    cyl(.034,.034,h*.31,24,ivory,x,y+h*.41,z);
  }
  function slats(x,z,w,y,h,vertical,wood=oak,sign=1){
    const panel=orient(x,z,vertical?1:0,vertical?0:sign);
    panel(0,0,w,.018,h,y,walnut,false,0);
    const n=Math.round(w/.048);
    for(let i=0;i<n;i++)panel((i+.5-n/2)*w/n,.016,w/n-.009,.024,h,y,wood,false,.003);
  }
  function spots(cx,cz,dx,dz){
    for(const i of [-1,1])for(const j of [-1,1]){
      cyl(.06,.06,.016,24,brass,cx+i*dx,2.68,cz+j*dz);
      cyl(.048,.048,.01,24,light,cx+i*dx,2.669,cz+j*dz);
    }
  }
  function monitor(x,z,side){
    const c=cnv(640,360),g=c.getContext('2d');
    const sky=g.createLinearGradient(0,0,0,340);
    sky.addColorStop(0,'#465673');sky.addColorStop(.54,'#ffbf91');sky.addColorStop(1,'#835955');
    g.fillStyle=sky;g.fillRect(0,0,640,360);
    g.fillStyle='#fff4c7';g.beginPath();g.arc(side?185:431,148,47,0,7);g.fill();
    for(let j=0;j<5;j++){
      g.fillStyle=['#aa7871','#785968','#4a445b','#2a364c','#162937'][j];
      g.beginPath();g.moveTo(0,360);
      for(let i=0;i<=640;i++)g.lineTo(i,178+j*37+30*Math.sin(i*.014+j)+11*Math.cos(i*.033+j*5)+3*Math.sin(i*.18));
      g.lineTo(640,360);g.fill();
    }
    for(let i=0;i<9;i++){g.fillStyle=['#f4eecc','#72bfbe','#db9168'][i%3];g.fillRect(217+i*25,328,18,18);}
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(.524,.303),new THREE.MeshBasicMaterial({map:tex(c,true)}));
    screen.rotation.y=side?Math.PI/2:0;
    screen.position.set(x,1.062,z);world.add(screen);
    const keys=orient(side?4.92:5.5,side?4:2.62,side?1:0,side?0:1);
    for(let i=0;i<15;i++)for(let j=0;j<5;j++)keys((i-7)*.028,(j-2)*.026,.024,.022,.006,.77,black,false,.001);
  }
  function office(){
    spots(5.5,4,.64,1.09);
    slats(4.514,3.98,1.81,.75,1.88,true);
    monitor(4.658,4,true);monitor(5.5,2.348,false);
    for(const y of [1.51,2.04]){
      furn(4.65,3.98,.276,1.82,.041,y,oak,false);
      furn(4.757,3.98,.024,1.76,.012,y-.012,light,false);
      for(let i=0;i<8;i++)furn(4.673,3.32+i*.041+(y>2?.88:0),.157,.038,.2+(i%3)*.021,y+.041,books[i%5],false);
    }
    pot(4.666,4.635,1.551);pot(4.66,3.42,2.081,.83);
    for(let i=0;i<3;i++)furn(4.685,4.02,.16,.26,.033,1.551+i*.033,books[i],false);
    for(const x of [4.9,6.1])slats(x,2.214,.18,.04,2.6,false);
    for(let i=0;i<13;i++)furn(5.5,2.309,1.045,.016,.012,1.79+i*.056,oak,false,.003);
    picture(6.51,3.38,.65,.72,1.18,-1,0,art[2]);
    cyl(.051,.059,.009,24,light,5.10,1.098,2.42);
    for(const x of [4.56,6.45])furn(x,4,.098,3.56,.07,2.61,ivory,false);
  }
  function kids(){
    for(const y of [.41,1.29]){
      furn(4.42,8.04,.406,.923,.052,y,quilt,false,.024,3);
      furn(3.12,8.04,.237,.41,.165,y+.04,cream,false,.074,3).rotation.z=-.16;
      for(let i=0;i<9;i++)furn(4.21,7.65+i*.096,.049,.009,.009,y+.019,cream,false,.003);
    }
    for(let i=0;i<10;i++)furn(3.46+i*.135,7.585,.024,.032,.212,1.274,oak,false,.006);
    for(let i=0;i<3;i++)furn(3.69,6.18,.255,.18,.026,.45+i*.026,books[i],false);
    furn(2.7,6.253,1.23,.56,.035,1.9,oak,false,.006);
    for(const x of [2.42,2.98])furn(x,6.25,.54,.486,.226,1.935,linen,false,.025);
    for(const x of [2.42,2.98])furn(x,6.496,.17,.018,.047,2.026,ivory,false,.006);
    for(let i=0;i<8;i++)sph(.035,i%2?brass:ivory,3.1+i*.212,2.034-.21*Math.sin(i*Math.PI/7),8.506);
    for(const x of [3.38,4.22])picture(x,8.55,.46,.455,2.03,0,-1,art[x<4?1:2]);
    cyl(.055,.042,.082,20,sage,1.81,.666,7.575);
    for(const x of [3.03,3.07])sph(.008,black,x,.222,7.145);
    sph(.016,black,3.05,.197,7.139);
  }
  function vanity(x,z,w,double){
    const width=w-.075;
    furn(x,z+.224,width,.425,.495,.214,oak,true);
    drawers(x,z+.437,width,.49,.215,2,0,1,oak);
    furn(x,z+.25,w,.5,.045,.71,stone,false,.009);
    const h=.96,r=(w-.1)/2,base=1.055;
    furn(x,z+.022,2*r+.058,.035,h+.058,base-.029,light,false,.014);
    furn(x,z+.042,2*r+.032,.021,h+.032,base-.016,brass,false,.009);
    const plane=new THREE.PlaneGeometry(2*r,h).translate(0,h/2,0);
    mirrors.push(wallMirror(world,plane,x,z+.055,base,r,h,-1,2.35,double?4.55:4.85,hq));
    for(const cx of double?[x-.35,x+.35]:[x]){
      const path=[[0,0],[.119,0],[.142,.013],[.175,.086],[.176,.113],[.164,.114],[.157,.103],[.135,.047],[.103,.028],[0,.028]];
      const bowl=new THREE.Mesh(new THREE.LatheGeometry(path.map(p=>new THREE.Vector2(...p)),48),white);
      bowl.position.set(cx,.755,z+.287);bowl.scale.set(1.15,1,.91);world.add(bowl);
      cyl(.022,.022,.006,20,metal,cx,.786,z+.287);
      faucet(cx,z+.087,.755,0,1);
    }
    if(double)pot(x,z+.23,.755,.78);
    bottle(x+w/2-.085,z+.12,.755,.164,sage);
    furn(x,z+.41,width-.04,.028,.011,.207,light,false);
  }
  function baths(){
    vanity(3.7,13.34,1.52,true);vanity(4.45,8.74,.68,false);
    spots(3.45,14.54,.79,.8);spots(3.6,9.44,.83,.426);
    for(const [x,z] of [[2.78,8.804],[2.43,15.3]]){
      const side=x<2.5;
      const ledge=orient(x,z,side?1:0,side?0:1);
      ledge(0,0,.56,.12,.026,1.398,stone,false,.005);
      for(let i=0;i<3;i++)bottle(x+(side?0:(i-1)*.114),z+(side?(i-1)*.114:0),1.424,.176+i*.025,[sage,ivory,walnut][i]);
      ledge(0,.01,.59,.069,.009,.023,metal,false);
      for(let i=0;i<16;i++)ledge((i-7.5)*.034,.01,.021,.041,.003,.032,black,false,0);
    }
    for(const [x,z] of [[3.2,9.586],[3.84,14.84]])furn(x,z,.022,.022,1.9,.02,brass,false);
    furn(3.69,14.17,.67,.39,.016,.002,linen,false,.007);
    furn(4.395,9.477,.585,.36,.016,.002,linen,false,.007);
  }
  function garage(){
    const graphite=std({color:0x414846,roughness:.55});
    slats(2.769,5.78,2.83,.08,2.59,false,oak,-1);
    // A parede do fundo olha para a rua. Os armários ficam acima do carro.
    for(let i=0;i<5;i++){
      const x=1.666+i*.558;
      furn(x,5.588,.55,.305,.638,1.80,graphite,false,.008);
      furn(x,5.425,.544,.018,.62,1.811,graphite,false,.005);
      furn(x,5.407,.228,.021,.014,1.86,brass,false);
    }
    furn(2.781,5.594,2.85,.35,.05,1.75,oak,false);
    furn(2.781,5.464,2.76,.042,.018,1.732,light,false);
    const bench=orient(4.025,4.2,-1,0);
    bench(0,0,1.081,.45,.601,.251,graphite,false);
    drawers(3.8,4.2,1.08,.59,.255,3,-1,0,graphite);
    bench(0,-.025,1.17,.027,.018,1.477,light,false);
    for(let i=0;i<8;i++){
      const u=(i-3.5)*.133;
      bench(u,-.232,.022,.026,.31,1.092,metal,false,.006);
      bench(u,-.215,.045,.046,.132,1.047,i%2?oak:sage,false,.009);
      bench(u,-.22,.081,.032,.045,1.364,metal,false,.004);
    }
    for(let i=0;i<3;i++){
      bench((i-1)*.37,-.123,.34,.248,.202,1.52,graphite,false,.018);
      bench((i-1)*.37,.005,.102,.012,.035,1.61,ivory,false);
    }
    for(const z of [1.98,3.21,4.54]){
      furn(.236,z,.07,.149,.32,1.451,black,false);
      furn(.267,z,.032,.121,.176,1.523,light,false);
    }
    for(const x of [.38,4.18])furn(x,3.59,.087,4.32,.006,-.019,stone,false);
    plant(3.919,2.584,1.55);
  }
  function patio(){
    const laundry=orient(6.35,11.302,1,0);
    slats(6.364,11.303,1.78,.91,1.42,true);
    laundry(0,.217,1.75,.342,.567,1.661,oak,false);
    cabDoors(6.738,11.302,1.75,.562,1.664,4,1,0,ivory);
    laundry(0,.29,1.707,.034,.014,1.643,light,false);
    laundry(.408,.316,.738,.624,.037,.883,stone,false);
    for(let i=0;i<3;i++)bottle(6.54,11.48+i*.096,.92,.207+i*.019,i%2?white:sage);
    pot(6.63,11.914,.92,1.04);
    cyl(.041,.041,.031,24,metal,6.964,.792,11.508).rotation.z=Math.PI/2;
    for(const z of [12.54,14.04]){
      furn(6.658,z,.615,.028,.035,1.805,black,false);
      furn(6.38,z,.055,.055,.29,1.58,black,false);
    }
    for(let i=0;i<4;i++)furn(6.493+i*.147,13.29,.009,1.512,.012,1.819,metal,false);
    for(let i=0;i<3;i++){
      const z=12.827+i*.461;
      furn(6.927,z,.024,.393,.756,1.08,[sheet,moss,throwMat][i],false,.011);
      for(const k of [-1,1])furn(6.931,z+k*.124,.039,.016,.076,1.787,oak,false,.005);
      for(const y of [1.123,1.159])furn(6.941,z,.005,.392,.013,y,cream,false);
    }
    const grill=orient(9.8,12.235,-1,0);
    grill(0,.316,1.495,.619,.854,-.02,oak,true);
    cabDoors(9.172,12.235,1.48,.77,.038,3,-1,0,sage);
    grill(0,.351,1.512,.702,.064,.834,stone,false);
    grill(0,.019,1.512,.038,.207,.895,stone,false);
    grill(0,.15,1.51,.3,.05,1.696,walnut,false);
    grill(0,.26,1.46,.027,.011,1.685,light,false);
    for(let i=0;i<5;i++)bottle(9.63,11.676+i*.136,1.746,.19+i*.019,i%2?walnut:sage);
    pot(9.586,12.739,1.746,.956);
    for(const z of [11.72,11.844,11.974])grill(z-12.235,.103,.211,.032,.31+(z-11.72)*.44,.898,oak,false,.015);
    for(let i=0;i<6;i++)cyl(.133,.105,.018,28,white,9.39,.906+i*.015,12.553);
    for(let i=0;i<6;i++)for(let j=0;j<8;j++){
      const coal=sph(.044,black,9.215+i*.078,.977,13.204+j*.078,.56+.34*Math.cos(i*6+j*4));
      coal.scale.x=1.08;
    }
    for(const z of [13.225,13.475,13.725])grill(z-12.235,.737,.039,.227,.04,1.241,walnut,false,.014);
    pot(9.43,14.722,.9,1.64);
    for(let i=0;i<4;i++)furn(9.703,11.495+i*.44,.189,.06,.116,2.032,walnut,false);
    furn(9.57,12.166,.236,1.618,.044,2.121,walnut,false);
    plant(6.774,15.242,1.76);
  }
  function garden(){
    for(let i=0;i<20;i++)furn(4.15,16.304+i*.1475,4.2,.142,.057,-.04,oak,false,.004);
    for(let i=0;i<3;i++)furn(6.572+i*.637,16.549,.585,1.05,.049,-.04,stone,false);
    for(const x of [2.22,6.08])for(const z of [16.316,19.02]){
      furn(x,z,.129,.129,2.39,.015,walnut,true);
      furn(x,z,.149,.149,.179,.015,black,false);
      furn(x,z,.141,.141,.058,2.21,brass,false);
    }
    for(const z of [16.316,19.02])furn(4.15,z,4.33,.149,.181,2.327,walnut,false);
    for(let i=0;i<17;i++)furn(2.104+i*.256,17.701,.086,3.1,.117,2.503,oak,false);
    furn(4.15,17.75,2.16,.081,.071,2.444,walnut,false);
    for(const x of [3.27,4.15,5.03]){
      const y=x===4.15?2.046:2.158;
      cyl(.006,.006,2.51-y,10,black,x,(y+2.51)/2,17.75);
      cyl(.081,.192,.181,32,linen,x,y,17.75);
      cyl(.167,.167,.012,32,light,x,y-.092,17.75);
      for(let i=0;i<5;i++)cyl(.097+i*.021,.098+i*.021,.009,32,walnut,x,y+.066-i*.034,17.75);
    }
    const seat=(x,z,nx,nz,n)=>{
      const s=orient(x,z,nx,nz),w=.69*n+.134;
      s(0,0,w,.79,.115,.208,walnut,true);
      for(const a of [-1,1]){
        for(const b of [-1,1])s(a*(w/2-.061),b*.318,.069,.069,.564,.017,walnut,false);
        s(a*(w/2-.061),0,.093,.783,.057,.569,oak,false,.012);
      }
      s(0,-.349,w-.11,.074,.54,.307,oak,false);
      for(let i=0;i<n;i++){
        const u=(i-(n-1)/2)*.69;
        s(u,.026,.683,.739,.142,.313,cream,false,.054,3);
        s(u,-.228,.679,.189,.531,.421,linen,false,.082,3);
        s(u,-.071,.397,.158,.325,.45,i===1?quilt:moss,false,.069,3);
      }
    };
    seat(4.15,18.642,0,-1,3);
    seat(2.698,17.753,1,0,1);seat(5.602,17.753,-1,0,1);
    cyl(.296,.338,.316,48,walnut,4.15,.175,17.644);
    cyl(.461,.461,.057,48,stone,4.15,.356,17.644);
    furn(4.15,17.644,.647,.647,.29,.023,walnut,true);
    pot(4.04,17.574,.385,1.2);
    for(let i=0;i<2;i++)furn(4.321,17.706,.153,.231,.027,.385+.027*i,books[i],false);
    for(const x of [2.22,6.08]){
      furn(x,18.922,.078,.076,.232,1.313,black,false);
      furn(x,18.88,.058,.023,.155,1.351,light,false);
    }
    for(let i=0;i<12;i++)clump(2.11+i*.365,.017,19.417,.98+.415*Math.cos(i*1.29),.376);
    for(const x of [2.62,5.66])plant(x,18.747,1.43);
    for(const z of [7.51,9.65,12.94,15.32,18.17]){
      furn(.252,z,.104,.122,.26,1.32,black,false);
      furn(.309,z,.02,.102,.119,1.39,light,false);
    }
    for(const x of [1.5,6.82,8.963]){
      furn(x,17.273,.091,.091,.48,-.04,black,false);
      furn(x,17.273,.086,.086,.08,.44,light,false);
      furn(x,17.273,.123,.123,.027,.52,black,false);
      clump(x+.143,-.04,17.308,.427,.29);
    }
  }
  office();kids();baths();garage();patio();garden();
  return (renderer,scene,camera)=>{
    for(const render of mirrors)render(renderer,scene,camera);
  };
}

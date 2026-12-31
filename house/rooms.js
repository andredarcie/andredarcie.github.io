import * as THREE from 'three';
import { wallMirror } from './suite.js';

export function finishRooms({
  world,box,furn,orient,cyl,sph,clump,plant,picture,tex,cnv,std,fabric,faucet,drawers,cabDoors,cabinet,carcass,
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
    monitor(4.658,4,true);monitor(5.5,2.348,false);

    // 63 livros reais e 100% únicos do escritório (lista completa de my-life-data + Interesses.md).
    const REAL_BOOKS=[
      // 0..6: Prateleira suspensa inferior (Dev + clássicos favoritos)
      ['CLEAN CODE','ROBERT C. MARTIN','#edf1f4','#16202a','#26789c',.035,.235,'tech'],
      ['DESIGN PATTERNS','GAMMA · HELM · JOHNSON','#1f3b5c','#f3f6fa','#8fb8d8',.038,.240,'tech'],
      ['DIVE INTO DESIGN PATTERNS','REFACTORING GURU','#f2c12e','#171717','#d9483b',.033,.232,'modern'],
      ['THE PRAGMATIC PROGRAMMER','HUNT & THOMAS','#7d2027','#f5eedc','#d8b467',.032,.230,'tech'],
      ['TDD COM .NET','MAURICIO ANICHE','#274c77','#ffffff','#6096ba',.028,.220,'tech'],
      ['A METAMORFOSE','FRANZ KAFKA','#d4a33b','#141210','#1c1915',.024,.205,'classic'],
      ['ALICE NO PAÍS DAS MARAVILHAS','LEWIS CARROLL','#2e6f95','#fbf5e6','#e6c27a',.028,.212,'classic'],
      // 7..9: Pilha horizontal na prateleira suspensa inferior
      ['COSMOS','CARL SAGAN','#101d3b','#f4d35e','#4ea8de',.034,.235,'modern'],
      ['1984','GEORGE ORWELL','#c62828','#f5efe0','#161616',.032,.215,'band'],
      ['SAPIENS','YUVAL HARARI','#f2ece1','#1e1b18','#b93b2a',.034,.230,'band'],
      // 10..17: Prateleira suspensa superior (HQs e mangás favoritos)
      ['WATCHMEN','ALAN MOORE','#f4d03f','#111111','#c0392b',.036,.248,'comic'],
      ['V DE VINGANÇA','ALAN MOORE','#161618','#e8e2d5','#b71c1c',.030,.245,'comic'],
      ['SANDMAN VOL. 1','NEIL GAIMAN','#14121a','#e6c27a','#6b3fa0',.032,.248,'comic'],
      ['O CAVALEIRO DAS TREVAS','FRANK MILLER','#263238','#f4d03f','#90a4ae',.030,.248,'comic'],
      ['MAUS','ART SPIEGELMAN','#2b2b2b','#f2eee6','#a93226',.032,.235,'comic'],
      ['UZUMAKI','JUNJI ITO','#121212','#f7f7f7','#d32f2f',.038,.212,'manga'],
      ['PERSÉPOLIS','MARJANE SATRAPI','#181818','#f5f5f5','#757575',.034,.235,'comic'],
      ['ASTERIOS POLYP','D. MAZZUCCHELLI','#1a237e','#ffeb3b','#e91e63',.033,.245,'comic'],
      // 18..26: Estante — Prateleira 0 (base: graphic novels, mangá e mitologia)
      ['DRAGON BALL VOL. 1','AKIRA TORIYAMA','#e65100','#fff8e1','#1565c0',.028,.202,'manga'],
      ['GYO','JUNJI ITO','#1b262c','#bbe1fa','#c62828',.034,.212,'manga'],
      ['BLANKETS','CRAIG THOMPSON','#e3dfd5','#2b2623','#5c6f7e',.044,.235,'comic'],
      ['A CHEGADA','SHAUN TAN','#8d6e63','#f7efe2','#4e342e',.028,.245,'classic'],
      ['PÍLULAS AZUIS','FREDERIK PEETERS','#2c5f8a','#f0f6fc','#8ecae6',.028,.225,'modern'],
      ['OS MITOS DE CTHULHU','ESTEBAN MAROTO','#102a27','#cde5d6','#386641',.030,.240,'comic'],
      ['OTELO EM QUADRINHOS','SHAKESPEARE','#4a1525','#f4dfb6','#b08968',.026,.220,'classic'],
      ['A HISTÓRIA DE ÉDIPO','BRUNO VIRIATO','#a64b2a','#fff3e0','#d4a373',.026,.232,'comic'],
      ['MITOLOGIA JAPONESA','BRUNO VIRIATO','#8b1e24','#f7f2e7','#1d1d1d',.028,.232,'comic'],
      // 27..35: Estante — Prateleira 1 (Batman, DC e HQs clássicas)
      ['A PIADA MORTAL','ALAN MOORE','#4a148c','#d4e157','#7b1fa2',.024,.248,'comic'],
      ['BATMAN: ANO UM','FRANK MILLER','#1c1c1e','#f2a65a','#424242',.026,.246,'comic'],
      ['O LONGO DIA DAS BRUXAS','JEPH LOEB','#2b2d42','#ef8354','#8d99ae',.036,.250,'comic'],
      ['SUPERMAN: RED SON','MARK MILLAR','#b71c1c','#ffd54f','#212121',.028,.248,'comic'],
      ['MONSTRO DO PÂNTANO','ALAN MOORE','#1b4332','#d8f3dc','#40916c',.032,.248,'comic'],
      ['SIN CITY VOL. 1','FRANK MILLER','#101012','#ffffff','#c62828',.030,.242,'comic'],
      ['PREACHER VOL. 1','GARTH ENNIS','#3d2b1f','#f4e4bc','#a4161a',.032,.246,'comic'],
      ['THE WALKING DEAD VOL. 1','ROBERT KIRKMAN','#3a3a3a','#e0e0e0','#8c1d18',.028,.242,'comic'],
      ['THE WALKING DEAD VOL. 2','ROBERT KIRKMAN','#4b4b48','#f0ead6','#6a040f',.028,.242,'comic'],
      // 36..44: Estante — Prateleira 2 (Sherlock Holmes, suspense e aventura)
      ['UM ESTUDO EM VERMELHO','CONAN DOYLE','#5c1a1b','#f2d8a7','#b88b4a',.028,.215,'classic'],
      ['O SIGNO DOS QUATRO','CONAN DOYLE','#3e2723','#efdbb8','#a1887f',.028,.215,'classic'],
      ['O CÃO DOS BASKERVILLES','CONAN DOYLE','#263238','#cfd8dc','#78909c',.030,.218,'classic'],
      ['VOLTA AO MUNDO EM 80 DIAS','JÚLIO VERNE','#1d4e6f','#f7ede2','#d4a359',.032,.220,'classic'],
      ['ROBINSON CRUSOÉ','DANIEL DEFOE','#5f6f52','#fefae0','#a9b388',.036,.222,'classic'],
      ['HUGO CABRET','BRIAN SELZNICK','#1b263b','#e0e1dd','#c9a24a',.044,.225,'classic'],
      ['A FACE NUA','SIDNEY SHELDON','#2b2129','#f3e9dc','#9e2a2b',.028,.212,'modern'],
      ['O REVERSO DA MEDALHA','SIDNEY SHELDON','#372549','#f7ece1','#b75d69',.038,.220,'modern'],
      ['CARMILLA','SHERIDAN LE FANU','#2a0f18','#f2d7d9','#8b1e3f',.026,.210,'classic'],
      // 45..53: Estante — Prateleira 3 (Biografias, ciência e literatura brasileira)
      ['LEONARDO DA VINCI','WALTER ISAACSON','#6d4c3d','#f5ead6','#c9a24a',.044,.235,'classic'],
      ['STEVE JOBS','WALTER ISAACSON','#f4f4f0','#151515','#888888',.042,.235,'modern'],
      ['UNIVERSO NUMA CASCA DE NOZ','STEPHEN HAWKING','#1d2d50','#e0fbfc','#3d5a80',.032,.232,'modern'],
      ['A ORIGEM DAS ESPÉCIES','CHARLES DARWIN','#2f4838','#efe8d4','#b08d57',.040,.228,'classic'],
      ['MEMÓRIAS PÓSTUMAS','MACHADO DE ASSIS','#e8dfd1','#1f1a17','#7b2d26',.030,.212,'classic'],
      ['MEU PÉ DE LARANJA LIMA','J. M. VASCONCELOS','#d96b27','#fff5e4','#5b8a3c',.028,.208,'modern'],
      ['O ALQUIMISTA','PAULO COELHO','#c98a2e','#fff8e7','#6b3e16',.026,.208,'modern'],
      ['O DEMÔNIO E A SRTA. PRYM','PAULO COELHO','#4a3b52','#f4eef7','#c49a6c',.026,.208,'modern'],
      ['AUTO DA BARCA DO INFERNO','GIL VICENTE','#7f2a24','#f7e7ce','#2b1d1a',.022,.202,'classic'],
      // 54..62: Estante — Prateleira 4 (topo: Tolkien e grandes clássicos)
      ['O HOBBIT','J.R.R. TOLKIEN','#1e4d34','#f2d07b','#c9a24a',.034,.218,'classic'],
      ['A SOCIEDADE DO ANEL','J.R.R. TOLKIEN','#5c1a1b','#efd386','#c9a24a',.042,.230,'classic'],
      ['AS DUAS TORRES','J.R.R. TOLKIEN','#1b365d','#efd386','#c9a24a',.038,.230,'classic'],
      ['DOM QUIXOTE','CERVANTES','#8c3b2b','#f6e7c8','#d4a359',.044,.232,'classic'],
      ['MOBY-DICK','HERMAN MELVILLE','#1a3a4a','#efe8d8','#7aa0b0',.042,.228,'classic'],
      ['DRÁCULA','BRAM STOKER','#1c1214','#e0c097','#8b1e24',.036,.222,'classic'],
      ['A DIVINA COMÉDIA','DANTE ALIGHIERI','#6b1d1d','#f1d08a','#c89d4c',.040,.228,'classic'],
      ['POESIAS','FERNANDO PESSOA','#dfd6c5','#222222','#4a607a',.028,.208,'classic'],
      ['O PEQUENO PRÍNCIPE','SAINT-EXUPÉRY','#4f8fc0','#fff7d6','#f2c94c',.024,.202,'modern']
    ];
    const pageMat=(()=>{
      const c=cnv(64,64),g=c.getContext('2d');
      g.fillStyle='#ede4cf';g.fillRect(0,0,64,64);
      g.fillStyle='rgba(120,104,80,0.16)';
      for(let y=2;y<64;y+=4)g.fillRect(0,y,64,1);
      return std({map:tex(c,true),roughness:.88});
    })();
    const bookCache=REAL_BOOKS.map(([title,author,bg,fg,acc,,,style])=>{
      const bw=hq?96:64, bh=hq?512:256, sc=bw/96;
      const c=cnv(bw,bh),g=c.getContext('2d');
      g.scale(sc,bh/512);
      // Compensa world.scale.z = -1 na face +X para o texto ficar legível sem espelhamento.
      g.translate(96,0);g.scale(-1,1);
      g.fillStyle=bg;g.fillRect(0,0,96,512);
      // Sombreamento sutil de dobra da lombada.
      const sh=g.createLinearGradient(0,0,96,0);
      sh.addColorStop(0,'rgba(0,0,0,0.22)');sh.addColorStop(.12,'rgba(255,255,255,0.08)');
      sh.addColorStop(.88,'rgba(255,255,255,0.05)');sh.addColorStop(1,'rgba(0,0,0,0.24)');
      g.fillStyle=sh;g.fillRect(0,0,96,512);
      if(style==='band'||style==='tech'){
        g.fillStyle=acc;g.fillRect(0,0,96,74);g.fillRect(0,452,96,60);
      } else if(style==='classic'){
        g.fillStyle=acc;
        for(const y of [34,44,458,468])g.fillRect(8,y,80,4);
      } else if(style==='comic'||style==='manga'){
        g.fillStyle=acc;g.fillRect(0,0,96,34);g.fillRect(0,478,96,34);
        g.fillRect(8,44,80,5);
      } else {
        g.fillStyle=acc;g.fillRect(0,0,96,24);g.fillRect(0,466,96,46);
      }
      // Título rotacionado ao longo da lombada.
      g.save();
      g.translate(48,248);g.rotate(Math.PI/2);
      g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
      const fontSize=title.length>22?20:title.length>15?24:28;
      g.font=`800 ${fontSize}px system-ui,Segoe UI,sans-serif`;
      g.fillText(title,0,0,340);
      g.restore();
      // Autor na parte inferior da lombada.
      g.save();
      g.translate(48,432);g.rotate(Math.PI/2);
      g.fillStyle=fg;g.globalAlpha=.85;g.textAlign='center';g.textBaseline='middle';
      g.font='600 13px system-ui,Segoe UI,sans-serif';
      g.fillText(author.split(' ')[0],0,0,70);
      g.restore();
      const spine=std({map:tex(c,true),roughness:.58});
      const cover=std({color:bg,roughness:.62});
      return [spine,pageMat,pageMat,pageMat,cover,cover];
    });
    function placeBook(idx,x,y,z,d,h,w){
      const b=REAL_BOOKS[idx%REAL_BOOKS.length];
      const bw=w||b[5], bh=h||b[6], bd=d||(.155+((idx*17)%5)*.007);
      const m=new THREE.Mesh(new THREE.BoxGeometry(bd,bh,bw),bookCache[idx%bookCache.length]);
      m.position.set(x+bd/2,y+bh/2,z);
      m.castShadow=true;m.receiveShadow=true;
      world.add(m);
      return bw;
    }
    function placeFlatBook(idx,x,y,z,w,d,h){
      const [title,author,bg,fg,acc]=REAL_BOOKS[idx%REAL_BOOKS.length];
      const c=cnv(256,360),g=c.getContext('2d');
      g.fillStyle=bg;g.fillRect(0,0,256,360);
      g.fillStyle=acc;g.fillRect(0,0,256,56);g.fillRect(0,316,256,44);
      g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
      g.font='800 32px system-ui,Segoe UI,sans-serif';
      g.fillText(title,128,150,220);
      g.font='600 18px system-ui,Segoe UI,sans-serif';
      g.globalAlpha=.85;g.fillText(author,128,210,220);
      const topMat=std({map:tex(c,true),roughness:.55});
      // Lombada horizontal na face +X (espelhada horizontalmente por conta de world.scale.z = -1).
      const sc=cnv(512,96),sg=sc.getContext('2d');
      sg.translate(512,0);sg.scale(-1,1);
      sg.fillStyle=bg;sg.fillRect(0,0,512,96);
      sg.fillStyle=acc;sg.fillRect(0,0,56,96);sg.fillRect(456,0,56,96);
      sg.fillStyle=fg;sg.textAlign='center';sg.textBaseline='middle';
      sg.font='800 34px system-ui,Segoe UI,sans-serif';
      sg.fillText(title,256,48,360);
      const flatSpine=std({map:tex(sc,true),roughness:.58});
      const covMat=std({color:bg,roughness:.62});
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),[flatSpine,pageMat,topMat,covMat,pageMat,pageMat]);
      m.position.set(x,y+h/2,z);
      m.castShadow=true;m.receiveShadow=true;
      world.add(m);
    }

    // Duas prateleiras suspensas na parede oeste com livros únicos em destaque.
    const shelfSets=[[0,1,2,3,4,5,6],[10,11,12,13,14,15,16,17]];
    [1.51,2.04].forEach((y,si)=>{
      furn(4.65,3.98,.276,1.82,.041,y,oak,false);
      furn(4.757,3.98,.024,1.76,.012,y-.012,light,false);
      let z=si===0?3.22:4.14;
      for(const bi of shelfSets[si]){
        const bw=REAL_BOOKS[bi][5];
        placeBook(bi,4.555,y+.041,z+bw/2,.168,REAL_BOOKS[bi][6],bw);
        z+=bw+.004;
      }
    });
    pot(4.666,4.635,1.551);pot(4.66,3.42,2.081,.83);
    // Pilha horizontal de 3 livros únicos no centro da prateleira inferior (Cosmos, 1984, Sapiens).
    [7,8,9].forEach((bi,i)=>placeFlatBook(bi,4.675,1.551+i*.033,4.02,.175,.25,.032));

    // Preenche as 5 prateleiras da estante alta (x=4.65, z=5.25) com 9 livros únicos por prateleira (45 livros, zero repetição).
    const gap=(1.80-.018)/5;
    for(let s=0;s<5;s++){
      const startIdx=18+s*9;
      let z=5.25-.40+.055+(s%2?.04:0);
      for(let j=0;j<9;j++){
        const bi=startIdx+j;
        const bw=REAL_BOOKS[bi][5];
        const bh=Math.min(gap-.045,REAL_BOOKS[bi][6]);
        placeBook(bi,4.545,s*gap+.018,z+bw/2,.195,bh,bw);
        z+=bw+.004+(j===4?.085:0);
      }
    }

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
    carcass(x,z+.437,0,1,width,.425,.495,.214,oak,true,0);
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
      ledge(0,.01,.59,.069,.009,.023,metal,false);
      for(let i=0;i<16;i++)ledge((i-7.5)*.034,.01,.021,.041,.003,.032,black,false,0);
    }
    for(const [x,z,nx,nz,w,y] of [[2.35,9.44,1,0,.88,1.02],[3.45,15.74,0,-1,1.82,.71]]){
      const niche=orient(x,z,nx,nz);
      niche(0,-.093,w,.012,.31,y,walnut,false);
      niche(0,-.034,w+.034,.132,.021,y,stone,false,.003);
      niche(0,-.045,w,.106,.014,y+.296,stone,false);
      niche(0,-.024,w-.02,.014,.009,y+.287,light,false);
      for(const s of [-1,1])niche(s*(w/2-.007),-.045,.014,.106,.31,y,stone,false);
      for(const s of (nx?[1]:[-1,1]))for(let i=0;i<3;i++){
        const u=s*(w/2-.104-i*.10);
        bottle(x-.027*nx+u*Math.abs(nz),z-.027*nz+u*nx,y+.021,.169+i*.028,[sage,ivory,walnut][i]);
      }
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
      carcass(x,5.435,0,-1,.55,.305,.638,1.8,graphite,false);
      const first=world.children.length;
      furn(x,5.425,.544,.018,.62,1.811,graphite,false,.005);
      furn(x,5.407,.228,.021,.014,1.86,brass,false);
      cabinet(first,x,5.425,0,-1,.544,1.811,.62,i%2?-1:1,graphite);
    }
    furn(2.781,5.594,2.85,.35,.05,1.75,oak,false);
    furn(2.781,5.464,2.76,.042,.018,1.732,light,false);
    const bench=orient(4.025,4.2,-1,0);
    carcass(3.8,4.2,-1,0,1.081,.45,.601,.251,graphite,false,0);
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
    carcass(6.738,11.302,1,0,1.75,.342,.567,1.661,oak,false);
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
    carcass(9.172,12.235,-1,0,1.495,.619,.854,-.02,oak);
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
    // Pergolado recuado para além do beiral da suíte (z=16,74 + calha em 16,78) para evitar conflito com o telhado.
    for(const x of [2.22,6.08])for(const z of [16.92,19.02]){
      furn(x,z,.129,.129,2.39,.015,walnut,true);
      furn(x,z,.149,.149,.179,.015,black,false);
      furn(x,z,.141,.141,.058,2.21,brass,false);
    }
    for(const z of [16.92,19.02])furn(4.15,z,4.33,.149,.181,2.327,walnut,false);
    for(let i=0;i<17;i++)furn(2.104+i*.256,18.02,.086,2.40,.117,2.503,oak,false);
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

    // Treliça de madeira quadriculada colada no muro oeste em frente à porta dupla de vidro da suíte (z 10,83..12,63)
    // com floreira na base e plantas trepadeiras subindo pela grade.
    const tz0 = 10.35, tz1 = 13.15, ty0 = 0.28, ty1 = 2.14;
    const tMid = (tz0 + tz1) / 2, tW = tz1 - tz0, tH = ty1 - ty0;
    const soilMat = std({color:0x3a2a1e, roughness:.95});
    const vineMat = std({color:0x365229, roughness:.82});
    const blossomMat = std({color:0xfff7e6, roughness:.65});
    // Floreira/canteiro junto ao muro
    furn(0.35, tMid, 0.30, tW + 0.10, 0.30, -0.04, walnut, true, 0.006);
    furn(0.35, tMid, 0.24, tW + 0.02, 0.03, 0.245, soilMat, false, 0.002);
    // Moldura externa da treliça colada no muro (x = 0.20)
    furn(0.222, tz0, 0.042, 0.046, tH + 0.04, ty0 - 0.02, walnut, false, 0.003);
    furn(0.222, tz1, 0.042, 0.046, tH + 0.04, ty0 - 0.02, walnut, false, 0.003);
    furn(0.222, tMid, 0.042, tW + 0.046, 0.046, ty0 - 0.02, walnut, false, 0.003);
    furn(0.222, tMid, 0.042, tW + 0.046, 0.046, ty1 - 0.02, walnut, false, 0.003);
    // Ripas verticais (subindo) e horizontais (de lado) formando a grade quadriculada
    const vCols = 14, hRows = 9;
    for(let i = 1; i < vCols; i++){
      const z = tz0 + (tW * i) / vCols;
      furn(0.214, z, 0.022, 0.026, tH, ty0, oak, false, 0.002);
    }
    for(let j = 1; j < hRows; j++){
      const y = ty0 + (tH * j) / hRows;
      furn(0.230, tMid, 0.022, tW, 0.026, y - 0.013, oak, false, 0.002);
    }
    // Ramos sinuosos de plantas trepadeiras subindo pela grade + folhagem e florzinhas
    const vineSeeds = [
      [10.52, 2.08, 1], [10.82, 1.92, -1], [11.16, 1.55, 1], [11.55, 1.32, -1],
      [11.96, 1.48, 1], [12.34, 1.98, -1], [12.68, 2.10, 1], [12.96, 1.88, -1]
    ];
    for(let k = 0; k < vineSeeds.length; k++){
      const [zBase, yTop, dir] = vineSeeds[k];
      const pts = [];
      const segs = 7;
      for(let s = 0; s <= segs; s++){
        const u = s / segs;
        const y = 0.26 + u * (yTop - 0.26);
        const z = zBase + Math.sin(u * Math.PI * 2.2 + k) * 0.14 * dir + u * 0.08 * dir;
        const x = 0.246 + Math.sin(u * Math.PI * 4 + k) * 0.014;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const path = new THREE.CatmullRomCurve3(pts);
      const stem = new THREE.Mesh(new THREE.TubeGeometry(path, 20, 0.011, 6, false), vineMat);
      stem.castShadow = true; stem.receiveShadow = true;
      world.add(stem);
      // Folhagem subindo ao longo do ramo (mais cheia na base e nos topos laterais)
      for(let s = 0; s <= 5; s++){
        const u = s / 5;
        const p = path.getPoint(u);
        const rad = s === 0 ? 0.22 : (0.13 + 0.05 * Math.sin(k * 2.1 + s));
        clump(p.x + 0.04, p.y - 0.04, p.z, rad, rad * 0.85);
        if((s + k) % 2 === 0 && u > 0.2){
          sph(0.017, blossomMat, p.x + 0.075, p.y + 0.02, p.z + 0.03 * dir);
          sph(0.014, blossomMat, p.x + 0.070, p.y - 0.03, p.z - 0.04 * dir);
        }
      }
    }
  }
  office();kids();baths();garage();patio();garden();
  return (renderer,scene,camera)=>{
    for(const render of mirrors)render(renderer,scene,camera);
  };
}

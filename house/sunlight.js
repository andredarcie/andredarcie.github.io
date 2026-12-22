import * as THREE from 'three';

// O fundo acompanha a direção da câmera, sem translação ou gravação de profundidade.
function skyDome(texture,uniforms){
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{...uniforms,sky:{value:texture}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D sky;
      uniform vec3 solar;
      uniform float dayFactor, twilight;
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(atan(d.z,d.x)*0.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);
        vec3 base=texture2D(sky,uv).rgb;
        float toward=dot(d,solar);
        float horizon=exp(-abs(d.y)*3.6);
        vec3 night=vec3(.004,.009,.033)+vec3(.023,.034,.066)*horizon;
        vec3 color=mix(night,base,dayFactor);
        vec3 sunset=vec3(1.,.24,.054)*(.34+.95*max(0.,toward));
        color=mix(color,base*vec3(.46,.23,.36)+sunset*horizon,twilight);
        float disc=1.-smoothstep(.009,.012,length(d-solar));
        // Evita pow(0., y) (indefinido em GLSL ES / GPUs Adreno/Poco -> pode gerar NaN e tela preta).
        float tPos=max(toward,0.);
        float halo=tPos>.001 ? pow(tPos,28.)*.47+pow(tPos,390.)*.85 : 0.;
        color+=mix(vec3(1.,.93,.76),vec3(1.,.47,.19),twilight)*(disc*8.+halo)*smoothstep(-.11,.025,solar.y);
        color+=vec3(.65,.77,1.)*(1.-dayFactor)*(1.-smoothstep(.009,.011,length(d+solar)));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,32,16),material);
  dome.frustumCulled=false;
  dome.renderOrder=999;
  return dome;
}

export function setupSunlight({scene,world,renderer,skyTex,sun,hemi,daylight,initial,canvas}){
  const slider=document.getElementById('time'), label=document.getElementById('timeLabel');
  const icon=document.getElementById('dayIcon'), disk=document.getElementById('sunIcon');
  const rays=icon.getAttribute('d');
  const solar=new THREE.Vector3(), twilight={value:0};
  scene.background=null;
  scene.add(skyDome(skyTex,{solar:{value:solar},dayFactor:daylight,twilight}));
  const ambient=hemi.intensity;
  const materials=new Map();
  world.traverse(o=>{
    if(o.material?.isMeshStandardMaterial)materials.set(o.material,o.material.envMapIntensity);
  });
  const dayColor=sun.color.clone(), fogColor=scene.fog.color.clone();
  const dusk=new THREE.Color(0xff944a),moon=new THREE.Color(0x9ebeff);
  const haze=new THREE.Color(0xed9b79),dark=new THREE.Color(0x273654);
  const skyBlue=hemi.color.clone();
  // Arco solar calibrado para a Rua São Felipe, Divinolândia - SP (-21.6635°, -46.7264°):
  // - Frente da casa voltada para NNW (342°); rua corre em 72° ENE (-X) <-> 252° WSW (+X).
  // - Sol nasce a leste/ESE (-X), atravessando o lote vazio e batendo direto na porta da suíte.
  // - Sol se põe a oeste/WSW (+X, lado da churrasqueira / fundo do quintal), sumindo atrás do muro às 18:00.
  const solarNoon = 12.12;          // ~12:07 (meio-dia solar em Divinolândia)
  const halfDay   = 6.45;           // horizonte geométrico ~05:40 e ~18:34 (às 18:00 ≈ 8° na borda do muro)
  const tilt      = 1.32;           // ~75.6° de elevação máxima (verão/primavera em lat -21.66°)
  const azimuth   = 0.19;           // ~11° alinhando o pôr do sol WSW (252°) com +X / fundo do quintal
  const smooth=THREE.MathUtils.smoothstep;
  let previous=-1;
  function update(){
    const minutes=slider.valueAsNumber;
    if(minutes===previous)return;
    previous=minutes;
    const phase=((minutes/60-solarNoon)/halfDay)*(Math.PI/2);
    solar.set(
      Math.sin(phase),
      Math.cos(phase)*Math.sin(tilt),
      -Math.cos(phase)*Math.cos(tilt)
    );
    solar.applyAxisAngle(THREE.Object3D.DEFAULT_UP,azimuth);
    solar.normalize();
    const altitude=solar.y;
    const day=daylight.value=smooth(altitude,-.19,.36);
    const warm=twilight.value=smooth(altitude,-.23,.02)*(1-smooth(altitude,.025,.48));
    const night=altitude<0;
    sun.position.copy(sun.target.position).addScaledVector(solar,night?-30:30);
    sun.intensity=night ? .23*smooth(-altitude,0,.32):3.65*smooth(altitude,0,.36);
    sun.color.copy(night?moon:dayColor).lerp(dusk,night?0:warm);
    hemi.intensity=ambient*(.16+.84*day);
    hemi.color.copy(moon).lerp(skyBlue,day);
    scene.fog.color.copy(dark).lerp(fogColor,day).lerp(haze,warm);
    for(const [mat,base] of materials){
      const minimum=mat.envMap ? .36 : .041;
      mat.envMapIntensity=base*(minimum+(1-minimum)*day);
    }
    renderer.shadowMap.needsUpdate=true;
    const time=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
    label.value=time;
    slider.setAttribute('aria-valuetext',time);
    icon.setAttribute('d',night?'M20 15A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11 12Z':rays);
    disk.style.display=night?'none':'';
    icon.style.color=night?'#bdd7ff':'';
  }
  slider.addEventListener('keydown',event=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Space'].includes(event.code))event.stopPropagation();
    if(event.code==='Escape'||event.code==='Enter')slider.blur();
  });
  canvas.addEventListener('pointerdown',()=>slider.blur());
  update();
  return {update,time:()=>label.value,focus(){
    if(document.pointerLockElement===canvas)document.exitPointerLock();
    slider.focus({preventScroll:true});
  }};
}

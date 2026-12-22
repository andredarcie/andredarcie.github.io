import * as THREE from 'three';

// Coordenadas na planta, em metros. A quarta componente é a potência relativa.
// A contribuição difusa só atinge os materiais do respectivo ambiente.
const sources = {
  dorm1:    [[5.50,1.60,2.08,1.6], null, [5.10,1.10,2.42,.115],[4.79,1.47,4,.37]],
  sestar:   [[9.02,1.58,2.05,1.62], [7.43,1.44,2.05,1.05], [8.245,2.66,4,.58]],
  jantar:   [[8.01,1.34,10.24,3.6], [7.53,1.52,5.91,0.68], [7.43,2.18,8.06,0.72], [5.42,1.41,8.06,.28]],
  dorm2:    [[1.56,1.55,7.29,1.85],null,[3.3,2.38,7.18,.61],[3.98,.88,8.19,.085]],
  wcsocial: [[2.23,1.83,9.44,0.76],null,[4.45,1.65,8.86,.29],[3.58,2.43,9.44,.45]],
  suite:    [[2.18,1.34,11.74,2.38], [5.51,1.24,15.85,1.1], [2.67,1.63,10.57,.24], [4.93,1.63,10.57,.24]],
  wcsuite:  [[3.48,1.60,15.84,0.87],null,[3.7,1.63,13.46,.41],[3.45,2.47,14.6,.55]]
};

export function illuminateRooms(probeMats, sceneZ, daylight) {
  for (const [room, mats] of Object.entries(probeMats)) {
    const lights = sources[room];
    if (!lights) continue;
    const uniforms = Array.from({length:4}, (_, i) => {
      const [x,y,z,p] = lights[i] || [0,0,0,0];
      return new THREE.Vector4(x,y,sceneZ(z),p);
    });
    for (const mat of mats) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.sources = {value:uniforms};
        shader.uniforms.dayFactor = daylight;
        shader.uniforms.kitchen = {value:room === 'jantar'};
        shader.uniforms.living = {value:room === 'sestar'};
        shader.uniforms.suite = {value:room === 'suite'};
        shader.vertexShader = 'varying vec3 houseP;\n' + shader.vertexShader.replace(
          '#include <worldpos_vertex>', '#include <worldpos_vertex>\nhouseP = (modelMatrix * vec4(transformed,1.)).xyz;'
        );
        shader.fragmentShader = bounce + shader.fragmentShader.replace(
          '#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + diffuse
        );
      };
      mat.customProgramCacheKey = () => 'house-bounce';
    }
  }
}

const bounce = `
  varying vec3 houseP;
  uniform vec4 sources[4];
  uniform float dayFactor;
  uniform bool kitchen;
  uniform bool living;
  uniform bool suite;
  float pool(vec3 n, vec4 source, float area) {
    vec3 toLight = source.xyz - houseP;
    float range2 = dot(toLight,toLight) + area;
    float incident = max(0., dot(n,toLight)*inversesqrt(range2));
    return source.w * (incident + 0.16) / range2;
  }
`;

const diffuse = `
  vec3 wallN = inverseTransformDirection(normal,viewMatrix);
  float daylight = pool(wallN,sources[0],1.15) + pool(wallN,sources[1],1.05);
  float warm = pool(wallN,sources[2],0.13) + pool(wallN,sources[3],0.13);
  if(suite){
    warm += pool(wallN,vec4(4.25,2.27,-11.74,.44),.34);
    warm += pool(wallN,vec4(5.61,2.,clamp(houseP.z,-15.52,-13.29),.32),.12);
  }
  if(living) {
    float side = houseP.z < -4. ? -1. : 1.;
    warm += pool(wallN,vec4(6.864,.93,-4.31+side*.862,.17),.086);
    warm += pool(wallN,vec4(9.641,1.33,-4.+side*.952,.21),.094);
  }
  if(kitchen) {
    vec4 strip = vec4(9.56,1.53,clamp(houseP.z,-10.02,-6.88),0.54);
    warm += pool(wallN,strip,0.10) * (1.0-smoothstep(1.53,1.59,houseP.y));
    vec4 shelf = vec4(5.42,1.46,clamp(houseP.z,-8.66,-7.46),0.20);
    shelf.y += clamp(floor((houseP.y-1.15)/.339),0.,3.)*.339;
    warm += pool(wallN,shelf,.065);
    daylight *= .72;
  }
  vec3 bounceLight = vec3(0.77,0.88,1.0)*daylight*dayFactor + vec3(1.0,0.58,0.245)*warm;
  reflectedLight.indirectDiffuse *= 0.65;
  reflectedLight.indirectDiffuse *= (kitchen || living || suite) ? vec3(.86,.69,.48) : vec3(.98,.84,.67);
  reflectedLight.indirectDiffuse += material.diffuseColor * bounceLight * 0.78;
`;

// Composição linear antes da exposição e da conversão para sRGB.
// O passe só lê a profundidade da câmera principal. As sondas continuam em HDR puro.
export function makeView(renderer, scene, camera, highQuality) {
  const native = () => renderer.render(scene,camera);
  const gl = renderer.getContext();
  if (!highQuality || !renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float')) return native;
  try {
    const samples = gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
    if (!samples || !samples.includes(4)) return native;
  } catch (e) { return native; }

  const target = new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType, samples:4, depthTexture:new THREE.DepthTexture(1,1)
  });
  const screen = new THREE.Scene(), lens = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const shade = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
  const size = new THREE.Vector2();
  const uniforms = {
    beauty:{value:target.texture}, depthMap:{value:target.depthTexture},
    clip:{value:new THREE.Vector2(camera.near,camera.far)}, halfFov:{value:new THREE.Vector2()},
    pixel:{value:new THREE.Vector2()}, occlusion:{value:shade.texture}
  };
  const pass = fragmentShader => new THREE.ShaderMaterial({
    uniforms, depthWrite:false, depthTest:false, fragmentShader,
    vertexShader:`varying vec2 vUv;
      void main() { vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`
  });
  const lighting = pass(estimate), finish = pass(compose);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),lighting);
  screen.add(quad);
  return () => {
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    shade.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2));
    uniforms.pixel.value.set(1/size.x,1/size.y);
    const p = camera.projectionMatrix.elements;
    uniforms.halfFov.value.set(1/p[0],1/p[5]);
    renderer.setRenderTarget(target);
    native();
    renderer.setRenderTarget(shade);
    quad.material = lighting;
    renderer.render(screen,lens);
    renderer.setRenderTarget(null);
    quad.material = finish;
    renderer.render(screen,lens);
  };
}

const reconstruct = `
  varying vec2 vUv;
  uniform sampler2D beauty, depthMap;
  uniform vec2 clip, halfFov, pixel;
  vec3 surface(vec2 uv) {
    float d = texture2D(depthMap,uv).r;
    float z = clip.x * clip.y / (clip.y - d*(clip.y-clip.x));
    return vec3((uv*2.-1.)*halfFov,-1.) * z;
  }
`;

const estimate = reconstruct + `
  void main() {
    vec3 p = surface(vUv);
    vec3 n = normalize(cross(dFdx(p),dFdy(p)));
    float ao = 0.;
    vec3 haze = vec3(0.);
    float angle = fract(dot(gl_FragCoord.xy,vec2(.754877666,.569840296))) * 6.28318;
    vec2 dir = vec2(cos(angle),sin(angle));
    float radius = min(0.075,0.155/(-p.z*halfFov.y));
    vec2 aspect = vec2(pixel.x/pixel.y,1.);
    for(int i=0;i<24;i++) {
      dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
      float t = (float(i)+.65)/24.;
      vec2 sampleUV = vUv + dir*aspect*radius*(.08+.92*t*t);
      vec3 delta = surface(sampleUV) - p;
      float d2 = dot(delta,delta);
      float facing = (dot(n,delta)-0.0015)*inversesqrt(d2+0.00001);
      ao += max(facing-0.085,0.) * max(0.,1.-d2*7.0);
      vec3 glow = texture2D(beauty,vUv+dir*aspect*.046*t*t).rgb;
      haze += clamp(glow-vec3(1.35),0.,4.);
    }
    gl_FragColor = vec4(exp(-ao*.196),haze.r*.005,haze.g*.005,-p.z);
  }
`;

const compose = reconstruct + `
  uniform sampler2D occlusion;
  void main() {
    vec3 color = texture2D(beauty,vUv).rgb;
    float depth = -surface(vUv).z;
    float shade = 0., weight = 0.;
    vec2 glow = vec2(0.);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
      vec4 tap = texture2D(occlusion,vUv+vec2(float(i),float(j))*pixel*2.);
      float w = 1./(1.+abs(depth-tap.a)*38.);
      shade += tap.r*w;
      weight += w;
      glow += tap.gb;
    }
    color *= shade/weight;
    color += glow.rgg/9.;
    vec2 edge = vUv-.5;
    color *= 1.04-.38*dot(edge,edge);
    color = mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,1.12);
    color = pow(max(color,vec3(.0001)),vec3(1.09));
    gl_FragColor = vec4(max(color,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

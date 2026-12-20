import * as THREE from 'three';
import { GRID_STEP, ROAD_WIDTH } from './config.js';

// Ruído contínuo em várias escalas, compartilhado pelo céu e pelo asfalto.
const pixels = new Uint8Array(256 * 256 * 4);
for (let i = 0; i < pixels.length; i++) pixels[i] = Math.random() * 256;
const noise = new THREE.DataTexture(pixels, 256, 256);
noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
noise.magFilter = noise.minFilter = THREE.LinearFilter;
noise.needsUpdate = true;

export function sunset() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { grain: { value: noise }, chaos: { value: 0 }, time: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform sampler2D grain;
      uniform float chaos, time;
      float clouds(vec2 p) {
        float f = 0., a = .52;
        for(int i = 0; i < 6; i++) {
          f += texture2D(grain,p).r*a;
          p = mat2(1.72,1.16,-1.16,1.72)*p;
          a *= .52;
        }
        return f;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(.001,d.y);
        vec3 sun = normalize(vec3(.082,.207,-1.));
        float r = length(d-sun);
        vec3 sky = mix(vec3(1.4,.31,.09),vec3(.085,.18,.315),smoothstep(.04,.48,h));
        sky = mix(sky,vec3(.008,.029,.091),smoothstep(.42,.9,h));
        float f = clouds(d.xz/(h+.025)*.009 + vec2(time*.00011,.0));
        float edge = smoothstep(.36,.57,f)*smoothstep(.02,.23,h);
        vec3 cloud = mix(vec3(1.48,.32,.11),vec3(.045,.053,.096), smoothstep(.34,.69,f+h*.32));
        sky = mix(sky, cloud, edge);
        sky += vec3(1.,.195,.026) * (1.6*exp(-3.6*r) + 3.9*exp(-11.*r))*(1.-edge*.84);
        sky += vec3(6.,4.5,2.6)*(1.-smoothstep(.031,.033,r)) + vec3(2.,.82,.12)*exp(-26.*r);
        sky *= mix(vec3(1.),vec3(1.1,.15,.14),chaos);
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(348, 36, 20), mat);
  dome.renderOrder = 10;
  return dome;
}

// Panorama de luz para os materiais metálicos, com faixas de prédios e janelas.
export function cityEnvironment() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0,0,0,512);
  for (const [at, color] of [[0,'#427ea1'],[.31,'#c6eaff'],[.49,'#ffd6a0'],[.52,'#786058'],[1,'#48536a']]) {
    grad.addColorStop(at, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,1024,512);
  for (let x=0; x<1024; x+=24) {
    const y = 145 + Math.random()*105;
    ctx.fillStyle = '#122336';
    ctx.fillRect(x,y,22,267-y);
    ctx.fillStyle = x%48 ? '#ffbf72' : '#82c3f4';
    for (let i=0; i<12; i++) ctx.fillRect(x+3+5*(i%3),y+10+20*(i%4),3,5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export class WetRoad {
  constructor(scene, city, car, beacon) {
    this.city = city;
    this.car = car;
    this.mirror = new THREE.PerspectiveCamera();
    this.mirror.up.set(0,-1,0);
    this.mirror.layers.set(1);
    // Mantém partículas e as dezenas de pedestres fora da segunda passagem.
    for (const root of [city.group, city.skyDome, car.group, beacon]) {
      root.traverse(o => o.layers.enable(1));
    }
    scene.children.filter(o => o.isLight).forEach(o => o.layers.enable(1));
    city.ground.layers.disable(1);
    city.outer.layers.disable(1);
    this.target = new THREE.WebGLRenderTarget(1,1);
    this.matrix = new THREE.Matrix4();
    this.direction = new THREE.Vector3();
    this.vehicle = new THREE.Vector4();
    this.lights = new THREE.Vector3();

    city.ground.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        grain: { value: noise }, wetMap: { value: this.target.texture },
        reflectedView: { value: this.matrix }, vehicle: { value: this.vehicle },
        lamps: { value: this.lights },
      });
      shader.vertexShader = 'varying vec3 vRoad;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n vRoad = (modelMatrix*vec4(transformed,1.)).xyz;'
      );
      shader.fragmentShader = `
        varying vec3 vRoad;
        uniform sampler2D grain, wetMap;
        uniform mat4 reflectedView;
        uniform vec4 vehicle;
        uniform vec3 lamps;
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 p = vRoad.xz;
        vec2 grid = abs(mod(p+ ${GRID_STEP/2}.0, ${GRID_STEP}.0)-${GRID_STEP/2}.0);
        float road = 1. - smoothstep(${ROAD_WIDTH/2}.0,${ROAD_WIDTH/2}.1,min(grid.x,grid.y));
        vec4 clipPos = reflectedView*vec4(vRoad,1.);
        vec2 screen = clipPos.xy/clipPos.w*.5+.5;
        vec4 a = texture2D(grain,p*.00135);
        vec4 b = texture2D(grain,p*.012);
        vec4 grit = texture2D(grain,p*.096);
        float pool = smoothstep(.31,.68,a.r*.58+b.g*.27+grit.b*.15);
        vec2 ripple = (b.ra-.5)*.55 + (grit.gb-.5)*.95;
        vec2 uv = screen + ripple*vec2(.006,.025)*(1.14-pool*.73);
        vec2 streak = vec2(0.,.007+.018*grit.a)*(1.-.78*pool);
        vec3 reflected = texture2D(wetMap,uv).rgb*.54
          + .23*(texture2D(wetMap,uv-streak).rgb+texture2D(wetMap,uv+streak).rgb);
        float fresnel = pow(1.-abs(normalize(cameraPosition-vRoad).y),3.);
        float wet = (.065+.28*pool+.25*fresnel)*(.14+.86*road);
        outgoingLight *= .59 + .44*grit.r + .19*b.g;
        outgoingLight = mix(outgoingLight,reflected, wet);
        vec2 delta = p-vehicle.xy;
        vec2 local = vec2(dot(delta,vehicle.wz*vec2(-1.,1.)),dot(delta,vehicle.zw));
        float rear = abs(local.x)-.75;
        float front = exp(-.13*local.x*local.x-.048*pow(abs(local.y-6.),2.));
        float red = exp(-5.*rear*rear-.59*pow(abs(local.y+2.35),2.));
        float blue = exp(-4.*rear*rear-.45*pow(abs(local.y+3.3),2.));
        outgoingLight += (lamps.x*front*vec3(.19,.23,.27)
          + lamps.y*red*vec3(.84,.009,.001) + lamps.z*blue*vec3(.01,.55,1.))
          * (.12 + .5*grit.r + .35*pool);
        #include <opaque_fragment>
      `);
    };
  }

  resize(w,h,lowPower) {
    this.lowPower = lowPower;
    this.skip = false;
    const scale = Math.min(lowPower ? .38 : .56, 896/w, 600/h);
    this.target.setSize(Math.ceil(w*scale),Math.ceil(h*scale));
  }

  reflect(renderer,scene,camera) {
    const { mirror, car } = this;
    const light = car.dead ? 0 : Math.max(0,1-car.y*.22);
    this.vehicle.set(car.x,car.z,Math.sin(car.heading),Math.cos(car.heading));
    this.lights.set(light,light*car.tailGlowMat.opacity,car.isNitro ? light : 0);
    // Em aparelhos lentos, mantenha a projeção e a textura do reflexo juntas por dois quadros.
    if (this.skip) {
      this.skip = false;
      return;
    }
    this.skip = this.lowPower;
    mirror.position.copy(camera.position);
    mirror.position.y *= -1;
    camera.getWorldDirection(this.direction);
    this.direction.y *= -1;
    mirror.lookAt(this.direction.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();
    this.matrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.render(scene,mirror);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
  }
}

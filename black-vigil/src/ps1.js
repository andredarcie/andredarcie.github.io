// ps1.js — o "hardware" do PlayStation 1 imitado em WebGL, só com o que o console fazia.
//
//  - quadro de 320x240, 4:3 (fora disso, tarja preta, como na TV);
//  - GTE sem subpixel: o vértice cai em pixel inteiro e a malha "treme";
//  - sem correção de perspectiva: textura afim, que entorta nos polígonos grandes;
//  - u,v em texel inteiro (8 bits na "texture page"), sem filtro e sem mipmap;
//  - luz por vértice (Gouraud) multiplicada pela textura, até 2x de brilho (128 = 1.0);
//  - névoa por vértice ("depth cueing") no lugar do alcance de desenho;
//  - SEM z-buffer: cada polígono é ordenado pela profundidade média (ordering table) e
//    vale inteiro na frente ou atrás, com os erros de ordenação típicos da época;
//    o chão é desenhado antes, numa camada de fundo, como os jogos faziam;
//  - framebuffer de 15 bits com a matriz de dithering 4x4 do GPU;
//  - efeitos de tela só com polígonos semitransparentes (subtrativo B-F e aditivo B+F com Gouraud);
//  - HUD composto no mesmo quadro, com transparência só de 50% (o modo 0.5B+0.5F);
//  - sem antialiasing.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

export const INTERNAL_W = 320;
export const INTERNAL_H = 240;
// o GTE tinha 3 fontes de luz (+ ambiente): o sol e as 2 chamas mais próximas
export const MAX_LIGHTS = 2;
export const DRAW_FAR = 33;

// Uniforms compartilhados por todos os materiais (mesmo objeto {value} em todos).
export const shared = {
  uRes:        { value: new THREE.Vector2(INTERNAL_W, INTERNAL_H) },
  uFogColor:   { value: new THREE.Color(0.12, 0.125, 0.14) },
  uFogNear:    { value: 6 },
  uFogFar:     { value: 31 },
  uAmbient:    { value: new THREE.Color(0.34, 0.35, 0.40) },
  uSunDir:     { value: new THREE.Vector3(-0.45, -0.55, 0.35).normalize() },
  uSunColor:   { value: new THREE.Color(0.36, 0.37, 0.43) },
  uLightPos:   { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3(0, -999, 0)) },
  uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Color(0, 0, 0)) },
  uLightRange: { value: new Array(MAX_LIGHTS).fill(1) },
  uSnap:       { value: 1 },
  uPxScale:    { value: 200 },
  uOTStep:     { value: 0.0625 },
  // "far color" do depth cueing do GTE: a névoa puxa a COR DO VÉRTICE para cá (a textura continua)
  uFogLight:   { value: new THREE.Color(0.36, 0.37, 0.41) },
  // sem recorte no plano próximo: polígono com vértice colado na câmera some inteiro
  uNearKill:   { value: 0.3 },
};

// dither 4x4 do GPU do PS1 + truncamento para 5 bits por canal (usado em cada polígono)
const DITHER = /* glsl */`
float dither4(vec2 p) {
  float x = mod(p.x, 4.0), y = mod(p.y, 4.0);
  vec4 row;
  if (y < 1.0) row = vec4(-4.0, 0.0, -3.0, 1.0);
  else if (y < 2.0) row = vec4(2.0, -2.0, 3.0, -1.0);
  else if (y < 3.0) row = vec4(-3.0, 1.0, -4.0, 0.0);
  else row = vec4(3.0, -1.0, 2.0, -2.0);
  if (x < 1.0) return row.x;
  if (x < 2.0) return row.y;
  if (x < 3.0) return row.z;
  return row.w;
}
vec3 to15(vec3 c, vec2 p) {
  return floor(clamp(c * 255.0 + dither4(floor(p)), 0.0, 255.0) / 8.0) / 31.0;
}
`;

const VERT = /* glsl */`
#define MAX_LIGHTS ${MAX_LIGHTS}
attribute vec3 aTri;
uniform vec2 uRes;
uniform vec3 uAmbient;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uLightPos[MAX_LIGHTS];
uniform vec3 uLightColor[MAX_LIGHTS];
uniform float uLightRange[MAX_LIGHTS];
uniform float uFogNear;
uniform float uFogFar;
uniform float uUnlit;
uniform vec3 uTint;
uniform vec2 uUvOffset;
uniform vec2 uTexSize;
uniform float uSnap;
uniform float uFogMode;
uniform float uOT;
uniform float uOTStep;
uniform float uDepthBias;
uniform vec3 uFogLight;
uniform float uFogAmount;
uniform float uAdditive;
uniform float uNearKill;
varying vec3 vLightW;
varying vec2 vUvA;
varying float vW;
varying float vOTDepth;
varying float vWorldY;
varying float vKill;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldY = wp.y;
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vec3 lit;
  if (uUnlit > 0.5) {
    lit = vec3(1.0);
  } else {
    lit = uAmbient;
    lit += uSunColor * max(dot(n, -uSunDir) * 0.7 + 0.3, 0.0);
    for (int i = 0; i < MAX_LIGHTS; i++) {
      vec3 d = uLightPos[i] - wp.xyz;
      float dist = length(d);
      float att = clamp(1.0 - dist / uLightRange[i], 0.0, 1.0);
      att *= att;
      float nd = max(dot(n, d / max(dist, 0.001)) * 0.75 + 0.25, 0.0);
      lit += uLightColor[i] * att * nd;
    }
  }
#ifdef USE_COLOR
  lit *= color;
#endif
  vec3 light = min(lit * uTint, vec3(2.0));

  vec4 mv = viewMatrix * wp;
  vec4 clip = projectionMatrix * mv;
  if (uSnap > 0.5 && clip.w > 0.0) {
    vec2 grid = uRes * 0.5;
    vec3 ndc = clip.xyz / clip.w;
    ndc.xy = floor(ndc.xy * grid + 0.5) / grid;
    clip.xyz = ndc * clip.w;
  }
  gl_Position = clip;

  // u,v inteiros em texel; textura afim (uv*w interpolado, dividido por w no fragmento)
  vec2 tuv = floor((uv + uUvOffset) * uTexSize + 0.5) / uTexSize;
  vUvA = tuv * clip.w;
  vW = clip.w;

  float fog;
  if (uFogMode > 0.5) fog = 1.0 - smoothstep(-0.02, 0.42, normalize(position).y);
  else fog = clamp((length(mv.xyz) - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  fog *= uFogAmount;
  // depth cueing do GTE: interpola a cor do vértice até a "far color"; depois a textura multiplica
  if (uAdditive > 0.5) light *= (1.0 - fog);
  else light = mix(light, uFogLight, fog);
  // Gouraud afim, como a textura: cor*w interpolada e dividida por w no fragmento
  vLightW = light * clip.w;
  vKill = uNearKill > 0.0 && -mv.z < uNearKill ? 1.0 : 0.0;

  // ordering table: profundidade da média do triângulo, em degraus; igual nos 3 vértices
  if (uOT > 0.5) {
    vec4 cv = viewMatrix * (modelMatrix * vec4(aTri, 1.0));
    float d = max(-cv.z + uDepthBias, 0.06);
    d = (floor(d / uOTStep) + 0.5) * uOTStep;
    vec4 cp = projectionMatrix * vec4(0.0, 0.0, -d, 1.0);
    vOTDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0);
  } else {
    vOTDepth = -1.0;
  }
}
`;

const FRAG = /* glsl */`
uniform sampler2D uMap;
uniform float uAlphaTest;
uniform float uOpacity;
uniform float uClipY;
varying vec3 vLightW;
varying vec2 vUvA;
varying float vW;
varying float vOTDepth;
varying float vWorldY;
varying float vKill;
${DITHER}
void main() {
  if (vKill > 0.0001) discard;
  if (vWorldY < uClipY) discard;
  vec2 uv = vUvA / vW;
  vec4 tex = texture2D(uMap, uv);
  if (tex.a < uAlphaTest) discard;
  vec3 col = tex.rgb * (vLightW / vW);
  // cada polígono sai já dithered e em 15 bits, como o GPU escrevia no framebuffer
  gl_FragColor = vec4(to15(col, gl_FragCoord.xy), tex.a * uOpacity);
  gl_FragDepth = vOTDepth >= 0.0 ? vOTDepth : gl_FragCoord.z;
}
`;

export function makeMat(map, o = {}) {
  const img = map.image || { width: 64, height: 64 };
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uRes: shared.uRes,
      uFogColor: shared.uFogColor,
      uFogNear: shared.uFogNear,
      uFogFar: shared.uFogFar,
      uAmbient: shared.uAmbient,
      uSunDir: shared.uSunDir,
      uSunColor: shared.uSunColor,
      uLightPos: shared.uLightPos,
      uLightColor: shared.uLightColor,
      uLightRange: shared.uLightRange,
      uSnap: shared.uSnap,
      uOTStep: shared.uOTStep,
      uFogLight: shared.uFogLight,
      uNearKill: shared.uNearKill,
      uMap: { value: map },
      uTexSize: { value: new THREE.Vector2(img.width, img.height) },
      uUnlit: { value: o.unlit ? 1 : 0 },
      uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) },
      uUvOffset: { value: new THREE.Vector2(0, 0) },
      uAlphaTest: { value: o.alphaTest ?? 0.5 },
      uFogAmount: { value: o.fog ?? 1 },
      uFogMode: { value: o.fogMode ?? 0 },
      uOpacity: { value: o.opacity ?? 1 },
      uAdditive: { value: o.additive ? 1 : 0 },
      uOT: { value: o.ot === false ? 0 : 1 },
      uDepthBias: { value: o.depthBias ?? 0 },
      uClipY: { value: -1e5 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: true,
    side: o.side ?? THREE.FrontSide,
    transparent: !!(o.additive || o.transparent),
    depthTest: o.depthTest ?? true,
    depthWrite: o.depthWrite ?? (o.depthTest === false ? false : !(o.additive || o.transparent)),
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  if (o.polygonOffset) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -4;
  }
  return m;
}

// Partículas = sprites quadrados sem textura, como o PS1 desenhava sangue e faísca.
const PVERT = /* glsl */`
uniform vec2 uRes;
uniform float uPxScale;
uniform float uFogNear;
uniform float uFogFar;
uniform float uSnap;
uniform float uNearKill;
uniform vec3 uFogColor;
uniform float uAdditive;
attribute float size;
varying vec3 vCol;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec4 clip = projectionMatrix * mv;
  if (uSnap > 0.5 && clip.w > 0.0) {
    vec2 grid = uRes * 0.5;
    vec3 ndc = clip.xyz / clip.w;
    ndc.xy = floor(ndc.xy * grid + 0.5) / grid;
    clip.xyz = ndc * clip.w;
  }
  gl_Position = clip;
  // sprite colado na câmera é descartado, como os polígonos
  bool near = uNearKill > 0.0 && -mv.z < uNearKill;
  gl_PointSize = size <= 0.0 || near ? 0.0 : max(1.0, floor(size * uPxScale / max(-mv.z, 0.05) + 0.5));
  // sprite sem textura: o depth cueing age direto na cor
  float fog = clamp((length(mv.xyz) - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  vCol = uAdditive > 0.5 ? color * (1.0 - fog) : mix(color, uFogColor, fog);
}
`;
const PFRAG = /* glsl */`
varying vec3 vCol;
${DITHER}
void main() {
  gl_FragColor = vec4(to15(vCol, gl_FragCoord.xy), 1.0);
}
`;

export function makePointsMat(additive = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRes: shared.uRes,
      uPxScale: shared.uPxScale,
      uFogNear: shared.uFogNear,
      uFogFar: shared.uFogFar,
      uFogColor: shared.uFogColor,
      uSnap: shared.uSnap,
      uNearKill: shared.uNearKill,
      uAdditive: { value: additive ? 1 : 0 },
    },
    vertexShader: PVERT,
    fragmentShader: PFRAG,
    vertexColors: true,
    transparent: additive,
    depthWrite: !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

// Saída: o framebuffer de 15 bits vai para a tela com os polígonos de tela cheia e o HUD.
const POST_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const POST_FRAG = /* glsl */`
uniform sampler2D tDiffuse;
uniform sampler2D tHud;
uniform vec2 uRes;
uniform vec3 uSub;
uniform float uVig;
varying vec2 vUv;
${DITHER}
void main() {
  vec2 px = floor(vUv * uRes);
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  // polígono subtrativo (B-F) de tela cheia, sem textura nem dither: escurecer, tingir de vermelho
  c = floor(max(c - floor(uSub * 31.0 + 0.5) / 31.0, 0.0) * 31.0 + 0.5) / 31.0;
  // quatro faixas aditivas (B+F) com Gouraud nas bordas (Gouraud é dithered): vinheta de vida baixa
  float e = min(min(px.x, uRes.x - 1.0 - px.x), min(px.y, uRes.y - 1.0 - px.y));
  float v = uVig * clamp(1.0 - e / 44.0, 0.0, 1.0) * 0.45;
  if (v > 0.0) c.r = min(1.0, c.r + to15(vec3(v), px).r);
  // HUD: sprites opacos ou a 50%, sem dither
  vec4 h = texture2D(tHud, vUv);
  float a = h.a < 0.25 ? 0.0 : (h.a < 0.9 ? 0.5 : 1.0);
  c = mix(c, floor(h.rgb * 31.0 + 0.5) / 31.0, a);
  gl_FragColor = vec4(floor(c * 31.0 + 0.5) / 31.0, 1.0);
}
`;

export class PS1Renderer {
  constructor(canvas, hudCanvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.setSize(INTERNAL_W, INTERNAL_H, false);
    // framebuffer de 15 bits (RGB5_A1, o mesmo formato da VRAM do PS1): as transparências
    // somam e misturam já em 5 bits por canal, com o mesmo arredondamento grosseiro
    this.rt = new THREE.WebGLRenderTarget(INTERNAL_W, INTERNAL_H, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      type: THREE.UnsignedShort5551Type,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.hudTex = new THREE.CanvasTexture(hudCanvas);
    this.hudTex.minFilter = this.hudTex.magFilter = THREE.NearestFilter;
    this.hudTex.generateMipmaps = false;
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.post = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.rt.texture },
        tHud: { value: this.hudTex },
        uRes: { value: new THREE.Vector2(INTERNAL_W, INTERNAL_H) },
        uSub: { value: new THREE.Vector3(0, 0, 0) },
        uVig: { value: 0 },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.w = INTERNAL_W;
    this.h = INTERNAL_H;
    this.tris = 0;
  }

  // tela cheia (pedido do André, mesmo o PS1 sendo 4:3): 240 linhas sempre, e a largura
  // acompanha a proporção da tela, para não esticar nem deixar tarja
  resize(camera) {
    const aspect = Math.max(0.5, window.innerWidth / Math.max(1, window.innerHeight));
    this.h = INTERNAL_H;
    this.w = Math.max(160, Math.round(INTERNAL_H * aspect));
    this.renderer.setSize(this.w, this.h, false);
    this.rt.setSize(this.w, this.h);
    shared.uRes.value.set(this.w, this.h);
    this.post.uniforms.uRes.value.set(this.w, this.h);
    this.canvas.style.width = '100vw';
    this.canvas.style.height = '100vh';
    if (camera) {
      camera.aspect = this.w / this.h;
      camera.updateProjectionMatrix();
      shared.uPxScale.value = this.h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    }
  }

  // o canvas do HUD mudou de tamanho: textura nova (a anterior tem o tamanho travado)
  rebindHud(hudCanvas) {
    this.hudTex.dispose();
    this.hudTex = new THREE.CanvasTexture(hudCanvas);
    this.hudTex.minFilter = this.hudTex.magFilter = THREE.NearestFilter;
    this.hudTex.generateMipmaps = false;
    this.post.uniforms.tHud.value = this.hudTex;
  }

  // camada 3 = céu e horizonte; 2 = chão (desenhado primeiro, como fundo); 0 = o resto, ordenado
  // por polígono; 1 = braços e espada, sempre por cima.
  render(scene, camera) {
    const r = this.renderer;
    r.info.reset();
    r.setRenderTarget(this.rt);
    r.setClearColor(shared.uFogColor.value, 1);
    r.clear(true, true, true);
    camera.far = 420; camera.updateProjectionMatrix();
    camera.layers.set(3);
    r.render(scene, camera);
    r.clearDepth();
    camera.far = DRAW_FAR; camera.updateProjectionMatrix();
    // o chão era subdividido perto da câmera pelos motores da época, então ele não some;
    // os objetos sim: polígono com vértice colado na câmera é descartado inteiro
    shared.uNearKill.value = 0;
    camera.layers.set(2);
    r.render(scene, camera);
    // sem limpar a profundidade: o chão já gravou a dele e esconde o que fica atrás/embaixo
    shared.uNearKill.value = 0.3;
    camera.layers.set(0);
    r.render(scene, camera);
    r.clearDepth();
    // braços e espada: ficam a 0,3–0,6 m da câmera, então não sofrem o descarte do plano próximo
    shared.uOTStep.value = 0.004;
    shared.uNearKill.value = 0;
    camera.layers.set(1);
    r.render(scene, camera);
    shared.uOTStep.value = 0.0625;
    shared.uNearKill.value = 0.3;
    camera.layers.set(0);
    this.tris = r.info.render.triangles;
    this.calls = r.info.render.calls;
    this.hudTex.needsUpdate = true;
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
  }
}

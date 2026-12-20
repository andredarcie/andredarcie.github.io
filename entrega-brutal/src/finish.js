import * as THREE from 'three';

const fullScreen = `
  varying vec2 screen;
  void main(){
    screen=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`;

const sampleHighlights = `
  varying vec2 screen;
  uniform sampler2D frame;
  uniform vec2 stepUV;
  vec3 highlight(vec2 p) {
    vec3 c=texture2D(frame,p).rgb;
    return min(c,vec3(6.))*smoothstep(.66,1.54,max(max(c.r,c.g),c.b));
  }
  void main() {
    vec2 d = stepUV;
    vec3 c = highlight(screen-d) + highlight(screen+d)
      + highlight(screen+vec2(d.x,-d.y)) + highlight(screen+vec2(-d.x,d.y));
    gl_FragColor = vec4(c*.25,1.);
  }`;

const diffuse = `
  uniform sampler2D image;
  uniform vec2 offset;
  varying vec2 screen;
  void main(){
    vec3 sum=texture2D(image,screen).rgb*.196;
    for(int i=1;i<=4;i++){
      vec2 d=offset*(float(i)*2.-.5);
      sum+=(texture2D(image,screen-d).rgb+texture2D(image,screen+d).rgb)
          *(.18*exp(-.165*float(i*i)));
    }
    gl_FragColor=vec4(sum,1.);
  }`;

const composite = `
  uniform sampler2D frame, glow;
  uniform float rush;
  varying vec2 screen;
  void main(){
    vec2 v=screen-vec2(.5,.58);
    float edge=smoothstep(.11,.58,dot(v,v));
    vec3 rgb=texture2D(frame,screen).rgb;
    if (rush>.01 && edge>.001) {
      vec2 smear=v*edge*rush*.011;
      for(int i=1;i<=4;i++) rgb+=texture2D(frame,screen-float(i)*smear).rgb;
      rgb*=.2;
    }
    vec3 halo=texture2D(glow,screen).rgb;
    float warm=smoothstep(.07,.8,rgb.r);
    rgb*=mix(vec3(.77,1.,1.11),vec3(1.1,.95,.86),warm);
    rgb+=halo*.29;
    float y=dot(rgb,vec3(.2126,.7152,.0722));
    rgb=max(vec3(0.),mix(vec3(y),rgb,1.11));
    gl_FragColor=vec4(rgb,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// A cena fica linear até a composição. As luzes são filtradas a 1/4 da resolução.
// GPUs sem suporte ao alvo HDR usam a saída direta do Three.
export class Finish {
  constructor(renderer, mobile) {
    this.enabled = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
    if (!this.enabled) return;
    const gl = renderer.getContext();
    const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    this.frame = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:!mobile && samples?.length ? 2 : 0});
    this.a = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
    this.b = this.a.clone();
    const frame = {value:this.frame.texture};
    const pass = (fragmentShader,uniforms) => new THREE.ShaderMaterial({
      vertexShader:fullScreen,fragmentShader,uniforms,depthTest:false,depthWrite:false,
    });
    this.highlights = pass(sampleHighlights,{frame,stepUV:{value:new THREE.Vector2()}});
    this.horizontal = pass(diffuse,{image:{value:this.a.texture},offset:{value:new THREE.Vector2()}});
    this.vertical = pass(diffuse,{image:{value:this.b.texture},offset:{value:new THREE.Vector2()}});
    this.final = pass(composite,{frame,glow:{value:this.a.texture},rush:{value:0}});
    this.camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.final);
    this.quad.frustumCulled = false;
  }

  resize(w,h) {
    if (!this.enabled) return;
    const width = Math.ceil(w/4), height = Math.ceil(h/4);
    this.frame.setSize(w,h);
    this.a.setSize(width,height);
    this.b.setSize(width,height);
    this.highlights.uniforms.stepUV.value.set(1/w,1/h);
    this.horizontal.uniforms.offset.value.set(1/width,0);
    this.vertical.uniforms.offset.value.set(0,1/height);
  }

  render(renderer,scene,camera,car) {
    if (!this.enabled) {
      renderer.render(scene,camera);
      return;
    }
    renderer.setRenderTarget(this.frame);
    renderer.render(scene,camera);
    this.final.uniforms.rush.value = car.isNitro ? 1 : Math.min(.5,car.speed/100);
    this.pass(renderer,this.highlights,this.a);
    this.pass(renderer,this.horizontal,this.b);
    this.pass(renderer,this.vertical,this.a);
    this.pass(renderer,this.final,null);
  }

  pass(renderer,material,target) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.quad,this.camera);
  }
}

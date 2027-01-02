import {
  AdditiveBlending,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { SUN } from './sky';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** HDR frame, wide bloom, sun shafts, zoom blur and the final grade. */
export class Post {
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new Scene();
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly hdr: WebGLRenderTarget;
  private readonly chain: WebGLRenderTarget[];
  private readonly rays: WebGLRenderTarget;
  private readonly down: ShaderMaterial;
  private readonly up: ShaderMaterial;
  private readonly shafts: ShaderMaterial;
  private readonly final: ShaderMaterial;
  private readonly sun = new Vector3();
  readonly fx = { blur: 0, flash: 0, exposure: 1, aberration: 0 };

  constructor(private readonly renderer: WebGLRenderer, low: boolean) {
    const rt = (samples = 0, depth = false) =>
      new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples, depthBuffer: depth, minFilter: LinearFilter, magFilter: LinearFilter });
    this.hdr = rt(low ? 2 : 4, true);
    this.chain = Array.from({ length: 6 }, () => rt());
    this.rays = rt();
    const mat = (fragmentShader: string, uniforms: Record<string, unknown>) =>
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
      });
    this.down = mat(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
       vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.85,2.4,l); c/=1.+l*.06; } return c; }
       void main(){ vec3 c=s(vec2(0.))*.25; c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125; c+=(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625; gl_FragColor=vec4(c,1.); }`,
      { t: null, px: new Vector2(), first: 0 },
    );
    this.up = mat(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k;
       void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=texture2D(t,vUv+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(c*k,1.); }`,
      { t: null, px: new Vector2(), k: 0.9 },
    );
    this.up.blending = AdditiveBlending;
    this.up.transparent = true;
    this.shafts = mat(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 sun; uniform float on;
       void main(){ vec2 d=(sun-vUv)/${low ? '18' : '36'}.; vec2 uv=vUv; vec3 c=vec3(0.); float w=1.; float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); uv+=d*j;
         for(int i=0;i<${low ? 18 : 36};i++){ c+=texture2D(t,uv).rgb*w; w*=${low ? '.90' : '.95'}; uv+=d; } gl_FragColor=vec4(c*on/${low ? '18' : '36'}.,1.); }`,
      { t: null, sun: new Vector2(), on: 0 },
    );
    this.final = mat(
      `varying vec2 vUv; uniform sampler2D t,bloom,rays; uniform float blur,flash,exposure,ab,time,aspect; uniform vec2 centre;
       vec3 film(vec3 x){ x*=.62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
       void main(){
         vec2 d=vUv-centre; vec3 c;
         if(blur>.002){ c=vec3(0.); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
           for(int i=0;i<12;i++){ float s=(float(i)+j)/12.; c+=min(texture2D(t,vUv-d*s*blur).rgb,vec3(20.)); } c/=12.; }
         else if(ab>.0005){ c=vec3(texture2D(t,vUv-d*ab).r,texture2D(t,vUv).g,texture2D(t,vUv+d*ab).b); }
         else c=texture2D(t,vUv).rgb;
         c+=texture2D(bloom,vUv).rgb*.115; c+=texture2D(rays,vUv).rgb*vec3(.9,.72,.52)*.62;
         c*=exposure; c+=flash*vec3(1.6,1.15,.75);
         c=film(c);
         float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.13);
         c=mix(c,c*c*(3.-2.*c),.28); c+=vec3(-.004,.006,.012)*(1.-l);
         vec2 v=d*vec2(min(aspect,1.3),1.); c*=1.-dot(v,v)*.42;
         c=pow(max(c,0.),vec3(1./2.2));
         c+=(fract(sin(dot(gl_FragCoord.xy+time*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;
         gl_FragColor=vec4(c,1.);
       }`,
      { t: null, bloom: null, rays: null, blur: 0, flash: 0, exposure: 1, ab: 0, time: 0, aspect: 1, centre: new Vector2(0.5, 0.5) },
    );
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  size(w: number, h: number) {
    this.hdr.setSize(w, h);
    this.chain.forEach((r, i) => r.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.rays.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    this.final.uniforms['aspect'].value = w / h;
  }

  private pass(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  render(scene: Scene, camera: PerspectiveCamera, time: number) {
    const r = this.renderer;
    r.setRenderTarget(this.hdr);
    r.render(scene, camera);
    let src = this.hdr;
    this.chain.forEach((target, i) => {
      const u = this.down.uniforms;
      u['t'].value = src.texture;
      u['px'].value.set(1 / src.width, 1 / src.height);
      u['first'].value = i === 0 ? 1 : 0;
      this.pass(this.down, target);
      src = target;
    });
    this.sun.copy(SUN).multiplyScalar(1000).add(camera.position).project(camera);
    const front = this.sun.z < 1 ? 1 : 0;
    const su = this.shafts.uniforms;
    su['t'].value = this.chain[2].texture;
    su['sun'].value.set(this.sun.x * 0.5 + 0.5, this.sun.y * 0.5 + 0.5);
    su['on'].value = front * Math.max(0, 1 - Math.max(0, Math.hypot(this.sun.x, this.sun.y) - 0.9));
    this.pass(this.shafts, this.rays);

    // Walk back up, adding each level onto the sharper one.
    for (let i = this.chain.length - 1; i > 0; i--) {
      const a = this.chain[i];
      const b = this.chain[i - 1];
      const u = this.up.uniforms;
      u['t'].value = a.texture;
      u['px'].value.set(1 / a.width, 1 / a.height);
      r.autoClear = false;
      this.pass(this.up, b);
      r.autoClear = true;
    }
    const u = this.final.uniforms;
    u['t'].value = this.hdr.texture;
    u['bloom'].value = this.chain[0].texture;
    u['rays'].value = this.rays.texture;
    u['blur'].value = this.fx.blur;
    u['flash'].value = this.fx.flash;
    u['exposure'].value = this.fx.exposure;
    u['ab'].value = this.fx.aberration;
    u['time'].value = time % 10;
    this.pass(this.final, null);
  }
}

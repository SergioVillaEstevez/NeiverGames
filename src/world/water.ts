import { CircleGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector3, Vector4 } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { SUN } from './sky';
import { random } from './math';

export const MAX_RINGS = 16;

/** Tiling height noise with its slope, packed as (dx, dy, height). */
function noiseTexture(): DataTexture {
  const n = 256;
  const h = new Float32Array(n * n);
  const rnd = random(5);
  for (let oct = 8, amp = 1; oct <= 128; oct *= 2, amp *= 0.55) {
    const g = Float32Array.from({ length: oct * oct }, () => rnd());
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * oct;
        const fy = (y / n) * oct;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const s = (v: number) => v * v * (3 - 2 * v);
        const u = s(fx - x0);
        const v = s(fy - y0);
        const at = (i: number, j: number) => g[((j % oct) * oct) + (i % oct)];
        h[y * n + x] += amp * ((at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v);
      }
  }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
      const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      data.set([128 + dx * 420, 128 + dy * 420, h[i] * 115, 255], i * 4);
    }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export interface Water {
  mesh: Reflector;
  uniforms: ShaderMaterial['uniforms'];
  ring: (x: number, z: number, t: number, amp: number) => void;
}

/** A few centimetres of water over salt: an almost perfect mirror that impacts can break. */
export function createWater(width: number, height: number, low: boolean): Water {
  const rings = Array.from({ length: MAX_RINGS }, () => new Vector4(0, 0, -99, 0));
  const mesh = new Reflector(new CircleGeometry(1400, 64), {
    textureWidth: width,
    textureHeight: height,
    clipBias: 0.002,
    multisample: low ? 0 : 2,
    shader: {
      name: 'SaltMirror',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        tNoise: { value: null },
        uTime: { value: 0 },
        uRings: { value: rings },
        uSun: { value: new Vector3() },
      },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUvP; varying vec3 vW;
        void main(){ vUvP=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
        uniform sampler2D tDiffuse,tNoise; uniform float uTime; uniform vec4 uRings[${MAX_RINGS}]; uniform vec3 uSun; varying vec4 vUvP; varying vec3 vW;
        vec2 cell(vec2 p){ vec2 i=floor(p), f=fract(p); float a=9., b=9.;
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=fract(sin(vec2(dot(i+g,vec2(127.1,311.7)),dot(i+g,vec2(269.5,183.3))))*43758.5453)*.7+.15;
            float d=length(g+o-f); if(d<a){b=a;a=d;} else if(d<b) b=d; } return vec2(a,b); }
        void main(){
          vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
          vec2 p=vW.xz;
          vec3 n1=texture2D(tNoise,p*.021+uTime*vec2(.010,.006)).xyz-.5, n2=texture2D(tNoise,p*.083-uTime*vec2(.017,.011)).xyz-.5;
          float fade=1./(1.+dist*.016);
          vec2 slope=(n1.xy*.55+n2.xy*.5)*fade*.55;
          float foam=0.;
          for(int i=0;i<${MAX_RINGS};i++){ vec4 r=uRings[i]; float a=uTime-r.z; if(a<0.||a>3.2) continue;
            vec2 dv=p-r.xy; float d=length(dv)+.001; float R=a*34./(1.+a*.55);
            float env=exp(-a*2.3)*min(r.w,1.3); float x=(d-R)/(2.2+a*3.);
            float g=exp(-x*x); slope+=dv/d*sin(x*3.4)*g*env*1.15;
            foam+=(g*smoothstep(.25,.9,g)*.9+exp(-d*d/(14.+a*60.))*.5)*env; }
          float cosT=clamp(V.y,0.,1.);
          vec2 uv=vUvP.xy/vUvP.w; vec2 off=slope*vec2(.11,.20);
          vec3 refl=texture2D(tDiffuse,uv+off).rgb*.5+texture2D(tDiffuse,uv+off*1.5+vec2(0.,.004)).rgb*.3+texture2D(tDiffuse,uv+off*.6-vec2(0.,.007)).rgb*.2;
          vec2 c=cell(p*.17); float ridge=smoothstep(.075,.0,c.y-c.x)*smoothstep(95.,15.,dist)*(.25+.75*smoothstep(.35,.6,texture2D(tNoise,p*.012).z*1.3));
          float grain=texture2D(tNoise,p*.31).z;
          float F=.30+.70*pow(1.-cosT,2.2); F*=1.-ridge*(.16+.25*grain);
          vec3 salt=vec3(.30,.30,.29)*(.55+.6*grain)+vec3(.55,.30,.14)*ridge*.35;
          vec3 deep=mix(vec3(.018,.085,.10),salt,.38+ridge*.4);
          vec3 col=mix(deep,refl*vec3(.92,.96,.97),F);
          vec3 H=normalize(V+uSun); float sp=pow(max(dot(normalize(vec3(-slope.x*2.,1.,-slope.y*2.)),H),0.),420.); col+=vec3(9.,4.6,1.7)*sp;
          float ft=texture2D(tNoise,p*.13+slope*.4).z*1.5*texture2D(tNoise,p*.5).z*1.6;
          foam=clamp(foam*smoothstep(.25,1.,ft+foam*.35),0.,1.);
          col=mix(col,vec3(1.05,.92,.80),foam*.85);
          gl_FragColor=vec4(col,1.);
        }`,
    },
  });
  mesh.rotation.x = -Math.PI / 2;
  const uniforms = (mesh.material as ShaderMaterial).uniforms;
  uniforms['tNoise'].value = noiseTexture();
  uniforms['uRings'].value = rings;
  uniforms['uSun'].value = SUN;
  let next = 0;
  return {
    mesh,
    uniforms,
    ring: (x, z, t, amp) => rings[next++ % MAX_RINGS].set(x, z, t, amp),
  };
}

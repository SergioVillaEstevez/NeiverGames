import {
  BackSide,
  BoxGeometry,
  Color,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

export const SUN = new Vector3(-0.3, 0.115, -1).normalize();

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=.5, s=0.; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<7;i++){ s+=a*vnoise(p); p=m*p*2.03+17.1; a*=.5; } return s; }
  float billow(vec2 p){ float a=.5, s=0.; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<7;i++){ s+=a*(1.-abs(2.*vnoise(p)-1.)); p=m*p*2.07+9.7; a*=.5; } return s; }
`;

const SKY = /* glsl */ `
  uniform vec3 uSun;
  ${NOISE}
  float bank(vec2 p, float top){ 
    vec2 w = vec2(fbm(p*1.3), fbm(p*1.3+7.))*.5;
    return billow(p*1.15 + w)*.95 + fbm(p*.45+3.)*.55 - top;
  }
  vec3 sky(vec3 d){
    float el = max(d.y, 0.);
    float sd = max(dot(d, uSun), 0.);
    float az = atan(d.x, -d.z);
    float saz = atan(uSun.x, -uSun.z);
    float side = exp(-pow((az-saz)*1.75, 2.)) * exp(-el*1.5);
    vec3 col = mix(vec3(.010,.050,.078), vec3(.035,.190,.245), pow(1.-el, 3.5));
    vec3 hor = mix(vec3(.17,.42,.46), vec3(1.75,.70,.20), side);
    col = mix(col, hor, pow(1.-el, 10.)*.95);
    col += vec3(1.9,.62,.14)*pow(sd, 14.)*.35 + vec3(2.6,1.3,.5)*pow(sd, 90.)*.8;

    // High wisps, lit from below.
    vec2 q = d.xz/(d.y+.16);
    float ci = smoothstep(.48,.9, fbm(q*vec2(.55,1.5)+4.)) * smoothstep(.1,.45,el);
    col = mix(col, mix(vec3(.16,.34,.38), vec3(1.7,.46,.20), side*.95), ci*.6);

    // Storm front: towering cumulus with a burning edge towards the sun.
    for(int l=0;l<2;l++){
      float fl = float(l);
      vec2 p = vec2(az*(2.1+fl*1.6)+fl*13.+2., el*(4.2+fl*3.));
      float top = .50 + el*(1.55+fl*1.9) - .30*smoothstep(.15,1.5,abs(az-saz+.02)) + fl*.06;
      float n = bank(p, top);
      vec2 ld = normalize(vec2(saz-az, uSun.y-el)+1e-4);
      float n2 = bank(p+ld*.16, top);
      float m = smoothstep(.0,.16,n);
      float lit = clamp(.42+(n-n2)*2.6, 0., 1.);
      vec3 shade = mix(vec3(.012,.058,.080), vec3(.16,.060,.055), side*.8);
      vec3 light = mix(vec3(.24,.50,.53), vec3(2.9,.95,.26), side);
      vec3 c = mix(shade, light, lit*lit);
      c += light*smoothstep(.14,.0,n)*1.0*(side+.12);
      c = mix(c, hor, pow(1.-el,20.)*.7);
      col = mix(col, c, m*(1.-fl*.12));
    }
    return max(col, 0.);
  }
`;

function quad(fragmentShader: string, uniforms: ShaderMaterial['uniforms']) {
  const scene = new Scene();
  scene.add(
    new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    ),
  );
  return scene;
}

export interface Sky {
  mesh: Mesh;
  environment: Texture;
  uniforms: ShaderMaterial['uniforms'];
}

/** The sky is drawn once into two textures: the part we look at in detail, and the rest small. */
export function createSky(renderer: WebGLRenderer, low: boolean): Sky {
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bake = (w: number, h: number, range: Vector4) => {
    const rt = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false });
    const scene = quad(
      `varying vec2 vUv; uniform vec4 uRange; ${SKY}
       void main(){ float az=mix(uRange.x,uRange.y,vUv.x), el=mix(uRange.z,uRange.w,vUv.y);
         gl_FragColor=vec4(sky(vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el))),1.); }`,
      { uSun: { value: SUN }, uRange: { value: range } },
    );
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    return rt.texture;
  };
  const front = new Vector4(-1.15, 1.15, -0.02, 0.95);
  const full = new Vector4(-Math.PI, Math.PI, -0.02, Math.PI / 2);
  const s = low ? 0.5 : 1;
  const uniforms = {
    tFront: { value: bake(2048 * s, 1024 * s, front) },
    tFull: { value: bake(768, 256, full) },
    uFront: { value: front },
    uFull: { value: full },
    uSun: { value: SUN },
    uTime: { value: 0 },
  };
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir; uniform sampler2D tFront,tFull; uniform vec4 uFront,uFull; uniform vec3 uSun; 
      ${NOISE}
      void main(){
        vec3 d=normalize(vDir);
        float az=atan(d.x,-d.z), el=asin(clamp(d.y,-1.,1.));
        vec2 a=vec2((az-uFront.x)/(uFront.y-uFront.x), (el-uFront.z)/(uFront.w-uFront.z));
        vec2 b=vec2((az-uFull.x)/(uFull.y-uFull.x), (el-uFull.z)/(uFull.w-uFull.z));
        float inside=smoothstep(0.,.06,a.x)*smoothstep(1.,.94,a.x)*smoothstep(1.,.92,a.y);
        vec3 c=mix(texture2D(tFull,clamp(b,0.,1.)).rgb, texture2D(tFront,clamp(a,0.,1.)).rgb, inside);

        // Ringed giant hanging over the storm.
        vec3 P=normalize(vec3(.44,.47,-1.)); vec3 R=normalize(cross(P,vec3(0,1,0))), U=cross(R,P);
        vec2 p=vec2(dot(d,R),dot(d,U))/.17; float fr=step(0.,dot(d,P));
        mat2 tilt=mat2(.93,-.36,.36,.93); vec2 q=tilt*p;
        float r=length(p); float disc=smoothstep(1.,.985,r)*fr;
        vec3 N=vec3(p,sqrt(max(0.,1.-r*r)));
        float lit=smoothstep(-.25,.9,dot(N,normalize(vec3(-.75,-.55,.35))));
        float band=.75+.25*sin(q.y*17.+fbm(q*vec2(1.5,7.))*5.);
        vec3 pc=mix(vec3(.03,.10,.125),mix(vec3(1.15,.55,.26),vec3(1.25,.86,.55),band)*band,lit);
        float cloud=smoothstep(.10,.75,dot(c,vec3(.3,.5,.2)));
        float haze=mix(.95,.25,cloud);
        float rr=length(q*vec2(1.,4.2)); float ring=smoothstep(1.35,1.4,rr)*smoothstep(2.25,2.2,rr)*(.55+.45*sin(rr*34.))*fr;
        ring*=1.-disc*step(0.,q.y);
        c=mix(c,pc,disc*haze); c=mix(c,vec3(1.1,.78,.52)*.8,ring*haze*.7);

        float sd=dot(d,uSun); c+=vec3(34.,20.,8.)*smoothstep(.99925,.99945,sd);
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  // Reflections get the sky plus big studio lights behind the camera.
  const envScene = new Scene();
  const envSky = new Mesh(new SphereGeometry(50, 32, 16), material.clone());
  (envSky.material as ShaderMaterial).vertexShader =
    'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  (envSky.material as ShaderMaterial).uniforms = uniforms;
  envScene.add(envSky);
  const panel = (color: string, power: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new Mesh(new BoxGeometry(w, h, 0.2), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  panel('#fff0d8', 8, -16, 19, 18, 22, 4);
  panel('#ffd9ae', 5, 20, 7, 18, 3, 12);
  panel('#ffe9c8', 9, 2, 12, 24, 44, 1.6);
  panel('#ff9a52', 2.6, -4, 2.5, 26, 50, 3);
  panel('#9fdde4', 1.5, 0, 25, 14, 50, 9);
  panel('#7fe3ee', 3, 26, 5, -4, 3, 20);
  panel('#0b2a33', 1, 0, -14, 0, 60, 60);
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(envScene, 0.01, 0.1, 100).texture;
  pmrem.dispose();
  return { mesh, environment, uniforms };
}

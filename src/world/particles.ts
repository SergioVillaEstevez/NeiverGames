import {
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';

export const DROP = 0;
export const MIST = 1;
export const EMBER = 2;
export const SMOKE = 3;

/** Ring buffer of ballistic sprites; all motion after the launch happens in the vertex shader. */
export class Particles {
  readonly mesh: Mesh;
  readonly uniforms: ShaderMaterial['uniforms'];
  private next = 0;
  private dirty = false;
  private readonly pos: InstancedBufferAttribute;
  private readonly vel: InstancedBufferAttribute;
  private readonly info: InstancedBufferAttribute;

  constructor(private readonly count: number) {
    const g = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1, 1);
    g.index = plane.index;
    g.setAttribute('position', plane.getAttribute('position'));
    const attr = (size: number) => {
      const a = new InstancedBufferAttribute(new Float32Array(count * size), size);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.pos = attr(4);
    this.vel = attr(4);
    this.info = attr(3);
    for (let i = 0; i < count; i++) this.info.setX(i, -999);
    g.setAttribute('aPos', this.pos);
    g.setAttribute('aVel', this.vel);
    g.setAttribute('aInfo', this.info);
    g.instanceCount = count;
    this.uniforms = { uTime: { value: 0 }, uSunView: { value: new Vector3() } };
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 aPos, aVel; attribute vec3 aInfo; uniform float uTime;
        varying vec2 vP; varying float vK, vType, vSeed, vUp;
        void main(){
          float age=uTime-aInfo.x, k=age/aInfo.y; vK=k; vType=aInfo.z; vSeed=aPos.w; vP=position.xy*2.;
          if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float size=aVel.w, grav=vType<.5?30.:vType<1.5?7.:vType<2.5?3.:-1.5;
          float drag=vType<.5?.25:vType<1.5?2.6:vType<2.5?1.2:1.4;
          float e=(1.-exp(-drag*age))/drag;
          vec3 p=aPos.xyz+aVel.xyz*e; p.y-=.5*grav*age*age*(vType<1.5&&vType>.5?.35:1.);
          if(vType>1.5&&vType<2.5) p+=vec3(sin(age*3.+vSeed*40.),cos(age*2.3+vSeed*20.),sin(age*2.7+vSeed*9.))*.5;
          vec3 vel=aVel.xyz*exp(-drag*age)-vec3(0.,grav*age,0.);
          vUp=clamp(p.y*.06,0.,1.);
          vec4 mv=viewMatrix*vec4(p,1.);
          vec2 q=position.xy;
          if(vType<.5||(vType>1.5&&vType<2.5)){
            vec2 dir=(viewMatrix*vec4(vel,0.)).xy; float sp=length(dir); dir=sp>.01?dir/sp:vec2(0.,1.);
            float st=vType<.5?min(1.+sp*.10,5.):1.+min(sp*.08,3.);
            q=dir*q.y*st+vec2(-dir.y,dir.x)*q.x; q*=size*(1.-k*.35);
          } else { float a=vSeed*6.28+age*(vSeed-.5)*1.2; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q*size*(.45+1.5*sqrt(k)); }
          mv.xy+=q;
          if(p.y<-.3&&vType<.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying vec2 vP; varying float vK, vType, vSeed, vUp;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float r=length(vP);
          if(vType<.5){ float a=smoothstep(1.,.15,r)*(1.-vK*vK)*.95; gl_FragColor=vec4(mix(vec3(.95,.72,.50),vec3(1.5,1.25,1.0),vSeed)*a,a*.8); return; }
          if(vType>1.5&&vType<2.5){ float a=smoothstep(1.,.0,r)*(1.-vK); a*=a; gl_FragColor=vec4(mix(vec3(14.,3.2,.5),vec3(20.,9.,2.5),vSeed)*a,0.); return; }
          vec2 q=vP*1.5+vSeed*31.; float f=n(q*1.3)*.55+n(q*2.9)*.3+n(q*6.1)*.15;
          float a=smoothstep(1.,.25,r+(.5-f)*.85)*smoothstep(0.,.07,vK)*pow(1.-vK,1.5);
          vec3 c; if(vType<1.5){ c=mix(vec3(.34,.46,.48),vec3(1.35,.92,.62),clamp(f*.9+vUp*.5-.05,0.,1.)); a*=.62; }
          else { c=mix(vec3(.05,.07,.08),vec3(.55,.24,.11),f)*.9+vec3(5.,1.3,.2)*pow(1.-vK,6.); a*=.62; }
          gl_FragColor=vec4(c*a,a);
        }`,
    });
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  emit(type: number, t: number, life: number, size: number, px: number, py: number, pz: number, vx: number, vy: number, vz: number, seed: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.pos.setXYZW(i, px, py, pz, seed);
    this.vel.setXYZW(i, vx, vy, vz, size);
    this.info.setXYZ(i, t, life, type);
    this.dirty = true;
  }

  update(t: number) {
    this.uniforms['uTime'].value = t;
    if (this.dirty) {
      this.pos.needsUpdate = this.vel.needsUpdate = this.info.needsUpdate = true;
      this.dirty = false;
    }
  }
}

import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Part {
  geometry: BufferGeometry;
  material: Material;
}
export type Library = Record<string, Part[]>;

const LACQUER = new Set(['cream', 'red', 'teal', 'yellow']);
export const GLOW: Record<string, number> = { glow_hot: 2.2, glow_cyan: 6, glow_white: 9 };

/** Breaks up the perfect CG surface: worn roughness, grime and a salt line near the water. */
function weather(material: MeshStandardMaterial, strength: number, dome: boolean) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying float vWorldY;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vObj = transformed;
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWorldY = (modelMatrix * wp).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObj; varying float vWorldY;
        float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
        float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wear = n3(vObj*1.1)*.5 + n3(vObj*4.3)*.3 + n3(vObj*vec3(2.,19.,2.))*.2;
        roughnessFactor = clamp(roughnessFactor * mix(1., .55 + wear*1.1, ${strength.toFixed(2)}), .04, 1.);
        float streak = smoothstep(.52,.86, n3(vObj*vec3(3.4,.32,1.)+9.)*.62+n3(vObj*vec3(9.,1.1,3.))*.38);
        diffuseColor.rgb *= 1. - streak*${dome ? '.10' : '.30'}*${strength.toFixed(2)};
        ${dome ? 'diffuseColor.rgb *= mix(vec3(.50,.42,.45), vec3(1.15), smoothstep(-1.,8., vObj.y + (vObj.x)*.25));' : ''}
        float scratch = smoothstep(.80,.86, n3(vec3(vObj.x*2.2+vObj.y*1.3, vObj.y*.9-vObj.x*12., 3.)));
        roughnessFactor = mix(roughnessFactor, .6, scratch*.5);
        float salt = smoothstep(2.6,-.2, vWorldY + n3(vObj*1.7)*2.2 - .6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.74,.66), salt*.55);
        roughnessFactor = mix(roughnessFactor, .8, salt*.5);`,
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
        ${
          dome
            ? `{
          // The big flat faces get a slight belly so that the sky and the lights travel across them.
          vec3 bend = vec3(vObj.x*.075, (vObj.y-5.)*.115, 0.) + (vec3(n3(vObj*.5),n3(vObj*.5+31.),.5)-.5)*.16;
          normal = normalize(normal + (viewMatrix*vec4(bend,0.)).xyz*max(normal.z,0.)*.9);
          #ifdef USE_CLEARCOAT
            clearcoatNormal = normal;
          #endif
        }`
            : ''
        }`,
      );
  };
  material.customProgramCacheKey = () => `weather${strength}${dome}`;
}

/** Loads the packed models and gives back plain geometry and material pairs per object. */
export async function loadLibrary(url: string, low: boolean, onProgress: (p: number) => void): Promise<Library> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url, (e) => onProgress(e.lengthComputable ? e.loaded / e.total : 0.5));
  gltf.scene.updateMatrixWorld(true);
  const materials = new Map<string, Material>();
  const material = (src: MeshStandardMaterial) => {
    const known = materials.get(src.name);
    if (known) return known;
    const lacquer = LACQUER.has(src.name) && !low;
    const m = lacquer ? new MeshPhysicalMaterial() : new MeshStandardMaterial();
    m.name = src.name;
    m.color.copy(src.color);
    m.metalness = src.metalness;
    m.roughness = src.roughness;
    if (src.name === 'red') m.metalness = 0.55;
    if (src.name === 'cream') m.metalness = 0.22;
    m.vertexColors = true;
    if (lacquer) {
      (m as MeshPhysicalMaterial).clearcoat = 1;
      (m as MeshPhysicalMaterial).clearcoatRoughness = 0.07;
    }
    if (src.name in GLOW) {
      m.emissive.copy(src.emissive);
      m.emissiveIntensity = GLOW[src.name];
      m.vertexColors = false;
    } else weather(m, src.name === 'rock' ? 0.4 : 1, src.name === 'cream' || src.name === 'red');
    materials.set(src.name, m);
    return m;
  };
  const library: Library = {};
  for (const node of gltf.scene.children) {
    const parts: Part[] = [];
    node.traverse((o: Object3D) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const geometry = new BufferGeometry();
      geometry.setIndex(mesh.geometry.index);
      for (const name of ['position', 'normal', 'color']) {
        const a = mesh.geometry.getAttribute(name);
        if (!a) continue;
        const out = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
        geometry.setAttribute(name, new BufferAttribute(out, 3));
      }
      geometry.applyMatrix4(mesh.matrixWorld);
      parts.push({ geometry, material: material(mesh.material as MeshStandardMaterial) });
    });
    library[node.name] = parts;
  }
  return library;
}

export function build(parts: Part[], shadow = true): Group {
  const g = new Group();
  for (const p of parts) {
    const m = new Mesh(p.geometry, p.material);
    const glow = p.material.name in GLOW;
    m.castShadow = shadow && !glow;
    m.receiveShadow = shadow && !glow;
    g.add(m);
  }
  return g;
}

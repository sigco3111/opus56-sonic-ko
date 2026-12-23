import * as THREE from 'three';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (a, b) => a + (b - a) * f(); f.pick = a => a[Math.floor(f() * a.length)]; f.gauss = () => (f() + f() + f() + f() - 2) * 1.0; return f; }
// 3D 梯度雜訊（決定性）
const PERM = new Uint8Array(512); { const r = rng(1337), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
export function noise3(x, y, z) {
  const X0 = Math.floor(x), Y0 = Math.floor(y), Z0 = Math.floor(z), X = X0 & 255, Y = Y0 & 255, Z = Z0 & 255; x -= X0; y -= Y0; z -= Z0;
  const u = fade(x), v = fade(y), w = fade(z), A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(grad(PERM[AA], x, y, z), grad(PERM[BA], x - 1, y, z), u), l(grad(PERM[AB], x, y - 1, z), grad(PERM[BB], x - 1, y - 1, z), u), v),
    l(l(grad(PERM[AA + 1], x, y, z - 1), grad(PERM[BA + 1], x - 1, y, z - 1), u), l(grad(PERM[AB + 1], x, y - 1, z - 1), grad(PERM[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
export const fbm = (x, y, z, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise3(x * f, y * f, z * f); a *= 0.5; f *= 2.03; } return s; };
export const ridge = (x, y, z, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(noise3(x * f, y * f, z * f)) * 2); a *= 0.5; f *= 2.07; } return s; };

export const SUN = new THREE.Vector3(0.40, 0.44, -0.74).normalize();
const v3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

export const GLSL_NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb2(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn2(p);p=p*2.03+7.1;a*=.5;}return s;}
float fb3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.03+3.7;a*=.5;}return s;}
`;
// 大氣：天空底色、空氣透視（所有材質共用同一套函式，遠近色調才一致）
export const GLSL_ATMO = /* glsl */`
#ifndef ATMO
#define ATMO
const vec3 SUN_DIR=${v3(SUN)};
vec3 skyBase(vec3 d){
  float y=max(d.y,0.); float m=max(dot(d,SUN_DIR),0.);
  vec3 zen=vec3(.018,.125,.55),mid=vec3(.050,.31,.95),hor=vec3(.44,.77,1.08);
  vec3 c=mix(mid,zen,smoothstep(.12,.85,y)); c=mix(hor,c,1.-pow(1.-min(y,1.),6.));
  c+=vec3(1.,.76,.44)*(pow(m,5.)*.16+pow(m,40.)*.42+pow(m,420.)*1.2)*(1.-.35*y);
  return c;
}
vec4 aerial(vec3 wp,vec3 cam){
  vec3 v=wp-cam; float L=length(v); vec3 d=v/max(L,1e-3); float m=max(dot(d,SUN_DIR),0.);
  float h=max(.5*(wp.y+cam.y),0.);
  float od=L*(.000125+.00010*exp(-h/60.)); 
  float low=exp(-max(wp.y,0.)/30.)*smoothstep(260.,1900.,L)*.30;
  float f=1.-exp(-od-low);
  vec3 c=mix(vec3(.34,.62,.92),vec3(1.10,.92,.68),pow(m,5.)*.66);
  return vec4(c,clamp(f,0.,1.));
}
#endif
`;
export function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogW;\n#endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vFogW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogW;\n${GLSL_ATMO}\n#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n { vec4 af=aerial(vFogW,cameraPosition);\n #ifdef FOG_ADD\n gl_FragColor.rgb*=1.-af.a;\n #else\n gl_FragColor.rgb=mix(gl_FragColor.rgb,af.rgb*gl_FragColor.a*float(PREMUL)+af.rgb*(1.-float(PREMUL)),af.a);\n #endif\n }\n#endif`.replace(/af\.rgb\*gl_FragColor\.a\*float\(PREMUL\)\+af\.rgb\*\(1\.-float\(PREMUL\)\)/, 'af.rgb');
}
export class FSQ { constructor(mat) { this.s = new THREE.Scene(); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.m = new THREE.Mesh(g, mat); this.m.frustumCulled = false; this.s.add(this.m); } render(r, t, mat) { if (mat) this.m.material = mat; r.setRenderTarget(t); r.render(this.s, this.c); } }
export const FSV = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export function fsMat(fragmentShader, uniforms, extra = {}) { return new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra }); }

// 貼圖
const loader = new THREE.TextureLoader(); export const pending = [];
export function tex(name, srgb = false, rep = true) {
  let resolveLoad, rejectLoad;
  const done = new Promise((resolve, reject) => { resolveLoad = resolve; rejectLoad = reject; });
  const url = import.meta.env.BASE_URL + 'tex/' + name;
  const t = loader.load(url, resolveLoad, undefined, () => rejectLoad(new Error(`Texture could not load: ${name}`)));
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  pending.push(done);
  return t;
}
export const pbr = n => ({ c: tex(n + '_c.jpg', true), n: tex(n + '_n.jpg'), m: tex(n + '_m.jpg') });

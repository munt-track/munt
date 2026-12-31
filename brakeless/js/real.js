// Real light: a photographed sky, one low sun, shadows from the whole city, and scanned surfaces.
import * as THREE from 'three';

export const LITE = !!globalThis.matchMedia?.('(pointer:coarse)').matches;
export const SUN = new THREE.Vector3(-.8555, .2079, -.4742).normalize();
const px = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
const arr = (r, g, b, srgb) => { const t = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: 8 }, () => [r, g, b, 255]).flat()), 1, 1, 8); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
export const lu = { // light uniforms, shared by every material
  uFar: { value: null }, uFarM: { value: new THREE.Matrix4() }, uSky: { value: px(90, 100, 120) }, uSunC: { value: new THREE.Color(1, .58, .27) }, uAmb: { value: 1 }, uOver: { value: 0 }, uTod: { value: new THREE.Vector3() }, uLm: { value: px(0, 0, 0) }, uLmB: { value: new THREE.Vector4(0, 0, .004, 0) }, // uTod: how much night, how much dawn
  uWd: { value: arr(150, 130, 115, true) }, uWn: { value: arr(128, 128, 200) }, uSign: { value: px(40, 40, 40) }, uRd: { value: px(90, 90, 90) }, uRn: { value: px(128, 128, 200) }, uKd: { value: px(150, 148, 144) }, uKn: { value: px(128, 128, 200) }, uGr: { value: px(70, 84, 44) }
};
export const SD = `vec3(${SUN.x.toFixed(5)},${SUN.y.toFixed(5)},${SUN.z.toFixed(5)})`;
const TOD = '\n#ifndef TOD\n#define TOD\nuniform vec3 uTod;\n#endif\n';
/** The photographed sky: square-rooted radiance, the sun in the middle of the picture, lifted a little to match SUN. */
export const SKYF = `${TOD}uniform sampler2D uSky;
vec3 skyc(vec3 d){float el=degrees(asin(clamp(d.y,-1.,1.)));el-=6.7*(1.-clamp(el/90.,0.,1.));float az=atan(d.z,d.x)-atan(${SUN.z.toFixed(5)},${SUN.x.toFixed(5)});vec2 uv=vec2(fract(.5+az/6.283185),1.-(90.-el)/101.95);vec3 t=textureLod(uSky,uv,0.).rgb;t*=t*9.;if(uTod.x+uTod.y>.001){float l=dot(t,vec3(.33));t=mix(t,mix(vec3(l),t,.5)*vec3(1.06,.94,1.1)+vec3(.05,.03,.05),uTod.y);t=mix(t,mix(vec3(.062,.046,.052),vec3(.007,.012,.032),smoothstep(-.02,.5,d.y))+min(l,1.2)*vec3(.018,.019,.028),uTod.x);}return t;}`;
/** Sky, or the block across the street, for crisp reflections. */
export const MIRR = `vec3 mirrorOf(vec3 R,float y){float w=(24.+14.*sin(floor(atan(R.x,R.z)*7.)*2.3)-y)/34.;vec3 b=vec3(.075,.062,.055)*(1.+.5*sin(R.y*90.))+vec3(.5,.24,.09)*smoothstep(.55,1.,R.y/max(w,.02))*step(.0,-dot(R,${SD}))*.35*(1.-uTod.x);if(uTod.x>.01){vec2 q=vec2(atan(R.x,R.z)*26.,R.y*26.),i=floor(q);q=fract(q);b=mix(b,vec3(.012,.013,.02)+vec3(1.,.62,.3)*.17*step(.62,fract(sin(dot(i,vec2(12.98,78.23)))*4375.5))*step(.25,q.x)*step(q.x,.75)*step(.2,q.y)*step(q.y,.75),uTod.x);}vec3 k=R.y>0.?min(skyc(R),vec3(7.)):vec3(.06)*(1.-.6*uTod.x);return mix(b,k,smoothstep(w-.03,w+.03,R.y));}`;
/** How much sun reaches a point past every building in the area. */
export const FARF = `${TOD}uniform sampler2D uLm;uniform vec4 uLmB;
/** Street lamps, headlights, sirens and fires: a plan of the light on the street around the rider. */
vec3 lampAt(vec3 p,vec3 n){if(uLmB.w<.01)return vec3(0.);vec2 d=p.xz-uLmB.xy+n.xz*1.3,u=vec2(d.x,-d.y)*uLmB.z+.5;float e=smoothstep(.5,.4,max(abs(u.x-.5),abs(u.y-.5)));return mix(vec3(.42,.28,.16),textureLod(uLm,u,0.).rgb,e)*(.45+.55*max(n.y,0.))*uLmB.w/(1.+exp((p.y-7.)*.75));}
uniform highp sampler2DShadow uFar;uniform mat4 uFarM;uniform float uOver;
float farSun(vec3 p){vec3 c=(uFarM*vec4(p,1.)).xyz;if(c.x<.004||c.y<.004||c.x>.996||c.y>.996||c.z>1.)return smoothstep(8.,40.,p.y);
float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,s=sin(a),k=cos(a),o=0.;vec2 r=vec2(.0011);
o+=texture(uFar,vec3(c.xy+r*vec2(k,s),c.z));o+=texture(uFar,vec3(c.xy-r*vec2(k,s),c.z));${LITE ? 'return max(o*.5,uOver);' : 'o+=texture(uFar,vec3(c.xy+r*.5*vec2(-s,k),c.z));o+=texture(uFar,vec3(c.xy-r*.5*vec2(-s,k),c.z));return max(o*.25,uOver);'}}`;
/** Haze, glowing towards the sun. */
export const AIR = `vec3 airc(vec3 base,vec3 d){float a=max(dot(d,${SD}),0.);return base*(1.+(vec3(1.9,1.,.32)*pow(a,5.)+vec3(2.4,1.2,.4)*pow(a,40.))*smoothstep(.08,.3,base.b));}`;

{ const S = THREE.ShaderChunk, sw = (k, a, b) => { if (!S[k].includes(a)) throw Error('chunk ' + k); S[k] = S[k].replace(a, b); };
  sw('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth;varying vec3 vFogV;'); sw('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;vFogV=mvPosition.xyz;');
  sw('fog_pars_fragment', 'varying float vFogDepth;', `varying float vFogDepth;varying vec3 vFogV;${AIR}`);
  sw('fog_fragment', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,airc(fogColor,normalize(transpose(mat3(viewMatrix))*vFogV)),fogFactor);');
  S.lights_pars_begin += `\n#if NUM_DIR_LIGHTS > 0\n${FARF}\n#endif\n`;
  sw('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );directLight.color*=farSun(transpose(mat3(viewMatrix))*(-vViewPosition)+cameraPosition);');
  S.lights_fragment_end += '\n#if NUM_DIR_LIGHTS > 0 && defined( STANDARD )\nif(uLmB.w>.01){mat3 iv=transpose(mat3(viewMatrix));reflectedLight.indirectDiffuse+=diffuseColor.rgb*(1.-.7*metalnessFactor)*lampAt(iv*(-vViewPosition)+cameraPosition,iv*normal);}\n#endif\n';
}
export const far = s => { for (const k of ['uFar', 'uFarM', 'uOver', 'uTod', 'uLm', 'uLmB']) s.uniforms[k] = lu[k]; };
/** A lit surface. */
/** Shares the corners that neighbouring triangles have in common, bit for bit, so each is worked out once instead of three to six times. The picture stays the same. */
export function weld(g) {
  if (g.index || !g.attributes.position) return g; const L = Object.entries(g.attributes); if (L.some(([, a]) => a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array))) return g;
  const n = g.attributes.position.count, B = L.map(([, a]) => [new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length), a.itemSize]), size = 1 << Math.ceil(Math.log2(n * 2 + 2)), T = new Int32Array(size).fill(-1), from = new Uint32Array(n), I = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (const [b, k] of B) for (let j = i * k; j < i * k + k; j++) h = Math.imul(h ^ b[j] ^ b[j] >>> 15, 16777619); let q = (h ^ h >>> 13) & size - 1;
    for (;; q = q + 1 & size - 1) { const v = T[q]; if (v < 0) { T[q] = m; from[m] = i; I[i] = m++; break; } const o = from[v]; let same = true; for (const [b, k] of B) { for (let j = 0; j < k; j++) if (b[i * k + j] !== b[o * k + j]) { same = false; break; } if (!same) break; } if (same) { I[i] = v; break; } }
  }
  for (const [name, a] of L) { const k = a.itemSize, s = new Float32Array(m * k); for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) s[i * k + j] = a.array[from[i] * k + j]; g.setAttribute(name, new THREE.BufferAttribute(s, k)); }
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(I) : I, 1)); return g;
}
export const mat = (o = {}, fn) => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, o)); m.onBeforeCompile = s => { far(s); fn?.(s); }; const k = fn ? fn.toString().length + '' + fn : 'mat'; m.customProgramCacheKey = () => k; return m; };

/** The plan of every light on the street, drawn from straight above (layer 4) and read by every lit surface. */
export class LampMap {
  constructor(r, s) { this.r = r; this.s = s; this.S = LITE ? 190 : 250; const n = LITE ? 256 : 512; this.rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false }); const c = this.cam = new THREE.OrthographicCamera(-this.S / 2, this.S / 2, this.S / 2, -this.S / 2, 1, 60); c.layers.set(4); c.up.set(0, 0, -1); lu.uLm.value = this.rt.texture; }
  draw(x, z, k) {
    const b = lu.uLmB.value; b.w = k; if (k < .01 || LITE && (this.odd = !this.odd) && this.black) return; const st = this.S / this.rt.width, r = this.r, s = this.s, c = this.cam; x = Math.round(x / st) * st; z = Math.round(z / st) * st; b.set(x, z, 1 / this.S, k);
    c.position.set(x, 40, z); c.lookAt(x, 0, z); c.updateMatrixWorld(); const bg = s.background, au = r.shadowMap.autoUpdate; s.background = null; r.shadowMap.autoUpdate = false; lu.uLm.value = this.black ||= px(0, 0, 0); r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(s, c); lu.uLm.value = this.rt.texture; s.background = bg; r.shadowMap.autoUpdate = au; r.setRenderTarget(null);
  }
}

/** Building shadows for a wide area, drawn only when the rider has moved on or new blocks have loaded. */
export class FarShadow {
  constructor(r, s) {
    this.r = r; this.s = s; const n = LITE ? 1024 : 2048, t = this.rt = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) }), d = t.depthTexture; d.compareFunction = THREE.LessEqualCompare; d.magFilter = d.minFilter = THREE.LinearFilter; lu.uFar.value = d;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2200); this.cam.layers.set(2); this.m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }); this.n = -1; this.x = 1e9; this.R = 0;
  }
  update(x, z, R, n) {
    if (this.R === R && Math.hypot(x - this.x, z - this.z) < R * .12 && n === this.n) return; Object.assign(this, { x, z, R, n }); this.s.updateMatrixWorld();
    const c = this.cam, r = this.r, s = this.s; c.left = c.bottom = -R; c.right = c.top = R; c.position.set(x, 0, z).addScaledVector(SUN, 1100); c.up.set(0, 1, 0); c.lookAt(x, 0, z); c.updateProjectionMatrix(); c.updateMatrixWorld();
    lu.uFarM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .4994, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const bg = s.background, au = r.shadowMap.autoUpdate; s.background = null; s.overrideMaterial = this.m; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(s, c); s.overrideMaterial = null; s.background = bg; r.shadowMap.autoUpdate = au; r.setRenderTarget(null);
  }
}

const NAMES = [['DELI & GROCERY', '#b3151c', '#fff'], ['PIZZA', '#f3efe4', '#b8201c'], ['BAGELS', '#1d4b8f', '#ffd64a'], ['LAUNDROMAT', '#e9eef2', '#1b5fa8'], ['NAILS & SPA', '#efd9e2', '#8d2a55'], ['PHARMACY', '#0f6b3c', '#fff'], ['LIQUORS', '#17181c', '#ff4b2e'], ['COFFEE', '#2a1c14', '#e9d2ad'], ['HARDWARE', '#d9882b', '#1a1a1a'], ['NOODLE HOUSE', '#7c1212', '#ffcf52'], ['BARBER SHOP', '#f4f4f2', '#1c2f66'], ['FLOWERS', '#204a33', '#f4e6d4'], ['HALAL GRILL', '#14532d', '#ffe08a'], ['BOOKS', '#22262e', '#e7e2d6'], ['PHONE REPAIR', '#0b0d12', '#4bd0ff'], ['WINE BAR', '#3a1020', '#f1dcc4']];
function signs() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const x = c.getContext('2d');
  NAMES.forEach(([n, b, f], i) => { const y = i * 128; x.fillStyle = b; x.fillRect(0, y, 1024, 128); const g = x.createLinearGradient(0, y, 0, y + 128); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(0, y, 1024, 128); x.fillStyle = f; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 96; do x.font = `900 ${s}px Overpass,Arial,sans-serif`; while (x.measureText(n).width > 900 && (s -= 4)); x.fillText(n, 512, y + 70); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Loads the scans. Anything that fails to load keeps its plain stand-in. */
export async function scans(r, tick = () => { }) {
  const L = new THREE.TextureLoader(), an = Math.min(LITE ? 2 : 8, r.capabilities.getMaxAnisotropy()), out = {};
  const tex = (n, o = {}) => new Promise(ok => L.load('tex/' + n, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; if (o.c) t.colorSpace = THREE.SRGBColorSpace; if (o.f) t.flipY = false; tick(); ok(t); }, undefined, () => { tick(); ok(null); }));
  const layers = async (n, srgb) => { try { const im = await createImageBitmap(await (await fetch('tex/' + n)).blob()), c = document.createElement('canvas'), s = im.width; c.width = s; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, s, im.height).data.buffer), s, s, im.height / s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = an; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; tick(); return t; } catch { tick(); return null; } };
  const [sky, wd, wn, rd, rn, kd, kn, gr, bark, leaf, cover, pd, pn, props] = await Promise.all([tex('sky.jpg'), layers('wall_d.jpg', true), layers('wall_n.jpg'), tex('road_d.jpg', { c: 1 }), tex('road_n.jpg'), tex('walk_d.jpg', { c: 1 }), tex('walk_n.jpg'), tex('grass.jpg', { c: 1 }), tex('bark.jpg', { c: 1 }), tex('leaf.png', { c: 1 }), tex('cover.png', { c: 1 }), tex('props_d.jpg', { c: 1, f: 1 }), tex('props_n.jpg', { f: 1 }), fetch('tex/props.json').then(q => q.ok ? q.json() : null).catch(() => null)]);
  if (sky) { sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; sky.wrapT = THREE.ClampToEdgeWrapping; lu.uSky.value = sky; }
  for (const [k, t] of Object.entries({ uWd: wd, uWn: wn, uRd: rd, uRn: rn, uKd: kd, uKn: kn, uGr: gr })) if (t) lu[k].value = t; lu.uSign.value = signs();
  if (props) { const bin = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); }; out.geo = {}; for (const [k, o] of Object.entries(props)) { const g = new THREE.BufferGeometry(), p = Float32Array.from(bin(o.p, Int16Array), v => v / 4000); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(bin(o.n, Int8Array), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(bin(o.u, Uint16Array), 2, true)); g.setIndex(new THREE.BufferAttribute(bin(o.i, Uint16Array), 1)); out.geo[k] = g; } }
  return Object.assign(out, { bark, leaf, cover, pd, pn });
}
/** What shiny things reflect: the sky, dark asphalt, and a street of buildings with a few lights on. */
export function environment(r, skyMat, night = 0) {
  const s = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), skyMat); sky.renderOrder = 30; s.add(sky);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) { x.fillStyle = (night ? ['#120e0d', '#151312', '#0e0c0c', '#1a1613'] : ['#4a372d', '#5a5148', '#39312d', '#6a5a4a'])[i % 4]; x.fillRect(i * 32, 0, 32, 128); for (let j = 0; j < 8; j++) for (let k = 0; k < 3; k++) { x.fillStyle = (i * 7 + j * 5 + k * 3) % (night ? 3 : 5) ? '#1a2029' : '#ffd08a'; x.fillRect(i * 32 + 4 + k * 10, j * 16 + 4, 6, 9); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const bm = new THREE.MeshBasicMaterial({ map: t, color: night ? 0x9a9a9a : 0xb8b8b8, side: THREE.DoubleSide, fog: false });
  const g = new THREE.Mesh(new THREE.CircleGeometry(390, 24).rotateX(-Math.PI / 2).translate(0, -1.2, 0), new THREE.MeshBasicMaterial({ color: night ? 0x100d0b : 0x2b2b2e, fog: false })); s.add(g);
  const A = Math.atan2(-.8746, .4848); for (const k of [-1, 1]) for (const e of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(150, 17), bm); w.position.set(e * 84, 7, k * 17); const q = new THREE.Group(); q.rotation.y = -A; q.add(w); s.add(q); }
  const p = new THREE.PMREMGenerator(r), o = p.fromScene(s, .01, .5, 900).texture; p.dispose(); return o;
}

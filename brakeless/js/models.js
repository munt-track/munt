// Chunky low-poly models. `fix`: 0 takes the paint colour, 1 keeps its own, 2 glows, 3/4 are the red/blue strobes.
import * as THREE from 'three';
import { uni } from './world.js';
import { SD, SKYF, MIRR, LITE, lu, mat, weld } from './real.js';
import { head as headGeo } from './people.js';
import { TYPES, shell as skin, uCar, CARF, CRUSH } from './cars.js';

const C = h => new THREE.Color(h);
/** A box with soft corners: `e` near 0 is square, 1 is an egg. */
export const soft = (w, h, d, e = .45, n = 10, m = 8) => { const g = new THREE.SphereGeometry(1, n, m), p = g.attributes.position, q = g.attributes.normal, k = v => Math.sign(v) * Math.abs(v) ** e, u = v => Math.sign(v) * Math.abs(v) ** (2 - e); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), X = k(x), Y = k(y), Z = k(z), N = [u(x) / w, u(y) / h, u(z) / d], l = Math.hypot(...N) || 1; p.setXYZ(i, X * w / 2, Y * h / 2, Z * d / 2); q.setXYZ(i, N[0] / l, N[1] / l, N[2] / l); } return g; };
/** parts: [w(x), h(y), d(z), x, y, z, colour, fix, topScaleX, topScaleZ, softness]
 *  A negative w is a wheel: [-radius, segments, width, ...]. A geometry in place of w is used as it is, already coloured. */
export function build(parts, round = 0) {
  const P = [], N = [], K = [], F = [];
  for (let [w, h, d, x, y, z, c, f = 0, sx = 1, sz = 1, rd = round] of parts) {
    if (w.isBufferGeometry) { for (const [A, n] of [[P, 'position'], [N, 'normal'], [K, 'color'], [F, 'fix']]) for (const v of w.attributes[n].array) A.push(v); continue; }
    const cyl = w < 0; const src = cyl ? new THREE.CylinderGeometry(-w, -w, d, h).rotateX(Math.PI / 2) : rd ? Math.max(w, h, d) < .34 ? soft(w, h, d, rd, 7, 5) : soft(w, h, d, rd, 9, 6) : new THREE.BoxGeometry(w, h, d), g = src.toNonIndexed(), p = g.attributes.position; const k = C(c), H = h / 2;
    for (let i = 0; i < p.count; i++) if (!cyl && (rd || p.getY(i) > 0)) { const t = rd ? (p.getY(i) + H) / h : 1; p.setX(i, p.getX(i) * (1 + (sx - 1) * t)); p.setZ(i, p.getZ(i) * (1 + (sz - 1) * t)); }
    if (!rd && !cyl) g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); N.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); K.push(k.r, k.g, k.b); F.push(f); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('fix', new THREE.Float32BufferAttribute(F, 1)); return g;
}
// what the maps say each point of the body is made of
const BODY = `
if(vF>19.5){int k=int(vF-19.5);carMap(vO,vNo,vDm.xyz,k,cA,cB);cA=smoothstep(.3,.7,cA);cB=smoothstep(.3,.7,cB);float q=floor(vSig+.01);dF=mod(floor(q/16.),4.);dB=mod(floor(q/64.),4.);dz=(vO.x>0.?dF:dB)*.34*smoothstep(vDm.x*.5-1.25,vDm.x*.5-.2,abs(vO.x));
 vec3 c=diffuseColor.rgb*mix(.62,1.,smoothstep(.2,.6,vO.y));cR=.34;if(dz>.01){float n=sn(vO*vec3(4.,15.,6.))*.6+sn(vO*vec3(13.,41.,19.)+7.)*.4;c=mix(c,vec3(.13,.13,.14),smoothstep(.93-dz*.34,.99-dz*.34,n)*.85);c*=1.-.3*dz*sn(vO*3.);cR=mix(cR,.6,min(1.,dz));}
 c=mix(c,vec3(.018,.018,.02),cA.g);cR=mix(cR,.55,cA.g);if(k==8){vec3 ink=dot(diffuseColor.rgb,vec3(.33))>.3?vec3(.02,.07,.2):diffuseColor.rgb*.8;if(vO.x<1.6)c=mix(vec3(.62,.62,.6),ink,cA.b);else{c=mix(c,vec3(.62,.63,.65),cA.b);cM=cA.b;}}else if(k==6)c=mix(c,vec3(.012,.055,.24),cA.b);else if(k>3){c=mix(c,k==4?vec3(.012,.05,.24):vec3(.8),cA.b);}else{c=mix(c,vec3(.62,.63,.65),cA.b);cM=cA.b;cR=mix(cR,.22,cA.b);}
 c*=1.-.9*cB.b;c=mix(c,vec3(.55,.56,.58),cB.r);c=mix(c,vec3(.32,.008,.008),cB.g);cR=mix(cR,.12,max(cB.r,cB.g));c*=1.-cA.r;cR=mix(cR,.06,cA.r);diffuseColor.rgb=c;}`;
// lamps, clear coat and the view through the glass
const GLOW = `int k=int(vF-19.5);mat3 iv=transpose(mat3(viewMatrix));vec3 wn=iv*normal,wv=iv*normalize(-vViewPosition),r=reflect(wv,wn);float c1=max(-dot(wv,wn),0.),fz=pow(1.-c1,5.),who=mod(floor((vSig+.01)/8.),2.);vec3 rf=r.y>-.05?mirrorOf(r,2.):vec3(.05);
 float dull=1.-.8*max(cA.g,cB.b);totalEmissiveRadiance+=rf*(.04+.7*fz)*dull*(1.-cA.r)*smoothstep(.15,.6,vO.y)*(1.-.5*min(1.,dz));
 if(cA.r>.01){vec4 g=cabin(vO,normalize(vD),vDm.xyz,k,who,fract(vSig+.0001)*17.);vec3 se=g.a>.5?min(mirrorOf(wv,2.),vec3(3.))*.42:g.rgb*1.5*(k==6?1.:1.-.8*uTod.x);if(k==6&&g.a>.5)se=se*.6+g.rgb;float cr=0.;if(dF>1.5&&vO.x>0.){vec2 q=vec2(vO.z,vO.y-vO.x)*3.;float a=atan(q.y+3.,q.x-.6),l=length(q-vec2(.6,-3.)),w=fwidth(l)*3.;cr=(smoothstep(.985,.999,sin(a*11.+sin(l*5.)*.5))*.5+smoothstep(.975,.998,sin(l*9.+sin(a*11.)*.8))*.35)*smoothstep(2.6,.4,l)*step(w,.4);}totalEmissiveRadiance+=cA.r*(se*(1.-.06-.9*fz)*vec3(.86,.95,.92)+rf*(.06+.9*fz)+vec3(.5)*cr);}
 if(k==6&&vO.x>5.6&&vO.y>2.73&&vO.y<2.97&&abs(vO.z)<.98){vec2 q=vec2(.5-vO.z/1.96,(vO.y-2.73)/.24),e=fract(q*vec2(120.,15.))-.5;float w=fwidth(q.x)*120.,led=smoothstep(.35,.6,textureLod(uCar,vec3(q*vec2(.25,.25)+vec2(0.,.25),7.),0.).r);totalEmissiveRadiance+=vec3(1.9,.72,.06)*led*mix(1.6*smoothstep(.45,.3,length(e)),.75,smoothstep(.3,.9,w))*(.7+.6*uTod.x);}
 float hl=who*(dF>1.5?0.:1.),z=vO.z;totalEmissiveRadiance+=cB.r*(vec3(1.,.93,.8)*(.03+(2.4+3.*uTod.x)*hl*(.8+.2*sin(vO.y*160.)))+(abs(z)>vDm.y*.44?vec3(2.6,1.,.08)*(z>0.?tr:tl)*lo:vec3(0.)));
 totalEmissiveRadiance+=cB.g*vec3(1.,.03,.02)*(.04+(.4+.7*uTod.x)*who+(dB>2.5?0.:3.*br+2.6*(abs(z)>vDm.y*.36?(z>0.?tr:tl)*lo:0.)))*(.7+.3*sin(vO.y*70.));`;
const shade = (car) => { const m = mat({ vertexColors: true, roughness: .8 }, s => {
  s.uniforms.uT = uni.uT; s.uniforms.uSky = lu.uSky; s.uniforms.uCar = uCar;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fix;attribute float sig;uniform float uT;flat varying float vF;flat varying float vSig;varying vec3 vO;' + (car ? '\nvarying vec3 vD,vNo;flat varying vec4 vDm;' + CRUSH : ''))
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vO=position;
${car ? `vNo=normal;vDm=vec4(color*vec3(10.,4.,4.),0.);{float q=floor(sig+.01);transformed=crush(position,mod(floor(q/16.),4.),mod(floor(q/64.),4.),fix>19.5?color.r*5.:2.35);}
#ifdef USE_INSTANCING
{mat3 im=mat3(instanceMatrix);vD=transpose(im)*((instanceMatrix*vec4(transformed,1.)).xyz-cameraPosition);}
#else
vD=vec3(1.,0.,0.);
#endif` : ''}
#ifdef USE_INSTANCING
if(fix>7.5&&fix<19.){float sw=sin(uT*8.5+instanceMatrix[3].x*3.+instanceMatrix[3].z*2.),hi=fix>9.5?1.45:.82;float k=(mod(fix,2.)<.5?1.:-1.)*(fix>9.5?-1.:1.);transformed.x+=sw*k*(hi-position.y)*.62*sig;}
#endif`)
    .replace('#include <color_vertex>', 'vColor=vec4(color,1.);if(fix>19.5)vColor=vec4(1.);\n#ifdef USE_INSTANCING_COLOR\nif(fix<.5||fix>19.5||(fix>2.05&&fix<2.2)||(fix>9.5&&color.r>.95&&color.b>.95))vColor.rgb*=instanceColor.rgb;\n#endif\nvF=fix;vSig=sig;');
  // fix: 0 paint or cloth, 1 its own colour, 1.25 glass, 1.4 chrome, 1.5 tire
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vF;flat varying float vSig;varying vec3 vO;uniform float uT;float hq(vec3 p){return fract(sin(dot(floor(p),vec3(12.98,78.23,37.7)))*43758.5);}' + (car ? SKYF + MIRR + 'float sn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hq(i),hq(i+vec3(1,0,0)),f.x),mix(hq(i+vec3(0,1,0)),hq(i+vec3(1,1,0)),f.x),f.y),mix(mix(hq(i+vec3(0,0,1)),hq(i+vec3(1,0,1)),f.x),mix(hq(i+vec3(0,1,1)),hq(i+vec3(1,1,1)),f.x),f.y),f.z);}' + CARF(LITE) + 'vec3 cA=vec3(0.),cB=vec3(0.);float cR=.4,cM=0.,dF=0.,dB=0.,dz=0.;' : ''))
    .replace('#include <color_fragment>', '#include <color_fragment>' + (car ? BODY : ''))
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (car ? '\nif(dz>.01&&cA.r<.5){vec3 q=vO*vec3(5.,7.,6.);normal=normalize(normal+mat3(viewMatrix)*(vec3(sin(q.y*2.1+q.z*1.7),sin(q.x*2.7+q.z*2.3)*.7,sin(q.x*1.9-q.y*2.9))*.42*dz));}' : ''))
    .replace('#include <roughnessmap_fragment>', `float roughnessFactor=${car ? 'vF>19.5?cR:vF<.5?.42:vF<1.1?.55:vF<1.3?.3:vF<1.45?.25:vF<1.6?.92:.4' : '.86'};`)
    .replace('#include <metalnessmap_fragment>', `float metalnessFactor=${car ? 'vF>19.5?cM:vF<.5?.1:vF<1.1?0.:vF<1.3?.0:vF<1.45?1.:0.' : '0.'};${car ? 'if(vF<.5)diffuseColor.rgb*=mix(.55,1.,smoothstep(.25,.8,vO.y));' : 'diffuseColor.rgb*=.9+.18*hq(vO*70.);'}`)
    .replace('#include <emissivemap_fragment>', `float bl=step(.5,fract(uT*2.2)),lo=step(.5,fract(uT*1.5)),br=mod(floor(vSig+.01),2.),tl=mod(floor(vSig*.5+.01),2.),tr=mod(floor(vSig*.25+.01),2.);
     ${car ? `if(vF>19.5){${GLOW}}
     if(vF<.5||(vF>1.1&&vF<1.45)){mat3 iv=transpose(mat3(viewMatrix));vec3 wn=iv*normal,wv=iv*normalize(-vViewPosition),r=reflect(wv,wn);float fz=pow(1.-max(-dot(wv,wn),0.),5.),k=vF<.5?.045+.75*fz:vF<1.3?.09+.9*fz:.45;totalEmissiveRadiance+=(r.y>-.05?mirrorOf(r,2.):vec3(.05))*k*(vF<.5?smoothstep(.2,.7,vO.y):1.);}` : ''}
     if(vF>7.5){}else if(vF>6.5)totalEmissiveRadiance+=vColor.rgb*(.05+2.6*tr*lo);else if(vF>5.5)totalEmissiveRadiance+=vColor.rgb*(.05+2.6*tl*lo);else if(vF>4.5)totalEmissiveRadiance+=vColor.rgb*(.35+3.*br);else if(vF>3.5)totalEmissiveRadiance+=vColor.rgb*(bl>.5?5.:.1);else if(vF>2.5)totalEmissiveRadiance+=vColor.rgb*(bl<.5?5.:.1);else if(vF>1.9)totalEmissiveRadiance+=vColor.rgb*1.5;`);
}); m.customProgramCacheKey = () => 'shade' + (car ? 1 : 0); return m; };
export const paint = shade(1), cloth = shade(0);
const W = 0xffffff, GL = 0x0a0d10, HL = 0xfff1d8, TL = 0xd80a0a, TY = 0x101012, PL = 0x17181a, CH = 0xc9ccd0;
const wheel = (x, z, r = .34, w = .24, hi = 1) => { const s = Math.sign(z), o = [...(hi ? [[-r - .07, 18, w * .6, x, r + .02, z - s * w * .16, 0x050506, 1.5]] : []), [-r, hi ? 18 : 10, w, x, r, z, TY, 1.5], [-r * .7, hi ? 18 : 8, w + .012, x, r, z, 0xb4b7bb, 1], [-r * .62, hi ? 18 : 8, w + .02, x, r, z, 0x35373b, 1]]; if (hi) for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, g = new THREE.BoxGeometry(r * .64, r * .24, .02).translate(r * .31, 0, 0).rotateZ(a).translate(x, r, z + s * (w / 2 + .014)).toNonIndexed(), n = g.attributes.position.count, c = C(0xb4b7bb); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); g.setAttribute('fix', new THREE.Float32BufferAttribute(Array(n).fill(1), 1)); o.push([g]); } return o; };
/** A whole vehicle: skin, floor, wheel wells, wheels, mirrors, plates. */
const ride = (t, hi, extra = [], code = t, L = TYPES[t].L, w = TYPES[t].W, sy = 1) => { const T = TYPES[t], sx = L / T.L, sz = w / T.W, F = L / 2, r = T.r * sy, X = [L * .31, -L * .3], S = T.belt[2][1] * sy, p = [[skin(t, hi, sx, sy, sz, code)], [L * .9, .3, w * .6, 0, T.low + .13, 0, 0x08080a, 1]];
  for (const x of X) for (const k of [1, -1]) p.push([-(r + .07), hi ? 18 : 8, .34, x, r + .075, k * (w / 2 - .315), 0x060607, 1.5], ...wheel(x, k * (w / 2 - .135), r, .235, hi).slice(hi ? 1 : 0));
  if (hi) { for (const k of [1, -1]) p.push([.13, .15, .21, T.ws * sx - .3, S + .13, k * (w / 2 + .07), W, 0, .85, 1, .5], [.02, .1, .16, T.ws * sx - .375, S + .13, k * (w / 2 + .075), 0x9aa4ad, 1.4], [.05, .03, .12, T.ws * sx - .29, S + .05, k * (w / 2 - .02), PL, 1]); p.push([.05, .12, .3, F + .004, Math.max(.44, T.low + .19), 0, 0xb98a3c, 1], [.05, .12, .3, -F - .0, T.tail[0] * sy - .015, 0, 0xb98a3c, 1]); if (!T.van) p.push([.2, .07, .03, T.bh * sx + .1, T.H * sy + .015, 0, PL, 1, .4, .5]); }
  return build([...p, ...extra].map(q => !hi && q.length > 10 ? q.slice(0, 10) : q)); };
const rails = [[2.3, .035, .045, -.75, 1.9, .68, PL, 1], [2.3, .035, .045, -.75, 1.9, -.68, PL, 1]];
const SEDAN = {}, SUV = { belt: 1.17, roof: 1.88, ws: 1, rs: -2.3 }, VAN = { belt: 1.22, roof: 2.52, ws: 2.2, rs: -3.15, van: 1 }, TAXI = { belt: 1.07, roof: 1.69, ws: 1, rs: -2.05 };
const cabSign = [[.3, .22, .95, -.35, 1.83, 0, 0xfff0c0, 2, .8, .96], [.32, .04, 1, -.35, 1.71, 0, PL, 1]];
export const DETAIL = [ride(0, 1), ride(1, 1, cabSign), ride(2, 1, rails), ride(3, 1)];
/** Large vehicles: skin, wheel wells, wheels and fittings. */
const busGeo = () => [skin(5, 1, 1, 1, 1, 6)];
const truckGeo = () => { const dims = g => { const n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set([.75, .6, .89], i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); g.setAttribute('fix', new THREE.BufferAttribute(new Float32Array(n).fill(28), 1)); return g; }; return [dims(skin(4, 1).translate(2.72, 0, 0)), dims(new THREE.BoxGeometry(5.36, 2.66, 2.38, 9, 5, 4).translate(-1.03, 2.2, 0).toNonIndexed())]; };
const big = (geo, X, z, r, len, extra) => build([...geo().map(g => [g]), [len * 1.9 > 8 ? 11.2 : .1, .4, 1.5, 0, .55, 0, 0x08080a, 1], ...X.flatMap((x, i) => [1, -1].flatMap(k => [[-(r + .08), 18, .5, x, r + .08, k * (z - .22), 0x060607, 1.5], ...wheel(x, k * z, r, .28, 1).slice(1), ...(i ? wheel(x, k * (z - .32), r, .26, 0) : [])])), ...extra]);
export const KINDS = [
  { g: ride(0, 0), L: 2.3, W: .95 },
  { g: ride(1, 0, cabSign), L: 2.35, W: .95, taxi: 1 },
  { g: ride(2, 0), L: 2.45, W: 1.02 },
  { g: ride(3, 0), L: 3.2, W: 1.05 },
  { g: big(busGeo, [3.9, -3.6], 1.13, .48, 6, [[2.6, .26, 1.8, -3, 3.17, 0, 0xc4c7c8, 1, .94, .9, .2], [1.8, .2, 1.6, 2.4, 3.14, 0, 0xc4c7c8, 1, .94, .9, .2], [.9, .09, .9, -.4, 3.09, 0, 0x9da1a3, 1], ...[1, -1].flatMap(k => [[.12, .05, .3, 5.85, 2.72, k * 1.34, PL, 1], [.12, .44, .22, 5.95, 2.42, k * 1.5, PL, 1, 1, 1, .4], [.02, .36, .17, 5.88, 2.42, k * 1.5, 0x9aa4ad, 1.4]]), [.06, .13, .32, 6.02, .5, 0, 0xb98a3c, 1], [.06, .13, .32, -6.02, .66, 0, 0xb98a3c, 1]]), L: 6, W: 1.3, bus: 1 },
  { g: big(truckGeo, [2.5, -2.4], 1.0, .46, 3.4, [[7.1, .2, .9, -.1, .66, 0, PL, 1], [5.42, .08, 2.44, -1.02, 3.53, 0, 0xa8abad, 1.4], [5.42, .1, 2.44, -1.02, .87, 0, 0xa8abad, 1.4], ...[1, -1].flatMap(k => [[.07, 2.62, .07, 1.62, 2.2, k * 1.19, 0xa8abad, 1.4], [.07, 2.62, .07, -3.69, 2.2, k * 1.19, 0xa8abad, 1.4], [1.7, .34, .05, -.2, .62, k * 1.05, 0x9da1a3, 1], [.1, .05, .26, 2.98, 1.95, k * 1.17, PL, 1], [.12, .46, .2, 3.0, 1.84, k * 1.32, PL, 1, 1, 1, .4], [.02, .38, .15, 2.94, 1.84, k * 1.32, 0x9aa4ad, 1.4], [.06, .16, .18, -3.72, .7, k * .98, TL, 5], [.05, .1, .14, -3.72, .56, k * .98, 0xff9a1e, k > 0 ? 7 : 6]]), [.2, .26, 2.24, 3.72, .56, 0, 0x33363a, 1, 1, 1, .3], [.24, .14, 2.3, -3.84, .5, 0, 0x2a2c2f, 1], [.04, .13, .32, 3.83, .58, 0, 0xb98a3c, 1], [.5, .42, 1.5, 1.98, 2.66, 0, W, 0, .5, .86], ...[-.55, -.27, 0, .27, .55].map(z => [.06, .05, .1, 2.35, 2.5, z, 0xffa21a, 2])]), L: 3.75, W: 1.2 },
];
/** A car a block or more away: the silhouette, dark glass and lights. */
const away = (L, w, o, extra = []) => { const b = o.belt || .94, r = o.roof || 1.44, f = o.ws ?? .95, a = o.rs ?? -1.75, m = (f + a) / 2, l = f - a; return build([[L, b - .3, w, 0, (b + .3) / 2, 0, W, 0, .98, .92], [l, r - b, w * .9, m, (r + b) / 2, 0, 0x0a0d10, 1, o.van ? .92 : .66, .8], [l * (o.van ? .9 : .62), .05, w * .73, m, r + .02, 0, W, 0], [L * .8, .34, w * .96, 0, .17, 0, 0x08080a, 1], [.06, .13, w * .86, -L / 2 - .01, b - .24, 0, TL, 5], [.06, .12, w * .84, L / 2 + .01, b - .28, 0, HL, 2], ...extra]); };
export const AWAY = [away(4.6, 1.9, SEDAN), away(4.7, 1.9, TAXI, [[.3, .18, .7, -.35, 1.82, 0, HL, 2]]), away(4.9, 2.05, SUV), away(6.4, 2.1, VAN),
  build([[11.9, 2.62, 2.5, 0, 1.76, 0, W, 0, .99, .95], [11.2, .98, 2.53, -.1, 2.1, 0, 0x0a0d10, 1, 1, .99], [.06, 1.5, 2.2, 5.97, 1.95, 0, 0x0a0d10, 1], [10.6, .4, 2.3, 0, .25, 0, 0x08080a, 1], [.06, .16, 2.1, -5.99, 1.0, 0, TL, 5], [.06, .14, 2.1, 6.0, .72, 0, HL, 2]]),
  build([[1.9, 1.75, 2.2, 2.7, 1.5, 0, W, 0, .9, .94], [1.3, .6, 2.24, 2.9, 2.0, 0, 0x0a0d10, 1, .9, .96], [5.4, 2.7, 2.42, -1.03, 2.2, 0, 0xd6cbe8, 1], [7, .5, 1.9, -.1, .5, 0, 0x08080a, 1], [.06, .16, 2.0, -3.75, .75, 0, TL, 5], [.06, .14, 1.9, 3.72, .85, 0, HL, 2]])];
/** Any geometry as a part, in one colour. */
const solid = (g, c, f = 1) => { const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, k = C(c); o.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat(), 3)); o.setAttribute('fix', new THREE.Float32BufferAttribute(Array(n).fill(f), 1)); return [o]; };
/** A limb or pipe through points, thick or thin along the way, with round ends. */
export const limb = (P, R, c, f = 1, n = 9, m = 8, wide = 1) => {
  const V = P.map(p => new THREE.Vector3(...p)), cv = V.length > 2 ? new THREE.CatmullRomCurve3(V) : new THREE.LineCurve3(...V), rr = t => { if (!Array.isArray(R)) return R; const x = t * (R.length - 1), i = Math.min(R.length - 2, Math.floor(x)); return R[i] + (R[i + 1] - R[i]) * (x - i); }, L = cv.getLength(), T = [], e = .999; // sample points, bunched at the ends for the caps
  const fr = cv.computeFrenetFrames(m, false), g = new THREE.BufferGeometry(), p = [], ix = [], rows = []; for (const k of [-1, -.75, -.4]) rows.push([0, k]); for (let i = 0; i <= m; i++) rows.push([i, 0]); for (const k of [.4, .75, 1]) rows.push([m, k]);
  for (const [i, k] of rows) { const t = i / m, o = cv.getPoint(t), r = rr(t), w = r * Math.sqrt(Math.max(0, 1 - k * k)), tn = fr.tangents[i]; for (let j = 0; j <= n; j++) { const a = j / n * 6.28318, N = fr.normals[i], B = fr.binormals[i], ca = Math.cos(a) * w, sa = Math.sin(a) * w; p.push(o.x + N.x * ca + B.x * sa + tn.x * k * r * .8, o.y + N.y * ca + B.y * sa + tn.y * k * r * .8, o.z + (N.z * ca + B.z * sa) * wide + tn.z * k * r * .8); } }
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; ix.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return solid(g, c, f); };
/** Police motorcycle and its rider. */
function moto() {
  const NV = 0x141c36, SK = 0xb98467, G = 0x26282b, tor = (R, r, a, b, n, x, y, c, f, z = 1, len = 6.2832, rot = 0) => solid(new THREE.TorusGeometry(R, r, a, b, len).rotateZ(rot).scale(1, 1, z).translate(x, y, 0), c, f), egg = (w, h, d, e, x, y, z, c, f = 1, rz = 0) => solid(soft(w, h, d, e, 12, 9).rotateZ(rz).translate(x, y, z), c, f), both = f => [1, -1].flatMap(f), o = [];
  for (const [x, w] of [[.82, 1], [-.72, 1.45]]) o.push(tor(.27, .072, 9, 26, 0, x, .342, TY, 1.5, w), tor(.215, .02, 6, 22, 0, x, .342, CH, 1.4, w), [-.05, 10, .2, x, .342, 0, G, 1], [-.13, 18, .16 * w, x, .342, 0, 0x8d9195, 1.4], ...[0, 1, 2, 3, 4].map(i => solid(new THREE.BoxGeometry(.42, .035, .05).rotateZ(i * .628 * 2).translate(x, .342, 0), 0xaeb2b6, 1)));
  o.push(tor(.365, .075, 7, 14, 0, .82, .345, W, 0, 1.1, 1.9, .7), tor(.385, .085, 7, 14, 0, -.72, .345, W, 0, 1.35, 1.9, .9));
  o.push(egg(.56, .4, .3, .5, .06, .5, 0, G), egg(.3, .3, .34, .4, .1, .5, 0, 0x8b8f93, 1.4), egg(.62, .36, .4, .7, .18, .95, 0, W, 0, -.08), egg(.4, .62, .6, .62, .56, .98, 0, W, 0, .18), egg(.3, .4, .5, .6, .5, .66, 0, W, 0, .1), egg(.12, .17, .3, .6, .755, 1.0, 0, HL, 2), egg(.86, .15, .36, .6, -.34, .9, 0, PL), egg(.46, .22, .3, .6, -.78, .84, 0, W, 0), egg(.06, .09, .22, .5, -1.02, .84, 0, TL, 5), [.03, .14, .2, -1.05, .68, 0, 0xb98a3c, 1]);
  o.push(solid(new THREE.CylinderGeometry(.2, .33, .46, 12, 1, true, .35, 2.44).rotateZ(.42).translate(.32, 1.4, 0), GL, 1.25));
  o.push(limb([[.3, 1.16, -.4], [.42, 1.2, -.24], [.46, 1.18, 0], [.42, 1.2, .24], [.3, 1.16, .4]], .016, CH, 1.4, 6, 12));
  o.push(...both(k => [limb([[.82, .342, k * .11], [.54, 1.02, k * .11]], .03, CH, 1.4, 7, 2), solid(new THREE.CylinderGeometry(.1, .1, .2, 12).rotateX(Math.PI / 2).translate(.14, .5, k * .26), 0x9a9ea2, 1.4), ...[0, 1, 2].map(i => solid(new THREE.CylinderGeometry(.125, .125, .012, 12).rotateX(Math.PI / 2).translate(.14, .5, k * (.2 + i * .05)), 0x6d7175, 1)),
    limb([[.16, .42, k * .28], [-.05, .27, k * .25], [-.5, .3, k * .24], [-1.02, .4, k * .27]], [.03, .035, .045, .055], CH, 1.4, 8, 12), limb([[.42, .32, k * .14], [.42, .3, k * .38], [.36, .62, k * .4], [.4, .74, k * .18]], .018, CH, 1.4, 6, 12), egg(.56, .4, .2, .38, -.74, .68, k * .31, W, 0), [.5, .012, .21, -.74, .74, k * .31, PL, 1], egg(.1, .1, .1, .7, .64, 1.2, k * .24, k > 0 ? 0xff1020 : 0x1a45ff, k > 0 ? 3 : 4), [.02, .34, .02, -.99, 1.06, k * .13, PL, 1], egg(.13, .1, .15, .6, -.99, 1.26, k * .13, k > 0 ? 0xff1020 : 0x1a45ff, k > 0 ? 3 : 4), egg(.05, .09, .16, .6, .38, 1.36, k * .42, PL),
    // the rider's arms and legs
    limb([[-.16, 1.47, k * .19], [-.02, 1.3, k * .33], [.14, 1.21, k * .38], [.27, 1.18, k * .38]], [.085, .07, .058, .045], NV, 1, 9, 9), egg(.12, .07, .08, .8, .3, 1.17, k * .38, PL), limb([[-.28, 1.0, k * .11], [.02, .99, k * .21], [.2, .9, k * .25]], [.12, .105, .08], NV, 1, 9, 7), limb([[.2, .9, k * .25], [.17, .68, k * .26], [.1, .44, k * .26]], [.08, .072, .055], NV, 1, 9, 6), limb([[.15, .62, k * .26], [.1, .4, k * .26]], [.08, .06], TY, 1, 9, 3), egg(.3, .1, .11, .6, .17, .35, k * .26, TY), [.05, .1, .06, -.2, 1.02, k * .2, PL, 1]]));
  o.push(egg(.3, .24, .38, .8, -.3, 1.03, 0, NV), limb([[-.3, 1.0, 0], [-.27, 1.2, 0], [-.18, 1.42, 0], [-.13, 1.53, 0]], [.135, .14, .155, .09], NV, 1, 12, 10, 1.32), limb([[-.31, 1.05, 0], [-.3, 1.1, 0]], .15, PL, 1, 12, 2, 1.3), limb([[-.13, 1.5, 0], [-.1, 1.62, 0]], .06, SK, 1, 8, 2), egg(.31, .3, .27, .92, -.07, 1.74, 0, 0xeef0f2, 1.0), egg(.16, .15, .235, .8, .035, 1.725, 0, 0x0a0d10, 1.25), egg(.06, .06, .14, .8, .04, 1.62, 0, SK), [.26, .03, .275, -.07, 1.75, 0, 0x1a3a9a, 1]);
  return build(o);
}
const ram = (x, y, h) => [...[.34, -.34].map(z => [.09, h + .1, .07, x + .03, y, z, PL, 1]), ...[.5, 0, -.5].map(k => [.06, .055, 1.2, x + .06, y + h * k, 0, PL, 1])];
const bar = (y, x = -.2) => [[.26, .11, .62, x, y, .36, 0xff1020, 3, .9, 1, .3], [.26, .11, .62, x, y, -.36, 0x1a45ff, 4, .9, 1, .3], [.27, .1, .14, x, y, 0, 0xd8dade, 1], [.12, .07, 1.2, x, y - .07, 0, PL, 1]];
export const COPS = {
  car: { g: ride(0, 1, [...bar(1.56, -.3), ...ram(2.42, .56, .34), [.02, .5, .02, -2, 1.3, .3, PL, 1]], 4, 4.8, 1.95, 1.02), L: 2.4, W: 1, col: 0xf0f1f2 },
  suv: { g: ride(2, 1, [...bar(2.03, -.1), ...ram(2.68, .72, .46)], 5, 5.3, 2.2, 1.04), L: 2.65, W: 1.1, col: 0x14161c },
  moto: { g: moto(), L: 1.1, W: .4, col: 0xf4f4ff }
};
export const RAMP = build([[.3, 1.7, 3, 2.6, .85, 0, 0xc98a4a, 1]]);
{ // wedge for the plywood ramp
  const g = new THREE.BufferGeometry(), v = [[-3, 0, -1.5], [-3, 0, 1.5], [2.75, 1.7, 1.5], [2.75, 1.7, -1.5], [2.75, 0, 1.5], [2.75, 0, -1.5]], f = [[0, 1, 2], [0, 2, 3], [1, 4, 2], [0, 3, 5]], P = []; for (const t of f) for (const i of t) P.push(...v[i]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); RAMP.wedge = g;
}
// ---- shortcuts, 8 m at a time, looking along +x; and the things that burst
const FR = [0xb3201a, 0xe0781a, 0x6f9a2c, 0xc2452a, 0xe3c437, 0x4f2a4a];
const shell = (wall, floor, ceil, trim) => { const g = build([[8, 5, .2, 0, 2.5, 4.05, wall, 1], [8, 5, .2, 0, 2.5, -4.05, wall, 1], [8, .06, 8, 0, 0, 0, floor, 1], [8, .08, .1, 0, 4.72, 3.9, trim, 2], [8, .08, .1, 0, 4.72, -3.9, trim, 2]]); return [g, ceil]; };
/** Adds the ceiling as a sheet you can only see from below, so the overhead view looks straight in. */
const lid = ([g, c], parts) => { const e = build(parts), k = new THREE.Color(c), P = [-4, 4.98, -4, 4, 4.98, -4, 4, 4.98, 4, -4, 4.98, -4, 4, 4.98, 4, -4, 4.98, 4], o = new THREE.BufferGeometry(); const cat = (n, s, x) => o.setAttribute(n, new THREE.Float32BufferAttribute([...g.attributes[n].array, ...e.attributes[n].array, ...x], s)); cat('position', 3, P); cat('normal', 3, Array(6).fill([0, -1, 0]).flat()); cat('color', 3, Array(6).fill([k.r, k.g, k.b]).flat()); cat('fix', 1, Array(6).fill(1)); return o; };
const stalls = [1, -1].flatMap(s => [-2, 2].flatMap((x, i) => [[3.4, .8, .8, x, .45, s * 3.55, 0x7a4a34, 1], ...[-1.2, -.4, .4, 1.2].flatMap((d, j) => [[.76, .1, .78, x + d, .9, s * 3.5, 0x6b4a2c, 1], ...[-.17, .17].flatMap(a => [-.17, .17].map(b => [.33, .3, .33, x + d + a, 1.02 + (a + b) * .12, s * (3.5 + b), FR[(j + i * 2 + (s > 0 ? 3 : 0)) % 6], 1, 1, 1, .95]))]), [3.6, .1, 1.3, x, 2.75, s * 3.4, i ? 0xf4f0ff : 0xff4a5c, 1], ...[-1.35, -.45, .45, 1.35].map(d => [.45, .12, 1.32, x + d, 2.76, s * 3.4, i ? 0x2fae7a : 0xf4f0ff, 1]), [.08, 2.7, .08, x + 1.7, 1.35, s * 2.95, 0x2c2826, 1]]));
const bulbs = [-3, -1.8, -.6, .6, 1.8, 3].map((x, i) => [.17, .22, .17, i % 2 ? x : x, 3.5 + Math.abs(x) * .16, x * .75, [0xffd98a, 0xffc060, 0xffe9b0][i % 3], 2]);
const cabs = [1, -1].flatMap(s => [-3.2, -1.6, 0, 1.6, 3.2].flatMap((x, i) => { const c = [0xff2f7a, 0x27d3ff, 0xc8ff2e, 0xffa62e, 0xa05aff][(i + (s > 0 ? 2 : 0)) % 5]; return [[1.15, 2, .85, x, 1, s * 3.55, 0x18181c, 1], [.9, .62, .06, x, 1.5, s * 3.1, c, 2], [1.1, .3, .1, x, 2.05, s * 3.1, c, 2], [.95, .08, .4, x, 1.05, s * 2.98, 0x2c2c34, 1]]; }));
const cols_ = [1, -1].flatMap(s => [[.7, 5, .7, -3, 2.5, s * 3.6, 0x9a978e, 1], [.74, .3, .74, -3, .7, s * 3.6, 0xffc22e, 1], [.74, .3, .74, -3, 1.3, s * 3.6, 0xffc22e, 1], [.74, .3, .74, -3, 1, s * 3.6, 0x18181a, 1], [3.4, .1, .22, 1, 4.4, s * 1.6, 0xe4f2ff, 2], [2.6, .02, .3, 1.2, .045, s * 2.6, 0xffc22e, 1]]);
export const HALL = [
  lid(shell(0x8d5a44, 0x5a5048, 0x2a2622, 0xffb868), [...stalls, ...bulbs]),
  lid(shell(0x24222e, 0x18171c, 0x101014, 0xff2f8a), [...cabs, ...[-3, -1, 1, 3].map((x, i) => [.12, .1, 6, x, 4.85, 0, i % 2 ? 0x27d3ff : 0xff2f8a, 2]), [8, .03, .12, 0, .04, 2.7, 0x27d3ff, 2], [8, .03, .12, 0, .04, -2.7, 0xff2f8a, 2]]),
  lid(shell(0x8b8982, 0x55544f, 0x45443f, 0xffe2a8), cols_)
];
/** The lit gate round the mouth of a shortcut; its colour comes from the instance. */
export const GATE = build([[.5, 5.4, .5, 0, 2.7, 4.2, 0x232427, 1], [.5, 5.4, .5, 0, 2.7, -4.2, 0x232427, 1], [.12, 5.1, .16, -.3, 2.55, 3.92, W, 2.1], [.12, 5.1, .16, -.3, 2.55, -3.92, W, 2.1], [.12, .16, 8, -.3, 5.05, 0, W, 2.1], [.6, .5, 8.9, 0, 5.3, 0, 0x232427, 1]]);
export const PROPS = [
  build([[.9, .7, .8, 0, .36, 0, 0xb5793f, 1], [.92, .1, .82, 0, .2, 0, 0x8a5628, 1], [.92, .1, .82, 0, .55, 0, 0x8a5628, 1], [.8, .12, .7, 0, .74, 0, 0xffa03a, 1]]),
  build([[.8, .7, .8, 0, .35, 0, 0x2a2748, 1, .5, .5], [.2, .16, .2, 0, .76, 0, 0x4a4678, 1]]),
  build([[.6, .06, .6, 0, .03, 0, 0xff6a1a, 1], [.4, .8, .4, 0, .44, 0, 0xff6a1a, 1, .2, .2], [.33, .16, .33, 0, .5, 0, 0xffffff, 1, .8, .8]]),
  build([[-.5, 24, .03, 0, 0, 0, 0xe8e4da, 1]].map(() => [new THREE.CylinderGeometry(.46, .46, .03, 24).translate(0, .77, 0)]).map(q => solid(q[0], 0xe6e2d8)).concat([solid(new THREE.TorusGeometry(.46, .016, 5, 24).rotateX(1.571).translate(0, .77, 0), 0x3a3c40, 1), solid(new THREE.CylinderGeometry(.2, .24, .05, 14).translate(0, .025, 0), 0x26272a),
    ...[1, -1].flatMap(k => [solid(new THREE.CylinderGeometry(.035, .028, .08, 10).translate(k * .22, .825, k * -.14), 0xffffff), solid(new THREE.CylinderGeometry(.07, .06, .012, 12).translate(k * .22, .79, k * -.14), 0xffffff), solid(new THREE.CylinderGeometry(.029, .029, .004, 10).translate(k * .22, .862, k * -.14), 0x2a1408), solid(soft(.42, .04, .42, .5, 12, 6).translate(k * .97, .485, 0), 0x9a2f3a), limb([[k * 1.15, .485, -.18], [k * 1.2, .86, -.17], [k * 1.21, .96, 0], [k * 1.2, .86, .17], [k * 1.15, .485, .18]], .013, 0x2c2e33, 1, 6, 12), limb([[k * 1.17, .62, -.17], [k * 1.215, .64, 0], [k * 1.17, .62, .17]], .011, 0x2c2e33, 1, 5, 6), ...[[.17, .17], [.17, -.17], [-.17, .17], [-.17, -.17]].map(([x, z]) => limb([[k * .97 + x, .485, z], [k * .97 + x * 1.2, 0, z * 1.15]], .012, 0x2c2e33, 1, 5, 1))]),
    [.045, 2.5, .045, 0, 1.25, 0, 0xd8d8d6, 1], solid(new THREE.ConeGeometry(1.35, .42, 8, 1).toNonIndexed().translate(0, 2.5, 0), 0xd8344e), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => solid(new THREE.BoxGeometry(1.0, .13, .015).translate(0, 2.23, 1.235).rotateY(i * Math.PI / 4 + Math.PI / 8), i % 2 ? 0xf4f0ea : 0xd8344e))])),
  build([[2.6, .8, 1.1, 0, .42, 0, 0x7a4a34, 1], ...FR.slice(0, 4).map((c, i) => [.6, .3, 1, -.95 + i * .64, .96, 0, c, 1, .85, .8]), [2.8, .1, 1.7, 0, 2.5, 0, 0xffffff, 1], ...[-1.1, -.35, .4, 1.1].map(d => [.38, .12, 1.72, d, 2.51, 0, 0xff4a5c, 1]), [.08, 2.5, .08, 1.3, 1.25, .5, 0x2c2826, 1], [.08, 2.5, .08, -1.3, 1.25, .5, 0x2c2826, 1], [.14, .18, .14, 0, 2.2, .5, 0xffd98a, 2]]),
  build([[.9, .5, .9, 0, .25, 0, 0x18181c, 1], [.7, .1, .7, 0, .56, 0, 0xff2f7a, 2]])
];
/** One metre of spike strip, x across the road: a hinged black tray with two rows of steel. */
export const STRIP = build([[.5, .07, .95, -.25, .035, 0, 0xffc21e, 1.5], [.5, .07, .95, .25, .035, 0, 0x101114, 1], ...[-.38, -.13, .13, .38].flatMap(x => [-.3, .3].map(z => [.09, .32, .09, x, .2, z, 0xf2f5f8, 1.8, .08, .08]))]);
/** The cafe set from across the street. */
export const CAFE = build([solid(new THREE.CylinderGeometry(.46, .46, .03, 8, 1).toNonIndexed().translate(0, .77, 0), 0xe6e2d8), ...[1, -1].flatMap(k => [[.42, .04, .42, k * .97, .485, 0, 0x9a2f3a, 1], [.03, .42, .34, k * 1.18, .72, 0, 0x2c2e33, 1], [.34, .44, .34, k * .97, .23, 0, 0x1c1d20, 1, .9, .9]]), [.05, 2.5, .05, 0, 1.25, 0, 0xd8d8d6, 1], solid(new THREE.ConeGeometry(1.35, .5, 8, 1).toNonIndexed().translate(0, 2.44, 0), 0xd8344e)]);
/** One mesh out of many pieces of the same stuff. */
const join = gs => { const P = [], N = []; for (const q of gs) { const g = Array.isArray(q) ? q[0] : q.index ? q.toNonIndexed() : q; for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return o; };
const rider = (c, r = .8, m = 0, e = 0) => mat({ color: c, roughness: r, metalness: m, emissive: e });
const FOLD = 'float rh(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.5);}float rn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z);}', FOLDS = '{vec3 q=vec3(vO.x*13.+vO.y*9.,vO.y*13.-vO.x*9.,vO.z*13.);vec2 e=vec2(.16,0.);float b=rn(q);normal=normalize(normal-mat3(viewMatrix)*(vec3(rn(q+e.xyy),rn(q+e.yxy),rn(q+e.yyx))-b)*2.);diffuseColor.rgb*=.86+.26*b;}';
const weave = (c, r) => { const m = rider(c, r); m.userData.weave = 1; return m; }; // cloth with folds

/** The messenger and the bike. Forward is +x. Merged by material; cranks, front end, head and legs move on their own. */
/** The pieces of a group that share a joint become one mesh: colour, gloss and cloth folds travel with the vertices, and the three paint colours stay live. */
export function fuse(root, R) {
  const all = []; root.traverse(o => { if (!o.isMesh) all.push(o); });
  const M = R.oneM ||= mat({ roughness: 1, metalness: 1 }, s => {
    s.uniforms.uPal = { value: [R.frameM.color, R.jacketM.color, R.bagM.color] };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 col,emi;attribute vec4 fin;varying vec3 vO,vK,vE;varying vec4 vF;uniform vec3 uPal[3];').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vE=emi;vF=fin;vK=fin.w<.5?col:fin.w<1.5?uPal[0]:fin.w<2.5?uPal[1]:uPal[2];');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vK,vE;varying vec4 vF;' + FOLD).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=vK;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vF.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vF.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=vE;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(vF.z>.5)' + FOLDS);
  }); M.customProgramCacheKey = () => 'fused';
  for (const g of all) {
    const ms = g.children.filter(o => o.isMesh && o.material.isMeshStandardMaterial); if (ms.length < 1) continue; const gs = [], K = [], F = [], E = [];
    for (const o of ms) { o.updateMatrix(); const q = join([o.geometry]).applyMatrix4(o.matrix), m = o.material, c = m.color, e = m.emissive, w = [R.frameM, R.jacketM, R.bagM].indexOf(m) + 1; gs.push(q); for (let i = q.attributes.position.count; i--;) { K.push(c.r, c.g, c.b); F.push(m.roughness, m.metalness, m.userData.weave ? 1 : 0, w); E.push(e.r, e.g, e.b); } g.remove(o); }
    const q = join(gs); q.setAttribute('col', new THREE.Float32BufferAttribute(K, 3)); q.setAttribute('fin', new THREE.Float32BufferAttribute(F, 4)); q.setAttribute('emi', new THREE.Float32BufferAttribute(E, 3)); const o = new THREE.Mesh(weld(q), M); o.castShadow = ms[0].castShadow; o.frustumCulled = ms[0].frustumCulled; g.add(o);
  }
}
export class Rider {
  constructor() {
    const V = (...a) => new THREE.Group(...a); this.root = V(); this.lean = V(); this.root.add(this.lean); this.bike = V(); this.body = V(); this.lean.add(this.bike, this.body); this.front = V(); this.front.position.x = .42; this.bike.add(this.front);
    this.frameM = rider(0xff3d6e, .22, .25); this.jacketM = weave(0xc8ff2e, .66); this.bagM = weave(0xff7a1a, .8); const dark = rider(0x15161a, .7), cloth_ = weave(0x1a1c24, .85), rub = rider(0x0d0d0e, .92), skin_ = rider(0xb98467, .55), white = rider(0xeeeeea, .35), steel = rider(0xc9ccd0, .2, 1), shine = rider(0xdfe4ea, .3, .3, 0x2c2e30), red = rider(0xff1020, .4, 0, 0xff0a18), lampM = rider(0xffffff, .3, 0, 0xfff0d0); red.emissiveIntensity = 3; lampM.emissiveIntensity = 4;
    const mesh = (gs, m, p) => { const o = new THREE.Mesh(join([gs].flat(1)), m); o.castShadow = true; p.add(o); return o; }, L = (P, R, n = 9, m = 6, w = 1) => limb(P, R, 0, 1, n, m, w)[0], T = (a, b, r, r2 = r) => L([a, b], [r, r2], 9, 1), at = (g, x, y, z, rz = 0, ry = 0) => g.rotateY(ry).rotateZ(rz).translate(x, y, z), disc = (r, w, x, y, z, n = 28) => new THREE.CylinderGeometry(r, r, w, n).rotateX(Math.PI / 2).translate(x, y, z), S = [1, -1], both = f => S.flatMap(f);
    // wheels: a deep bright rim, thin spokes laced to both flanges
    const wheel_ = p => { const w = V(); p.add(w); mesh(new THREE.TorusGeometry(.336, .0165, 8, 40), rub, w); mesh([new THREE.TorusGeometry(.306, .017, 6, 40).scale(1, 1, .6), new THREE.TorusGeometry(.291, .008, 5, 40)], this.frameM, w); mesh([disc(.018, .1, 0, 0, 0, 10), ...S.map(k => disc(.03, .006, 0, 0, k * .03, 14)), ...Array.from({ length: 20 }, (_, i) => { const a = i / 20 * 6.2832, b = a + (i % 4 < 2 ? .9 : -.9), k = i % 2 ? .03 : -.03; return L([[Math.cos(b) * .028, Math.sin(b) * .028, k], [Math.cos(a) * .295, Math.sin(a) * .295, 0]], .0022, 3, 1); })], steel, w); return w; };
    const wr = wheel_(this.bike), wf = wheel_(this.front); wr.position.set(-.52, .35, 0); wf.position.set(.1, .35, 0); this.wheels = [wr, wf];
    // frame, then everything that steers
    mesh([T([-.1, .3, 0], [.385, .79, 0], .023), T([-.235, .83, 0], [.37, .85, 0], .017), T([-.1, .3, 0], [-.25, .88, 0], .0175), T([.41, .72, 0], [.355, .9, 0], .024), disc(.028, .08, -.1, .3, 0, 14), ...both(k => [L([[-.1, .3, k * .03], [-.3, .315, k * .045], [-.52, .35, k * .058]], [.013, .011, .009], 7, 4), L([[-.235, .82, k * .018], [-.4, .57, k * .04], [-.52, .35, k * .058]], [.01, .009, .008], 7, 4)])], this.frameM, this.bike);
    mesh([T([-.25, .86, 0], [-.272, .95, 0], .0135), ...both(k => T([-.36, .952, k * .022], [-.2, .955, k * .022], .004)), ...S.map(k => disc(.013, .012, -.52, .35, k * .064, 10))], steel, this.bike); mesh([at(soft(.15, .045, .145, .7, 12, 8), -.33, .972, 0), at(soft(.2, .04, .05, .8, 12, 8), -.2, .97, 0), new THREE.TorusGeometry(.021, .005, 5, 12).rotateX(1.57).translate(-.25, .88, 0)], dark, this.bike);
    const X = .42; mesh(both(k => L([[.392 - X, .74, k * .03], [.43 - X, .62, k * .05], [.52 - X, .35, k * .054]], [.016, .014, .009], 8, 5)).concat(T([.385 - X, .75, -.045], [.385 - X, .75, .045], .017)), this.frameM, this.front); mesh([T([.355 - X, .9, 0], [.35 - X, .93, 0], .022), T([.35 - X, .925, 0], [.44 - X, .95, 0], .014), T([.44 - X, .95, -.2], [.44 - X, .95, .2], .0125), ...S.map(k => disc(.013, .012, .1, .35, k * .06, 10)), ...both(k => L([[.44 - X, .95, k * .19], [.47 - X, .957, k * .215], [.535 - X, .975, k * .215]], .012, 8, 6))], steel, this.front);
    mesh(both(k => L([[.462 - X, .956, k * .213], [.54 - X, .977, k * .215]], .0165, 8, 2)), rub, this.front); mesh([at(soft(.05, .035, .035, .7), .49 - X, .925, 0)], dark, this.front); mesh([disc(.014, .006, 0, 0, 0, 12).rotateY(1.57).translate(.517 - X, .925, 0)], lampM, this.front); mesh([at(soft(.022, .04, .032, .7), -.29, .885, 0)], red, this.bike);
    // drivetrain
    const ring_ = new THREE.TorusGeometry(.082, .009, 5, 36).scale(1, 1, .5).translate(0, 0, .045); this.crank = V(); this.crank.position.set(-.1, .3, 0); this.bike.add(this.crank); mesh([ring_, ...[0, 1, 2, 3, 4].map(i => new THREE.BoxGeometry(.075, .016, .006).translate(.04, 0, .045).rotateZ(i * 1.2566)), ...S.map(k => T([0, 0, k * .062], [k * .17, 0, k * .068], .013, .01)), disc(.012, .14, 0, 0, 0, 10)], steel, this.crank);
    mesh([T([-.1, .3 + .085, .045], [-.52, .35 + .034, .045], .0045), T([-.1, .3 - .085, .045], [-.52, .35 - .034, .045], .0045), new THREE.TorusGeometry(.034, .006, 4, 16).translate(-.52, .35, .045)], dark, this.bike);
    // the messenger: a long bent back, arms to the bars
    const B = this.body, U = this.up = V(); B.add(U); mesh([L([[-.265, 1.02, 0], [-.16, 1.17, 0], [.04, 1.31, 0], [.2, 1.385, 0], [.285, 1.41, 0]], [.142, .135, .14, .128, .062], 18, 14, 1.34), ...both(k => [L([[.17, 1.375, k * .125], [.235, 1.28, k * .2], [.3, 1.13, k * .25], [.375, 1.055, k * .235], [.44, .995, k * .215]], [.066, .062, .052, .047, .036], 11, 14)]), new THREE.TorusGeometry(.062, .016, 6, 18).scale(1, 1, 1).rotateY(1.57).rotateZ(.75).translate(.275, 1.415, 0)], this.jacketM, U);
    mesh([at(new THREE.CylinderGeometry(.127, .124, .03, 20, 1, true).scale(1, 1, 1.35), -.2, 1.1, 0, -.86), ...both(k => at(new THREE.CylinderGeometry(.062, .06, .028, 12, 1, true), .25, 1.245, k * .212, .42).toNonIndexed())], shine, U);
    mesh([L([[.23, 1.385, 0], [.33, 1.47, 0]], [.055, .05], 10, 3)], skin_, U); mesh([...both(k => [at(soft(.085, .05, .072, .75, 10, 8), .478, .985, k * .215, .2), ...[0, 1, 2, 3].map(i => L([[.462 + i * .02, 1.0, k * (.2 + .03)], [.464 + i * .02, .975, k * .245], [.466 + i * .02, .95, k * .225]], .0105, 5, 4)), L([[.44, .985, k * .195], [.475, .965, k * .185], [.5, .952, k * .195]], .012, 5, 4)])], dark, U);
    mesh([L([[-.285, .965, 0], [-.24, .985, 0], [-.2, 1.03, 0]], [.1, .122, .12], 16, 8, 1.3)], cloth_, B);
    // bag across the back, its strap, reflective tape and lamp
    const bg = V(); bg.position.set(-.075, 1.385, 0); bg.rotation.z = .5; U.add(bg); mesh([soft(.42, .17, .4, .3, 18, 14), soft(.2, .13, .06, .5).translate(-.02, -.02, .215)], this.bagM, bg); mesh([soft(.27, .175, .41, .28, 18, 14).translate(.085, .012, 0)], this.bagM, bg); mesh([...S.map(k => new THREE.BoxGeometry(.3, .006, .028).translate(.03, .098, k * .11)), ...S.map(k => soft(.045, .02, .042, .4).translate(-.07, .1, k * .11))], dark, bg); mesh([new THREE.BoxGeometry(.03, .007, .3).translate(-.115, .087, 0), new THREE.BoxGeometry(.006, .03, .3).translate(-.211, .02, 0)], shine, bg); mesh([soft(.02, .035, .05, .6).translate(-.214, -.03, 0)], red, bg);
    mesh([L([[.08, 1.42, .17], [.2, 1.44, .13], [.32, 1.34, .02], [.26, 1.22, -.1], [.08, 1.17, -.19]], .02, 6, 12, 1.4)], dark, U);
    // head: turns on its own to look through the corner
    const H = this.head = V(); H.position.set(.35, 1.49, 0); U.add(H); const O = g => g.translate(-.012, -1.622, 0).scale(1.04, 1.04, 1.04).translate(.028, .058, 0); mesh([O(headGeo(18, 14)), at(soft(.028, .048, .025, .8), .128, .036, 0, .3), ...S.map(k => at(soft(.034, .06, .018, .8), .012, .05, k * .079, -.15))], skin_, H); mesh([O(headGeo(18, 14, (x, y) => y < .2 && x < .15 ? Math.min(1, Math.max(0, (y + .6) * 3)) : 0, .05))], rider(0x120d0b, .75), H); mesh([O(headGeo(18, 14, (x, y) => Math.min(1, Math.max(0, (-.02 - y) * 6)), .035))], cloth_, H); mesh([L([[-.04, -.1, 0], [.01, -.045, 0]], [.066, .07], 12, 3)], cloth_, H);
    mesh([new THREE.SphereGeometry(1, 20, 12, 0, 7, 0, 1.75).scale(.137, .115, .1).rotateZ(-.1).translate(.02, .088, 0), ...both(k => [L([[.07, .06, k * .088], [.05, -.02, k * .074], [.075, -.062, 0]], .0035, 4, 6), L([[-.03, .06, k * .088], [.03, -.01, k * .078]], .0035, 4, 3)])], dark, H);
    mesh([-2, -1, 0, 1, 2].map(j => { const z = j * .042, k = Math.sqrt(1 - (j / 2.75) ** 2), P = []; for (let i = 0; i <= 8; i++) { const a = -.12 + i / 8 * 3.32; P.push([.018 + Math.cos(a) * .146 * (.55 + .45 * k) - (a > 2.4 ? (a - 2.4) * .02 : 0), .088 + Math.sin(a) * .128 * k, z * (1 - .22 * Math.abs(Math.cos(a)))]); } return L(P, [.012, .017, .018, .017, .013], 7, 16, 1); }).concat([L(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 6.2832; return [.02 + Math.cos(a) * .143, .078 - Math.cos(a) * .012, Math.sin(a) * .103]; }), .0125, 6, 26)]), white, H);
    mesh([at(soft(.03, .05, .15, .5, 14, 10), .112, .066, 0), ...S.map(k => new THREE.BoxGeometry(.1, .008, .005).translate(.06, .07, k * .08))], rider(0x08090c, .08, .4), H);
    // legs: shorts, knee, calf, sock, shoe
    const lg = (P, n = 12) => L(P.map(q => [0, 0, q[0]]), P.map(q => q[1]), n, 10); this.legs = [-1, 1].map(s => { const t = V(), c = V(), k = V(); B.add(t, c, k); mesh([lg([[-.02, .088], [.25, .092], [.5, .082], [.76, .07]])], cloth_, t); mesh([lg([[.6, .062], [.85, .052], [.99, .05]])], skin_, t); mesh([lg([[-.0, .05], [.16, .052], [.32, .06], [.5, .052], [.75, .036]])], skin_, c); mesh([lg([[.66, .047], [.8, .042], [.98, .038]], 10)], this.jacketM, c);
      mesh([at(soft(.235, .075, .082, .7, 12, 9), .035, .012, 0), at(soft(.08, .07, .07, .7), -.045, .035, 0)], white, k); mesh([at(soft(.245, .022, .086, .5, 12, 6), .035, -.026, 0), at(new THREE.BoxGeometry(.09, .018, .085), .05, -.045, 0), new THREE.BoxGeometry(.03, .05, .088).translate(.055, .012, 0)], dark, k); return { s, t, c, k }; });
    fuse(this.root, this); this.phase = 0; this.push = 0; this.root.scale.setScalar(1.6); this.pose(0, 0);
  }
  /** Off the bike: legs thrown about while there is speed left, then slack. */
  fall(t, v) { const k = Math.min(1, v / 9), A = this.vA, B = this.vB, K = this.vK; for (const l of this.legs) { const a = -.75 + l.s * .35 + Math.sin(t * 11 + l.s * 1.9) * .75 * k, b = a - .7 - .6 * k * (1 + Math.sin(t * 8.3 + l.s)); A.set(-.23, 1.0, l.s * .1); K.set(-.23 + Math.sin(a + .9) * .44, 1 - Math.cos(a + .9) * .44, l.s * (.16 + .1 * k)); B.set(K.x + Math.sin(b + .9) * .42, K.y - Math.cos(b + .9) * .42, l.s * (.17 + .12 * k)); this.link(l.t, A, K); this.link(l.c, K, B); l.k.position.copy(B); l.k.position.y -= .03; l.k.rotation.z = b + .6; } this.up.rotation.set(Math.sin(t * 7) * .2 * k, Math.sin(t * 5.1) * .25 * k, 0); this.head.rotation.set(0, Math.sin(t * 6) * .4 * k, .25 * k); }
  /** Hands on the bars, legs straight out behind; tuck: knees pulled up clear of the frame going round. */
  fly(q, tuck) {
    const a = (tuck ? -.34 : -.55) * q, c = Math.cos(a), s = Math.sin(a); this.body.rotation.z = a; this.body.position.x = .46 - .46 * c + .97 * s; this.body.position.y += .97 - .46 * s - .97 * c; this.head.rotation.z = .35 * q;
    const A = this.vA, B = this.vB, K = this.vK; for (const l of this.legs) { A.set(-.23, 1, l.s * .1); (tuck ? K.set(.12, .88, l.s * .2) : K.set(-.6, .8 + l.s * .02, l.s * .13)).lerp(l.c.position, 1 - q); (tuck ? B.set(-.2, .6, l.s * .17) : B.set(-.98, .57 + l.s * .05, l.s * (.15 + .05 * q))).lerp(l.k.position, 1 - q); this.link(l.t, A, K); this.link(l.c, K, B); l.k.position.copy(B); l.k.rotation.z += ((tuck ? -.3 : -1.25) - l.k.rotation.z) * q; }
  }
  link(m, a, b) { m.position.copy(a); m.scale.z = a.distanceTo(b); m.quaternion.setFromUnitVectors(this.vZ, this.vW.copy(b).sub(a).normalize()); }
  /** spin: how far the pedals went; steer: where the bars and eyes point; push: how hard, 0–1. */
  pose(spin, lean, steer = 0, push = 0) {
    this.phase += spin; this.lean.rotation.x = lean; for (const w of this.wheels) w.rotation.z = -this.phase * 2.6; this.crank.rotation.z = -this.phase; this.push += (push - this.push) * .12; const ph = this.phase, q = this.push;
    this.front.rotation.y += (-steer * .14 - this.front.rotation.y) * .25; this.head.rotation.y += (-steer * .55 - this.head.rotation.y) * .15; this.head.rotation.x = -lean * .45; this.head.rotation.z = 0; this.up.rotation.set(Math.sin(ph) * (.018 + .05 * q), Math.sin(ph) * (.01 + .03 * q), Math.cos(ph * 2) * (.005 + .012 * q));
    const A = this.vA ||= new THREE.Vector3(), B = this.vB ||= new THREE.Vector3(), K = this.vK ||= new THREE.Vector3(); this.vW ||= new THREE.Vector3(); this.vZ ||= new THREE.Vector3(0, 0, 1);
    for (const l of this.legs) {
      const a = -ph + (l.s > 0 ? 0 : Math.PI), z = l.s * .118, tip = -.22 - .3 * Math.max(0, Math.sin(a + .6)); // toes drop on the way up; the sole stays on the pedal
      A.set(-.23, 1.0, l.s * .1); B.set(-.1 + Math.cos(a) * .17 - .055 * Math.cos(tip), .3 + Math.sin(a) * .17 + .05 - .055 * Math.sin(tip), z); l.k.position.copy(B); l.k.rotation.z = tip; B.x -= .045 * Math.cos(tip); B.y += .055; const d = Math.min(.87, A.distanceTo(B)), h = Math.sqrt(Math.max(.002, .44 * .44 - d * d / 4)), dx = (B.x - A.x) / d, dy = (B.y - A.y) / d; K.set((A.x + B.x) / 2 - dy * h, (A.y + B.y) / 2 + dx * h, z * 1.12);
      this.link(l.t, A, K); this.link(l.c, K, B);
    }
  }
}

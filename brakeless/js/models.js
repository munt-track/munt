// Chunky low-poly models. `fix`: 0 takes the paint colour, 1 keeps its own, 2 glows, 3/4 are the red/blue strobes.
import * as THREE from 'three';
import { uni } from './world.js';
import { SD, SKYF, MIRR, LITE, lu, mat } from './real.js';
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
 c=mix(c,vec3(.018,.018,.02),cA.g);cR=mix(cR,.55,cA.g);if(k>3){c=mix(c,k==4?vec3(.012,.05,.24):vec3(.8),cA.b);}else{c=mix(c,vec3(.62,.63,.65),cA.b);cM=cA.b;cR=mix(cR,.22,cA.b);}
 c*=1.-.9*cB.b;c=mix(c,vec3(.55,.56,.58),cB.r);c=mix(c,vec3(.32,.008,.008),cB.g);cR=mix(cR,.12,max(cB.r,cB.g));c*=1.-cA.r;cR=mix(cR,.06,cA.r);diffuseColor.rgb=c;}`;
// lamps, clear coat and the view through the glass
const GLOW = `int k=int(vF-19.5);mat3 iv=transpose(mat3(viewMatrix));vec3 wn=iv*normal,wv=iv*normalize(-vViewPosition),r=reflect(wv,wn);float c1=max(-dot(wv,wn),0.),fz=pow(1.-c1,5.),who=mod(floor((vSig+.01)/8.),2.);vec3 rf=r.y>-.05?mirrorOf(r,2.):vec3(.05);
 float dull=1.-.8*max(cA.g,cB.b);totalEmissiveRadiance+=rf*(.04+.7*fz)*dull*(1.-cA.r)*smoothstep(.15,.6,vO.y)*(1.-.5*min(1.,dz));
 if(cA.r>.01){vec4 g=cabin(vO,normalize(vD),vDm.xyz,k,who,fract(vSig+.0001)*17.);vec3 se=g.a>.5?min(mirrorOf(wv,2.),vec3(3.))*.42:g.rgb*1.5*(1.-.8*uTod.x);float cr=0.;if(dF>1.5&&vO.x>0.){vec2 q=vec2(vO.z,vO.y-vO.x)*3.;float a=atan(q.y+3.,q.x-.6),l=length(q-vec2(.6,-3.)),w=fwidth(l)*3.;cr=(smoothstep(.985,.999,sin(a*11.+sin(l*5.)*.5))*.5+smoothstep(.975,.998,sin(l*9.+sin(a*11.)*.8))*.35)*smoothstep(2.6,.4,l)*step(w,.4);}totalEmissiveRadiance+=cA.r*(se*(1.-.06-.9*fz)*vec3(.86,.95,.92)+rf*(.06+.9*fz)+vec3(.5)*cr);}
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
const wins = (L, w, y, n) => { const o = []; for (let i = 0; i < n; i++) o.push([L / n * .86, .95, w + .03, -L / 2 + L / n * (i + .5), y, 0, GL, 1.25]); return o; };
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
const busEnd = [[.05, 1.35, 2.3, 6.01, 1.95, 0, GL, 1.25], [.06, .3, 1.7, 6.02, 2.93, 0, 0x0a0a0a, 1], [.07, .17, 1.3, 6.03, 2.93, 0, 0xffa21a, 2], [.05, .8, 1.9, -6.01, 2.3, 0, GL, 1.25]];
const wh4 = (x, z, r, w) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => wheel(a > 0 ? x[0] : x[1], b * z, r, w, 1));
export const KINDS = [
  { g: ride(0, 0), L: 2.3, W: .95 },
  { g: ride(1, 0, cabSign), L: 2.35, W: .95, taxi: 1 },
  { g: ride(2, 0), L: 2.45, W: 1.02 },
  { g: ride(3, 0), L: 3.2, W: 1.05 },
  { g: build([[12, 2.72, 2.6, 0, 1.74, 0, W, 0, .995, .97, .12], ...wins(10.9, 2.58, 2.15, 8), ...busEnd, [11.9, .34, 2.62, 0, .72, 0, 0x14397f, 1, 1, 1, .1], [11.9, .05, 2.63, 0, 1.38, 0, 0xe2b21a, 1], ...[.95, -.95].flatMap(z => [[.08, .2, .42, 6.0, .85, z, HL, 2, 1, 1, .4], [.08, .36, .3, -6.0, .95, z, TL, 5, 1, 1, .4], [.08, .16, .24, -6.0, 1.35, z, 0xff9a1e, z > 0 ? 7 : 6], [.08, .12, .2, 6.0, 1.12, z * 1.1, 0xff9a1e, z > 0 ? 7 : 6], [.1, .4, .2, 6.25, 2.1, z * 1.35, PL, 1, 1, 1, .4]]), [.9, 2.1, .04, 4.85, 1.45, 1.3, GL, 1.25], [1.1, 2.1, .04, -.8, 1.45, 1.3, GL, 1.25], [2.4, .3, 1.7, -3, 3.2, 0, 0xc9cccc, 1, .94, .94], [1.8, .26, 1.5, 2.6, 3.2, 0, 0xc9cccc, 1, .94, .94], ...wh4([3.9, -3.6], 1.18, .48, .26)]), L: 6, W: 1.3, bus: 1 },
  { g: build([[5.4, 2.75, 2.4, -1, 2.18, 0, 0xe9e8e3, 1, 1, .99], [5.44, .07, 2.44, -1, 3.52, 0, 0xa8abad, 1.4], [5.44, .09, 2.44, -1, .84, 0, 0xa8abad, 1.4], [.03, 2.3, 2.1, -3.72, 2.1, 0, 0xcfd0cc, 1], [6.6, .18, .9, -.2, .62, 0, PL, 1], [1.75, 1.55, 2.16, 2.72, 1.3, 0, W, 0, .9, .95, .18], [1.25, .72, 2.08, 2.62, 2.05, 0, W, 0, .78, .92, .2], [.5, .62, 1.9, 3.1, 1.95, 0, GL, 1.25, .5, .95], [.75, .52, 2.12, 2.6, 1.95, 0, GL, 1.25, .85, .93], [.06, .3, 1.3, 3.6, 1.1, 0, 0x0b0c0d, 1], [.2, .24, 2.2, 3.6, .6, 0, 0x2a2c2f, 1, 1, 1, .3], ...[.85, -.85].flatMap(z => [[.1, .2, .32, 3.6, .92, z, HL, 2, 1, 1, .4], [.06, .24, .24, -3.73, .7, z, TL, 5], [.06, .12, .2, -3.73, .98, z, 0xff9a1e, z > 0 ? 7 : 6], [.06, .1, .14, 3.6, .76, z * 1.1, 0xff9a1e, z > 0 ? 7 : 6], [.1, .42, .2, 3.1, 1.95, z * 1.46, PL, 1, 1, 1, .4]]), ...wh4([2.5, -2.4], 1.03, .46, .26)]), L: 3.75, W: 1.2 },
];
/** A car a block or more away: the silhouette, dark glass and lights. */
const away = (L, w, o, extra = []) => { const b = o.belt || .94, r = o.roof || 1.44, f = o.ws ?? .95, a = o.rs ?? -1.75, m = (f + a) / 2, l = f - a; return build([[L, b - .3, w, 0, (b + .3) / 2, 0, W, 0, .98, .92], [l, r - b, w * .9, m, (r + b) / 2, 0, 0x0a0d10, 1, o.van ? .92 : .66, .8], [l * (o.van ? .9 : .62), .05, w * .73, m, r + .02, 0, W, 0], [L * .8, .34, w * .96, 0, .17, 0, 0x08080a, 1], [.06, .13, w * .86, -L / 2 - .01, b - .24, 0, TL, 5], [.06, .12, w * .84, L / 2 + .01, b - .28, 0, HL, 2], ...extra]); };
export const AWAY = [away(4.6, 1.9, SEDAN), away(4.7, 1.9, TAXI, [[.3, .18, .7, -.35, 1.82, 0, HL, 2]]), away(4.9, 2.05, SUV), away(6.4, 2.1, VAN)];
const ram = (x, y, h) => [...[.34, -.34].map(z => [.09, h + .1, .07, x + .03, y, z, PL, 1]), ...[.5, 0, -.5].map(k => [.06, .055, 1.2, x + .06, y + h * k, 0, PL, 1])];
const bar = (y, x = -.2) => [[.26, .11, .62, x, y, .36, 0xff1020, 3, .9, 1, .3], [.26, .11, .62, x, y, -.36, 0x1a45ff, 4, .9, 1, .3], [.27, .1, .14, x, y, 0, 0xd8dade, 1], [.12, .07, 1.2, x, y - .07, 0, PL, 1]];
export const COPS = {
  car: { g: ride(0, 1, [...bar(1.56, -.3), ...ram(2.42, .56, .34), [.02, .5, .02, -2, 1.3, .3, PL, 1]], 4, 4.8, 1.95, 1.02), L: 2.4, W: 1, col: 0xf0f1f2 },
  suv: { g: ride(2, 1, [...bar(2.03, -.1), ...ram(2.68, .72, .46)], 5, 5.3, 2.2, 1.04), L: 2.65, W: 1.1, col: 0x14161c },
  moto: { g: build([[-.33, 18, .12, .78, .33, 0, TY, 1.5], [-.33, 18, .16, -.74, .33, 0, TY, 1.5], [-.21, 14, .13, .78, .33, 0, 0xb4b7bb, 1], [-.21, 14, .17, -.74, .33, 0, 0xb4b7bb, 1], [.62, .34, .26, .02, .46, 0, 0x26282b, 1], [.66, .3, .32, .16, .84, 0, W, 0, .8, .8], [.7, .13, .32, -.42, .84, 0, PL, 1], [.08, .72, .07, .68, .68, .09, CH, 1.4], [.08, .72, .07, .68, .68, -.09, CH, 1.4], [.3, .46, .5, .55, 1.0, 0, W, 0, .5, .7], [.05, .42, .4, .5, 1.34, 0, GL, 1.25, 1, .8], [.08, .05, .76, .4, 1.08, 0, PL, 1], [.5, .3, .2, -.72, .7, .24, W, 0], [.5, .3, .2, -.72, .7, -.24, W, 0], [.1, .16, .2, .71, .98, 0, HL, 2], [.06, .1, .2, -1.02, .8, 0, TL, 5],
    [.32, .62, .42, -.18, 1.24, 0, 0x16203e, 1, 1.05, 1.15], [.52, .19, .18, .02, .95, .2, 0x16203e, 1], [.52, .19, .18, .02, .95, -.2, 0x16203e, 1], [.17, .5, .15, .2, .65, .24, 0x16203e, 1], [.17, .5, .15, .2, .65, -.24, 0x16203e, 1], [.28, .12, .12, .24, .38, .25, PL, 1], [.28, .12, .12, .24, .38, -.25, PL, 1], [.52, .13, .13, .14, 1.24, .27, 0x16203e, 1], [.52, .13, .13, .14, 1.24, -.27, 0x16203e, 1], [.31, .3, .28, -.1, 1.72, 0, 0xeef0f2, 1], [.08, .13, .24, .05, 1.7, 0, GL, 1.25], [.12, .12, .12, -.98, 1.02, .16, 0xff1020, 3], [.12, .12, .12, -.98, 1.02, -.16, 0x1a45ff, 4]], .5), L: 1.1, W: .4, col: 0xf4f4ff }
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
  build([[1, .07, 1, 0, .8, 0, 0xf4f0ff, 1], [.1, .8, .1, 0, .4, 0, 0x26272a, 1], [.12, .14, .12, .2, .9, .1, 0xffb12e, 1], [.45, .9, .45, .95, .45, 0, 0xff4a6c, 1, 1, .9], [.45, .9, .45, -.95, .45, 0, 0xff4a6c, 1, 1, .9], [.06, 2.3, .06, 0, 1.2, 0, 0xd8d8d6, 1], [2.1, .5, 2.1, 0, 2.5, 0, 0xff4a6c, 1, .06, .06]]),
  build([[2.6, .8, 1.1, 0, .42, 0, 0x7a4a34, 1], ...FR.slice(0, 4).map((c, i) => [.6, .3, 1, -.95 + i * .64, .96, 0, c, 1, .85, .8]), [2.8, .1, 1.7, 0, 2.5, 0, 0xffffff, 1], ...[-1.1, -.35, .4, 1.1].map(d => [.38, .12, 1.72, d, 2.51, 0, 0xff4a5c, 1]), [.08, 2.5, .08, 1.3, 1.25, .5, 0x2c2826, 1], [.08, 2.5, .08, -1.3, 1.25, .5, 0x2c2826, 1], [.14, .18, .14, 0, 2.2, .5, 0xffd98a, 2]]),
  build([[.9, .5, .9, 0, .25, 0, 0x18181c, 1], [.7, .1, .7, 0, .56, 0, 0xff2f7a, 2]])
];
const SK = 0xb98467, HR = 0x1c1411;
export const PED = build([[.17, .46, .17, 0, .62, .1, 0x1b2230, 8, 1.15, 1.1], [.13, .46, .13, .01, .27, .1, 0x1b2230, 8, 1.2, 1.2], [.17, .46, .17, 0, .62, -.1, 0x1b2230, 9, 1.15, 1.1], [.13, .46, .13, .01, .27, -.1, 0x1b2230, 9, 1.2, 1.2], [.27, .1, .1, .06, .05, .1, 0xdcdad4, 8], [.27, .1, .1, .06, .05, -.1, 0xdcdad4, 9],
  [.25, .2, .35, 0, .88, 0, 0x1b2230, 1], [.27, .62, .4, 0, 1.17, 0, W, 0, .95, 1.12, .55], [.11, .36, .11, 0, 1.28, .25, W, 10, 1.15, 1.15], [.1, .34, .1, .03, 1.02, .27, W, 10], [.11, .36, .11, 0, 1.28, -.25, W, 11, 1.15, 1.15], [.1, .34, .1, .03, 1.02, -.27, W, 11], [.09, .13, .07, .05, .82, .27, SK, 10], [.09, .13, .07, .05, .82, -.27, SK, 11],
  [.11, .14, .11, 0, 1.5, 0, SK, 1], [.2, .26, .17, .015, 1.65, 0, SK, 1, 1, 1, .8], [.05, .05, .04, .115, 1.64, 0, SK, 1], [.22, .15, .19, -.015, 1.745, 0, HR, 1, .9, .9, .8], [.1, .2, .18, -.075, 1.67, 0, HR, 1, 1, 1, .8]], .62);

/** The messenger and the bike. Forward is +x. Built from separate limbs so the legs can turn. */
export class Rider {
  constructor() {
    this.root = new THREE.Group(); this.lean = new THREE.Group(); this.root.add(this.lean); this.bike = new THREE.Group(); this.body = new THREE.Group(); this.lean.add(this.bike, this.body);
    const lam = (c, r = .8, m = 0) => mat({ color: c, roughness: r, metalness: m });
    this.frameM = lam(0xff3d6e, .22, .25); this.jacketM = lam(0xc8ff2e, .72); this.bagM = lam(0xff7a1a, .85); const dark = lam(0x15161a, .7), rub = lam(0x0d0d0e, .92), skin_ = lam(0xb98467, .6), white = lam(0xeeeeea, .35), steel = lam(0xc9ccd0, .2, 1);
    const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = true; p.add(o); return o; };
    const rod = (a, b, t, m, p, t2 = t) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = mesh(new THREE.CylinderGeometry(t2 / 2, t / 2, A.distanceTo(B), 10), m, p); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return o; };
    this.wheels = [-.52, .52].map(x => { const w = new THREE.Group(); w.position.set(x, .35, 0); mesh(new THREE.TorusGeometry(.335, .016, 8, 32), rub, w); mesh(new THREE.TorusGeometry(.31, .014, 6, 32), dark, w); mesh(new THREE.CylinderGeometry(.022, .022, .09, 8).rotateX(Math.PI / 2), steel, w); for (let i = 0; i < 8; i++) { const s = mesh(new THREE.BoxGeometry(.62, .004, .004), steel, w); s.rotation.z = i * Math.PI / 8; s.position.z = i % 2 ? .012 : -.012; } this.bike.add(w); return w; });
    const f = this.frameM, b = this.bike; rod([-.1, .3, 0], [.38, .78, 0], .042, f, b); rod([-.23, .82, 0], [.36, .84, 0], .034, f, b); rod([-.1, .3, 0], [-.25, .88, 0], .034, f, b); rod([-.25, .86, 0], [-.27, .95, 0], .026, steel, b); for (const s of [-1, 1]) { rod([-.1, .3, s * .03], [-.52, .35, s * .055], .02, f, b); rod([-.23, .8, s * .02], [-.52, .35, s * .055], .018, f, b); rod([.385, .76, s * .035], [.52, .35, s * .05], .026, f, b, .018); } rod([.35, .88, 0], [.39, .74, 0], .046, f, b); rod([.36, .9, 0], [.44, .94, 0], .026, dark, b); rod([.44, .95, -.21], [.44, .95, .21], .024, dark, b); for (const s of [-1, 1]) rod([.44, .95, s * .21], [.52, .96, s * .21], .03, rub, b);
    mesh(new THREE.CylinderGeometry(.095, .095, .008, 24).rotateX(Math.PI / 2), steel, b).position.set(-.1, .3, .05); const sd = mesh(soft(.27, .055, .14, .6), dark, b); sd.position.set(-.27, .965, 0);
    const B = this.body, torso = mesh(soft(.66, .27, .39, .72, 18, 12), this.jacketM, B); torso.position.set(.02, 1.21, 0); torso.rotation.z = .55; const hip = mesh(soft(.27, .25, .32, .8, 14, 10), dark, B); hip.position.set(-.2, 1.05, 0);
    const bag = mesh(soft(.45, .22, .4, .32, 14, 10), this.bagM, B); bag.position.set(-.09, 1.4, 0); bag.rotation.z = .55; const flap = mesh(soft(.2, .03, .36, .4), dark, B); flap.position.set(-.02, 1.535, 0); flap.rotation.z = .55; for (const s of [-1, 1]) { const st = mesh(soft(.3, .3, .045, .5), dark, B); st.position.set(.13, 1.27, s * .13); st.rotation.z = .55; }
    rod([.26, 1.36, 0], [.36, 1.48, 0], .11, skin_, B); const hd = mesh(soft(.2, .25, .17, .85, 14, 12), skin_, B); hd.position.set(.385, 1.515, 0); const hel = mesh(new THREE.SphereGeometry(.15, 20, 12, 0, 7, 0, 1.7).scale(1.18, .92, .95), white, B); hel.position.set(.365, 1.56, 0); hel.rotation.z = -.12; for (const z of [-.055, 0, .055]) { const v = mesh(soft(.2, .03, .022, .7), dark, B); v.position.set(.365, 1.692 - Math.abs(z) * .25, z); }
    for (const s of [-1, 1]) { rod([.22, 1.34, s * .17], [.3, 1.12, s * .23], .115, this.jacketM, B, .09); rod([.3, 1.13, s * .23], [.45, .985, s * .2], .085, this.jacketM, B, .07); const j = mesh(new THREE.SphereGeometry(.046, 10, 8), this.jacketM, B); j.position.set(.3, 1.125, s * .23); const sh = mesh(new THREE.SphereGeometry(.068, 12, 8), this.jacketM, B); sh.position.set(.215, 1.34, s * .165); const h = mesh(soft(.09, .06, .08, .7), dark, B); h.position.set(.475, .97, s * .205); }
    const lg = (a, b) => new THREE.CylinderGeometry(b, a, 1, 12).rotateX(Math.PI / 2);
    this.legs = [-1, 1].map(s => { const t = mesh(lg(.082, .058), dark, B), c = mesh(lg(.058, .036), skin_, B), k = mesh(soft(.25, .085, .09, .6), white, B); return { s, t, c, k }; });
    this.phase = 0; this.root.scale.setScalar(1.6); this.pose(0, 0);
  }
  pose(spin, lean) {
    this.phase += spin; this.lean.rotation.x = lean; for (const w of this.wheels) w.rotation.z = -this.phase * 2.6;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), K = new THREE.Vector3();
    const link = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(.5); m.scale.z = a.distanceTo(b); m.up.set(0, 0, 1); const p = m.parent; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize()); };
    for (const l of this.legs) {
      const a = -this.phase + (l.s > 0 ? Math.PI : 0), z = l.s * .12; A.set(-.22, 1.02, z); B.set(-.1 + Math.cos(a) * .17, .32 + Math.sin(a) * .17, z);
      const d = A.distanceTo(B), h = Math.sqrt(Math.max(.002, .44 * .44 - d * d / 4)), dx = (B.x - A.x) / d, dy = (B.y - A.y) / d; K.set((A.x + B.x) / 2 - dy * h, (A.y + B.y) / 2 + dx * h, z);
      link(l.t, A, K); link(l.c, K, B); l.k.position.set(B.x + .05, B.y, z);
    }
  }
}

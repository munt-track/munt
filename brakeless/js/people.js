// People: one body with every haircut and outfit built in; the vertex shader picks each person's look from a seed and walks them, so nobody costs an extra draw.
import * as THREE from 'three';
import { mat, lu } from './real.js';

const P = [], N = [], A = []; // filled per level of detail
const put = (g, limb, m, opt = 0) => { const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position.array, n = o.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]); A.push(limb, m, opt); } };
/** A closed tube up the body. rows: [y, half depth, half width, x, z]; e squares the section off. */
const loft = (rows, n, e = 1) => {
  const p = [], ix = [], k = v => Math.sign(v) * Math.abs(v) ** e; for (const [y, a, b, x = 0, z = 0] of rows) for (let j = 0; j <= n; j++) { const t = j / n * 6.28319; p.push(x + a * k(Math.cos(t)), y, z + b * k(Math.sin(t))); }
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(rows[0][0] < rows[rows.length - 1][0] ? ix : ix.reverse()); g.computeVertexNormals();
  const q = g.attributes.normal; for (let i = 0; i < rows.length; i++) { const a = i * (n + 1), b = a + n, v = [0, 1, 2].map(c => q.array[a * 3 + c] + q.array[b * 3 + c]), l = Math.hypot(...v) || 1; q.setXYZ(a, v[0] / l, v[1] / l, v[2] / l); q.setXYZ(b, v[0] / l, v[1] / l, v[2] / l); } return g;
};
const ball = (w, h, d, x, y, z, n, m, rz = 0) => new THREE.SphereGeometry(.5, n, m).scale(w, h, d).rotateZ(rz).translate(x, y, z);
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const HX = .012, HY = 1.622;
/** A head, or with `f` a cap of hair over it: f gives 0 (tucked under the skin) to 1 (stands proud) for a direction. */
export const head = (n, m, f, k = .1) => { const g = new THREE.SphereGeometry(1, n, m), p = g.attributes.position; for (let i = 0; i < p.count; i++) {
  const x = p.getX(i), y = p.getY(i), z = p.getZ(i), low = ss(.1, -1, y), fr = ss(0, .8, x); const q = Math.sqrt(x * x + z * z), wd = 1 + .13 * ss(0, .5, y) * (1 - ss(.75, 1, y) * .4); let X = x * .094 * wd, Y = y * .114, Z = z * .074 * wd * (1 - .34 * low); if (x < 0) X *= 1 - .3 * low; X += fr * low * .008; X -= .007 * fr * Math.exp(-((y - .06) ** 2) / .03 - (Math.abs(z) - .42) ** 2 / .05); X += .004 * fr * Math.exp(-((y - .3) ** 2) / .02);
  if (f) { const s = .965 + (k + .035) * f(x, y, z); X *= s; Y *= s; Z *= s; } p.setXYZ(i, X + HX, Y + HY, Z); } g.computeVertexNormals(); return g; };
const line = (x, y, front, side, back) => ss(-.09, .09, y - (x > 0 ? side + (front - side) * ss(.25, .8, x) : side + (back - side) * ss(0, -.6, x)));

// limb: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 head, 6 skirt or coat tail. material: 0 top, 1 skin, 2 legs, 3 shoe, 4 hair, 5 sole, 6 bag, 7 hat, 8 face, 9 screen, 10 skirt
export function folkGeo(hi) {
  P.length = N.length = A.length = 0; const n = hi ? 14 : 8, a = hi ? 10 : 6, pick = (r, k) => hi ? r : r.filter((_, i) => k.includes(i));
  put(loft([[.845, 0, 0], [.85, .07, .1], [.9, .1, .158], [.97, .107, .168, -.004], [1.06, .097, .152], [1.15, .1, .155, .002], [1.26, .114, .174, .006], [1.34, .107, .182, .002], [1.395, .087, .166, -.004], [1.43, .07, .122, -.008], [1.462, .058, .074, -.006], [1.482, .053, .058], [1.47, .03, .03]].filter((_, i) => hi || ![0, 3, 5, 10, 12].includes(i)), n, .9), 0, 0);
  put(loft([[1.43, .05, .052, -.006], [1.5, .046, .048], [1.55, .05, .05, .004]], a), 0, 1);
  for (const s of [1, -1]) {
    const L = s > 0 ? 1 : 2, R = s > 0 ? 3 : 4, z = s * .086;
    put(loft(pick([[.94, .05, .05, 0, z * .9], [.92, .094, .08, 0, z * .95], [.84, .094, .084, 0, z], [.7, .08, .073, .002, z], [.57, .066, .062, .004, z], [.5, .062, .058, .008, z], [.45, .06, .056, .005, z], [.36, .061, .055, -.006, z], [.24, .051, .048, -.004, z], [.12, .046, .045, 0, z], [.075, .052, .05, .002, z], [.08, .02, .02, 0, z]], [1, 2, 3, 5, 6, 8, 10]), a), L, 2);
    const sh = ball(.27, .115, .098, .045, .06, z, a, hi ? 8 : 5), p = sh.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setY(i, Math.max(.022, y * (1 - .38 * ss(.04, .15, x)))); } sh.computeVertexNormals(); put(sh, L, 3); put(loft([[0, .1, .036, .045, z], [.004, .137, .049, .045, z], [.026, .137, .049, .045, z], [.03, .11, .04, .045, z]], a, .75), L, 5);
    const w = t => s * (.176 + .042 * t); put(loft(pick([[1.42, .012, .012, -.004, w(-.75)], [1.414, .032, .03, -.004, w(-.6)], [1.388, .048, .042, -.003, w(-.18)], [1.33, .052, .046, 0, w(.12)], [1.24, .047, .044, 0, w(.35)], [1.16, .044, .041, -.003, w(.5)], [1.1, .043, .041, -.002, w(.65)], [1.02, .042, .039, .002, w(.8)], [.92, .035, .032, .004, w(.95)], [.88, .036, .033, .004, w(1)], [.885, .02, .02, .004, w(1)]], [1, 2, 3, 5, 6, 8, 9]), a), R, 0);
    put(ball(.068, .115, .034, .008, .838, w(1.05), hi ? 9 : 5, hi ? 7 : 4), R, 1); if (hi) { put(ball(.026, .07, .024, .044, .846, w(.95), 6, 5, .35), R, 1); for (let i = 0; i < 4; i++) put(ball(.017, .068, .018, -.02 + i * .0185, .787 + Math.abs(i - 1.4) * .006, w(.98), 5, 4, .12), R, 1); }
    if (hi) put(ball(.034, .062, .018, -.002, 1.615, s * .077, 7, 6, -.15), 5, 1);
  }
  const u = hi ? 20 : 9, v = hi ? 16 : 7; put(head(u, v), 5, 8); if (hi) { const g = ball(.026, .046, .024, .105, 1.602, 0, 7, 7, .3); put(g, 5, 1); }
  const crop = (x, y) => line(x, y, .56, .22, -.55); put(head(u, v, crop, .06), 5, 4, 1); put(head(u, v, (x, y) => line(x, y, .52, -.35, -.75), .13), 5, 4, 2); put(head(u, v, (x, y) => line(x, y, .55, .12, -.45), .06), 5, 4, 3); put(head(u, v, (x, y) => line(x, y, .42, .22, -.05), .13), 5, 7, 4);
  put(loft([[1.27, .012, .05, -.105], [1.3, .03, .075, -.1], [1.42, .04, .088, -.082], [1.53, .055, .092, -.055], [1.62, .062, .09, -.035], [1.68, .04, .07, -.03]], a, .8), 5, 4, 2); put(ball(.085, .085, .085, -.095, 1.705, 0, a, hi ? 8 : 5), 5, 4, 3); if (hi) put(ball(.13, .018, .15, .13, 1.672, 0, 10, 6, -.12), 5, 7, 5);
  put(loft([[.5, .125, .15], [.56, .15, .19], [.75, .135, .182], [.93, .115, .175], [1.02, .1, .155]].map((r, i) => hi || i !== 1 ? r : [.52, .15, .19]), n, .9), 6, 10, 6); put(loft([[.58, .1, .15], [.6, .135, .196], [.8, .127, .19], [.98, .121, .184], [1.12, .106, .164]], n, .9), 6, 0, 7);
  put(loft([[1.0, .06, .1, -.165], [1.01, .085, .14, -.165], [1.2, .09, .145, -.17], [1.36, .07, .13, -.16], [1.41, .02, .06, -.15]], a, .6), 0, 6, 8); if (hi) for (const s of [1, -1]) put(loft([[1.08, .118, .022, 0, s * .125], [1.3, .13, .022, 0, s * .115], [1.44, .075, .024, -.01, s * .1], [1.46, .02, .02, -.01, s * .1]], 8, .7), 0, 6, 8);
  put(loft([[.72, .11, .02, 0, -.262], [.73, .14, .035, 0, -.262], [.96, .14, .035, 0, -.255], [.98, .11, .02, 0, -.255]], a, .6), 0, 6, 9); if (hi) put(loft([[.96, .012, .008, .07, -.25], [1.2, .012, .01, .05, -.228], [1.42, .014, .012, .02, -.15], [1.445, .03, .012, 0, -.12]], 5), 0, 6, 9);
  put(new THREE.BoxGeometry(.012, .13, .066).translate(.036, .79, -.225), 4, 5, 10); put(new THREE.PlaneGeometry(.058, .118).rotateY(Math.PI / 2).translate(.0435, .79, -.225), 4, 9, 10);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(A, 3)); return g;
}

// gait: x stride phase, y speed in m/s, z 0–1 knocked flat (+2 holding an umbrella), w seed
const POSE = `attribute vec3 part;attribute vec4 gait;
float ph(float n){return fract(sin(gait.w*12.9898+n*78.233)*43758.5453);}
void turn(inout vec3 p,inout vec3 n,vec2 o,float a){float c=cos(a),s=sin(a);p.xy=o+mat2(c,s,-s,c)*(p.xy-o);n.xy=mat2(c,s,-s,c)*n.xy;}
void yaw(inout vec3 p,inout vec3 n,float a){float c=cos(a),s=sin(a);p.xz=mat2(c,s,-s,c)*p.xz;n.xz=mat2(c,s,-s,c)*n.xz;}
bool worn(float o,float f){float hs=ph(2.),b=ph(4.),c=ph(5.);
 if(o<.5)return true;if(o<1.5)return f<.5&&hs>=.3&&hs<.92;if(o<2.5)return f>.5&&hs<.55;if(o<3.5)return f>.5&&hs>=.55&&hs<.88;if(o<4.5)return f<.5?hs<.3:hs>=.88;if(o<5.5)return f<.5&&hs<.17;
 if(o<6.5)return f>.5&&ph(3.)>.62;if(o<7.5)return ph(6.)<.3;if(o<8.5)return b<.24;if(o<9.5)return b>.72&&c>.3;if(o<10.5)return c<.24;return true;}
vec3 leg(float f){float q=gait.x+f,A=min(.62,.2+.16*gait.y)*smoothstep(0.,.5,gait.y),r=smoothstep(2.4,3.4,gait.y),s=sin(q),g=smoothstep(0.,.6,gait.y);
 float hip=A*s+.1*r,k=.05+g*((.95+.6*r)*pow(max(0.,cos(q+.4)),1.5)+(.14+.2*r)*max(0.,-cos(q)));return vec3(hip,k,g*(.26*pow(max(0.,s),3.)-.72*pow(max(0.,-s),2.5)));}
float sole(vec3 l){float b=l.x-l.y,y=.9-.42*cos(l.x)-.4*cos(b),c=cos(l.z)*.08;return y-c+min(-.085*sin(l.z),.17*sin(l.z));}
void folk(inout vec3 p,inout vec3 n){
 float f=step(.5,ph(1.)),md=floor(gait.z*.5+.01),fall=gait.z-md*2.,um=md==1.?1.:0.,sit=md==2.?1.:0.,talk=md==3.?1.:0.,say=(talk+sit)*smoothstep(-.1,.5,sin(uT*.45+gait.x)),phn=(1.-um)*(1.-talk)*step(ph(5.),.24)*(1.-fall),r=smoothstep(2.4,3.4,gait.y);if(!worn(part.z,f)||(sit>.5&&abs(part.z-8.)<.5)||(part.z>9.5&&part.z<10.5&&phn<.5)){p=vec3(0.,1.,0.);return;}
 int L=int(part.x+.5);float y=p.y,sd=part.x<1.5||abs(part.x-3.)<.5?0.:3.14159;vec3 a=leg(0.),b=leg(3.14159);
 if(sit>.5){a=vec3(1.46,1.5+.12*sin(gait.w*50.),0.);b=vec3(1.46,1.38,0.);}
 if(fall>0.){a=mix(a,vec3(-.15,.5,-.5),fall);b=mix(b,vec3(.35,.9,-.5),fall);}
 // build: narrower shoulders and waist or broader ones, some a little heavier
 float w=ph(7.);if(L==0||L==6)p.z*=mix(1.02+.05*w,mix(1.03,mix(.86,.92,smoothstep(1.15,1.4,y)),smoothstep(.95,1.06,y)),f);if(L==0||L==6)p.x+=max(0.,w-.6)*.09*smoothstep(.9,1.02,y)*smoothstep(1.3,1.08,y)*step(0.,p.x);
 if(f>.5&&L==0&&p.x>0.&&part.y<.5)p.x+=.02*exp(-pow((y-1.27)/.055,2.)-pow((abs(p.z)-.065)/.05,2.));if(L==3||L==4)p.z*=mix(1.03,.9,f);if(L<3&&L>0&&part.y>1.5&&part.y<2.5){float q=1.+.12*ph(8.)*smoothstep(.75,.1,y);p.xz=vec2(p.x*q,(p.z-sign(p.z)*.086)*q+sign(p.z)*.086);}
 if(L==1||L==2){vec3 l=L==1?a:b;turn(p,n,vec2(0.,.08),(l.z-(l.x-l.y))*smoothstep(.115,.07,y));turn(p,n,vec2(0.,.48),-l.y*smoothstep(.55,.41,y));turn(p,n,vec2(0.,.9),l.x*smoothstep(.96,.84,y));}
 else if(L==6&&sit>.5)turn(p,n,vec2(-.02,.9),1.4*smoothstep(1.,.84,y));
 else if(L==6){float t=clamp((.95-y)/.45,0.,1.),m=mix(a.x,b.x,p.z>0.?0.:1.),lo=min(a.x,b.x),hi=max(a.x,b.x);p.x+=sin(clamp(p.x*6.+.5,0.,1.)*(hi-lo)+lo)*t*.36+t*t*.02*sin(gait.x*2.+p.z*9.)*step(.3,gait.y);}
 else if(L==3||L==4){float s=sin(gait.x+(L==3?3.14159:0.)),g=smoothstep(0.,.6,gait.y),sh=g*(s*(.36+.35*r)+.02),el=.16+g*.14+max(0.,s)*.3*g+1.25*r;
  if(talk>.5){float o=L==3?0.:2.1;sh=.16+say*(.22+.2*sin(uT*2.3+o+gait.w*20.));el=(L==3&&ph(20.)>.5?1.75:.35)+say*(.9+.5*sin(uT*3.1+o*2.));if(L==3&&ph(20.)>.5)el=min(el,1.85);}
  if(sit>.5){float sip=smoothstep(.93,1.,sin(uT*.31+gait.w*30.));sh=.42+.12*say*sin(uT*2.6+gait.w*9.+part.x);el=1.15+.45*say*(.5+.5*sin(uT*2.9+part.x*2.));if(L==4){sh=mix(sh,.75,sip);el=mix(el,2.2,sip);}}
  if((L==4&&phn>.5)||(L==3&&um>.5)){sh=.38+.04*s*g;el=1.82;}if(fall>0.){sh=mix(sh,2.5,fall);el=mix(el,.35,fall);}
  turn(p,n,vec2(0.,1.13),el*smoothstep(1.19,1.07,y));if(el>1.7&&fall<.1)p.z-=sign(p.z)*.09*smoothstep(1.13,.85,y)*(L==4?1.:.3);turn(p,n,vec2(0.,1.39),sh*smoothstep(1.44,1.36,y));}
 float g=smoothstep(0.,.6,gait.y),up=smoothstep(.95,1.35,y);if(L>2&&L<6)up=1.;
 if(L==5){p.y-=.022;float still=1.-g,t=uT*.35+gait.w*40.,look=sin(t)*sin(t*2.3+1.)*(.25+.5*still*(1.-.8*(talk+sit)))*(1.-phn);turn(p,n,vec2(0.,1.5),(talk+sit)*(1.-phn)*(.05*sin(uT*5.3+gait.w*9.)*say+.07*(1.-say)*pow(max(0.,sin(uT*1.3+gait.w*7.)),6.)*-1.));yaw(p,n,look+.1*sin(gait.x)*g);turn(p,n,vec2(0.,1.5),-.42*phn-.03*sin(gait.x*2.)*g+.3*fall);}
 if(L==0||L>2){yaw(p,n,-.11*sin(gait.x)*g*up*(1.+r));turn(p,n,vec2(0.,.9),-(.03+.17*r)*g*smoothstep(.88,1.1,L==3||L==4||L==5?1.4:y));}
 if(L==0&&y<1.2)p.y+=.018*sin(gait.x)*sign(p.z)*g*smoothstep(1.2,.95,y)*-1.;
 if(sit>.5&&(L==0||L>2))turn(p,n,vec2(0.,.9),-.1-.08*say);p.z+=.02*(1.-g)*(1.-sit)*(1.-fall)*sin(uT*.7+gait.w*60.)*smoothstep(0.,.95,y);
 p.y-=min(sole(a),sole(b))*(1.-fall)-r*.06*abs(cos(gait.x));p*=vec3(1.,mix(1.03,.96,f)+.09*(ph(9.)-.5),1.);}
`;
const SHOW = `varying vec3 fO,fT;flat varying vec4 fS;flat varying vec3 fSk,fHr,fPa,fEx;`;
const TINT = `fO=position;fT=part;float F=step(.5,ph(1.));fS=vec4(ph(3.),ph(6.),F,ph(10.));float t=ph(11.);fSk=t<.38?mix(vec3(.6,.36,.25),vec3(.5,.27,.17),ph(12.)):t<.7?mix(vec3(.4,.21,.12),vec3(.25,.12,.065),ph(12.)):mix(vec3(.15,.07,.04),vec3(.065,.03,.02),ph(12.));
float h=ph(13.);fHr=t>.7||h<.45?vec3(.012,.009,.008):h<.7?vec3(.06,.03,.015):h<.82?vec3(.3,.18,.07):h<.93?vec3(.3,.3,.3):vec3(.19,.05,.015);
h=ph(14.);fPa=h<.35?vec3(.025,.04,.085):h<.6?vec3(.02,.02,.024):h<.75?vec3(.22,.17,.11):h<.88?vec3(.09,.13,.2):vec3(.08,.085,.07);h=ph(15.);fEx=h<.3?vec3(.03,.03,.034):h<.5?vec3(.28,.13,.05):h<.7?vec3(.5,.47,.4):h<.85?vec3(.35,.03,.04):vec3(.03,.09,.2);`;
const LOOK = `
int M=int(fT.y+.5);vec3 o=fO,top=vColor.rgb,c=top;float az=abs(o.z),aa=fwidth(o.y)+.0008,fd=0.;bool coat=fS.y<.3,tee=fS.y>.72,skirt=fS.z>.5&&fS.x>.62,shorts=fS.z<.5&&fS.x>.84;fRo=.85;
if(M==0&&tee&&fT.x<.5&&o.y>1.458)c=mix(top,fSk,smoothstep(1.458,1.462,o.y));else if(M==0){fd=1.;c=top;bool body=fT.x<.5||fT.x>5.5;
 if(tee&&!body)c=mix(fSk,c,smoothstep(-aa,aa,o.y-1.205));
 if(body){float v=smoothstep(aa,-aa,az-max(0.,o.y-(coat?1.2:1.36))*(coat?.36:.55))*step(0.,o.x);if(tee)c=mix(c,fSk,v);else{c=mix(c,coat||fS.w>.5?vec3(.62,.6,.56):fPa*.8,v);c*=1.-.65*smoothstep(.004+aa*.5,.002,az)*step(0.,o.x)*(1.-v);if(fS.w<.6)c*=1.-.5*smoothstep(.004+aa*.5,.001,abs(o.y-1.04-az*.25))*step(.05,az)*step(az,.13)*step(0.,o.x);}
  if(tee&&fS.w>.7)c=mix(c,vec3(.7),step(.5,fract(o.y*16.))*smoothstep(.02,.008,aa));else if(tee&&fS.w>.45&&o.x>0.){float d=length(vec2(o.z,o.y-1.27));c=mix(c,fS.w>.57?vec3(.75,.72,.65):fEx,smoothstep(.055,.05,d)*step(.02,abs(d-.034)));}
  c*=mix(1.,.55,smoothstep(1.0,.985,o.y)*step(fT.x,.5)*(coat?0.:1.));if(!coat&&fT.x<.5)c=mix(fPa,c,smoothstep(-aa,aa,o.y-.945));}
 else if(!tee)c*=1.-.35*smoothstep(.012,.008,abs(o.y-.9));}
else if(M==1||M==8){c=fSk;fRo=.55;if(M==1&&fT.x>2.5&&fT.x<4.5)c*=vec3(.97,.9,.88);
 if(M==8){float y=o.y-1.622,x=o.x-.012,fr=smoothstep(.03,.06,x),e=length(vec2((az-.033)/.0155,(y-.004)/.0082)),bl=fract(uT*.23+fS.w*9.)>.975?0.:1.;
  c=mix(c,c*vec3(1.12,.82,.78),.5*fr*exp(-pow((az-.043)/.02,2.)-pow((y+.026)/.018,2.)));c*=1.-.22*fr*exp(-pow((az-.03)/.018,2.)-pow((y-.012)/.013,2.));
  if(fS.w>.86){float g=smoothstep(.0,-.004,max(abs(az-.035)-.026,abs(y-.002)-.017)-.002)*fr,b=smoothstep(.003,.001,abs(y-.013))*step(az,.076);g=max(g,b*step(-.02,x));c=mix(c,vec3(.012),g);fRo=mix(fRo,.12,g);}
  else{float w=smoothstep(1.1,.9,e)*bl*fr;c=mix(c,vec3(.55,.52,.5),w);c=mix(c,mix(vec3(.03,.015,.008),vec3(.05,.1,.13),step(.8,fS.x)*step(.3,fSk.r)),w*smoothstep(.0085,.0065,length(vec2(az-.033,y-.004))));fRo=mix(fRo,.15,w);c*=1.-.75*fr*smoothstep(.35,.0,abs(e-1.05))*(bl>.5?step(.002,y):step(y,.002));}
  float by=y-.024-.004*smoothstep(.055,.035,az);c=mix(c,fHr*.8+.004,.85*fr*smoothstep(.0036+aa*.5,.0015,abs(by))*smoothstep(.013,.018,az)*smoothstep(.054,.048,az));
  float ly=y+.066,lw=smoothstep(.026,.02,az)*fr;c=mix(c,fSk*vec3(.85,.5,.48)*(fS.z>.5?vec3(1.1,.7,.7):vec3(1.)),lw*smoothstep(.0085-az*.12,.0055-az*.12,abs(ly)));c*=1.-.6*lw*smoothstep(.0022+aa*.4,.0008,abs(ly));if(fS.z<.5&&fS.x<.42){float b=smoothstep(-.03,-.05,y-smoothstep(.06,.0,x)*.05)*smoothstep(-.03,.0,x)*(1.-smoothstep(.0095-az*.12,.007-az*.12,abs(ly))*lw);b=max(b,smoothstep(.007,.004,abs(y+.045+az*.2))*smoothstep(.034,.028,az)*fr);c=mix(c,fHr*(.7+.7*fn(o*600.)),b*(fS.x<.2?.9:.38));}c*=1.-.35*smoothstep(-.08,-.115,y);}}
else if(M==2){float hem=skirt?9.:shorts?.52:-1.;fd=1.;c=mix(fSk,fPa,smoothstep(-aa,aa,o.y-hem));if(hem>0.&&o.y<hem){fRo=.6;fd=0.;if(skirt&&fS.w>.5)c=mix(fSk,vec3(.012),.88);}else{c*=1.-.3*smoothstep(.006,.003,abs(az-.17))*step(.1,o.y);c*=.9+.2*smoothstep(.75,.55,o.y)*smoothstep(.35,.55,o.y);}if(!skirt&&o.y<.105&&shorts)c=vec3(.6);}
else if(M==3){c=fS.w<.4?vec3(.58,.57,.54):fS.w<.7?vec3(.022):vec3(.13,.06,.03);fRo=.5;c=mix(c,vec3(.55)*step(fS.w,.7)+c*step(.7,fS.w),smoothstep(.5,.6,sin(o.x*230.))*step(az,.1)*step(.072,az)*step(.06,o.y)*step(.05,o.x)*step(o.x,.12));}
else if(M==4){float s=fn(vec3(atan(o.z,o.x+.02)*22.,o.y*26.,3.))*.6+fn(vec3(atan(o.z,o.x+.02)*70.,o.y*34.,8.))*.4;c=fHr*(.35+1.3*s);fRo=.68;fHa=1.;}
else if(M==5){c=fS.w<.4?vec3(.6):vec3(.02);}
else if(M==6){c=fEx;fd=.5;c*=1.-.5*smoothstep(.006,.003,abs(o.y-1.24))*step(o.x,-.1);}
else if(M==7){c=fEx*1.1;c*=.85+.3*step(.5,fract(atan(o.z,o.x)*14.));}
else if(M==9){c=vec3(.02);fRo=.1;}
else{c=fPa*1.15;fd=1.;c*=.8+.3*sin(atan(o.z,o.x)*18.)*.5+.1;}
c*=fd>0.?.88+.2*fn(o*vec3(420.,420.,420.)):1.;c*=1.-.35*smoothstep(1.12,1.36,o.y)*smoothstep(.13,.165,az)*(fT.x<.5?1.:0.);c*=1.-.4*smoothstep(.8,.9,o.y)*step(.5,fT.x)*step(fT.x,2.5)*smoothstep(.05,.02,az);diffuseColor.rgb=c;fFd=fd;`;
const FOLD = `if(fHa>0.){float g=atan(fO.z,fO.x+.02),b=fn(vec3(g*22.,fO.y*26.,3.))*.6+fn(vec3(g*70.,fO.y*34.,8.))*.4;normal=normalize(normal+(dFdx(b)*normalize(dFdx(-vViewPosition))+dFdy(b)*normalize(dFdy(-vViewPosition)))*-1.1);}
if(fFd>0.){vec3 q=fO;float k=fT.x>.5&&fT.x<2.5?.35+.65*smoothstep(.16,.0,abs(q.y-.48))+.7*smoothstep(.2,.08,q.y):fT.x>2.5&&fT.x<4.5?.3+.7*smoothstep(.14,0.,abs(q.y-1.13)):.55;
vec2 e=vec2(.012,0.);vec3 s=vec3(13.,15.,13.);q.y+=(q.x*.7+abs(q.z)*.9)*.6;float b=fn(q*s+fS.w*30.);normal=normalize(normal-mat3(viewMatrix)*(vec3(fn((q+e.xyy)*s+fS.w*30.),fn((q+e.yxy)*s+fS.w*30.),fn((q+e.yyx)*s+fS.w*30.))-b)*1.7*k*fFd);}`;
const PRE = '#include <common>\nuniform float uT;' + POSE;

/** The material, and the one its shadow is drawn with, so the shadow walks too. */
export function folkMats(uT) {
  const m = mat({ vertexColors: false, roughness: .85 }, s => {
    s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', PRE + SHOW).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal,fp=position;folk(fp,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=fp;{' + TINT + '}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uT;${SHOW}float fRo=.85,fFd=0.,fHa=0.;float fh(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.5);}float fn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{' + LOOK + '}').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FOLD).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fRo;')
      .replace('#include <emissivemap_fragment>', 'if(fT.y>8.5&&fT.y<9.5)totalEmissiveRadiance+=vec3(.55,.75,1.)*(.7+.6*step(.5,fract(fO.y*60.)));');
  }); m.customProgramCacheKey = () => 'folk';
  const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = s => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', PRE).replace('#include <begin_vertex>', 'vec3 transformed=position,fq=vec3(0.,1.,0.);folk(transformed,fq);'); }; d.customProgramCacheKey = () => 'folkd';
  return [m, d];
}
/** Moves a person's stride on by the ground they really covered, so their feet do not slide. */
export function stride(q, dt) {
  if (q.sd === undefined) { q.sd = Math.random(); q.gp = Math.random() * 6.283; q.gv = 0; q.gx = q.x; q.gz = q.z; } if (dt > 0) { const d = Math.min(.5, Math.hypot(q.x - q.gx, q.z - q.gz)), v = q.y > 0 || q.down > 0 ? 0 : Math.min(4, d / dt); q.gv += (v - q.gv) * Math.min(1, dt * 8); const A = Math.min(.62, .2 + .16 * q.gv); q.gp = (q.gp + d * 6.283 / (3.67 * Math.sin(A) * (q.gv > 2.9 ? 1.5 : 1))) % 6283; q.gx = q.x; q.gz = q.z; }
}
export const TOPS = [0x8d3b2e, 0xb08a4a, 0x35556e, 0x6e2f45, 0xc9c6be, 0x3f5a45, 0x3a3d4a, 0x8f5a3a, 0x20242c, 0xa9b4bd, 0x17181b, 0x5d6b7a];

/** Dogs: gait is x stride, y speed, z size, w seed. part is x limb (0 body, 1–4 legs, 5 head, 6 tail), y material (0 coat, 1 nose, 2 collar, 3 eye). */
export function dogGeo() {
  P.length = N.length = A.length = 0; const flat = (rows, n, x, y, rz = 0) => loft(rows, n).rotateZ(-Math.PI / 2 + rz).translate(x, y, 0);
  put(flat([[-.31, .02, .02], [-.29, .075, .06, .01], [-.2, .095, .08, .005], [-.05, .095, .08], [.1, .12, .09, .015], [.2, .13, .092, .015], [.27, .1, .075, -.005], [.3, .03, .03, -.02]], 12, 0, .44), 0, 0);
  put(flat([[-.02, .09, .07], [.1, .075, .06], [.2, .06, .055], [.22, .02, .02]], 10, .2, .47, .85), 0, 0); put(flat([[.115, .079, .064], [.12, .083, .068], [.145, .08, .065], [.15, .074, .06]], 10, .2, .47, .85), 0, 2);
  put(ball(.19, .15, .14, .375, .665, 0, 12, 9), 5, 0); put(ball(.16, .078, .075, .475, .635, 0, 10, 7, -.08), 5, 0); put(ball(.032, .028, .038, .552, .648, 0, 7, 5), 5, 1); for (const k of [1, -1]) { put(ball(.045, .115, .022, .345, .7, k * .062, 7, 6, .35).rotateX(k * .25).translate(0, .012, 0), 5, 0); put(ball(.018, .022, .014, .437, .69, k * .045, 6, 5), 5, 3); }
  [[.2, .062, 1], [.2, -.062, 2], [-.23, .062, 3], [-.23, -.062, 4]].forEach(([x, z, l]) => { const b = x < 0; put(loft([[.46, .03, .02, x, z], [.42, b ? .068 : .05, .04, x, z], [.32, b ? .05 : .034, .03, x + (b ? .01 : 0), z], [.22, .026, .023, x - (b ? .028 : 0), z], [.1, .02, .019, x - (b ? .02 : 0), z], [.045, .021, .02, x, z], [.03, .038, .026, x + .014, z], [0, .036, .026, x + .014, z], [0, .01, .01, x + .014, z]], 8), l, 0); });
  put(flat([[0, .03, .03], [.1, .026, .026], [.22, .017, .017], [.27, .006, .006]], 7, -.28, .49, 2.35), 6, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(A, 3)); return g;
}
const DOG = `attribute vec3 part;attribute vec4 gait;void turn(inout vec3 p,inout vec3 n,vec2 o,float a){float c=cos(a),s=sin(a);p.xy=o+mat2(c,s,-s,c)*(p.xy-o);n.xy=mat2(c,s,-s,c)*n.xy;}
void dog(inout vec3 p,inout vec3 n){int L=int(part.x+.5);float g=smoothstep(.05,.7,gait.y),y=p.y;
 if(L>0&&L<5){float q=gait.x+((L==1||L==4)?0.:3.14159),x=L<3?.2:-.23,s=sin(q),k=max(0.,cos(q+.3));turn(p,n,vec2(x-(L<3?0.:.028),.22),(L<3?-1.:-.7)*k*1.1*g*smoothstep(.26,.18,y));turn(p,n,vec2(x,.44),s*(.38+.08*gait.y)*g*smoothstep(.47,.38,y));}
 if(L==5){turn(p,n,vec2(.28,.58),(.06*sin(gait.x*2.)*g)+(1.-g)*.18*sin(uT*.8+gait.w*40.));float a=.35*sin(uT*.5+gait.w*30.)*(1.-.6*g),c=cos(a),s=sin(a);p.x-=.28;p.xz=mat2(c,s,-s,c)*p.xz;n.xz=mat2(c,s,-s,c)*n.xz;p.x+=.28;}
 if(L==6){float w=smoothstep(-.28,-.5,p.x);p.z+=sin(uT*(9.+gait.w*5.))*.1*w;}
 p.y+=(L>0&&L<5?smoothstep(.1,.44,y):1.)*.014*abs(sin(gait.x))*g;p*=gait.z;p.y*=1.;}
`;
export function dogMats(uT) {
  const pre = '#include <common>\nuniform float uT;' + DOG, m = mat({ roughness: .8 }, s => { s.uniforms.uT = uT;
    s.vertexShader = s.vertexShader.replace('#include <common>', pre + 'varying vec3 dO,dT;flat varying float dS;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal,dp=position;dog(dp,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=dp;dO=position;dT=part;dS=gait.w;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 dO,dT;flat varying float dS;float dh(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.5);}float dn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <color_fragment>', `#include <color_fragment>
{float h=dS;vec3 c=h<.2?vec3(.016,.014,.014):h<.45?vec3(.38,.2,.08):h<.6?vec3(.62,.55,.44):h<.8?vec3(.12,.055,.025):vec3(.7,.68,.64),w=vec3(.72,.69,.64);float n=dn(dO*vec3(7.,7.,9.)+h*50.);
if(h>.8)c=mix(c,h>.9?vec3(.02):vec3(.22,.1,.04),smoothstep(.52,.58,n));else if(fract(h*7.)>.45){c=mix(c,w,smoothstep(.13,.08,dO.y)*step(.5,dT.x)*step(dT.x,4.5));c=mix(c,w,smoothstep(.12,.2,dO.x)*smoothstep(.42,.36,dO.y)*step(dT.x,.5));c=mix(c,w,smoothstep(.46,.5,dO.x)*step(4.5,dT.x));}
c*=.7+.6*dn(vec3(dO.x*45.,dO.y*110.,dO.z*110.));c*=.75+.25*smoothstep(.3,.5,dO.y);if(dT.y>.5)c=dT.y<1.5?vec3(.012):dT.y<2.5?(fract(h*13.)>.5?vec3(.5,.03,.04):vec3(.03,.12,.4)):vec3(.01);diffuseColor.rgb=c;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dT.y>.5&&dT.y<1.5||dT.y>2.5?.2:.8;'); }); m.customProgramCacheKey = () => 'dog';
  const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = s => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', pre).replace('#include <begin_vertex>', 'vec3 transformed=position,dq=vec3(0.,1.,0.);dog(transformed,dq);'); }; d.customProgramCacheKey = () => 'dogd'; return [m, d];
}
/** A dog on a lead: keeps a little ahead and to one side, and trots by the ground it covers. */
export function heel(q, dt) {
  const c = Math.cos(q.h), s = Math.sin(q.h), k = q.dk ??= Math.random() < .5 ? 1 : -1, tx = q.x + c * .75 - s * .62 * k, tz = q.z + s * .75 + c * .62 * k; if (q.dx === undefined || Math.hypot(tx - q.dx, tz - q.dz) > 6) { q.dx = tx; q.dz = tz; q.dh = q.h; q.dp = 0; q.dv = 0; q.ds = Math.random(); q.dw = [.8, 1, 1.18, .62][Math.floor(q.ds * 97) % 4]; }
  if (dt <= 0) return; const ox = q.dx, oz = q.dz, f = q.down > 0 || q.y > 0 ? 0 : Math.min(1, dt * 4), ex = tx - q.dx, ez = tz - q.dz, e = Math.hypot(ex, ez), st = Math.min(e * f, 5 * dt); if (e > .04) { q.dx += ex / e * st; q.dz += ez / e * st; } const d = Math.hypot(q.dx - ox, q.dz - oz), v = d / dt; q.dv += (v - q.dv) * Math.min(1, dt * 8); q.dp = (q.dp + d * 6.283 / (.95 * q.dw)) % 6283;
  let w = (v > .25 ? Math.atan2(q.dz - oz, q.dx - ox) : q.h) - q.dh; w = Math.atan2(Math.sin(w), Math.cos(w)); q.dh += w * Math.min(1, dt * 6);
}

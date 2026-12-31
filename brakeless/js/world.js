// Streams the city in 200 m chunks around the rider.
import * as THREE from 'three';
import { LANDS, claim } from './landmarks.js';
import { LITE, SD, SKYF, MIRR, FARF, AIR, lu, mat, weld } from './real.js';
import { M, CELL, chunkKey, chunkEdges, chunkBuildings, at, rng, inside, nearest, inBuilding, parked, ends, steel } from './map.js';

export const PAL = { sky: 0x4a3a86, land: 0xffffff, kerb: 0xf2efe8, road: 0xffffff, line: 0xe9e7df, yellow: 0xe2a512, bus: 0x8e3a30, bike: 0x3f7f5a, park: 0xffffff, path: 0xd8cfc0, water: 0x1a2a30 };
const C = h => new THREE.Color(h);
const tmp = { x: 0, z: 0, tx: 0, tz: 0 };

class Flat { // flat polygons facing up
  constructor() { this.p = []; this.c = []; }
  tri(ax, az, bx, bz, cx, cz, c) {
    if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) { [bx, cx] = [cx, bx];[bz, cz] = [cz, bz]; }
    this.p.push(ax, 0, az, bx, 0, bz, cx, 0, cz); for (let i = 0; i < 3; i++) this.c.push(c.r, c.g, c.b);
  }
  quad(x, z, tx, tz, l, w, c) { // centred, long axis along (tx,tz)
    const a = tx * l / 2, b = tz * l / 2, n = -tz * w / 2, m = tx * w / 2;
    this.tri(x - a - n, z - b - m, x + a - n, z + b - m, x + a + n, z + b + m, c); this.tri(x - a - n, z - b - m, x + a + n, z + b + m, x - a + n, z - b + m, c);
  }
  disc(x, z, r, c, n = 14) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; this.tri(x, z, x + Math.cos(a) * r, z + Math.sin(a) * r, x + Math.cos(b) * r, z + Math.sin(b) * r, c); } }
  ribbon(p, w, c) {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz) || 1;
      this.quad((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2, dx / l, dz / l, l, w, c);
      if (i) this.disc(p[i], p[i + 1], w / 2, c, 8);
    }
  }
  poly(q, c) {
    const v = []; for (let i = 0; i < q.p.length; i += 2) v.push(new THREE.Vector2(q.p[i], q.p[i + 1]));
    for (const f of THREE.ShapeUtils.triangulateShape(v, [])) this.tri(v[f[0]].x, v[f[0]].y, v[f[1]].x, v[f[1]].y, v[f[2]].x, v[f[2]].y, c);
  }
  mesh(mat, order = mat.order) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(), n = new Float32Array(this.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.receiveShadow = true; m.matrixAutoUpdate = false; m.layers.set(5); return m;
  }
}

export const uni = { uP: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector2(1, 0) }, uT: { value: 0 }, uHeat: { value: 0 }, uFP: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uRef: { value: null }, uRM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 }, uAir: { value: new THREE.Color() }, uShine: { value: 1 }, uLo: { value: 0 }, uHN: { value: 0 }, uHA: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uHL: { value: new Float32Array(10) } };
// tint and scan for each kind of wall: 0-3 bricks, 4 limestone, 5 stucco, 6 concrete, 7 dark panels, 8 all glass
const LOW = [[0xffffff, 0], [0xe4dfd6, 6], [0xf1e7d6, 4], [0xf6ece2, 1], [0xffffff, 2], [0xe6c8b8, 2], [0xffffff, 3], [0xd9cfc6, 3], [0xb7a89c, 3], [0xf4ece0, 4], [0xe4dccb, 5]], MID = [[0xf6ece2, 1], [0xffffff, 3], [0xe0b9a4, 2], [0xf4ece0, 4], [0xe9dcc6, 4], [0xffffff, 6], [0xf4eee2, 5], [0xffffff, 0], [0xa9b8c0, 8], [0xfaf0de, 4]], HIGH = [[0x9fb6c4, 8], [0x8aa0ae, 8], [0xb4bcc0, 8], [0xf0e6d6, 4], [0xe0d2bd, 4], [0xffffff, 7], [0xe6e0d4, 6]];

/** Shortcuts through the block, and the city cut open around the rider: rooftops rise as they get further ahead. */
const CUT = `if(vW.y<5.06)for(int i=0;i<10;i++){if(i>=uHN)break;vec4 H=uHA[i];vec2 e=vW.xz-H.xy;float a=dot(e,H.zw),b=e.y*H.z-e.x*H.w;if(a>-.4&&a<uHL[i]+.4&&abs(b)<4.)discard;}
    vec2 d=vW.xz-uP.xz;float f=dot(d,uF),s=abs(dot(d,vec2(-uF.y,uF.x)));
    float cap=5.2+pow(max(0.,f-14.),1.25)*.62+pow(max(0.,s-26.),1.2)*.12*step(0.,f);
    if(uFP<.5&&vW.y>cap)discard;
`;
const buildingMat = (scene, lm) => new THREE.ShaderMaterial({
  defines: Object.assign(lm ? { LM: 1 } : {}, LITE ? { LITE: 1 } : {}),
  side: THREE.DoubleSide, depthWrite: false,
  uniforms: Object.assign({ fogC: { value: scene.fog.color }, fogN: { value: scene.fog.near }, fogF: { value: scene.fog.far } }, uni, lu),
  vertexShader: `attribute vec3 color;attribute float seed,lay;attribute vec2 ex;varying vec3 vW,vN,vC;varying float vD;flat varying float vS,vL;flat varying vec2 vE;invariant gl_Position;
  void main(){vW=position;vN=normal;vC=color;vS=seed;vL=lay;vE=ex;vec4 m=viewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*m;}`,
  fragmentShader: `precision highp sampler2DArray;uniform sampler2DArray uWd,uWn;uniform sampler2D uSign;uniform vec3 uSunC;uniform float uAmb;
  uniform vec4 uHA[10];uniform float uHL[10];uniform int uHN;uniform float uRain;uniform vec3 uP,fogC;uniform vec2 uF;uniform float uT,uHeat,uFP,uLo,fogN,fogF;varying vec3 vW,vN,vC;varying float vD;flat varying float vS,vL;flat varying vec2 vE;
  ${SKYF}${FARF}${AIR}
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  ${MIRR}
  /** A lit or dark room behind the glass, worked out from where you are looking. */
  vec3 safe(vec3 r){return vec3(r.x<0.?min(r.x,-.002):max(r.x,.002),r.y<0.?min(r.y,-.002):max(r.y,.002),r.z);}
  vec3 room(vec2 p,vec2 sz,vec3 rd,float r,float r2,float on){
    vec3 lamp=r2>.93?vec3(.55,.75,1.):r2>.86?vec3(1.,.5,.28):vec3(1.,.68,.36);
    #ifdef LITE
    return mix(vec3(.016,.018,.022),lamp*(.35+.5*p.y/sz.y),on);
    #else
    float D=mix(3.2,5.5,r2);vec3 o=vec3(p,0.),t=vec3(((rd.x>0.?sz.x:0.)-o.x)/(abs(rd.x)<1e-3?1e-3:rd.x),((rd.y>0.?sz.y:0.)-o.y)/(abs(rd.y)<1e-3?1e-3:rd.y),D/max(rd.z,1e-3));float m=min(t.x,min(t.y,t.z));vec3 h=o+rd*m;
    vec3 wc=mix(vec3(.62,.55,.45),vec3(.42,.5,.55),step(.5,r));vec3 c=m==t.y?(rd.y>0.?vec3(.8):vec3(.24,.15,.09)):wc*(m==t.x?.75:1.);
    if(m==t.z){float a=h.x/sz.x;c*=1.-.65*step(.2+.3*r,a)*step(a,.5+.35*r)*step(h.y,sz.y*(.3+.25*r2));c=mix(c,vec3(.3,.16,.1),step(.62,a)*step(a,.85)*step(.45,h.y/sz.y)*step(h.y/sz.y,.75)*step(.4,r2));}
    float gl=1./(1.+.35*dot(h-vec3(sz.x*.5,sz.y*.9,D*.5),h-vec3(sz.x*.5,sz.y*.9,D*.5)));return c*mix(vec3(.022,.026,.034),lamp*(.35+1.7*gl),on);
    #endif
  }
  vec3 glass(vec3 in_,vec3 V,vec3 N,float base,vec2 id,float y){
    vec3 n=normalize(N+(vec3(h21(id),h21(id+7.),h21(id+13.))-.5)*.022);float F=base+(1.-base)*pow(1.-max(dot(-V,n),0.),5.);return in_*(1.-F)+mirrorOf(reflect(V,n),y)*F;}
  void main(){
    ${CUT}    vec3 V=normalize(vW-cameraPosition),N=normalize(vN),T=vec3(N.z,0.,-N.x),nn=N,alb=vC*.2,emi=vec3(0.);float ao=1.,sd=floor(vS*50.+.5)*.37,u=dot(vW,T),y=vW.y,spec=0.;
    if(!gl_FrontFacing){alb=vec3(.10,.09,.085);ao=1.;nn=-N;}
    else if(vN.y>.95){float g=vn(vW.xz*.4)*.6+vn(vW.xz*3.)*.4;alb=(vS>1.5?vC*.5:vec3(.2,.19,.175))*(.6+.6*g);}
    else if(vN.y>.8){ // the cut floor: rooms on the Manhattan grid, a few with the lights on
      vec2 g=vec2(dot(vW.xz,vec2(.875,.485)),dot(vW.xz,vec2(-.485,.875)))/vec2(4.6,6.2),id=floor(g),q=fract(g);float r=h21(mod(id,61.)+sd),in_=step(.05,q.x)*step(.04,q.y);
      alb=mix(vec3(.13,.12,.11),mix(vec3(.085,.06,.042),vec3(.075,.072,.07),step(.5,r))*(.7+.5*vn(vW.xz*vec2(1.,7.))),in_);emi=vec3(1.,.6,.28)*in_*step(.9-.12*uTod.x,r)*.2*(1.-.4*uTod.x)*(1.05-1.2*length(q-.5));}
    else if(vS>1.5&&vS<2.99){alb=vC*(.45+.15*vn(vW.xy*.7+vW.z))*.8;emi=vC*(vS-2.)*(vS-2.)*(1.5+1.2*uTod.x);} // landmark trim and lights
    else{
      vec3 rd=safe(vec3(dot(V,T),V.y,max(-dot(V,N),.02)));float nr=1.-smoothstep(70.,190.,vD),L=min(vL,7.);
      // the wall itself: scanned brick, stone or concrete
      float sc=L<.5?1.9:L<1.5?3.2:L<2.5?2.4:L<3.5?2.6:L<4.5?4.6:4.;vec2 wv=vec2(u,-y)/sc;vec3 tx=texture(uWd,vec3(wv,L)).rgb,tn=texture(uWn,vec3(wv,L)).rgb;
      alb=tx*vC*(.72+.45*vn(vec2(u,y)*.09+sd));alb*=1.-.3*smoothstep(.55,.9,vn(vec2(u*1.1+sd*9.,y*.06)))*(1.-.5*vn(vec2(u*5.,y*.3))); // rain streaks
      vec2 wn=(tn.rg*2.-1.)*nr*1.3;float dk=.3*uTod.x;
      float bw=2.7,fh=3.5,y0=4.6;vec4 wr=vec4(.24,.76,.22,.78);float gb=.05,lt=.72,rec=.24,cur=0.;
      float r0=fract(sd*7.3+.17);if(vL>7.5){bw=1.6;fh=3.7;wr=vec4(.03,.97,.1,.985);gb=.24;rec=.05;cur=1.;lt=.8;}else if(vL>6.5){bw=1.9;wr=vec4(.08,.92,.2,.86);gb=.14;rec=.12;}else if(vL>3.5){bw=2.9;wr=vec4(.27,.73,.18,.8);rec=.32;}else{bw=mix(2.3,3.1,r0);wr=vec4(.27,.73,.22,.74);}
      bool lmk=vS>2.99;if(lmk){y0=0.;fh=3.8;if(vS<3.5){bw=3.4;fh=9.6;wr=vec4(.3,.7,.12,.7);alb=vec3(.42,.42,.44);spec=1.;rec=.05;}else if(vS<4.5){bw=3.;fh=3.9;wr=vec4(.03,.97,.08,.98);gb=.22;rec=.05;cur=1.;}else if(vS<5.5){bw=2.5;wr=vec4(.3,.72,.16,.98);rec=.35;alb*=.9;}else if(vS<6.5){bw=3.1;fh=4.;wr=vec4(.025,.975,.06,.99);gb=.26;rec=.03;cur=1.;lt=.8;}else if(vS<7.5){bw=4.75;fh=4.75;wr=vec4(.17,.83,.17,.83);rec=.6;}else{bw=5.;fh=3.9;wr=vec4(0.,1.,.42,.99);gb=.12;rec=.15;}}
      if(y>4.6||lmk||vS<=.35){
        if(!lmk&&y<4.6){y0=.9;fh=3.7;alb=mix(alb,texture(uWd,vec3(wv*.8,4.)).rgb*vec3(.8,.72,.62),.85);} // stone base
        float uw=u;if(vE.y>1.&&!lmk){uw=u-vE.x;bw=vE.y/max(1.,floor(vE.y/bw+.5));}vec2 g=vec2(uw/bw,(y-y0)/fh),id=floor(g),q=g-id,sz=vec2(bw,fh),p=q*sz;float r=h21(mod(id,61.)+sd),r2=h21(mod(id,53.)+sd+3.);vec2 a=wr.xz*sz,b=wr.yw*sz;if(y<y0)a.y=99.;
        #ifndef LITE
        if(uLo<.5&&nr>0.&&cur<.5){vec2 e=min(p-vec2(a.x-.18,a.y-.2),vec2(b.x+.18,b.y+.32)-p);float in_=step(0.,min(e.x,e.y)),on=1.-step(a.x,p.x)*step(p.x,b.x)*step(a.y,p.y)*step(p.y,b.y);float tr=in_*on*max(step(b.y,p.y),step(p.y,a.y));alb=mix(alb,vec3(.42,.39,.34)*(.8+.4*vn(p*9.+id)),tr*(lmk?0.:nr));wn*=1.-tr;}
        #endif
        float edge=smoothstep(.0,.035,min(min(p.x-a.x,b.x-p.x),min(p.y-a.y,b.y-p.y))+.0175+vD*.0006);
        if(p.x>a.x&&p.x<b.x&&p.y>a.y&&p.y<b.y){
          vec2 k=p+rd.xy/rd.z*rec*(uLo>.5?0.:nr);
          if(k.x<a.x||k.x>b.x||k.y<a.y||k.y>b.y){alb*=.62;ao=.6;wn=vec2(0.);if(k.y>b.y){nn=vec3(0.,-1.,0.);ao=.35;}else if(k.y<a.y){nn=vec3(0.,1.,0.);alb=vec3(.4,.38,.34);}else nn=k.x<a.x?T:-T;}
          else{
            vec2 w=(k-a)/(b-a);float fr=min(min(k.x-a.x,b.x-k.x),min(k.y-a.y,b.y-k.y)),mu=cur>.5?1.:min(abs(k.y-mix(a.y,b.y,.52)),r0>.6?abs(k.x-(a.x+b.x)*.5):1.);float fm=max(1.-smoothstep(.055,.06+vD*.0012,fr),1.-smoothstep(.028,.032+vD*.0012,mu))*mix(.35,1.,nr);
            float on=step(lt-dk,r),bl=1.-.75*h21(mod(id.yx,47.)+sd);vec3 in_=room(k,sz,rd,r2,r,on);
            if(cur<.5&&r2>.3){float sh=step(bl,w.y);vec3 cc=mix(vec3(.62,.58,.5),vec3(.45,.42,.4),step(.7,r2));in_=mix(in_,cc*mix(vec3(.10,.11,.13),vec3(1.05,.68,.36),on)*(.85+.15*sin(k.y*70.)*nr),sh);if(r2>.75){float cu=step(w.x,.2)+step(.8,w.x);in_=mix(in_,cc*mix(vec3(.09,.1,.12),vec3(.9,.55,.28),on)*(.75+.25*sin(k.x*60.)),min(1.,cu)*(1.-sh));}}
            vec3 gc=glass(in_,V,N,gb,id+sd,y)*(cur>.5?mix(vec3(1.),vC*1.25,.55):vec3(1.));vec3 fc=vL>5.5||cur>.5?vec3(.05,.052,.055):r0>.5?vec3(.5,.48,.44):vec3(.06,.07,.065);
            emi=gc*(1.-fm)*edge;alb=mix(alb*(1.-edge),fc,fm*edge);wn=vec2(0.);ao=mix(1.,.75,edge);
          }
        }
        if(lmk&&vS>3.5&&vS<4.5){float d1=abs(fract((u+y*.5)/12.)-.5),d2=abs(fract((u-y*.5)/12.)-.5);float k=1.-smoothstep(.035,.05,min(d1,d2));alb=mix(alb,vec3(.5,.5,.52),k);emi*=1.-k;}
        if(cur<.5&&!lmk){float ld=smoothstep(.9,.93,q.y)*(1.-smoothstep(.985,1.,q.y))*step(.62,h21(vec2(id.y,sd)));alb=mix(alb,vec3(.42,.39,.34),ld*.8);}
      }else{ // shops: a sign, a lit window, a door
        float uw=vE.y>1.?u-vE.x:u,sw=vE.y>1.?vE.y/max(1.,floor(vE.y/6.2+.3)):5.6,id=floor(uw/sw),x=fract(uw/sw)*sw,r=h21(vec2(mod(id,97.),sd)),r2=h21(vec2(mod(id,89.),sd+5.));bool shut=r>.86||sw<2.6;
        vec3 post=mix(vec3(.05,.05,.055),vec3(.3,.09,.06),step(.6,r2));alb=mix(texture(uWd,vec3(wv,4.)).rgb*.55,post,step(.35,x)*step(x,sw-.35));wn*=step(x,.35)+step(sw-.35,x);
        if(y>3.45&&y<4.35&&x>.3&&x<sw-.3){float sx=clamp((x-sw*.5)/min(sw-.6,7.2)+.5,.004,.996);vec3 c=textureGrad(uSign,vec2(sx,(floor(r2*15.99)+1.-(y-3.45)/.9*.96-.02)/16.),dFdx(vec2(u/7.2,y/14.4)),dFdy(vec2(u/7.2,y/14.4))).rgb;alb=c*.55;emi=shut?vec3(0.):c*(.3+.5*step(.5,r));wn=vec2(0.);}
        else if(y>.5&&y<3.3&&x>.45&&x<sw-.45){float fr=min(min(x-.45,sw-.45-x),min(y-.5,3.3-y));fr=min(fr,abs(x-sw*.66));if(y<2.5)fr=min(fr,abs(x-sw*.66-1.1)*1.);fr=min(fr,abs(y-2.55)+.01);
          if(shut){alb=vec3(.33,.34,.35)*(.75+.3*sin(y*42.));nn=normalize(N+vec3(0.,cos(y*42.)*.5,0.));}
          else if(fr<.045){alb=vec3(.07);}
          else{vec3 lc=r2>.75?vec3(.8,.92,1.):r2>.5?vec3(1.,.86,.66):vec3(1.,.72,.42);
            #ifdef LITE
            vec3 in_=lc*(.35+.5*fract(y*1.3));
            #else
            vec2 p=vec2(x,y);vec3 o=vec3(p,0.);float D=6.;vec3 t=vec3(((rd.x>0.?sw:0.)-o.x)/(abs(rd.x)<1e-3?1e-3:rd.x),((rd.y>0.?3.4:0.)-o.y)/(abs(rd.y)<1e-3?1e-3:rd.y),D/rd.z);float m=min(t.x,min(t.y,t.z));vec3 h=o+rd*m;
            vec3 in_;if(m==t.y)in_=rd.y>0.?vec3(.6)+2.2*step(.8,fract(h.x*.55))*step(.3,fract(h.z*.5)):vec3(.3,.28,.25)*(.8+.4*step(.5,fract(h.x))*step(.5,fract(h.z)));
            else{vec2 sh=m==t.x?vec2(h.z,h.y):h.xy;vec2 gi=floor(sh*vec2(8.,2.7)),gq=fract(sh*vec2(8.,2.7));float q1=h21(gi+sd+id),q2=h21(gi+sd+id+9.);vec3 it=mix(vec3(q1,q2,1.-q1),vec3(.50,.42,.33),.76);it*=it*1.35;in_=mix(vec3(.07,.06,.05),it*.75,step(gq.y,.35+.55*q2)*step(.08,gq.x));if(fract(r2*7.)>.33){in_=mix(vec3(.30,.17,.10),vec3(.42,.38,.31),fract(r2*31.));in_*=1.-.6*step(h.y,1.1);vec2 fq=fract(sh*vec2(.45,1.));in_=mix(in_,vec3(q1,.35,.25)*.5,step(.25,fq.x)*step(fq.x,.75)*step(1.5,h.y)*step(h.y,2.2));}else in_*=step(h.y,2.6)*.75+.35;}
            in_*=lc*(.85-.055*m);
            // things in the window
            float t2=.7/rd.z;vec3 h2=o+rd*t2;float hq=h21(vec2(floor(h2.x*2.6),sd+id));if(h2.x>.2&&h2.x<sw*.62&&h2.y<.55+.7*hq&&hq>.25)in_=mix(vec3(hq,fract(hq*7.),fract(hq*13.)),vec3(.32,.27,.22),.8)*lc*.42;
            #endif
            emi=glass(in_*.95,V,N,.06,vec2(id,sd),y);alb=vec3(0.);}wn=vec2(0.);}
      }
      nn=normalize(nn+T*wn.x+vec3(0.,wn.y,0.));
      if(spec>0.){vec3 R=reflect(V,nn);emi+=mirrorOf(R,y)*vec3(.55,.56,.58)*step(dot(emi,vec3(1.)),.02);}
    }
    float nl=max(dot(nn,${SD}),0.),sh=nl>0.?farSun(vW+N*.6):0.,hi=smoothstep(0.,55.,y);
    vec3 am=mix(vec3(.25,.28,.35),vec3(.46,.56,.76),hi)*(.75+.25*nn.y)+vec3(.5,.27,.12)*max(dot(nn,normalize(vec3(-.8746,.25,-.4848))),0.)*(.25+.75*hi)+vec3(.55,.3,.14)*max(-nn.x*-.8746+nn.z*.4848,0.)*.14*(1.-hi);
    vec3 c=alb*(uSunC*3.1*nl*sh+am*mix(vec3(1.),vec3(.12,.15,.24),uTod.x)*uAmb*ao+vec3(1.,.55,.25)*.16*exp(-y*.22)+lampAt(vW,nn)*1.15)+emi;
    float fg=clamp(smoothstep(fogN,fogF,vD),0.,1.);fg*=fg*(1.6-.6*fg);
    #ifdef LM
    fg*=1.-uFP*(1.-.65*uRain)*smoothstep(30.,150.,vW.y)*mix(.75,.35,smoothstep(700.,4500.,vD)); // the tops stand clear of the haze
    #endif
    gl_FragColor=vec4(mix(c,airc(fogC,V),fg),1.);
  }`
});

/** Depth only, with the same holes and the same cutaway as the walls. */
const depthMat = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4, uniforms: uni,
  vertexShader: 'invariant gl_Position;varying vec3 vW;void main(){vW=position;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;}',
  fragmentShader: `uniform vec4 uHA[10];uniform float uHL[10];uniform int uHN;uniform vec3 uP;uniform vec2 uF;uniform float uFP;varying vec3 vW;void main(){${CUT}gl_FragColor=vec4(0.);}` });

/** Several plain shapes as one. */
export function join(list) { const o = new THREE.BufferGeometry(), A = { position: [], normal: [], uv: [] }; for (let g of list) { g = g.index ? g.toNonIndexed() : g; for (const k in A) for (const v of g.attributes[k].array) A[k].push(v); } for (const k in A) o.setAttribute(k, new THREE.Float32BufferAttribute(A[k], k === 'uv' ? 2 : 3)); return o; }

/** Collects walls and roofs into one mesh. */
function kit() {
  const P = [], N = [], K = [], S = [], I = [], Y = [], Q = []; let lay = 4; const fill = () => { while (Y.length < S.length) Y.push(lay); while (Q.length < S.length * 2) Q.push(0); };
  const wall = (ax, az, bx, bz, y0, y1, nx, nz, c, s) => { fill(); const i = P.length / 3, ua = ax * nz - az * nx, ub = bx * nz - bz * nx; for (let k = 0; k < 4; k++) Q.push(Math.min(ua, ub), Math.abs(ua - ub)); P.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az); for (let k = 0; k < 4; k++) { N.push(nx, 0, nz); K.push(c.r, c.g, c.b); S.push(s); }
    // wind so the outside is the front face
    const cr = -(bx - ax) * nz + (bz - az) * nx; cr > 0 ? I.push(i, i + 2, i + 1, i, i + 3, i + 2) : I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const prism = (p, y0, y1, c, s) => {
    const n = p.length, v = []; let a = 0; for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
    const sg = a > 0 ? 1 : -1;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.hypot(dx, dz); if (l < .05) continue; wall(p[j], p[j + 1], p[i], p[i + 1], y0, y1, dz / l * sg, -dx / l * sg, c, s); }
    for (let i = 0; i < n; i += 2) v.push(new THREE.Vector2(p[i], p[i + 1]));
    const b = P.length / 3; for (const q of v) { P.push(q.x, y1, q.y); N.push(0, 1, 0); K.push(c.r * 1.1, c.g * 1.1, c.b * 1.1); S.push(s); }
    let lid = 0; if (!y0 && y1 > 5) { lid = P.length / 3; for (const q of v) { P.push(q.x, 5, q.y); N.push(0, .9, 0); K.push(c.r * .5, c.g * .5, c.b * .62); S.push(s); } } // floor seen where the cutaway slices the building
    for (const f of THREE.ShapeUtils.triangulateShape(v, [])) { const [A, B, D] = f.map(i => v[i]); if (lid) { const u = (B.y - A.y) * (D.x - A.x) - (B.x - A.x) * (D.y - A.y) > 0; I.push(lid + f[0], lid + f[u ? 1 : 2], lid + f[u ? 2 : 1]); } (B.y - A.y) * (D.x - A.x) - (B.x - A.x) * (D.y - A.y) > 0 ? I.push(b + f[0], b + f[1], b + f[2]) : I.push(b + f[0], b + f[2], b + f[1]); }
  };
  const C3 = c => typeof c === 'number' ? C(c) : c;
  /** A flat piece with its outside given by (nx, ny, nz). */
  const sheet = (v, n, c, s) => { const l = Math.hypot(...n) || 1, i = P.length / 3; for (const q of v) { P.push(...q); N.push(n[0] / l, n[1] / l, n[2] / l); K.push(c.r, c.g, c.b); S.push(s); }
    const [A, B, D] = v, e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], out = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0; for (let k = 1; k + 1 < v.length; k++) out ? I.push(i, i + k, i + k + 1) : I.push(i, i + k + 1, i + k); };
  const mid = p => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / p.length * 2, z / p.length * 2]; };
  const side = (v, m, c, s) => { const [A, B, D] = v, e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (n[0] * (A[0] + B[0] - 2 * m[0]) + n[2] * (A[2] + B[2] - 2 * m[1]) < 0) for (let i = 0; i < 3; i++) n[i] *= -1; sheet(v, n, c, s); };
  const top = (p, y, c, s) => { const v = []; for (let i = 0; i < p.length; i += 2) v.push([p[i], y, p[i + 1]]); sheet(v, [0, 1, 0], c, s); };
  const k = { prism: (p, y0, y1, c, s) => prism(p, y0, y1, C3(c), s),
    taper(p, q, y0, y1, c, s) { c = C3(c); const m = mid(p), n = p.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) side([[p[j], y0, p[j + 1]], [p[i], y0, p[i + 1]], [q[i], y1, q[i + 1]], [q[j], y1, q[j + 1]]], m, c, s); top(q, y1, c, s); },
    anti(p, q, y0, y1, c, s) { c = C3(c); const m = mid(p), n = p.length; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; side([[p[i], y0, p[i + 1]], [p[j], y0, p[j + 1]], [q[i], y1, q[i + 1]]], m, c, s); const A = [q[i], y1, q[i + 1]], B = [q[j], y1, q[j + 1]]; side([A, B, [p[j], y0, p[j + 1]]], m, c.clone().multiplyScalar(1.12), s); } top(q, y1, c, s); },
    /** A block whose roof slopes from full height at the far (uptown) side down to nothing. */
    wedge(p, y0, y1, c, s) { c = C3(c); const m = mid(p), g = i => [p[i * 2], p[i * 2 + 1]], [a, b, d, e] = [0, 1, 2, 3].map(g), L = (q, y) => [q[0], y, q[1]]; side([L(d, y0), L(e, y0), L(e, y1), L(d, y1)], m, c, s); side([L(b, y0), L(d, y0), L(d, y1)], m, c, s); side([L(e, y0), L(a, y0), L(e, y1)], m, c, s); const n = [(a[0] - e[0]), Math.hypot(a[0] - e[0], a[1] - e[1]) ** 2 / (y1 - y0), a[1] - e[1]]; sheet([L(a, y0), L(b, y0), L(d, y1), L(e, y1)], n, c, 2.35); },
    face(x, z, y, r, nx, nz, c, s) { c = C3(c); const v = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; v.push([x - nz * Math.cos(a) * r, y + Math.sin(a) * r, z + nx * Math.cos(a) * r]); } sheet(v, [nx, 0, nz], c, s); const w = C(0x1d1b30), h = (a, l, t) => { const X = -nz, Z = nx, c = Math.cos(a), q = Math.sin(a), o = .25; sheet([[-t, 0], [t, 0], [t, l], [-t, l]].map(([i, j]) => { const u = i * c + j * q, v = -i * q + j * c; return [x + nx * o + X * u, y + v, z + nz * o + Z * u]; }), [nx, 0, nz], w, 2); }; h(.9, r * .55, .3); h(-1.1, r * .8, .22); },
    scale: b => t => b.p.map((v, i) => i % 2 ? b.cz + (v - b.cz) * t : b.cx + (v - b.cx) * t),
    mesh(mat) { if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); fill(); g.setAttribute('seed', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('lay', new THREE.Float32BufferAttribute(Y, 1)); g.setAttribute('ex', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.layers.enable(2); return m; }, layer(n) { fill(); lay = n; } };
  return k;
}
const poly8 = (x, z, r, n = 10) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r]).flat();
/** Everything built in one chunk; `esc` collects walls that get a fire escape. */
function* buildings(list, mat, esc) {
  const k = kit(), { prism } = k, box = (x, z, w, y0, y1, c, s) => prism([x - w, z - w, x + w, z - w, x + w, z + w, x - w, z + w], y0, y1, c, s);
  for (const b of list) {
    if (b.lm) continue; yield;
    const r = rng(Math.round(b.cx * 7 + b.cz * 13)), s = r(), P = b.h > 65 ? HIGH : b.h > 26 ? MID : LOW, [t, L] = P[Math.floor(r() * P.length)], c = C(t).multiplyScalar(.82 + r() * .3), rad = Math.max(6, Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2), sh = k => b.p.map((v, i) => i % 2 ? b.cz + (v - b.cz) * k : b.cx + (v - b.cx) * k);
    k.layer(L);
    if (b.h > 65 && b.p.length < 40) { // the setbacks the 1916 zoning law gave the skyline
      if (L === 8) { prism(b.p, 0, b.h * .3, c, s); prism(sh(.84), b.h * .3, b.h, c, s); prism(sh(.6), b.h, b.h + 5, 0x55585c, 2.02); }
      else { prism(b.p, 0, b.h * .55, c, s); prism(sh(.76), b.h * .55, b.h * .85, c, s); prism(sh(.5), b.h * .85, b.h, c, s); prism(sh(1 + .5 / rad), b.h * .55 - .5, b.h * .55 + .7, 0xb0a48f, 2.02); prism(sh(.76 + .5 / rad), b.h * .85 - .5, b.h * .85 + .7, 0xb0a48f, 2.02); }
    } else {
      prism(b.p, 0, b.h, c, s); if (b.h < 8) continue; const cc = L < 4 ? [0x8d8474, 0x3f4a43, 0x5c3a2c, 0x9c9384][Math.floor(r() * 4)] : 0xa39884;
      if (b.p.length < 30) { prism(sh(1 + .55 / rad), b.h - .9, b.h - .15, cc, 2.01); prism(sh(1 + .28 / rad), b.h - 1.5, b.h - .9, cc, 2.01); if (b.h > 14) prism(sh(1 + .2 / rad), 4.42, 4.75, 0x8d8474, 2.01); }
    }
    if (!inside(b, b.cx, b.cz)) continue;
    if (b.h > 14 && b.h < 65 && r() < .34) { const w = 0x6b4a33, x = b.cx, z = b.cz; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(x + i * 1.1, z + j * 1.1, .1, b.h, b.h + 2.6, 0x2b2b2d, 2); prism(poly8(x, z, 1.75), b.h + 2.6, b.h + 6, w, 2.01); k.taper(poly8(x, z, 1.95), poly8(x, z, .1), b.h + 6, b.h + 7.3, 0x3d3a36, 2.01); }
    if (r() < .6) box(b.cx + (r() - .5) * rad * .6, b.cz + (r() - .5) * rad * .6, 1.2 + r(), b.h, b.h + 1.6 + r() * 1.6, 0x8a8c8c, 2.01);
    if (esc && L < 4 && b.h > 11 && b.h < 30 && r() < .75) { // the longest wall that faces a street
      let W = null, n = b.p.length, ar = 0; for (let i = 0, j = n - 2; i < n; j = i, i += 2) ar += b.p[j] * b.p[i + 1] - b.p[i] * b.p[j + 1]; const sg = ar > 0 ? 1 : -1;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = b.p[i] - b.p[j], dz = b.p[i + 1] - b.p[j + 1], l = Math.hypot(dx, dz); if (l < 5.5) continue; const x = (b.p[i] + b.p[j]) / 2, z = (b.p[i + 1] + b.p[j + 1]) / 2, nx = dz / l * sg, nz = -dx / l * sg, e = nearest(x + nx * 4, z + nz * 4); if (!e || e.d > e.e.w / 2 + 5.5 || inBuilding(x + nx * 2, z + nz * 2)) continue; if (!W || l > W[4]) W = [x, z, nx, nz, l]; }
      if (W) for (let i = 0; i < Math.min(6, Math.floor((b.h - 5.6) / 3.5)); i++) esc.push([W[0], 4.6 + i * 3.5 + .55, W[1], Math.atan2(-W[3], W[2]), i]);
    }
  }
  return k.mesh(mat);
}

export function glowTex(soft = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); if (soft === 1) for (const [a, b] of [[.2, .72], [.4, .36], [.6, .13], [.8, .03]]) g.addColorStop(a, `rgba(255,255,255,${b})`); else g.addColorStop(.4 * soft, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

export class World {
  constructor(scene) {
    this.scene = scene; this.chunks = new Map(); this.rest = new Set(); this.job = null; this.ver = 0;
    const N0 = `
        varying vec2 vG;varying float vZ;varying vec4 vR;uniform float uWet,uRain,uRefOn,uT;uniform sampler2D uRef;uniform vec3 uAir;uniform sampler2D uD,uN;float gRo;vec3 gNr;
        float gh(vec2 p){p=fract(mod(p,517.)*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.3);}
        float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}
        vec2 turn(vec2 p){return vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8);}
        void scan(float s,out vec3 c,out vec3 n){vec2 a=vG/s,b=turn(vG)/(s*1.63)+.37;float k=smoothstep(.35,.65,gn(vG*.23+3.));c=mix(texture2D(uD,a).rgb,texture2D(uD,b).rgb,k);n=mix(texture2D(uN,a).rgb,texture2D(uN,b).rgb,k);}`;
    // kinds: 0 sidewalk, 1 asphalt, 2 paint, 3 grass, 4 water, 5 path
    const layer = o => ({ depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 21 + o, stencilFunc: THREE.GreaterEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }); // the top layer goes first and marks its pixels, so nothing is shaded twice; solid things have marked theirs already
    const ground = (kind, o) => { const m = mat({ vertexColors: true, roughness: .9, ...layer(o) }, s => {
      for (const k of ['uWet', 'uRain', 'uRef', 'uRM', 'uRefOn', 'uAir', 'uT']) s.uniforms[k] = uni[k]; const pv = kind === 0 || kind === 5; s.uniforms.uD = kind === 3 ? lu.uGr : pv ? lu.uKd : lu.uRd; s.uniforms.uN = pv ? lu.uKn : lu.uRn;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRM;varying vec4 vR;varying vec2 vG;varying float vZ;').replace('#include <project_vertex>', '#include <project_vertex>\nvG=position.xz;vZ=-mvPosition.z;vR=uRM*vec4(position.x,0.,position.z,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${N0}`)
        .replace('#include <color_fragment>', `
        float nr=1.-smoothstep(16.,70.,vZ),md=1.-smoothstep(50.,170.,vZ);vec2 ax=vec2(dot(vG,vec2(.8746,.4848)),dot(vG,vec2(-.4848,.8746)));vec3 gc,gm;scan(float(${[2.6, 3.4, 3.4, 4.2, 4, 3][kind]}),gc,gm);gRo=gm.b;gNr=vec3((gm.rg*2.-1.)*nr*1.5,1.);` + [`
        // paving slabs, joints, gum and stains
        vec2 sl=ax/1.55,q=abs(fract(sl)-.5);float j=smoothstep(.482-.012*vZ*.05,.497,max(q.x,q.y));gc=gc*vec3(1.02,1.,.96)*(.86+.3*gh(floor(sl)))*(.72+.45*gn(vG*.31));gc*=1.-.55*j*md;gNr.xy+=(gh(floor(sl)+5.)-.5)*.04;
        vec2 gu=vG*2.3,gi=floor(gu);float gd=length(fract(gu)-.5-(vec2(gh(gi),gh(gi+9.))-.5)*.6);gc*=1.-.45*step(.72,gh(gi+3.))*smoothstep(.09,.07,gd)*nr;diffuseColor.rgb*=gc;`, `
        // asphalt: wheel-polished, patched, sealed with tar, oil down the middle
        float pt=gn(vG*.16),se=abs(gn(vG*.42+7.)-.5),pa=step(.8,gh(floor(ax/vec2(7.,3.1))));gc*=(.5+.4*pt)*mix(1.,.72,pa*md);float tar=(1.-smoothstep(.004,.016,se))*step(.45,gn(vG*.07+20.))*md;gc*=1.-.6*tar;gRo=mix(gRo,.78,tar);gc*=1.-.16*smoothstep(.5,.95,gn(vG*.27+40.)*.7+gn(vG*1.7+9.)*.3)*md;gRo-=.12*pt;diffuseColor.rgb*=gc*.8;`, `
        // thermoplastic paint, worn through to the road
        float wo=gn(vG*2.1+3.)*.5+gn(vG*9.)*.3+gn(vG*.5)*.2,lm=dot(gc,vec3(.33));float on=smoothstep(.30,.42,wo+lm*.55-.02);if(vColor.b>vColor.r*1.02){on=1.;gRo=.38;gNr.xy*=.3;}else gRo=.62;diffuseColor.rgb=mix(gc*.6,vColor.rgb*(.72+.3*gn(vG*1.3))*(.8+.55*lm),on*(vColor.g>.6||vColor.r>.6?1.:.82));`, `
        float bl=gn(vG*.12);diffuseColor.rgb*=gc*mix(vec3(.42,.62,.3),vec3(.7,.72,.4),bl)*(.6+.5*gn(vG*1.7));gRo=.95;gNr.xy*=.0;`, `
        diffuseColor.rgb*=.5;gRo=.08;gNr.xy=vec2(gn(vG*1.3+uT*.5)-.5,gn(vG*1.3+9.-uT*.4)-.5)*.35*md;`, `
        diffuseColor.rgb*=gc*(.7+.4*gn(vG*.5));`][kind])
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRo-uWet*.35,.06,1.);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*vec3(gNr.x,gNr.z,-gNr.y));')
        .replace('#include <opaque_fragment>', `${kind < 3 ? `if(uWet>.01){ // standing water, and the city upside down in it
          float pn=gn(vG*.13+5.)*.62+gn(vG*.55)*.28+gn(vG*2.1)*.1,pud=smoothstep(.56,.62,pn)*smoothstep(.25,.9,uWet)*${kind ? '1.' : '.6'};
          vec3 vw=normalize(cameraPosition-vec3(vG.x,0.,vG.y));float gz=pow(1.-clamp(vw.y,0.,1.),2.6);
          vec2 rp=vec2(0.);if(uRain>.05&&vZ<34.)for(int i=0;i<2;i++){vec2 g=vG*(1.15+float(i)*.5)+float(i)*7.3,c=floor(g);float h=gh(c),tt=uT*1.5+h*9.,ph=fract(tt);vec2 o=fract(g)-.5-(vec2(gh(c+floor(tt)),gh(c+3.+floor(tt)))-.5)*.5;float l=length(o),w=sin((l-ph*.45)*46.)*smoothstep(.09,.0,abs(l-ph*.45))*(1.-ph);rp+=o/(l+.01)*w*uRain;}
          float fr=mix(.1,.85,gz)*mix(${kind ? '.42' : '.2'},1.,pud);vec3 c=uAir*(.6+.5*gz);
          if(uRefOn>.5){vec2 uv=vR.xy/vR.w+rp*.014*(.4+pud)+gNr.xy*.012*(1.-pud),gr=(vec2(gn(vG*7.),gn(vG*7.+31.))-.5)*mix(.006,.003,pud)*mix(.15,1.,1.-smoothstep(8.,34.,vZ));float ro=mix(.03,.0035,pud);c=vec3(0.);for(int i=0;i<5;i++){float k=float(i)-2.;c+=min(texture2D(uRef,uv+gr+vec2(gr.y*k*.3,k*ro)).rgb,vec3(3.));}c*=.2;}
          c+=vec3(.6,.62,.68)*max(0.,rp.x+rp.y)*.35;
          outgoingLight=mix(outgoingLight*(1.-.45*uWet),c,fr*uWet);}` : ''}
        #include <opaque_fragment>`); }); m.customProgramCacheKey = () => 'ground' + kind; m.order = -o; return m; };
    this.pave = ground(0, -19); this.gutM = ground(1, -11); this.tar = ground(1, -9); this.paintM = ground(2, -8); this.grass = ground(3, -18); this.waterM = ground(4, -17); this.pathM = ground(5, -16); this.kerbM = ground(5, -10);
    this.bmat = buildingMat(scene); this.lmat = buildingMat(scene, true); this.depthM = depthMat(); claim(); for (const L of LANDS) if (L.b) { const k = kit(); L.f(k, L.b, L.x, L.z); L.top = 0; const m = L.mesh = k.mesh(this.lmat); m.geometry.computeBoundingBox(); L.top = m.geometry.boundingBox.max.y; this.solid(m, scene); }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), mat({ color: PAL.water, roughness: .25, ...layer(-20) })); water.renderOrder = 20; scene.add(water);
    const l = new Flat(); for (const q of M.land) l.poly(q, C(PAL.land)); scene.add(l.mesh(this.pave));
    const k = new Flat(); for (const q of M.parks) k.poly(q, C(PAL.park)); scene.add(k.mesh(this.grass));
    const w = new Flat(); for (const q of M.lakes) w.poly(q, C(PAL.water)); scene.add(w.mesh(this.waterM));
    { const T = new Map(); for (const p of M.paths) { const k = Math.floor(p[0] / 400) + '|' + Math.floor(p[1] / 400); T.has(k) || T.set(k, new Flat()); T.get(k).ribbon(p, 3.2, C(PAL.path)); } for (const f of T.values()) { const m = f.mesh(this.pathM); weld(m.geometry); scene.add(m); } } // by park and by part of it, so only what is in view is drawn
    const cy = (r0, r1, a, b, n = 7) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), n, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); const m = A.add(B).multiplyScalar(.5); return g.translate(m.x, m.y, m.z); };
    const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    this.trunk = weld(join([cy(.17, .11, [0, 0, 0], [.05, 2.5, .03], 8), cy(.1, .05, [.05, 2.4, .03], [.75, 4.1, .3], 5), cy(.09, .04, [.05, 2.3, .03], [-.7, 4, -.35], 5), cy(.08, .03, [.05, 2.5, .03], [.1, 4.8, -.5], 5)]));
    { const r = rng(7), P = [], N = [], U = [], I = [], a = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(); // sprays of leaves on a rounded crown
      for (let i = 0, n = LITE ? 20 : 34; i < n; i++) { const t = r() * 6.283, y = r() * 2 - .85, k = Math.sqrt(Math.max(.05, 1 - Math.min(1, y * y))), m = .5 + r() * .5; a.set(Math.cos(t) * k * 1.45 * m, 4.1 + y * 1.35, Math.sin(t) * k * 1.45 * m); q.setFromEuler(e.set(r() * 3, r() * 6.3, r() * 3)); const s = 1 + r() * .6, b = P.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(x * s, z * s, 0).applyQuaternion(q).add(a); P.push(v.x, v.y, v.z); v.sub(new THREE.Vector3(0, 3.7, 0)).normalize(); N.push(v.x, v.y, v.z); U.push(x * .5 + .5, z * .5 + .5); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      const g = this.leaf = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      const h = this.leafFar = new THREE.BufferGeometry(), Q = P.slice(); for (let c = 0; c < P.length; c += 12) for (let k = 0; k < 3; k++) { const o = (P[c + k] + P[c + 3 + k] + P[c + 6 + k] + P[c + 9 + k]) / 4; for (let j = 0; j < 4; j++) Q[c + j * 3 + k] = o + (P[c + j * 3 + k] - o) * 1.6; } h.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); h.setAttribute('normal', g.attributes.normal); h.setAttribute('uv', g.attributes.uv); h.setIndex(I.filter((_, i) => Math.floor(i / 6) % 3 === 0)); }
    this.trunkM = mat({ color: 0x8a7a68, roughness: .95 }); this.leafM = mat({ color: 0xffffff, side: THREE.DoubleSide, alphaTest: .4, roughness: .7 }, s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*vec3(.5,.42,.12)*pow(max(dot(normalize(-vViewPosition),mat3(viewMatrix)*${SD}),0.),3.);`); }); this.leafM.customProgramCacheKey = () => 'leaf';
    this.pole = weld(join([cy(.13, .085, [0, 0, 0], [0, 6.9, 0], 10), cy(.2, .16, [0, 0, 0], [0, .9, 0], 10), cy(.05, .045, [0, 6.6, 0], [.75, 7.35, 0], 6), cy(.045, .04, [.75, 7.35, 0], [1.9, 7.5, 0], 6), bx(.75, .16, .3, 2.15, 7.5, 0)])); this.poleM = mat({ color: 0x5d6163, roughness: .5, metalness: .6 });
    this.bulb = bx(.5, .06, .22, 2.2, 7.4, 0); this.bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 1.2) });
    this.cover = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2).translate(0, .012, 0); this.coverM = mat({ transparent: true, roughness: .45, metalness: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    { const B = []; for (const y of [0]) { B.push(bx(1.05, .05, 4, .55, y, 0)); for (const h of [.5, .95]) { B.push(bx(.03, .03, 4, 1.05, y + h, 0), bx(1.05, .03, .03, .53, y + h, 2), bx(1.05, .03, .03, .53, y + h, -2)); } for (let i = 0; i <= 5; i++) B.push(bx(.02, .95, .02, 1.05, y + .48, -2 + i * .8)); for (const z of [-1.7, 1.7]) B.push(cy(.025, .025, [.05, y - .75, z], [1, y - .03, z], 4)); }
      for (const k of [-.22, .22]) B.push(cy(.028, .028, [.55 + k, 0, -1.2], [.55 + k, 3.5, .9], 4)); for (let i = 1; i < 6; i++) B.push(bx(.46, .02, .11, .55, i * .583, -1.2 + i * .35)); this.esc = weld(join(B)); }
    this.escM = mat({ color: 0x1d1c1b, roughness: .6, metalness: .3 }, s => { s.uniforms.uFP = uni.uFP; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFP;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed*=step(.5,uFP);'); }); this.escM.customProgramCacheKey = () => 'esc';
    this.aoM = new THREE.MeshBasicMaterial({ fog: false, color: 0x000000, transparent: true, vertexColors: true, depthWrite: false });
    this.pool = new THREE.PlaneGeometry(27, 27).rotateX(-Math.PI / 2);
    this.poolM = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff9a4a, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  /** A building mesh, with a plain copy that marks depth first so only the wall you can see is worked out in full. */
  solid(m, g) { const d = new THREE.Mesh(m.geometry, this.depthM); d.layers.set(5); d.matrixAutoUpdate = false; d.renderOrder = 1; m.renderOrder = 2; g.add(m, d); }
  /** Uses the scans once they are in. */
  dress(t) { if (t.bark) { this.trunkM.map = t.bark; this.trunkM.color.setHex(0xffffff); } if (t.leaf) this.leafM.map = t.leaf; if (t.cover) this.coverM.map = t.cover; for (const m of [this.trunkM, this.leafM, this.coverM]) m.needsUpdate = true; }
  /** The dark line where walls meet the sidewalk. */
  base(g, list) {
    const P = [], K = [], I = []; for (const b of list) { const p = b.p, n = p.length; let ar = 0; for (let i = 0, j = n - 2; i < n; j = i, i += 2) ar += p[j] * p[i + 1] - p[i] * p[j + 1]; const sg = ar > 0 ? 1 : -1; for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.hypot(dx, dz); if (l < 1.5) continue; const x = dz / l * sg, z = -dx / l * sg; for (const [w, a] of LITE ? [[2, .55]] : [[.7, .5], [2.8, .34]]) { const o = P.length / 3; P.push(p[j], .03, p[j + 1], p[i], .03, p[i + 1], p[i] + x * w, .03, p[i + 1] + z * w, p[j] + x * w, .03, p[j + 1] + z * w); K.push(0, 0, 0, a, 0, 0, 0, a, 0, 0, 0, 0, 0, 0, 0, 0); I.push(o, o + 1, o + 2, o, o + 2, o + 3); } } }
    if (!P.length) return; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(K, 4)); q.setIndex(I); const m = new THREE.Mesh(q, this.aoM); m.matrixAutoUpdate = false; m.renderOrder = -1; m.layers.set(5); m.userData.near = LITE ? 110 : 200; this.aoM.side = THREE.DoubleSide; g.add(m);
  }
  /** Builds a block a piece at a time: each yield is a place to stop until the next frame. */
  *build(ci, cj) {
    const g = new THREE.Group(), k = chunkKey(ci, cj), es = chunkEdges.get(k) || [], bs = chunkBuildings.get(k) || [];
    const covers = [], esc = [], gut = new Flat(), skirt = [], kerb = new Flat(), road = new Flat(), mark = new Flat(), done = new Set();
    const cK = C(PAL.kerb), cR = C(PAL.road), cL = C(PAL.line), cY = C(PAL.yellow), cB = C(PAL.bus), cG = C(PAL.bike), cS = C(0xb9b7ae), cD = C(0x0a0b0e), cM = C(0x50545b), cH = C(0x787d86), cT = C(0x4c4a48);
    const lamps = [], trees = [];
    for (const e of es) { yield;
      gut.ribbon(e.p, e.w + .9, cT); kerb.ribbon(e.p, e.w + .7, cK); road.ribbon(e.p, e.w + .16, cT); road.ribbon(e.p, e.w, cR);
      for (const n of [e.a, e.b]) if (!done.has(n)) { done.add(n); let w = 0; for (const i of M.adj[n]) w = Math.max(w, M.edges[i].w); kerb.disc(M.nx[n], M.nz[n], w / 2 + .35, cK); road.disc(M.nx[n], M.nz[n], w / 2, cR); }
      const [A, B] = ends(e); e.ba = A + 3; e.bb = B + 3;
      for (const [n, s] of [[e.a, A + 1.4], [e.b, e.len - B - 1.4]]) if (M.adj[n].length > 2 && e.len > 26 && !e.hwy) { for (let o = -e.w / 2 + .9; o < e.w / 2 - .5; o += 1.25) { const q = at(e, s, o, tmp); mark.quad(q.x, q.z, q.tx, q.tz, 2.8, .62, cL); } }
      const s0 = A + 4.5, s1 = e.len - B - 4.5; if (s1 < s0 + 4) continue;
      if (e.w > 14 && e.dir && !e.hwy) for (let s = s0; s < s1; s += 6) { const l = Math.min(6, s1 - s), q = at(e, s + l / 2, e.dir === 1 ? e.hi - 1.6 : e.lo + 1.6, tmp); mark.quad(q.x, q.z, q.tx, q.tz, l, 3.1, cB); }
      if (e.bike) for (let s = s0; s < s1; s += 6) { const l = Math.min(6, s1 - s), q = at(e, s + l / 2, e.dir === 2 ? e.hi - .8 : e.lo + .8, tmp); mark.quad(q.x, q.z, q.tx, q.tz, l, 1.5, cG); }
      const u = (e.hi - e.lo) / e.lanes;
      for (let i = 1; i < e.lanes; i++) {
        const o = e.lo + u * i, mid = !e.dir && i === e.lanes / 2;
        for (let s = s0; s < s1; s += mid ? 6 : 8.5) { const l = Math.min(mid ? 6 : 3.6, s1 - s); if (mid) for (const f of [-.18, .18]) { const q = at(e, s + l / 2, o + f, tmp); mark.quad(q.x, q.z, q.tx, q.tz, l, .13, cY); } else { const q = at(e, s + l / 2, o, tmp); mark.quad(q.x, q.z, q.tx, q.tz, l, .2, cL); } }
      }
      for (const [o, has] of [[e.lo, e.park > 1], [e.hi, e.park > 0]]) if (has) for (let s = s0; s < s1; s += 6) { const l = Math.min(6, s1 - s), q = at(e, s + l / 2, o, tmp); mark.quad(q.x, q.z, q.tx, q.tz, l, .12, cS); }
      for (const c of steel(e)) if (c.plate) { mark.quad(c.x, c.z, c.tx, c.tz, 3.3, 2.2, cD); mark.quad(c.x, c.z, c.tx, c.tz, 3.14, 2.04, cM); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) mark.disc(c.x + c.tx * 1.4 * i - c.tz * .85 * j, c.z + c.tz * 1.4 * i + c.tx * .85 * j, .08, cH, 6); }
        else covers.push([c.x, c.z, Math.atan2(c.tz, c.tx) + c.x]);
      const r = rng(e.id + 99);
      for (let s = 12, i = Math.floor(r() * 2); s < e.len - 8; s += 26, i++) { const sd = i % 2 ? 1 : -1, q = at(e, s, sd * (e.w / 2 + .7), tmp); lamps.push([q.x, q.z, Math.atan2(q.tx * sd, q.tz * sd), q.tz * sd, -q.tx * sd]); }
      if (!e.hwy) for (let s = 14; s < e.len - 12; s += 9) if (r() < .42) { const q = at(e, s, (r() < .5 ? 1 : -1) * (e.w / 2 + 1.7), tmp); trees.push([q.x, q.z, .6 + r() * .4, r()]); }
      parked(e);
    }
    const x0 = ci * CELL, z0 = cj * CELL, ps = M.parks.filter(p => p.x0 < x0 + CELL && p.x1 > x0 && p.z0 < z0 + CELL && p.z1 > z0);
    if (ps.length) { const r = rng(k); for (let i = 0; i < 260; i++) { const x = x0 + r() * CELL, z = z0 + r() * CELL; if (!ps.some(p => inside(p, x, z)) || M.lakes.some(p => inside(p, x, z)) || inBuilding(x, z)) continue; const n = nearest(x, z); if (n && n.d < n.e.w / 2 + 2.5) continue; trees.push([x, z, .8 + r() * .9, r()]); } }
    const add = (m, near) => { if (!m) return; if (near) m.userData.near = near; g.add(m); };
    yield; add(gut.mesh(this.gutM), LITE ? 90 : 150); add(kerb.mesh(this.kerbM), LITE ? 200 : 400); yield; add(road.mesh(this.tar)); add(mark.mesh(this.paintM), LITE ? 230 : 420); { const b = yield* buildings(bs, this.bmat, esc); if (b) this.solid(b, g); } yield; this.base(g, bs); yield;
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = C(0);
    const inst = (geo, mat, list, f, cast) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); if (mat !== this.leafM && mat !== this.trunkM) m.layers.set(3); m.userData.near = mat === this.leafM ? 1e9 : mat === this.trunkM || mat === this.poleM || mat === this.bulbM ? LITE ? 150 : 260 : LITE ? 70 : 130; list.forEach((t, i) => f(m, t, i)); m.castShadow = !!cast; m.computeBoundingSphere(); g.add(m); return m; };
    const pT = (m, t, i) => { m4.compose(v.set(t[0], 0, t[1]), q4.setFromAxisAngle(up, t[3] * 6), sc.setScalar(t[2] * 1.18)); m.setMatrixAt(i, m4); };
    inst(this.trunk, this.trunkM, trees, pT, true);
    inst(this.leaf, this.leafM, trees, (m, t, i) => { pT(m, t, i); m.setColorAt(i, t[3] > .86 ? col.setRGB(1.5, .78, .3) : col.setRGB(.75 + t[3] * .5, .85 + t[3] * .25, .7)); }, true);
    yield; const pL = (m, t, i) => { m4.compose(v.set(t[0], 0, t[1]), q4.setFromAxisAngle(up, t[2]), sc.setScalar(1)); m.setMatrixAt(i, m4); };
    inst(this.pole, this.poleM, lamps, pL); inst(this.bulb, this.bulbM, lamps, pL);
    const pool = inst(this.pool, this.poolM, lamps, (m, t, i) => { m4.makeTranslation(t[0] + t[3] * 2.2, .06, t[1] + t[4] * 2.2); m.setMatrixAt(i, m4); }); if (pool) { pool.renderOrder = -5; pool.layers.enable(4); }
    const cv = inst(this.cover, this.coverM, covers, pL); if (cv) { cv.receiveShadow = true; cv.renderOrder = -7; }
    if (!LITE) inst(this.esc, this.escM, esc, (m, t, i) => { m4.compose(v.set(t[0], t[1], t[2]), q4.setFromAxisAngle(up, t[3]), sc.set(1, 1, t[4] % 2 ? -1 : 1)); m.setMatrixAt(i, m4); });
    return g;
  }
  /** Loads up to `budget` whole blocks a call, or with 0 works for `ms` and carries on next frame. Returns how many are still missing. */
  update(x, z, R = 380, budget = 1, ms = 1.5) {
    for (const g of this.rest) { const n = budget ? 99 : 2; for (let i = 0; i < n && g.userData.rest.length; i++) g.add(g.userData.rest.shift()); g.updateMatrixWorld(true); g.userData.d = -1; if (!g.userData.rest.length) { this.rest.delete(g); this.ver++; } if (!budget) break; } // sent to the graphics chip a few pieces a frame
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), n = Math.ceil(R / CELL), want = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const dx = Math.max(i * CELL - x, 0, x - (i + 1) * CELL), dz = Math.max(j * CELL - z, 0, z - (j + 1) * CELL), d = Math.hypot(dx, dz);
      if (d < R && !this.chunks.has(chunkKey(i, j))) want.push([d, i, j]);
    }
    for (const g of this.chunks.values()) { const { i, j } = g.userData, d = Math.hypot(Math.max(i * CELL - x, 0, x - (i + 1) * CELL), Math.max(j * CELL - z, 0, z - (j + 1) * CELL)); if (d !== g.userData.d) { g.userData.d = d; for (const o of g.children) if (o.userData.near) { o.visible = d < o.userData.near; if (o.material === this.leafM) o.geometry = d < (LITE ? 40 : 90) ? this.leaf : this.leafFar; } } } // small things only where you can see them
    want.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now(), J = () => { const [, i, j] = want.find(q => !this.chunks.has(chunkKey(q[1], q[2]))) || []; return i === undefined ? null : { i, j, it: this.build(i, j) }; }, end = g => { g.userData = { i: this.job.i, j: this.job.j, d: -1 }; this.chunks.set(chunkKey(this.job.i, this.job.j), g); this.scene.add(g); if (budget) { g.updateMatrixWorld(true); this.ver++; } else { g.userData.rest = [...g.children]; g.clear(); this.rest.add(g); } this.job = null; };
    if (budget) for (let k = 0; k < budget && (this.job ||= J()); k++) { let q; do q = this.job.it.next(); while (!q.done); end(q.value); }
    else if (!this.rest.size && (this.job ||= J())) { let q; do q = this.job.it.next(); while (!q.done && performance.now() - t0 < ms); if (q.done) end(q.value); }
    for (const [k, g] of this.chunks) if (Math.hypot((g.userData.i + .5) * CELL - x, (g.userData.j + .5) * CELL - z) > R + 330) {
      this.rest.delete(g); this.scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); this.chunks.delete(k);
    }
    return Math.max(0, want.length - budget);
  }
}

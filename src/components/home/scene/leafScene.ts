/**
 * The living leaf: one WebGL scene that follows the scroll story (13 keyframes, one per chapter).
 * Ported from design/agrivision-homepage.html. Shaders and keyframes are unchanged.
 *
 * Colour handling: the design was written for three r128, which did no colour conversion. Colour management
 * is switched off here (and restored on dispose) so every colour matches the design exactly.
 */
import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { homeStore } from '../store';

export interface LeafSceneOptions {
  canvas: HTMLCanvasElement;
  /** Current story position (chapter number, fractional). */
  getIndex: () => number;
  reduceMotion: boolean;
}

export interface LeafScene {
  dispose: () => void;
}

interface LeafShape { len: number; w: number; p: number; lobe: number; fold: number; curl: number; droop: number; c1: string; c2: string; serr: number; vm: number }
type Keyframe = Record<string, number>;

const SHAPES: Record<string, LeafShape> = {
  tomato: { len: 2.4, w: .62, p: .9, lobe: .12, fold: .22, curl: .35, droop: 0, c1: '#5FA343', c2: '#2E6B2F', serr: .045, vm: 0 },
  potato: { len: 2.2, w: .7, p: .7, lobe: .05, fold: .2, curl: .25, droop: 0, c1: '#5E9C40', c2: '#2F6630', serr: .02, vm: 0 },
  maize: { len: 3.6, w: .24, p: .25, lobe: 0, fold: .35, curl: 0, droop: .9, c1: '#8CBF4A', c2: '#4D8A2E', serr: 0, vm: 1 },
  rice: { len: 3.4, w: .1, p: .3, lobe: 0, fold: .2, curl: 0, droop: 1.1, c1: '#A7C95A', c2: '#5E8F32', serr: 0, vm: 1 },
  banana: { len: 3.2, w: .78, p: .22, lobe: 0, fold: .12, curl: .15, droop: .3, c1: '#78C04A', c2: '#3E8A30', serr: 0, vm: 2 },
  chilli: { len: 1.9, w: .38, p: 1.1, lobe: 0, fold: .18, curl: .2, droop: 0, c1: '#4F9440', c2: '#245A26', serr: 0, vm: 0 },
};

const VS = `attribute float aw;varying vec2 vL;varying float vW;varying vec3 vN;varying vec3 vWP;
void main(){vL=position.xy;vW=aw;vec4 p=vec4(position,1.);vec3 nn=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;nn=mat3(instanceMatrix)*nn;
#endif
vec4 wp=modelMatrix*p;vWP=wp.xyz;vN=normalize(mat3(modelMatrix)*nn);gl_Position=projectionMatrix*viewMatrix*wp;}`;

const FS = `uniform vec3 cA,cB,cH;uniform float dis,heal,mask,heat,op,t,serr,lit,vm,ptI;uniform vec3 sp[6];uniform vec3 Ld,ptL;
varying vec2 vL;varying float vW;varying vec3 vN;varying vec3 vWP;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
vec3 ramp(float q){q=clamp(q,0.,1.)*3.;vec3 a=vec3(.17,.3,.49),b=vec3(.25,.65,.63),c=vec3(.91,.83,.29),d=vec3(.89,.27,.17);return q<1.?mix(a,b,q):(q<2.?mix(b,c,q-1.):mix(c,d,q-2.));}
void main(){
float x=vL.x,y=vL.y,w=max(vW,.001),k=abs(x)/w;
if(k>1.-serr*abs(sin(y*34.))) discard;
vec3 c=mix(cA,cB,k*k);c=mix(c,cH,heal*(1.-k*.5));
float q=vm<.5?abs(fract(y*3.1-abs(x)*2.3)-.5):(vm<1.5?abs(fract(k*5.)-.5)*.7:abs(fract(y*11.-abs(x)*.7)-.5));
float sec=(1.-smoothstep(.012,.05,q))*(1.-smoothstep(.75,1.,k));
float mid=1.-smoothstep(.006,.024,abs(x));
c*=.88+.16*nz(vL*34.);c=mix(c,c*.6,sec*.5);c=mix(c,vec3(.74,.86,.47),mid*.75);
float inS=0.,imp=0.;
for(int i=0;i<6;i++){vec3 s=sp[i];float d=length(vL-s.xy);imp=max(imp,exp(-d*d/(2.*pow(s.z*2.2,2.))));
float r=s.z*(1.+.1*sin(t*3.+s.x*20.))*dis*(1.+.25*(nz(vL*15.+float(i)*7.)-.5));
if(r>.002){float core=1.-smoothstep(r*.86,r,d);float halo=(1.-smoothstep(r,r*1.9,d))*(1.-core);
float rg=.5+.5*sin(d/r*19.);c=mix(c,vec3(.82,.74,.26),halo*.7);c=mix(c,mix(vec3(.36,.23,.1),vec3(.17,.11,.05),rg),core*.96);inS=max(inS,max(core,halo*.8));}}
c=mix(c,vec3(.04,.13,.1),mask*.8*(1.-inS));c=mix(c,vec3(.72,.9,.29)*1.25,mask*inS);
c=mix(c,ramp(imp*1.1),heat*.9);
vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(cameraPosition-vWP);vec3 L=normalize(Ld);
float ndl=max(dot(N,L),0.),back=max(dot(-N,L),0.),rim=pow(1.-max(dot(N,V),0.),3.);
float spec=pow(max(dot(N,normalize(L+V)),0.),70.)*.16*(.6+.4*nz(vL*60.));
vec3 Lp=ptL-vWP;float pd=length(Lp);float pl=max(dot(N,Lp/pd),0.)*ptI/(1.+pd*pd*.12);
vec3 lc=c*(.3+.8*ndl)+c*vec3(1.,1.1,.7)*back*.45+vec3(.72,.88,.29)*rim*.32+spec+c*pl*.55;
float fl=clamp(mask+heat,0.,1.)*.55;
gl_FragColor=vec4(mix(lc,c*1.05,fl)*lit,op);}`;

const SKY_FS = `uniform vec3 top,bot,glo;uniform float t,star,asp;varying vec2 vU;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec3 c=mix(bot,top,smoothstep(0.,1.,vU.y));
vec2 q=(vU-vec2(.5,-.1))*vec2(asp*.55,1.6);c+=glo*exp(-dot(q,q)*2.2)*.6;
vec2 g=vU*vec2(140.*asp,140.);vec2 id=floor(g);float s=h(id);vec2 o=fract(g)-.5;
float st=step(.985,s)*smoothstep(.12,0.,length(o))*smoothstep(.25,.8,vU.y);
c+=st*star*(.55+.45*sin(t*2.+s*60.));gl_FragColor=vec4(c,1.);}`;

const GRADE_FS = `uniform sampler2D tDiffuse;uniform float t;varying vec2 vU;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=vU-.5;float r2=dot(d,d);vec2 o=d*r2*.012;vec3 c=vec3(texture2D(tDiffuse,vU+o).r,texture2D(tDiffuse,vU).g,texture2D(tDiffuse,vU-o).b);
c*=1.-r2*.85;c+=(h(vU*1000.+fract(t)*91.)-.5)*.03;gl_FragColor=vec4(c,1.);}`;

/** One keyframe per chapter. */
const K_RAW: Keyframe[] = [
  { x: 1.7, rx: .15, ry: -.55, rz: .15, s: 1.25, dis: .12, heal: .3, sc: .5, pol: .5, dew: 1, star: .35 },
  { x: 1.6, s: 0, ring: 1, pol: .9 },
  { x: -1.6, z: .3, rx: .25, ry: .5, s: 1.3, dis: .6, rain: 1 },
  { x: 1.75, z: .7, rx: .35, ry: -.7, rz: .2, s: 1.5, dis: 1.25, rain: .25 },
  { x: -1.75, s: .95, dis: 1, ph: 1, sc: 1 },
  { x: 1.7, ry: -.3, s: 1.1, dis: 1, bb: 1, star: .2 },
  { x: -1.7, ry: .4, rx: .1, s: 1.15, dis: 1, mask: 1, star: .3 },
  { x: 1.15, ry: -.9, rx: .1, s: .9, dis: 1, par: 1, star: .6 },
  { x: -1.7, ry: .35, s: 1.2, dis: 1, heat: 1, star: .2 },
  { x: 1.7, ry: -.3, rx: .15, s: 1.1, dis: 1 },
  { x: -1.75, z: .3, rx: .25, ry: .4, rz: -.1, s: 1.35, heal: 1, pol: .5, dew: .6 },
  { y: .35, z: -1, rx: .4, s: .45, heal: 1, fld: 1, pol: .8 },
  { y: .75, rx: .1, s: .78, heal: 1, fld: .3, pol: 1, star: 1 },
];
const D: Keyframe = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, dis: 0, heal: 0, par: 0, ph: 0, sc: 0, fld: 0, ring: 0, bb: 0, mask: 0, heat: 0, rain: 0, pol: 0, dew: 0, star: 0 };

const sm = (t: number) => t * t * (3 - 2 * t);
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function createLeafScene({ canvas: cv, getIndex, reduceMotion: reduce }: LeafSceneOptions): LeafScene | null {
  let R: T.WebGLRenderer;
  try {
    R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  const prevManaged = T.ColorManagement.enabled;
  T.ColorManagement.enabled = false;
  R.outputColorSpace = T.LinearSRGBColorSpace;

  const narrowQ = () => innerWidth < 820;
  R.setPixelRatio(Math.min(devicePixelRatio, narrowQ() ? 1.5 : 2));
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(35, 1, .1, 100);
  cam.position.set(0, 0, 7);
  // Light intensities are multiplied by pi because three no longer applies the legacy pi factor.
  scene.add(new T.HemisphereLight(0xeaffd8, 0x0b2a18, .9 * Math.PI));
  const sun = new T.DirectionalLight(0xfff3d6, 1.2 * Math.PI);
  sun.position.set(3, 4, 5);
  scene.add(sun);
  const rim = new T.DirectionalLight(0xb8e04a, .6 * Math.PI);
  rim.position.set(-4, -1, -3);
  scene.add(rim);
  const C = (h: string) => new T.Color(h);

  /* soft round sprite for glows */
  const sprite = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(.35, 'rgba(255,255,255,.6)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  })();

  /* sky dome (full-screen shader) with stars */
  const skyU = { top: { value: new T.Color() }, bot: { value: new T.Color() }, glo: { value: new T.Color() }, t: { value: 0 }, star: { value: 0 }, asp: { value: 1 } };
  const skyM = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: skyU, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,.999,1.);}',
      fragmentShader: SKY_FS,
    }),
  );
  skyM.frustumCulled = false;
  skyM.renderOrder = -10;
  scene.add(skyM);

  /* parallax hills */
  const hill = (z: number, amp: number, seed: number, y0: number) => {
    const s = new T.Shape();
    s.moveTo(-34, -14);
    for (let i = 0; i <= 136; i++) {
      const x = -34 + i * .5;
      s.lineTo(x, y0 + Math.sin(x * .22 + seed) * amp + Math.sin(x * .57 + seed * 2) * amp * .45 + Math.sin(x * 1.4 + seed) * amp * .1);
    }
    s.lineTo(34, -14);
    s.lineTo(-34, -14);
    const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: 0 }));
    m.position.z = z;
    m.renderOrder = -5;
    scene.add(m);
    return m;
  };
  const hA = hill(-9, .9, 1.3, -2.7);
  const hB = hill(-5, .55, 4.1, -2.55);

  /* leaf shader material */
  const U = { t: { value: 0 } };
  const ptPos = new T.Vector3(0, 0, 3);
  const Ld = new T.Vector3(3, 4, 5);
  const spotsV = [[-.22, .25, .13], [.24, -.05, .11], [.1, -.45, .09], [-.12, .62, .07], [-.25, -.3, .08], [.2, .42, .06]].map((s) => new T.Vector3(s[0], s[1], s[2]));
  const mat = (o: LeafShape) => new T.ShaderMaterial({
    uniforms: {
      cA: { value: C(o.c1) }, cB: { value: C(o.c2) }, cH: { value: C('#7BC24B') }, dis: { value: 0 }, heal: { value: 0 }, mask: { value: 0 }, heat: { value: 0 },
      op: { value: 1 }, t: U.t, serr: { value: o.serr }, lit: { value: 1 }, vm: { value: o.vm }, sp: { value: spotsV }, Ld: { value: Ld }, ptL: { value: ptPos }, ptI: { value: .7 },
    },
    vertexShader: VS, fragmentShader: FS, side: T.DoubleSide, transparent: true,
  });

  /* leaf geometry for each crop */
  const make = (o: LeafShape, su: number, sv: number) => {
    const g = new T.PlaneGeometry(1, 1, su, sv);
    const P = g.attributes.position;
    const n = P.count;
    const b = new Float32Array(n * 3);
    const wv = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = P.getX(i) + .5, v = P.getY(i) + .5;
      let w = o.w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, .85))), o.p);
      w *= 1 + o.lobe * Math.sin(v * Math.PI * 9);
      const x = (u - .5) * 2 * w, y = (v - .5) * o.len - o.droop * .15;
      const z = o.fold * Math.abs(x) - .18 * Math.sin(v * Math.PI) - o.curl * Math.pow(v, 3) - o.droop * Math.pow(v, 2) + .04 * Math.sin(x * 9 + y * 3);
      b.set([x, y, z], i * 3);
      wv[i] = Math.max(w, .001);
      P.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    g.setAttribute('aw', new T.BufferAttribute(wv, 1));
    return { g, b, wv, n, o };
  };

  /* hero leaf */
  const L = make(SHAPES.tomato, 40, 72);
  const base = L.b, wv = L.wv, n = L.n;
  const LM = mat(SHAPES.tomato);
  const leaf = new T.Mesh(L.g, LM);
  const stem = new T.Mesh(new T.CylinderGeometry(.018, .03, .7, 8), new T.MeshStandardMaterial({ color: 0x3f7a2c, roughness: .6, transparent: true }));
  stem.position.set(0, -1.5, -.02);
  const G = new T.Group();
  G.add(leaf, stem);
  scene.add(G);

  /* dew drops */
  const dew = new T.Group();
  const dm = new T.MeshStandardMaterial({ color: 0xeefcff, roughness: .04, metalness: .15, transparent: true, opacity: .8 });
  const sg = new T.SphereGeometry(1, 18, 14);
  const NA = L.g.attributes.normal;
  for (let tries = 0, c = 0; c < 16 && tries < 400; tries++) {
    const j = Math.floor(Math.random() * n);
    if (Math.abs(base[j * 3]) / wv[j] > .75 || Math.abs(base[j * 3]) < .04) continue;
    const m = new T.Mesh(sg, dm);
    const r = .022 + Math.random() * .03;
    m.userData.r = r;
    m.position.set(base[j * 3] + NA.getX(j) * r * .6, base[j * 3 + 1] + NA.getY(j) * r * .6, base[j * 3 + 2] + NA.getZ(j) * r * .6);
    dew.add(m);
    c++;
  }
  G.add(dew);

  /* YOLO box */
  const bm = new T.LineBasicMaterial({ color: 0xC6F060, transparent: true, opacity: 0 });
  const box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.5, 2.75, .7)), bm);
  box.position.set(0, -.05, -.05);
  G.add(box);
  const tickG = new T.Group();
  const tm = new T.MeshBasicMaterial({ color: 0xD4FF6A, transparent: true, opacity: 0 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const hh of [0, 1]) {
    const m = new T.Mesh(new T.BoxGeometry(hh ? .04 : .3, hh ? .3 : .04, .04), tm);
    m.position.set(sx * .75 - (hh ? 0 : sx * .13), sy * 1.375 - .05 - (hh ? sy * .13 : 0), .3);
    tickG.add(m);
  }
  G.add(tickG);
  const scanPlane = new T.Mesh(new T.PlaneGeometry(1.5, .5), new T.MeshBasicMaterial({ map: sprite, color: 0xB8E04A, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
  scanPlane.position.z = .32;
  G.add(scanPlane);

  /* particles -> neural network */
  const pg = new T.BufferGeometry();
  const pp = new Float32Array(n * 3), pc = new Float32Array(n * 3), pc0 = new Float32Array(n * 3);
  pg.setAttribute('position', new T.BufferAttribute(pp, 3));
  pg.setAttribute('color', new T.BufferAttribute(pc, 3));
  const tgt = new Float32Array(n * 3), rnd = new Float32Array(n);
  const per = Math.ceil(n / 4), side = Math.ceil(Math.sqrt(per));
  const g1 = C('#5FA343'), g2 = C('#2E6B2F'), br = C('#6B4A1F'), tc = new T.Color(), lime = C('#C6F060');
  for (let i = 0; i < n; i++) {
    const Ly = i % 4, j = Math.floor(i / 4);
    const gx = j % side, gy = Math.floor(j / side);
    const sz = [1.6, 1.2, .9, .5][Ly];
    tgt.set([-1.2 + Ly * .8, (gy / side - .5) * sz * 2, (gx / side - .5) * sz * 1.2], i * 3);
    rnd[i] = Math.random();
    const x = base[i * 3], y = base[i * 3 + 1];
    tc.copy(g1).lerp(g2, Math.pow(Math.abs(x) / wv[i], 2));
    for (const s of spotsV) if (Math.hypot(x - s.x, y - s.y) < s.z) tc.copy(br);
    pc0.set([tc.r, tc.g, tc.b], i * 3);
  }
  const PM = new T.PointsMaterial({ size: .06, map: sprite, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
  const pts = new T.Points(pg, PM);
  G.add(pts);
  const LN = 220, lg = new T.BufferGeometry(), lp = new Float32Array(LN * 6);
  const pairs: Array<[number, number]> = [];
  for (let k = 0; k < LN; k++) {
    const Ly = k % 3;
    pairs.push([Math.min(n - 1, Math.floor(Math.random() * per) * 4 + Ly), Math.min(n - 1, Math.floor(Math.random() * per) * 4 + Ly + 1)]);
  }
  lg.setAttribute('position', new T.BufferAttribute(lp, 3));
  const lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xB8E04A, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
  G.add(lines);

  /* phone + scan beam */
  const sh = new T.Shape(), pw = 1.75, ph = 3.1, pr = .28;
  sh.moveTo(-pw / 2 + pr, -ph / 2); sh.lineTo(pw / 2 - pr, -ph / 2); sh.quadraticCurveTo(pw / 2, -ph / 2, pw / 2, -ph / 2 + pr);
  sh.lineTo(pw / 2, ph / 2 - pr); sh.quadraticCurveTo(pw / 2, ph / 2, pw / 2 - pr, ph / 2); sh.lineTo(-pw / 2 + pr, ph / 2);
  sh.quadraticCurveTo(-pw / 2, ph / 2, -pw / 2, ph / 2 - pr); sh.lineTo(-pw / 2, -ph / 2 + pr); sh.quadraticCurveTo(-pw / 2, -ph / 2, -pw / 2 + pr, -ph / 2);
  const phone = new T.Group();
  const body = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3 }), new T.MeshStandardMaterial({ color: 0x0a1a12, metalness: .6, roughness: .3, transparent: true }));
  const screen = new T.Mesh(new T.PlaneGeometry(pw - .16, ph - .16), new T.MeshBasicMaterial({ color: 0x1E3D2B, transparent: true }));
  screen.position.z = .16;
  const lens = new T.Mesh(new T.CircleGeometry(.07, 24), new T.MeshBasicMaterial({ color: 0x061008, transparent: true }));
  lens.position.set(0, ph / 2 - .16, .165);
  phone.add(body, screen, lens);
  phone.position.z = -.45;
  G.add(phone);
  const beam = new T.Mesh(new T.BoxGeometry(1.5, .022, .022), new T.MeshBasicMaterial({ color: 0xD4FF6A, transparent: true }));
  const glow = new T.Mesh(new T.PlaneGeometry(1.8, .5), new T.MeshBasicMaterial({ map: sprite, color: 0xB8E04A, transparent: true, opacity: .3, blending: T.AdditiveBlending, depthWrite: false }));
  const scan = new T.Group();
  scan.add(beam, glow);
  scan.position.z = .3;
  G.add(scan);

  /* six crops: ring */
  const names = ['tomato', 'potato', 'maize', 'rice', 'banana', 'chilli'];
  const cropL = names.map((k) => make(SHAPES[k], 24, 48));
  const ring = new T.Group();
  const ringM: Array<T.Mesh<T.BufferGeometry, T.ShaderMaterial>> = [];
  cropL.forEach((c, i) => {
    const m = new T.Mesh(c.g, mat(c.o));
    const a = i / 6 * Math.PI * 2;
    const hd = new T.Group();
    hd.position.set(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9);
    hd.rotation.y = a;
    m.rotation.x = -.15;
    hd.add(m);
    ring.add(hd);
    ringM.push(m as T.Mesh<T.BufferGeometry, T.ShaderMaterial>);
  });
  const ringBase = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ map: sprite, color: 0xB8E04A, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
  ringBase.rotation.x = -Math.PI / 2;
  ringBase.position.y = -1.55;
  ring.add(ringBase);
  scene.add(ring);
  let ringRot = 0, lastFront = -1;

  /* healed field: all six crops */
  const fields = cropL.map((c) => {
    const im = new T.InstancedMesh(c.g, mat(c.o), 16);
    scene.add(im);
    return im;
  });
  const fd: Array<{ ci: number; k: number; x: number; z: number; ry: number; rx: number; s: number; d: number }> = [];
  for (let i = 0; i < 96; i++) {
    const a = i * 2.399, r = .8 + Math.sqrt(i / 96) * 3.4;
    fd.push({ ci: i % 6, k: Math.floor(i / 6), x: Math.cos(a) * r, z: Math.sin(a) * r * .7 - 1, ry: Math.random() * 6.28, rx: -.2 - Math.random() * .4, s: .22 + Math.random() * .18, d: i / 96 });
  }
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3();

  /* rain and fireflies */
  const RN = 800, rg = new T.BufferGeometry(), rp = new Float32Array(RN * 6), rs = new Float32Array(RN);
  for (let i = 0; i < RN; i++) {
    const x = (Math.random() - .5) * 14, y = (Math.random() - .5) * 10, z = -4 + Math.random() * 6;
    rp.set([x, y, z, x - .03, y - .24, z], i * 6);
    rs[i] = .07 + Math.random() * .06;
  }
  rg.setAttribute('position', new T.BufferAttribute(rp, 3));
  const rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xA9CED4, transparent: true, opacity: 0 }));
  scene.add(rain);
  const PN = 200, pog = new T.BufferGeometry(), pop = new Float32Array(PN * 3), pos0 = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) pos0.set([(Math.random() - .5) * 12, (Math.random() - .5) * 7, -3 + Math.random() * 5], i * 3);
  pog.setAttribute('position', new T.BufferAttribute(pop, 3));
  const pollen = new T.Points(pog, new T.PointsMaterial({ color: 0xF7DE8E, size: .09, map: sprite, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
  scene.add(pollen);

  /* post: bloom + grade (desktop only; no bloom under 820px) */
  let comp: EffectComposer | null = null;
  let grade: ShaderPass | null = null;
  if (!narrowQ()) {
    comp = new EffectComposer(R);
    comp.addPass(new RenderPass(scene, cam));
    comp.addPass(new UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), .6, .5, .8));
    grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: GRADE_FS,
    });
    comp.addPass(grade);
  }

  /* keyframes */
  const K = K_RAW.map((k) => ({ ...D, ...k }));
  const keys = Object.keys(D);
  const st: Keyframe = { ...K[0] };
  let mx = 0, my = 0, tx = 0, ty = 0;
  const onPointer = (e: PointerEvent) => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; };
  addEventListener('pointermove', onPointer, { passive: true });
  const size = () => {
    const w = innerWidth, h = innerHeight;
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    skyU.asp.value = w / h;
    if (comp) comp.setSize(w, h);
  };
  addEventListener('resize', size);
  size();

  let lastT = performance.now();
  let raf = 0;
  let disposed = false;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = performance.now(), t = reduce ? 0 : now / 1000, dt = Math.min(.05, (now - lastT) / 1000);
    lastT = now;
    U.t.value = t;
    const f = getIndex();
    const i = Math.min(K.length - 2, Math.floor(f)), u = sm(Math.min(1, f - i));
    for (const k of keys) {
      const goal = K[i][k] + (K[i + 1][k] - K[i][k]) * u;
      st[k] += (goal - st[k]) * (reduce ? 1 : .075);
    }
    const narrow = narrowQ();
    const xs = narrow ? 0 : Math.min(1, cam.aspect / 1.6);
    const ny = narrow ? 1.05 : 0;
    const ms = narrow ? Math.min(.75, cam.aspect * 1.05) : 1;
    const it = homeStore.introT0 ? (reduce ? 1 : Math.min(1, (now - homeStore.introT0) / 2200)) : 0, ie = 1 - Math.pow(1 - it, 3);
    mx += (tx - mx) * .05;
    my += (ty - my) * .05;
    cam.position.set(narrow ? 0 : mx * .4, -my * .25, 7);
    cam.lookAt(0, 0, 0);
    /* sky + hills */
    const sk = homeStore.skyNow || [[11, 30, 26], [62, 74, 44], [232, 162, 74]];
    skyU.top.value.setRGB(sk[0][0] / 255, sk[0][1] / 255, sk[0][2] / 255);
    skyU.bot.value.setRGB(sk[1][0] / 255, sk[1][1] / 255, sk[1][2] / 255);
    skyU.glo.value.setRGB(sk[2][0] / 255, sk[2][1] / 255, sk[2][2] / 255);
    skyU.t.value = t;
    skyU.star.value = st.star;
    (hA.material as T.MeshBasicMaterial).color.setRGB(sk[1][0] / 255 * .42, sk[1][1] / 255 * .46, sk[1][2] / 255 * .42);
    (hB.material as T.MeshBasicMaterial).color.setRGB(sk[1][0] / 255 * .18, sk[1][1] / 255 * .22, sk[1][2] / 255 * .18);
    hA.position.x = -f * .22 - mx * .6;
    hB.position.x = -f * .45 - mx * 1.1;
    ptPos.set(mx * 8, -my * 5, 2.6);
    /* hero leaf */
    G.position.set(st.x * xs, (narrow ? st.y * .3 : st.y) + ny + Math.sin(t * .8) * .06 - (1 - ie) * 5, st.z);
    G.rotation.set(st.rx + my * .25 + (1 - ie) * .8, st.ry + mx * .5 + Math.sin(t * .5) * .12 + (1 - ie) * 3, st.rz);
    G.scale.setScalar(Math.max(1e-4, st.s * ms));
    G.visible = st.s > .02 && ie > 0;
    const lu = LM.uniforms;
    lu.dis.value = Math.max(0, st.dis);
    lu.heal.value = st.heal;
    lu.mask.value = st.mask;
    lu.heat.value = st.heat;
    const par = st.par;
    lu.op.value = 1 - Math.min(1, par * 1.4);
    (stem.material as T.MeshStandardMaterial).opacity = lu.op.value;
    leaf.visible = lu.op.value > .01;
    stem.visible = leaf.visible;
    dew.visible = st.dew > .01 && leaf.visible;
    dm.opacity = .8 * st.dew;
    if (dew.visible) dew.children.forEach((m) => m.scale.setScalar(m.userData.r * st.dew));
    pts.visible = par > .01;
    lines.visible = par > .3;
    PM.opacity = Math.min(1, par * 2);
    (lines.material as T.LineBasicMaterial).opacity = Math.max(0, par - .5) * .7;
    if (pts.visible) {
      for (let j = 0; j < n; j++) {
        const e = sm(cl(par * 1.6 - rnd[j] * .6, 0, 1)), w = Math.sin(t * 2 + rnd[j] * 6) * .03 * e;
        for (let a = 0; a < 3; a++) {
          pp[j * 3 + a] = base[j * 3 + a] + (tgt[j * 3 + a] - base[j * 3 + a]) * e + (a === 1 ? w : 0);
          pc[j * 3 + a] = pc0[j * 3 + a] + ([lime.r, lime.g, lime.b][a] - pc0[j * 3 + a]) * e;
        }
      }
      pg.attributes.position.needsUpdate = true;
      pg.attributes.color.needsUpdate = true;
      for (let k = 0; k < LN; k++) {
        const [a, b] = pairs[k];
        for (let c = 0; c < 3; c++) { lp[k * 6 + c] = pp[a * 3 + c]; lp[k * 6 + 3 + c] = pp[b * 3 + c]; }
      }
      lg.attributes.position.needsUpdate = true;
    }
    box.visible = tickG.visible = scanPlane.visible = st.bb > .01;
    bm.opacity = st.bb * (.65 + .35 * Math.sin(t * 4));
    tm.opacity = st.bb;
    box.scale.setScalar(1 + (1 - st.bb) * .5);
    tickG.scale.copy(box.scale);
    (scanPlane.material as T.MeshBasicMaterial).opacity = st.bb * .35;
    scanPlane.position.y = -1.2 + ((t * .6) % 1) * 2.4;
    phone.visible = st.ph > .01;
    (body.material as T.MeshStandardMaterial).opacity = st.ph;
    (screen.material as T.MeshBasicMaterial).opacity = st.ph;
    (lens.material as T.MeshBasicMaterial).opacity = st.ph;
    phone.position.y = (1 - st.ph) * -3.5;
    phone.rotation.y = (1 - st.ph) * .8;
    scan.visible = st.sc > .01;
    (beam.material as T.MeshBasicMaterial).opacity = st.sc;
    (glow.material as T.MeshBasicMaterial).opacity = st.sc * .35;
    scan.position.y = Math.sin(t * 1.6) * 1.15;
    /* crop ring */
    ring.visible = st.ring > .01;
    if (ring.visible) {
      const pick = homeStore.cropPick;
      let d: number;
      if (pick >= 0) {
        d = -pick / 6 * Math.PI * 2 - ringRot;
        d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      } else d = (-f * 1.6 + t * .15) - ringRot;
      ringRot += d * .06;
      ring.rotation.set(.32 + my * .2, ringRot + mx * .3, 0);
      ring.position.set(1.75 * xs, ny * .9 + .2 + Math.sin(t * .7) * .05, -.6);
      ring.scale.setScalar(Math.max(1e-4, st.ring * .8 * (narrow ? ms * 1.1 : 1)));
      (ringBase.material as T.MeshBasicMaterial).opacity = .22 * st.ring;
      const front = ((Math.round(-ringRot / (Math.PI / 3)) % 6) + 6) % 6;
      if (front !== lastFront) {
        lastFront = front;
        homeStore.front = front;
        homeStore.emit();
      }
      ringM.forEach((m, k) => {
        const on = pick < 0 || pick === k;
        m.scale.setScalar(on ? 1 : .78);
        m.material.uniforms.lit.value = on ? 1 : .55;
        m.rotation.z = Math.sin(t * .9 + k) * .06;
      });
    }
    /* field */
    const fv = st.fld > .01;
    fields.forEach((im) => { im.visible = fv; });
    if (fv) {
      for (const p of fd) {
        const g = sm(cl(st.fld * 1.6 - p.d * .6, 0, 1));
        V.set(p.x, -1.3 + g * .25 + (narrow ? .6 : 0), p.z);
        E.set(p.rx, p.ry + t * .2, Math.sin(t + p.d * 20) * .08);
        Q.setFromEuler(E);
        S.setScalar(p.s * g + 1e-4);
        M.compose(V, Q, S);
        fields[p.ci].setMatrixAt(p.k, M);
      }
      fields.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
    }
    /* weather */
    rain.visible = st.rain > .01;
    (rain.material as T.LineBasicMaterial).opacity = st.rain * .45;
    if (rain.visible && !reduce) {
      for (let j = 0; j < RN; j++) {
        let y = rp[j * 6 + 1] - rs[j] * dt * 60;
        if (y < -5) y += 10;
        rp[j * 6 + 1] = y;
        rp[j * 6 + 4] = y - .24;
      }
      rg.attributes.position.needsUpdate = true;
    }
    pollen.visible = st.pol > .01;
    (pollen.material as T.PointsMaterial).opacity = st.pol * (.6 + .4 * Math.sin(t * 1.3));
    if (pollen.visible) {
      for (let j = 0; j < PN; j++) {
        pop[j * 3] = pos0[j * 3] + Math.sin(t * .3 + j) * .45;
        pop[j * 3 + 1] = pos0[j * 3 + 1] + Math.sin(t * .2 + j * 1.7) * .55;
        pop[j * 3 + 2] = pos0[j * 3 + 2];
      }
      pog.attributes.position.needsUpdate = true;
    }
    if (comp && grade) {
      grade.uniforms.t.value = t;
      comp.render();
    } else R.render(scene, cam);
  };

  /* Stop drawing while the tab is hidden. */
  const start = () => { if (!raf && !disposed) { lastT = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);
  if (!document.hidden) start();

  const dispose = () => {
    disposed = true;
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
    removeEventListener('resize', size);
    removeEventListener('pointermove', onPointer);
    scene.traverse((o) => {
      const m = o as T.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => {
        const any = mt as T.Material & { map?: T.Texture | null };
        any.map?.dispose?.();
        mt.dispose();
      });
    });
    sprite.dispose();
    comp?.dispose();
    R.dispose();
    R.forceContextLoss();
    T.ColorManagement.enabled = prevManaged;
  };
  return { dispose };
}

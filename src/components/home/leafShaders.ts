/** GLSL for the 3D homepage leaf (see leafEngine.ts). */

const DEFORM = `
uniform float uTime, uBend, uLift, uHill, uAI, uLensR;
uniform vec2 uLens;
uniform sampler2D uData; // r: leaf edge ramp, g: MobileSAM mask ramp, b: Grad-CAM heat

vec2 toUv(vec2 p) { return vec2(p.x + .5, 1. - (.485 - p.y) / .86); }
float midY(float x) { return .12 - .092 * x; }

float surf(vec2 p) {
  float d = p.y - midY(p.x);
  float ad = sqrt(d * d + .0004) - .02;
  float z = ad * .40 - ad * ad * .62;
  float t = max(0., .28 - p.x);
  z -= t * t * .55;
  z += smoothstep(.06, .36, ad) * sin(p.x * 12. + (d > 0. ? 1.9 : 0.)) * .022;
  float w = .5 - p.x;
  z += w * w * (sin(uTime * 1.15 + p.x * 2.5) * .032 + sin(uTime * 2.6 + p.x * 6. + d * 4.) * .009);
  return z * uBend;
}
float hill(vec2 p) {
  float h = texture2D(uData, toUv(p)).b;
  float inLens = 1. - smoothstep(uLensR * .72, uLensR, distance(p, uLens));
  return h * h * uHill + h * .035 * inLens * step(.001, uLensR) * (1. - uAI);
}
vec3 place(vec2 p) { return vec3(p, surf(p) + hill(p) + uLift); }
`;

const LIGHT = `
const vec3 KEY = vec3(-.46, .62, .63);   // soft sky light, over the reader's left shoulder
const vec3 SUN = vec3(.42, .50, -.757);  // low sun behind the leaf, shines through it
vec3 finish(vec3 c) { c = max(c, 0.); return c * (1. + c * .12) / (1. + c * .34); }
`;

export const leafVert = `
${DEFORM}
varying vec2 vP; varying vec3 vN, vT, vB, vV; varying float vHill;
void main() {
  vec2 p = position.xy; float e = .004;
  vec3 a = place(p), b = place(p + vec2(e, 0.)), c = place(p + vec2(0., e));
  vec3 t = normalize(b - a), u = normalize(c - a);
  vP = p; vHill = hill(p);
  vT = normalize(mat3(modelMatrix) * t); vB = normalize(mat3(modelMatrix) * u); vN = normalize(cross(vT, vB));
  vec4 w = modelMatrix * vec4(a, 1.);
  vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const leafFrag = `
${DEFORM}
${LIGHT}
uniform sampler2D uMap, uRelief;
uniform float uClip, uUnlit, uAlpha, uScan, uScanOn;
varying vec2 vP; varying vec3 vN, vT, vB, vV; varying float vHill;

vec3 ramp(float v) {
  vec3 c = mix(vec3(.50, .055, .012), vec3(.90, .17, .012), smoothstep(0., .5, v));
  c = mix(c, vec3(1.0, .52, .04), smoothstep(.42, .78, v));
  return mix(c, vec3(1.22, .90, .34), smoothstep(.80, 1., v));
}

void main() {
  vec2 p = vP;
  // the lens magnifies a little, most at its centre
  float ld = distance(p, uLens), lr = max(uLensR, 1e-4), q = ld / lr;
  float inLens = (1. - smoothstep(lr - .0022, lr, ld)) * step(.002, uLensR);
  vec2 s = mix(p, uLens + (p - uLens) * (1. - .16 * (1. - q * q)), inLens * step(uLensR, 1.));
  vec2 uv = toUv(s);
  vec3 data = texture2D(uData, toUv(p)).rgb;

  float edge = data.r;
  float fw = max(fwidth(edge), .02);
  float a = smoothstep(.5 - fw, .5 + fw, edge);
  a *= mix(1., 1. - smoothstep(.3735, .375, p.y), uClip); // steps on the photo show only what the photo holds
  a *= uAlpha;
  if (a < .01) discard;

  vec3 tex = texture2D(uMap, uv).rgb;
  vec3 rel = texture2D(uRelief, uv).rgb;
  float dry = rel.b;
  float face = gl_FrontFacing ? 1. : -1.;
  vec3 n = vec3((rel.rg - .5) * 2., 0.);
  n.xy *= mix(1.15, .95, uBend); n.z = 1.;
  vec3 N = normalize(vT * n.x + vB * n.y + vN * n.z) * face;
  vec3 G = normalize(vN) * face;
  vec3 V = normalize(vV);

  // daylight
  vec3 leafy = pow(tex, vec3(1.22, 1.12, 1.15)) * vec3(.80, .84, .80);
  vec3 alb = mix(vec3(.17, .27, .11) * (.6 + .8 * tex.g), leafy, step(0., face));
  float k = dot(N, KEY);
  float diff = pow(max(0., (k + .12) / 1.12), 1.15);
  float through = pow(max(0., dot(-G, SUN) * .5 + .5), 2.2) * (.75 + .5 * dot(N, KEY));
  vec3 glow = pow(alb, vec3(1.25)) * vec3(1.15, 1.35, .30) * through * (1. - dry * .92);
  vec3 H = normalize(KEY + V);
  float nh = max(0., dot(N, H));
  float wax = (pow(nh, 90.) * .34 + pow(nh, 16.) * .045) * (1. - dry * .85) * step(0., face);
  float rim = pow(1. - max(0., dot(N, V)), 4.);
  vec3 amb = mix(vec3(.035, .075, .045), vec3(.17, .24, .22), N.y * .5 + .5);
  vec3 day = alb * (diff * vec3(1.18, 1.12, .98) + amb) + glow * .55 + wax * vec3(1., .98, .9) + rim * vec3(.10, .17, .13);
  day = mix(day, tex, uUnlit);

  // what the model looked at
  float g = clamp(dot(tex, vec3(.25, .65, .10)) * 1.7, 0., 1.);
  float heat = texture2D(uData, uv).b;
  float v = clamp((heat - .16) / .84, 0., 1.);
  float shade = .55 + .75 * max(0., dot(N, KEY));
  vec3 cool = mix(vec3(.004, .022, .016), vec3(.075, .235, .165), pow(g, .9)) * shade + wax * .18 * vec3(.6, 1., .85) + rim * vec3(.04, .16, .11);
  float ha = clamp(v * 1.7, 0., .96);
  vec3 hot = ramp(v) * (.55 + .5 * g) * mix(shade, 1., .55);
  float near = textureLod(uData, uv, 4.6).b;
  cool *= .72; cool += near * near * vec3(.42, .085, .008) * (.35 + shade * .5); // the hills light the leaf around them
  vec3 seen = mix(cool, hot, ha);
  float lv = heat * 9., lw = fwidth(lv);
  float contour = (1. - smoothstep(0., lw * 1.4, abs(fract(lv - .5) - .5))) * smoothstep(.10, .22, heat);
  seen += contour * mix(vec3(.55, .20, .03), vec3(1., .8, .4), v) * .55 * uAI;

  vec3 c = mix(day, seen, max(uAI, inLens));

  // rim of the lens: a glass bead catching the key light
  float w = .0034;
  float ring = (1. - smoothstep(w * .7, w, abs(ld - lr))) * step(.002, uLensR) * step(uLensR, 1.);
  float ang = dot(normalize(p - uLens + 1e-5), normalize(vec2(-.6, .8)));
  c = mix(c, vec3(.80, .86, .76) + pow(max(0., ang), 6.) * 1.2, ring);
  c += (1. - smoothstep(0., .03, lr - ld)) * inLens * .04 * step(uLensR, 1.);
  float shadow = smoothstep(lr + .03, lr, ld) * (1. - inLens) * step(.002, uLensR) * step(uLensR, 1.);
  c *= 1. - shadow * .38 * (1. - ring);

  float sc = exp(-pow((p.x - uScan) * 60., 2.)) + .22 * exp(-max(0., uScan - p.x) * 14.) * step(p.x, uScan);
  c += sc * uScanOn * vec3(.95, .66, .02);
  gl_FragColor = vec4(mix(finish(c), c, uUnlit), a);
  #include <colorspace_fragment>
}`;

export const photoFrag = `
${DEFORM}
uniform sampler2D uMap;
uniform float uAlpha, uDim, uLine, uScan, uScanOn;
varying vec2 vP;
void main() {
  vec2 q = abs(vP) - vec2(.5, .375) + .008;
  float r = length(max(q, 0.)) - .008;
  float a = (1. - smoothstep(-fwidth(r), 0., r)) * uAlpha;
  if (a < .01) discard;
  vec3 c = texture2D(uMap, toUv(vP)).rgb;
  float g = dot(c, vec3(.3, .6, .1));
  vec3 d = texture2D(uData, toUv(vP)).rgb;
  c = mix(c, vec3(.010, .040, .027) + g * vec3(.030, .085, .055), uDim);
  // shadow of the raised leaf, softer the higher it is
  vec2 off = vec2(.10, -.16) * uLift;
  float sh = smoothstep(.12, .88, textureLod(uData, toUv(vP - off), 4.2).r);
  c *= 1. - sh * .78 * smoothstep(0., .08, uLift);
  float fw = fwidth(d.g);
  float line = 1. - smoothstep(fw * .8, fw * 2., abs(d.g - .5));
  c = mix(c, vec3(1.), line * uLine * step(max(abs(vP.x) - .490, abs(vP.y) - .362), 0.));
  float sc = exp(-pow((vP.x - uScan) * 60., 2.)) + .22 * exp(-max(0., uScan - vP.x) * 14.) * step(vP.x, uScan);
  c += sc * uScanOn * vec3(.95, .66, .02);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

export const photoVert = `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const dropVert = `
${DEFORM}
attribute vec4 aDrop; // x, y, radius, seed (seed > 2 slides)
uniform float uDrops;
varying vec3 vN, vV, vL; varying vec2 vC; varying float vR;
void main() {
  vec2 p = aDrop.xy; float r = aDrop.z;
  if (aDrop.w > 2.) {
    float t = fract(uTime * .045 + aDrop.w);
    p += vec2(-.05, -.30) * t * t;
    r *= smoothstep(0., .12, t) * (1. - smoothstep(.86, 1., t));
  }
  float grow = smoothstep(aDrop.w * .5, aDrop.w * .5 + .5, uDrops * (1. + .5 * step(aDrop.w, 2.)));
  r *= aDrop.w > 2. ? uDrops : grow;
  r *= step(uLensR, distance(p, uLens) - r); // the lens sweeps them aside
  float e = .004;
  vec3 a = place(p), t1 = normalize(place(p + vec2(e, 0.)) - a), t2 = normalize(place(p + vec2(0., e)) - a);
  vec3 nn = normalize(cross(t1, t2));
  vec3 l = position; l.z *= .62;
  vec3 w = a + (t1 * l.x + t2 * l.y + nn * l.z) * r;
  vL = position; vC = p; vR = r;
  vN = normalize(mat3(modelMatrix) * (t1 * position.x + t2 * position.y + nn * position.z * 1.4));
  vec4 wp = modelMatrix * vec4(w, 1.);
  vV = cameraPosition - wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const dropFrag = `
${DEFORM}
${LIGHT}
uniform sampler2D uMap; uniform float uAlpha;
varying vec3 vN, vV, vL; varying vec2 vC; varying float vR;
void main() {
  vec3 N = normalize(vN), V = normalize(vV);
  float d = length(vL.xy);
  vec3 c = texture2D(uMap, toUv(vC - vL.xy * vR * (1.5 - .7 * d))).rgb;
  float up = dot(normalize(vL.xy + 1e-4), normalize(vec2(-.6, .8))) * d;
  c = pow(c, vec3(1.25)) * .92;
  c *= 1.0 - .72 * smoothstep(-.25, .9, up);           // dark towards the light
  c += c * 1.5 * smoothstep(.2, .95, -up);           // light gathers on the far side
  float f = pow(1. - max(0., dot(N, V)), 3.);
  c = mix(c, vec3(.42, .58, .48), f * .30);
  vec3 H = normalize(KEY + V);
  c += pow(max(0., dot(N, H)), 420.) * 4. + pow(max(0., dot(N, H)), 50.) * .10;
  gl_FragColor = vec4(finish(c), uAlpha * (1. - smoothstep(.96, 1., d) * .5));
  #include <colorspace_fragment>
}`;

export const dotVert = `
uniform float uT, uPx, uTime;
attribute vec3 aTo, aCol; attribute float aRand, aFace;
varying vec3 vC; varying float vS;
mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
void main() {
  float start = (position.x + .375) / .75 * .34 + aRand * .16;
  float t = clamp((uT - start) / .5, 0., 1.);
  t = t * t * t * (t * (t * 6. - 15.) + 10.);
  vec3 p = mix(position, aTo, t);
  float arc = sin(3.14159 * t);
  p.xz = mix(p.xz, rot(arc * (1.6 + aRand)) * p.xz, arc);
  p.z += arc * (.10 + .30 * aRand);
  p.y += arc * .16 * sin(aRand * 40.);
  p.z += (1. - t) * smoothstep(0., .12, uT) * .03 * sin(aRand * 60. + uTime * 2.);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx / -mv.z * mix(1.25, 1.62, t);
  vS = t;
  vC = aCol * mix(1., aFace, t);
}`;

export const dotFrag = `
uniform float uAlpha; varying vec3 vC; varying float vS;
void main() {
  vec2 q = gl_PointCoord - .5; float d = length(q);
  if (mix(max(abs(q.x), abs(q.y)), d, smoothstep(0., .2, vS)) > .5) discard;
  vec3 c = vC * mix(1., 1.18 - d * 1.1 - q.y * .3, smoothstep(0., .3, vS));
  gl_FragColor = vec4(c, uAlpha);
  #include <colorspace_fragment>
}`;

export const stemVert = `
varying vec3 vN, vV;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const stemFrag = `
${LIGHT}
uniform float uAlpha; varying vec3 vN, vV;
void main() {
  vec3 N = normalize(vN), V = normalize(vV);
  vec3 alb = vec3(.30, .42, .10);
  float s = pow(max(0., dot(N, normalize(KEY + V))), 30.) * .25;
  vec3 c = alb * (max(0., dot(N, KEY) * .8 + .2) * 1.2 + .14 + max(0., dot(N, SUN)) * .8) + s;
  gl_FragColor = vec4(finish(c), uAlpha);
  #include <colorspace_fragment>
}`;

export const softFrag = `
uniform sampler2D uSoft; uniform vec3 uTint; uniform float uAlpha, uFloor; varying vec2 vUv2;
void main() {
  if (gl_FragCoord.y < uFloor) discard;
  vec4 t = texture2D(uSoft, vUv2);
  gl_FragColor = vec4(uTint * (.86 + .4 * dot(t.rgb, vec3(.3, .6, .1))), t.a * uAlpha);
  #include <colorspace_fragment>
}`;

export const softVert = `
varying vec2 vUv2;
void main() { vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const moteVert = `
uniform float uTime, uDpr; uniform vec2 uView; attribute vec4 aM; varying float vA;
void main() {
  vec3 p = vec3((fract(aM.x + uTime * .004 * (1. + aM.w)) - .5) * uView.x * 1.3, (fract(aM.y - uTime * .006 * (1. + aM.w)) - .5) * uView.y * 1.2, (aM.z - .92) * 900.);
  p.x += sin(uTime * .5 + aM.w * 30.) * 14.;
  vA = (.25 + .75 * aM.w) * (.6 + .4 * sin(uTime * 1.2 + aM.x * 50.));
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (2.5 + 13. * aM.w * aM.w * aM.w) * uDpr;
}`;

export const moteFrag = `
uniform float uAlpha, uFloor; varying float vA;
void main() {
  if (gl_FragCoord.y < uFloor) discard;
  float d = length(gl_PointCoord - .5);
  gl_FragColor = vec4(vec3(.95, .88, .45), smoothstep(.5, .05, d) * vA * uAlpha);
}`;

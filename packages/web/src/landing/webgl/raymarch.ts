// Raymarched chrome metaballs for the finale: one core sphere plus six satellites blended with smooth-min,
// a procedural neon environment for reflections, one bounce, and a lime specular light on the pointer.
// Drawn into a reduced-resolution target and upscaled, because full-res raymarching stalls laptops.
import * as THREE from 'three';
import { QUAD_CAM, QUAD_VS, dprCap, fullscreenQuad } from './stage';

const RAY_FS = /* glsl */ `
precision highp float;
#define BALLS 6
uniform vec2 uRes;
uniform float uTime, uSpread, uBlend, uOrbit, uHeight, uDist, uGlow;
uniform vec3 uLight;
varying vec2 vUv;
const vec3 COBALT = vec3(.16, .2, 1.);
const vec3 VIOLET = vec3(.55, .36, 1.);
const vec3 MAGENTA = vec3(1., .25, .82);
const vec3 LIME = vec3(.78, 1., .24);
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
vec3 ball(float f) {
  float a = f * 1.0472 + uTime * (.22 + .04 * f);
  vec3 dir = normalize(vec3(cos(a), sin(f * 2.1 + uTime * .31) * .7, sin(a)));
  return dir * uSpread * (1. + .2 * sin(uTime * .7 + f * 1.3));
}
float map(vec3 p) {
  float d = length(p) - .62;
  for (int i = 0; i < BALLS; i++) { float f = float(i); d = smin(d, length(p - ball(f)) - (.3 + .12 * fract(f * .618)), uBlend); }
  return d;
}
vec3 nrm(vec3 p) {
  vec2 e = vec2(.0015, -.0015);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
vec3 env(vec3 d) {
  float a = atan(d.z, d.x);
  vec3 c = vec3(.004, .004, .012);
  float band = smoothstep(.14, .0, abs(d.y - .1));
  float boxes = smoothstep(.3, .5, abs(sin(a * 2.)));
  c += band * boxes * mix(COBALT, VIOLET, .5 + .5 * sin(a * 1.5)) * 1.7;
  c += smoothstep(.86, .98, d.y) * vec3(.75, .8, 1.) * 1.1;
  c += pow(max(dot(d, normalize(vec3(-.8, .35, .45))), 0.), 20.) * MAGENTA * 3.;
  c += pow(max(dot(d, normalize(vec3(.9, .15, -.35))), 0.), 26.) * COBALT * 3.2;
  c += smoothstep(-.05, -.7, d.y) * VIOLET * .1;
  return c;
}
float march(vec3 ro, vec3 rd, float maxT) {
  float t = 0.;
  for (int i = 0; i < 84; i++) { float h = map(ro + rd * t); if (h < .0015 * (1. + t)) return t; t += h; if (t > maxT) break; }
  return -1.;
}
float marchShort(vec3 ro, vec3 rd, float maxT) {
  float t = 0.;
  for (int i = 0; i < 28; i++) { float h = map(ro + rd * t); if (h < .003) return t; t += h; if (t > maxT) break; }
  return -1.;
}
void main() {
  vec2 uv = (vUv - .5) * uRes / min(uRes.x, uRes.y);
  vec3 ro = vec3(sin(uOrbit) * uDist, uHeight, cos(uOrbit) * uDist);
  vec3 ww = normalize(-ro), uu = normalize(cross(ww, vec3(0., 1., 0.))), vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.8 * ww);
  vec3 col = VIOLET * .07 * exp(-dot(uv, uv) * 2.5) * uGlow;
  float t = march(ro, rd, 16.);
  if (t > 0.) {
    vec3 p = ro + rd * t, n = nrm(p), r = reflect(rd, n);
    float facing = max(dot(n, -rd), 0.);
    vec3 refl = env(r);
    float t2 = marchShort(p + n * .02, r, 5.);
    if (t2 > 0.) { vec3 q = p + n * .02 + r * t2; refl = env(reflect(r, nrm(q))) * .7; }
    col = refl * (.55 + .45 * pow(max(1. - facing, 0.), 4.));
    vec3 L = normalize(uLight - p);
    col += pow(max(dot(r, L), 0.), 70.) * LIME * 2.6;
    col += pow(max(1. - facing, 0.), 3.) * mix(COBALT, MAGENTA, .5 + .5 * n.y) * .85;
  }
  col = 1. - exp(-col * 1.3);
  gl_FragColor = vec4(col, 1.);
}`;

const BLIT_FS = 'uniform sampler2D tMap; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tMap, vUv); }';

export interface RaymarchPose {
  spread: number;
  blend: number;
  orbit: number;
  height: number;
  dist: number;
  light: THREE.Vector3;
}

export interface Raymarch {
  draw(pose: RaymarchPose, time: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

export const createRaymarch = (renderer: THREE.WebGLRenderer, mobile: () => boolean): Raymarch => {
  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uSpread: { value: 0 },
    uBlend: { value: 0.5 },
    uOrbit: { value: 0 },
    uHeight: { value: 0 },
    uDist: { value: 6 },
    uGlow: { value: 1 },
    uLight: { value: new THREE.Vector3(2, 2, 4) },
  };
  const rayMat = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: RAY_FS, uniforms, depthTest: false, depthWrite: false });
  const ray = fullscreenQuad(rayMat);
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const blitMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS,
    fragmentShader: BLIT_FS,
    uniforms: { tMap: { value: rt.texture } },
    depthTest: false,
    depthWrite: false,
  });
  const blit = fullscreenQuad(blitMat);
  const resize = (w: number, h: number) => {
    const k = dprCap(mobile()) * (mobile() ? 0.5 : 0.66);
    rt.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    uniforms.uRes.value.set(rt.width, rt.height);
  };
  return {
    resize,
    draw: (pose, time) => {
      uniforms.uTime.value = time;
      uniforms.uSpread.value = pose.spread;
      uniforms.uBlend.value = pose.blend;
      uniforms.uOrbit.value = pose.orbit;
      uniforms.uHeight.value = pose.height;
      uniforms.uDist.value = pose.dist;
      uniforms.uLight.value.copy(pose.light);
      renderer.setRenderTarget(rt);
      renderer.render(ray, QUAD_CAM);
      renderer.setRenderTarget(null);
      renderer.render(blit, QUAD_CAM);
    },
    dispose: () => {
      rt.dispose();
      rayMat.dispose();
      blitMat.dispose();
    },
  };
};

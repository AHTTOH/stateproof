// The shield in the attacks scene: a hexagonal energy disc with a bright rim. Each hit sends a ripple
// out from the impact point, lights the hex cells it passes and splits the colour channels for a moment.
import * as THREE from 'three';
import { QUAD_CAM, QUAD_VS, fullscreenQuad } from './stage';

const FS = /* glsl */ `
precision highp float;
uniform vec2 uRes, uCenter, uHitPos;
uniform float uT, uHit, uRadius, uClimax, uGlitch, uIntro;
varying vec2 vUv;
const vec3 COBALT = vec3(.24, .3, 1.);
const vec3 VIOLET = vec3(.55, .36, 1.);
const vec3 MAGENTA = vec3(1., .25, .82);
const vec3 LIME = vec3(.78, 1., .24);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Distance to the nearest hex edge and the cell id.
vec4 hex(vec2 p) {
  vec2 s = vec2(1., 1.7320508);
  vec2 h = s * .5;
  vec2 a = mod(p, s) - h;
  vec2 b = mod(p - h, s) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 id = p - g;
  vec2 q = abs(g);
  float edge = .5 - max(dot(q, s * .5), q.x);
  return vec4(edge, id, 0.);
}
vec3 field(vec2 uv) {
  vec2 d = uv - uCenter;
  float r = length(d) / uRadius;
  vec3 tint = mix(mix(COBALT, VIOLET, .35), LIME, uClimax);
  vec3 hitTint = mix(MAGENTA, LIME, uClimax);
  // Dome: cells shrink toward the rim so the disc reads as curved.
  float bulge = sqrt(max(1. - r * r, 0.));
  vec2 hp = d / uRadius * 7. / (.35 + bulge * .65);
  vec4 hx = hex(hp);
  float cellRnd = hash(hx.yz);
  float inside = smoothstep(1.02, .98, r);
  float lines = smoothstep(.06, .0, hx.x) * inside;
  float pulse = .5 + .5 * sin(uT * 1.6 + cellRnd * 6.283);
  vec3 c = tint * lines * (.18 + .22 * pulse) * uIntro;
  c += tint * inside * .035 * uIntro;
  // Rim.
  float rim = exp(-abs(r - 1.) * 34.) * 1.3 + exp(-abs(r - 1.) * 7.) * .25;
  c += mix(tint, vec3(1.), .25) * rim * uIntro;
  // Ripple from the impact point.
  float hd = length(uv - uHitPos) / uRadius;
  float wave = (1. - uHit) * 2.1;
  float ring = exp(-abs(hd - wave) * 9.) * uHit;
  c += hitTint * ring * inside * 1.6;
  c += hitTint * smoothstep(.06, .0, hx.x) * inside * ring * 2.2;
  c += hitTint * exp(-hd * 6.) * uHit * uHit * 1.8;
  c += hitTint * rim * uHit * .8;
  // Faint outer glow.
  c += tint * exp(-max(r - 1., 0.) * 3.) * .06 * uIntro;
  return c;
}
void main() {
  float ar = uRes.x / uRes.y;
  vec2 uv = vec2(vUv.x * ar, vUv.y);
  float band = step(.5, hash(vec2(floor(vUv.y * 38.), floor(uT * 18.))));
  vec2 shift = vec2((.004 + .03 * band) * uGlitch, 0.);
  vec3 c = vec3(field(uv + shift).r, field(uv).g, field(uv - shift).b);
  c += vec3(.03, .03, .09) * (1. - length(vUv - .5));
  c *= 1. - .18 * uGlitch * step(.5, fract(vUv.y * uRes.y * .25));
  gl_FragColor = vec4(1. - exp(-c * 1.4), 1.);
}`;

export interface ShieldPose {
  cx: number;
  cy: number;
  radius: number;
  hit: number;
  hitX: number;
  hitY: number;
  climax: number;
  glitch: number;
  intro: number;
}

export interface Shield {
  draw(pose: ShieldPose, time: number, rect: DOMRect): void;
  dispose(): void;
}

export const createShield = (renderer: THREE.WebGLRenderer): Shield => {
  const u = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uHitPos: { value: new THREE.Vector2(0.5, 0.5) },
    uT: { value: 0 },
    uHit: { value: 0 },
    uRadius: { value: 0.3 },
    uClimax: { value: 0 },
    uGlitch: { value: 0 },
    uIntro: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: FS, uniforms: u, depthTest: false, depthWrite: false });
  const scene = fullscreenQuad(mat);
  return {
    draw: (pose, time, rect) => {
      const ar = rect.width / Math.max(1, rect.height);
      u.uRes.value.set(rect.width, rect.height);
      // Pose coordinates are fractions of the pin; the shader works in height units.
      u.uCenter.value.set(pose.cx * ar, 1 - pose.cy);
      u.uHitPos.value.set(pose.hitX * ar, 1 - pose.hitY);
      u.uRadius.value = pose.radius;
      u.uHit.value = pose.hit;
      u.uClimax.value = pose.climax;
      u.uGlitch.value = pose.glitch;
      u.uIntro.value = pose.intro;
      u.uT.value = time;
      renderer.render(scene, QUAD_CAM);
    },
    dispose: () => mat.dispose(),
  };
};

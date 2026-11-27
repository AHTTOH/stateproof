// ~10k glowing points that morph between procedural shapes. Every shape is a target position array;
// the vertex shader mixes them by one float (uM) and scatters points along a random direction
// halfway through each change, so a morph reads as dissolving and re-forming.
import * as THREE from 'three';
import { mulberry32 } from '../scenes/util';

export const PALETTE = {
  cobalt: new THREE.Color('#3d4dff'),
  deep: new THREE.Color('#0000fe'),
  violet: new THREE.Color('#8b5cff'),
  magenta: new THREE.Color('#ff3fd0'),
  lime: new THREE.Color('#c6ff3d'),
  white: new THREE.Color('#ffffff'),
} as const;

type ColorName = keyof typeof PALETTE;

/** Shape order: 0 phone holding the document (hero), 1 flat document, 2 vortex, 3 knot, 4 seal ring. */
export const SHAPE_COLORS: readonly (readonly [ColorName, ColorName])[] = [
  ['cobalt', 'violet'],
  ['magenta', 'cobalt'],
  ['violet', 'magenta'],
  ['cobalt', 'lime'],
  ['lime', 'cobalt'],
];
export const SHAPE_COUNT = SHAPE_COLORS.length;
/** Document size in world units; the seal scene sizes its DOM ghost document to match. */
export const PAGE = { w: 2.6, h: 3.4 } as const;

type Pt = [number, number, number];

const buildShapes = (n: number): Float32Array[] => {
  const r = mulberry32(20260930);
  const rr = (a: number, b: number) => a + r() * (b - a);
  const shape = (fn: (i: number) => Pt): Float32Array => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(fn(i), i * 3);
    return a;
  };
  const onSphere = (rad: number): Pt => {
    const th = rr(0, Math.PI * 2);
    const ph = Math.acos(rr(-1, 1));
    return [rad * Math.sin(ph) * Math.cos(th), rad * Math.sin(ph) * Math.sin(th), rad * Math.cos(ph)];
  };
  // Point on the outline of a rounded rectangle centred at (cx, cy).
  const roundRect = (cx: number, cy: number, w: number, h: number, rad: number, j: number, z: number): Pt => {
    const straightW = w - 2 * rad;
    const straightH = h - 2 * rad;
    const arc = (Math.PI / 2) * rad;
    const total = 2 * straightW + 2 * straightH + 4 * arc;
    let t = r() * total;
    let x = 0;
    let y = 0;
    const corner = (ox: number, oy: number, a0: number) => {
      const a = a0 + (t / arc) * (Math.PI / 2);
      x = ox + Math.cos(a) * rad;
      y = oy + Math.sin(a) * rad;
    };
    const hw = w / 2 - rad;
    const hh = h / 2 - rad;
    if (t < straightW) [x, y] = [-hw + t, h / 2];
    else if ((t -= straightW) < arc) corner(hw, hh, 0);
    else if ((t -= arc) < straightH) [x, y] = [w / 2, hh - t];
    else if ((t -= straightH) < arc) corner(hw, -hh, -Math.PI / 2);
    else if ((t -= arc) < straightW) [x, y] = [hw - t, -h / 2];
    else if ((t -= straightW) < arc) corner(-hw, -hh, Math.PI);
    else if ((t -= arc) < straightH) [x, y] = [-w / 2, -hh + t];
    else {
      t -= straightH;
      corner(-hw, hh, Math.PI / 2);
    }
    return [cx + x + rr(-j, j), cy + y + rr(-j, j), rr(-z, z)];
  };
  // Horizontal "text line" of dots.
  const line = (x0: number, x1: number, y: number, j: number): Pt => [rr(x0, x1), y + rr(-j, j), rr(-0.03, 0.03)];
  const ring = (rad: number, tube: number): Pt => {
    const a = rr(0, Math.PI * 2);
    const b = rr(0, Math.PI * 2);
    const k = tube * Math.sqrt(r());
    return [(rad + k * Math.cos(b)) * Math.cos(a), (rad + k * Math.cos(b)) * Math.sin(a), k * Math.sin(b)];
  };

  // 0: phone with a document on its screen and a small seal.
  const heroLines = Array.from({ length: 10 }, (_, i) => ({ y: 0.95 - i * 0.24, len: 0.45 + r() * 0.55 }));
  const phone = shape(() => {
    const k = r();
    if (k < 0.24) return roundRect(0, 0, 2.3, 4.5, 0.36, 0.02, 0.14);
    if (k < 0.27) {
      const a = rr(0, Math.PI * 2);
      return [Math.cos(a) * 0.06, 2.02 + Math.sin(a) * 0.06, 0];
    }
    if (k < 0.36) return roundRect(0, 0.12, 1.8, 3.3, 0.06, 0.012, 0.02);
    if (k < 0.42) return line(-0.72, 0.3, 1.36, 0.035);
    if (k < 0.8) {
      const l = heroLines[Math.floor(r() * heroLines.length)];
      return line(-0.72, -0.72 + 1.44 * l.len, l.y, 0.018);
    }
    if (k < 0.9) {
      const a = rr(0, Math.PI * 2);
      const rad = 0.26 + rr(-0.025, 0.025);
      return [0.46 + Math.cos(a) * rad, -1.2 + Math.sin(a) * rad, rr(-0.03, 0.03)];
    }
    const p = onSphere(2.6 + r() * 2.2);
    return [p[0] * 1.2, p[1], p[2] * 0.6];
  });

  // 1: flat document, rows of label + value like the receipt in the previous scene.
  const rows = 8;
  const page = shape(() => {
    const k = r();
    const { w, h } = PAGE;
    if (k < 0.16) return roundRect(0, 0, w, h, 0.05, 0.01, 0.02);
    if (k < 0.24) return line(-w / 2 + 0.25, w / 2 - 0.9, h / 2 - 0.36, 0.05);
    if (k < 0.92) {
      const i = Math.floor(r() * rows);
      const y = h / 2 - 0.82 - i * ((h - 1.1) / rows);
      return r() < 0.42 ? line(-w / 2 + 0.25, -0.35, y, 0.02) : line(-0.1, w / 2 - 0.25, y, 0.02);
    }
    return line(-w / 2 + 0.2, w / 2 - 0.2, -h / 2 + 0.2 + r() * 0.02, 0.004);
  });

  // 2: three-armed vortex.
  const vortex = shape((i) => {
    const rad = Math.pow(r(), 0.6) * 3.4;
    const ang = rad * 1.6 + (i % 3) * ((Math.PI * 2) / 3) + rr(-0.25, 0.25);
    return [Math.cos(ang) * rad, rr(-0.12, 0.12) * (3.4 - rad), Math.sin(ang) * rad];
  });

  // 3: trefoil knot with a soft tube.
  const knot = shape(() => {
    const t = rr(0, Math.PI * 2);
    const rad = Math.cos(3 * t) + 2;
    const s = 0.68;
    const o = onSphere(0.26 * Math.cbrt(r()));
    return [s * rad * Math.cos(2 * t) + o[0], s * rad * Math.sin(2 * t) + o[1], -s * Math.sin(3 * t) * 1.4 + o[2]];
  });

  // 4: the seal — outer ring, 144 ticks, inner ring and a check mark.
  const seal = shape(() => {
    const k = r();
    if (k < 0.36) return ring(1.9, 0.11);
    if (k < 0.56) {
      const tick = Math.floor(r() * 144);
      const a = (tick / 144) * Math.PI * 2;
      const len = tick % 12 === 0 ? 0.28 : 0.14;
      const d = 1.62 - r() * len;
      return [Math.cos(a) * d, Math.sin(a) * d, rr(-0.02, 0.02)];
    }
    if (k < 0.66) return ring(1.12, 0.02);
    if (k < 0.9) {
      // Check mark: (-0.52, 0.02) → (-0.14, -0.38) → (0.6, 0.46)
      const leg = r() < 0.34;
      const t = r();
      const [ax, ay, bx, by] = leg ? [-0.52, 0.02, -0.14, -0.38] : [-0.14, -0.38, 0.6, 0.46];
      return [ax + (bx - ax) * t + rr(-0.05, 0.05), ay + (by - ay) * t + rr(-0.05, 0.05), rr(-0.04, 0.04)];
    }
    const p = onSphere(2.4 + r() * 2.4);
    return [p[0], p[1], p[2] * 0.4];
  });

  return [phone, page, vortex, knot, seal];
};

const VS = /* glsl */ `
uniform float uT, uM, uPx, uVel, uSize;
uniform vec3 uMouse;
attribute vec3 a0, a1, a2, a3, a4, aDir;
attribute float aRnd;
varying float vR;
float w(float k) { return clamp(1. - abs(uM - k), 0., 1.); }
void main() {
  vec3 p = a0 * w(0.) + a1 * w(1.) + a2 * w(2.) + a3 * w(3.) + a4 * w(4.);
  float f = fract(uM);
  float tr = (1. - abs(f - .5) * 2.) * step(.001, f);
  p += aDir * tr * (.35 + aRnd * 1.1);
  p += aDir * uVel * (.2 + aRnd * .8);
  p += .035 * vec3(sin(uT * .7 + aRnd * 40.), cos(uT * .6 + aRnd * 30.), sin(uT * .5 + aRnd * 20.));
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec3 wp = (modelMatrix * vec4(p, 1.)).xyz;
  float d = distance(wp.xy, uMouse.xy);
  mv.xyz += normalize(vec3(wp.xy - uMouse.xy, .0001)) * exp(-d * 2.4) * .75;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.1 + aRnd * 2.3) * uPx * uSize * (6. / -mv.z);
  vR = aRnd;
}`;

const FS = /* glsl */ `
uniform vec3 uCA, uCB;
uniform float uAlpha;
varying float vR;
void main() {
  float d = length(gl_PointCoord - .5);
  if (d > .5) discard;
  vec3 c = mix(uCA, uCB, smoothstep(.55, 1., vR));
  c = mix(c, vec3(1.), smoothstep(.95, 1., vR));
  gl_FragColor = vec4(c, (1. - d * 2.) * .9 * uAlpha);
}`;

export interface ParticlePose {
  m: number;
  alpha: number;
  x: number;
  y: number;
  scale: number;
  rotX: number;
  rotY: number;
  camZ: number;
  vel: number;
}

export interface Particles {
  draw(pose: ParticlePose, time: number, rect: DOMRect, pointer: { nx: number; ny: number; active: boolean }): void;
  dispose(): void;
}

export const createParticles = (renderer: THREE.WebGLRenderer, count: number, reduce: boolean): Particles => {
  const shapes = buildShapes(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(shapes[0].slice(), 3));
  shapes.forEach((a, i) => geo.setAttribute(`a${i}`, new THREE.BufferAttribute(a, 3)));
  const r = mulberry32(7);
  const dir = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const th = r() * Math.PI * 2;
    const ph = Math.acos(r() * 2 - 1);
    dir.set([Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph)], i * 3);
  }
  geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(Float32Array.from({ length: count }, () => r()), 1));
  // Positions come from the shader; a fixed bounding sphere stops three.js from culling the cloud.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);

  const u = {
    uT: { value: 0 },
    uM: { value: 0 },
    uPx: { value: renderer.getPixelRatio() },
    uVel: { value: 0 },
    uSize: { value: 1 },
    uAlpha: { value: 1 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uCA: { value: PALETTE.cobalt.clone() },
    uCB: { value: PALETTE.violet.clone() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: VS,
    fragmentShader: FS,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  const group = new THREE.Group();
  group.add(points);
  const scene = new THREE.Scene();
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const ray = new THREE.Vector3();
  const colorA = new THREE.Color();
  const colorB = new THREE.Color();

  const draw: Particles['draw'] = (pose, time, rect, pointer) => {
    camera.aspect = rect.width / Math.max(1, rect.height);
    camera.position.set(0, 0, pose.camZ);
    camera.updateProjectionMatrix();
    group.position.set(pose.x, pose.y, 0);
    group.scale.setScalar(pose.scale);
    points.rotation.set(pose.rotX, pose.rotY, 0);
    const i = Math.min(SHAPE_COUNT - 2, Math.floor(pose.m));
    const f = Math.min(1, Math.max(0, pose.m - i));
    const e = f * f * (3 - 2 * f);
    colorA.copy(PALETTE[SHAPE_COLORS[i][0]]).lerp(PALETTE[SHAPE_COLORS[i + 1][0]], e);
    colorB.copy(PALETTE[SHAPE_COLORS[i][1]]).lerp(PALETTE[SHAPE_COLORS[i + 1][1]], e);
    u.uCA.value.copy(colorA);
    u.uCB.value.copy(colorB);
    u.uM.value = pose.m;
    u.uAlpha.value = pose.alpha;
    u.uVel.value = pose.vel;
    u.uT.value = reduce ? 0 : time;
    u.uPx.value = renderer.getPixelRatio();
    u.uSize.value = Math.min(1.25, Math.max(0.8, rect.height / 900));
    // Pointer ray hits the z = 0 plane in world space.
    if (pointer.active) {
      ray.set(pointer.nx, pointer.ny, 0.5).unproject(camera).sub(camera.position).normalize();
      u.uMouse.value.copy(camera.position).add(ray.multiplyScalar(-camera.position.z / ray.z));
    } else {
      u.uMouse.value.set(99, 99, 0);
    }
    renderer.render(scene, camera);
  };

  return {
    draw,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
};

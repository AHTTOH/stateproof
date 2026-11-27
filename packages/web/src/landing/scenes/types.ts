import type { Stage } from '../webgl/stage';
import type { Particles } from '../webgl/particles';

export interface Pointer {
  x: number;
  y: number;
  /** -1..1 across the viewport, y up. */
  nx: number;
  ny: number;
  moved: number;
  /** False after a touch ends, so the particles stop reacting to a finger that has lifted. */
  active: boolean;
}

export interface Ctx {
  readonly root: HTMLElement;
  readonly reduce: boolean;
  readonly finePointer: boolean;
  mobile(): boolean;
  /** Lenis scroll velocity (0 when reduced motion is on). */
  velocity(): number;
  readonly pointer: Pointer;
  readonly stage: Stage;
  readonly particles: Particles;
}

export interface Driver {
  /** The scene section; its rect gives the progress. */
  readonly el: HTMLElement;
  /** p: 0..1 through the scene, t: seconds, dt: seconds since the last frame. */
  update(p: number, t: number, dt: number): void;
  /** Called when the scene enters or leaves the viewport. */
  visible?(on: boolean): void;
  resize?(): void;
  /** Reduced motion: set the one static pose the scene keeps. */
  still?(): void;
  dispose?(): void;
}

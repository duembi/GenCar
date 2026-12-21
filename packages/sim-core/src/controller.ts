import { ACTION_DIM } from '@evodrive/shared';

/**
 * Unified vehicle controller interface (docs/02-sim-core.md §5).
 * Implementations write normalized actions in [-1, 1] into `out` without allocating.
 */
export interface Controller {
  act(obs: Float32Array, out: Float32Array): void;
}

/**
 * Phase 1–2 baseline controller: constant full forward throttle, neutral steering/gyro.
 */
export class AutoController implements Controller {
  act(_obs: Float32Array, out: Float32Array): void {
    const len = Math.min(out.length, ACTION_DIM);
    for (let i = 0; i < len; i += 1) {
      out[i] = 0;
    }
    if (len > 0) {
      out[0] = 1;
    }
  }
}

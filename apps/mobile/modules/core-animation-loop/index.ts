import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';
import { requireNativeView, requireOptionalNativeModule } from 'expo';

export type LoopViewProps = ViewProps & {
  /** Views with the same group start together (see startLoop). */
  group: string;
  /** 0 to 1, increasing; one entry per keyframe. */
  keyTimes: number[];
  /** Per keyframe. Leave a track out to leave that property alone. */
  opacity?: number[];
  translateX?: number[];
  translateY?: number[];
  /** One loop, in milliseconds. */
  duration: number;
  /** Where in the loop it starts, as a fraction of the loop. */
  timeOffset?: number;
};

type CoreAnimationLoopNative = {
  start(group: string): Promise<void>;
  stop(group: string): Promise<void>;
};

// Null on builds made before this module existed (a dev client running a
// newer JS bundle); the loop then stays at its resting style.
const native = requireOptionalNativeModule<CoreAnimationLoopNative>('CoreAnimationLoop');

/**
 * A view whose opacity and translation loop through keyframes in Core
 * Animation, so they keep moving while the main thread is busy. Its style is
 * the resting pose, shown until the group starts and after it stops.
 */
export const LoopView: ComponentType<LoopViewProps> | null = native
  ? requireNativeView<LoopViewProps>('CoreAnimationLoop')
  : null;

/** Starts every LoopView in the group from the same instant. */
export function startLoop(group: string): void {
  native?.start(group).catch(() => {});
}

/** Stops the group's loops; each view goes back to its resting style. */
export function stopLoop(group: string): void {
  native?.stop(group).catch(() => {});
}

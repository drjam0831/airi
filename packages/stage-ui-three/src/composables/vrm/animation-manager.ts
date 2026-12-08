import type { AnimationAction, AnimationClip, AnimationMixerEventMap, Object3D } from 'three'

import { AnimationMixer, LoopOnce, LoopRepeat } from 'three'

/** Cross-fade duration when a caller gives none. A shorter fade shows the change of pose as a jump. */
const DEFAULT_CROSSFADE_SECONDS = 0.5

/**
 * Hold duration when a caller gives none.
 *
 * Speech starts a motion per sentence, and a short sentence ends before a motion shows its gesture.
 * Three seconds let the gesture show before the next sentence can replace it.
 */
const DEFAULT_HOLD_SECONDS = 3

export interface PlayMotionOptions {
  /**
   * Duration of the blend into the motion, and of the blend back to the idle loop when the motion ends.
   *
   * @default 0.5
   */
  crossfadeSeconds?: number
  /**
   * Time that the playing motion keeps the body. A request inside this time changes nothing.
   * It is measured on the clock of the playing motion. Pass `0` to replace the playing motion at once.
   *
   * @default 3
   */
  holdSeconds?: number
}

/**
 * A blend that moves the full weight to one action.
 *
 * The weights of all blended actions always sum to 1. With a smaller sum, the mixer fills the
 * difference with the rest pose, and the arms move toward the T-pose during the fade.
 */
interface Crossfade {
  /** The action that ends with weight 1. */
  to: AnimationAction
  /** Weight of each blended action at the start of the blend, `to` included. */
  startWeights: Map<AnimationAction, number>
  elapsedSeconds: number
  durationSeconds: number
}

/**
 * Plays the idle loop of one VRM model and one-shot motions over it.
 *
 * State:
 * - `motionClips`: the registered motions. Each clip binds to the bone names of this model.
 * - `motionAction`: the motion that owns the body. It is `undefined` while the idle loop owns the body.
 * - `blended`: the actions that hold weight. It has one action, or several during a cross-fade.
 *
 * Call {@link update} one time per frame, before the code that writes expressions and the gaze.
 * The frame delta is the only clock. A request from outside the frame loop starts its blend in the next frame.
 */
export class VRMAnimationManager {
  /** Read by trace snapshots. Only {@link update} advances it. */
  readonly mixer: AnimationMixer

  private readonly root: Object3D
  private readonly idleAction: AnimationAction
  private readonly motionClips = new Map<string, AnimationClip>()
  private readonly blended = new Set<AnimationAction>()
  private motionAction?: AnimationAction
  private crossfade?: Crossfade
  /** Duration of the blend back to the idle loop, from the request that started `motionAction`. */
  private returnCrossfadeSeconds = DEFAULT_CROSSFADE_SECONDS
  private isDisposed = false

  /**
   * @param root The object that holds the animated bones. For a VRM model, it is `vrm.scene`.
   * @param idleClip The loop that plays when no motion plays.
   */
  constructor(root: Object3D, idleClip: AnimationClip) {
    this.root = root
    this.mixer = new AnimationMixer(root)
    this.mixer.addEventListener('finished', this.handleFinished)

    this.idleAction = this.mixer.clipAction(idleClip)
    this.idleAction.setLoop(LoopRepeat, Number.POSITIVE_INFINITY).play()
    this.blended.add(this.idleAction)
  }

  /** True after {@link dispose}. An asynchronous loader reads it before it registers a clip. */
  get disposed() {
    return this.isDisposed
  }

  /** Registers a one-shot motion. A second clip with the same name replaces the first. */
  registerMotion(name: string, clip: AnimationClip) {
    if (this.isDisposed)
      return

    this.motionClips.set(name, clip)
  }

  hasMotion(name: string) {
    return this.motionClips.has(name)
  }

  /** Names of the registered motions, in registration order. */
  motionNames() {
    return Array.from(this.motionClips.keys())
  }

  /**
   * Plays a registered motion one time, then returns to the idle loop.
   *
   * @returns `true` when the motion plays after the call. `false` when the call changed nothing.
   */
  playMotion(name: string, options: PlayMotionOptions = {}) {
    const clip = this.motionClips.get(name)
    if (this.isDisposed || !clip)
      return false

    const action = this.mixer.clipAction(clip)
    const current = this.motionAction
    // A restart moves the motion back to its first frame with no blend, and the pose jumps.
    if (current === action)
      return true

    if (current && current.time < (options.holdSeconds ?? DEFAULT_HOLD_SECONDS))
      return false

    // This motion ended and still fades out on its last frame. A restart moves that weight to the first frame.
    if (this.blended.has(action) && action.paused)
      return false

    action.setLoop(LoopOnce, 1)
    action.clampWhenFinished = true
    this.motionAction = action
    this.returnCrossfadeSeconds = options.crossfadeSeconds ?? DEFAULT_CROSSFADE_SECONDS
    this.crossfadeTo(action, this.returnCrossfadeSeconds)

    return true
  }

  /** Advances the cross-fade and the mixer by one frame. */
  update(deltaSeconds: number) {
    if (this.isDisposed)
      return

    this.advanceCrossfade(deltaSeconds)
    this.mixer.update(deltaSeconds)
  }

  /** Stops all actions and releases the bindings of the mixer. The manager does nothing after this call. */
  dispose() {
    if (this.isDisposed)
      return

    this.isDisposed = true
    this.mixer.removeEventListener('finished', this.handleFinished)
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.root)
    this.motionClips.clear()
    this.blended.clear()
    this.motionAction = undefined
    this.crossfade = undefined
  }

  private readonly handleFinished = (event: AnimationMixerEventMap['finished']) => {
    // A replaced motion keeps its clock while it fades out, so it can end later. The body has a new owner then.
    if (event.action !== this.motionAction)
      return

    this.motionAction = undefined
    this.crossfadeTo(this.idleAction, this.returnCrossfadeSeconds)
  }

  private crossfadeTo(to: AnimationAction, durationSeconds: number) {
    // An action that still holds weight continues from its current time. A reset there shows as a jump.
    if (!this.blended.has(to)) {
      to.reset()
      to.weight = 0
      to.play()
      this.blended.add(to)
    }

    this.crossfade = {
      to,
      startWeights: new Map(Array.from(this.blended, action => [action, action.weight])),
      elapsedSeconds: 0,
      durationSeconds,
    }
  }

  private advanceCrossfade(deltaSeconds: number) {
    const crossfade = this.crossfade
    if (!crossfade)
      return

    crossfade.elapsedSeconds += deltaSeconds
    const progress = crossfade.durationSeconds > 0
      ? Math.min(1, crossfade.elapsedSeconds / crossfade.durationSeconds)
      : 1

    // Each start weight decreases by the same factor, and `to` receives the weight that the others release.
    for (const [action, startWeight] of crossfade.startWeights)
      action.weight = startWeight * (1 - progress) + (action === crossfade.to ? progress : 0)

    if (progress < 1)
      return

    for (const action of this.blended) {
      if (action === crossfade.to)
        continue

      action.stop()
      this.blended.delete(action)
    }
    this.crossfade = undefined
  }
}

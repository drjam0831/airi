import { AnimationClip, Object3D, VectorKeyframeTrack } from 'three'
import { describe, expect, it } from 'vitest'

import { VRMAnimationManager } from './animation-manager'

/** The rest position of the bone. No clip uses it, so it shows when the mixer fills a missing weight with the rest pose. */
const REST_X = 100

/** Creates a clip that holds the bone at one position, so the bone position shows the blend of the clips. */
function createHoldClip(name: string, x: number, durationSeconds: number) {
  return new AnimationClip(name, durationSeconds, [
    new VectorKeyframeTrack('bone.position', [0, durationSeconds], [x, 0, 0, x, 0, 0]),
  ])
}

function createManager() {
  const root = new Object3D()
  const bone = new Object3D()
  bone.name = 'bone'
  bone.position.x = REST_X
  root.add(bone)

  const manager = new VRMAnimationManager(root, createHoldClip('idle', 0, 10))
  manager.registerMotion('wave', createHoldClip('wave', 1, 4))
  manager.registerMotion('spin', createHoldClip('spin', 2, 4))

  return { bone, manager }
}

describe('vrm animation manager', () => {
  it('plays the idle loop until a motion is requested', () => {
    const { bone, manager } = createManager()

    manager.update(0.1)

    expect(bone.position.x).toBeCloseTo(0)
    expect(manager.motionNames()).toEqual(['wave', 'spin'])
  })

  it('does not play a motion that is not registered', () => {
    const { bone, manager } = createManager()

    const played = manager.playMotion('shrug')
    manager.update(1)

    expect(played).toBe(false)
    expect(bone.position.x).toBeCloseTo(0)
  })

  it('cross-fades into a motion and back to the idle loop when the motion ends', () => {
    const { bone, manager } = createManager()
    manager.update(0.1)

    const played = manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(0.25)
    const duringFadeIn = bone.position.x
    manager.update(0.25)
    const afterFadeIn = bone.position.x
    // The motion lasts 4 seconds. This frame passes its end, and the next frames blend back to the idle loop.
    manager.update(3.6)
    const atEnd = bone.position.x
    manager.update(0.25)
    const duringFadeOut = bone.position.x
    manager.update(0.25)
    const afterFadeOut = bone.position.x

    expect(played).toBe(true)
    expect(duringFadeIn).toBeCloseTo(0.5)
    expect(afterFadeIn).toBeCloseTo(1)
    expect(atEnd).toBeCloseTo(1)
    expect(duringFadeOut).toBeCloseTo(0.5)
    expect(afterFadeOut).toBeCloseTo(0)
  })

  it('keeps the playing motion when another request arrives inside the hold time', () => {
    const { bone, manager } = createManager()
    manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(1)

    const played = manager.playMotion('spin', { crossfadeSeconds: 0.5, holdSeconds: 3 })
    manager.update(1)

    expect(played).toBe(false)
    expect(bone.position.x).toBeCloseTo(1)
  })

  it('replaces the playing motion after the hold time', () => {
    const { bone, manager } = createManager()
    manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(3.8)

    const played = manager.playMotion('spin', { crossfadeSeconds: 0.5, holdSeconds: 3 })
    // The replaced motion ends in this frame, while it fades out. Its end must not give the body to the idle loop.
    manager.update(0.25)
    const duringFade = bone.position.x
    manager.update(0.25)
    const afterFade = bone.position.x
    manager.update(1)

    expect(played).toBe(true)
    expect(duringFade).toBeCloseTo(1.5)
    expect(afterFade).toBeCloseTo(2)
    expect(bone.position.x).toBeCloseTo(2)
  })

  it('does not restart the motion that plays', () => {
    const { bone, manager } = createManager()
    manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(3.5)

    const played = manager.playMotion('wave', { crossfadeSeconds: 0.5, holdSeconds: 0 })
    // A restart ends 4 seconds after the request. The first run ends 0.5 seconds after it.
    manager.update(0.6)
    manager.update(0.5)

    expect(played).toBe(true)
    expect(bone.position.x).toBeCloseTo(0)
  })

  it('keeps the rest pose out of the blend when a request interrupts the return to the idle loop', () => {
    const { bone, manager } = createManager()
    manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(4.1)
    // Half of the return: the idle loop and the last frame of the motion hold 0.5 each.
    manager.update(0.25)

    const played = manager.playMotion('spin', { crossfadeSeconds: 0.5 })
    manager.update(0.25)
    const duringFade = bone.position.x
    manager.update(0.25)

    expect(played).toBe(true)
    // idle 0.25 * 0 + wave 0.25 * 1 + spin 0.5 * 2
    expect(duringFade).toBeCloseTo(1.25)
    expect(bone.position.x).toBeCloseTo(2)
  })

  it('does not restart a motion that ended and still fades out', () => {
    const { bone, manager } = createManager()
    manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(4.1)
    manager.update(0.25)

    const played = manager.playMotion('wave', { crossfadeSeconds: 0.5 })
    manager.update(0.25)

    expect(played).toBe(false)
    expect(bone.position.x).toBeCloseTo(0)
  })

  it('stops playback after disposal', () => {
    const { bone, manager } = createManager()
    manager.playMotion('wave', { crossfadeSeconds: 0 })
    manager.update(0.1)

    manager.dispose()
    const played = manager.playMotion('spin')
    manager.update(1)

    expect(manager.disposed).toBe(true)
    expect(played).toBe(false)
    expect(manager.motionNames()).toEqual([])
    // The mixer gives the bone back its rest position when its actions stop.
    expect(bone.position.x).toBeCloseTo(REST_X)
  })
})

import { ThreeScene, useModelStore } from '@proj-airi/stage-ui-three'
import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { createApp, defineComponent, h, shallowRef } from 'vue'

import { createMinimalVrm, createMinimalVrma } from '../../test/minimal-vrm'

import 'virtual:uno.css'

describe('vrm motions', () => {
  it('plays a registered motion over the idle loop and returns to the idle loop', async () => {
    const pinia = createPinia()
    const modelStore = useModelStore(pinia)
    const sceneComponent = shallowRef<InstanceType<typeof ThreeScene>>()
    const modelSrc = URL.createObjectURL(createMinimalVrm())
    // The motion holds the hips at a third of their rest height, 0.9, for 2 seconds.
    const motions = { crouch: URL.createObjectURL(createMinimalVrma(0.3)) }
    const container = document.createElement('div')
    container.style.height = '600px'
    container.style.width = '800px'
    document.body.appendChild(container)

    const TestHarness = defineComponent(() => () => h(ThreeScene, {
      ref: sceneComponent,
      modelId: 'display-model-motion',
      modelSrc,
      motions,
      style: { height: '600px', width: '800px' },
    }))

    /** Height of the hips bone that the animation mixer moves. */
    function hipsHeight() {
      return sceneComponent.value?.scene()?.getObjectByName('Normalized_hips')?.position.y
    }

    // The app stays mounted until Vitest closes the page. Vue DevTools rejects after an unmount in a browser test.
    const app = createApp(TestHarness)
    app.use(pinia)
    app.mount(container)

    await expect.poll(() => modelStore.scenePhase, { timeout: 20_000 }).toBe('mounted')
    await expect.poll(hipsHeight).toBeGreaterThan(0.85)
    expect(sceneComponent.value?.playMotion('wave')).toBe(false)

    // The motion files load after the model. The call returns `false` until the file of this motion is ready.
    await expect.poll(() => sceneComponent.value?.playMotion('crouch'), { timeout: 20_000 }).toBe(true)
    await expect.poll(hipsHeight, { timeout: 5_000 }).toBeLessThan(0.35)
    // The motion ends after 2 seconds. The idle loop then takes the hips back to their rest height.
    await expect.poll(hipsHeight, { timeout: 10_000 }).toBeGreaterThan(0.85)
  }, 60_000) // A real VRM load and a motion file load need a generous timeout.
})

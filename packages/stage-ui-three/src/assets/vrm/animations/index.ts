export const animations = {
  idleLoop: new URL('./idle_loop.vrma', import.meta.url),
}

const motionFiles = import.meta.glob<string>('./motions/*.vrma', { eager: true, import: 'default', query: '?url' })

/**
 * Bundled one-shot motions, as the URL of each VRMA file by motion name.
 *
 * The build takes each VRMA file in `./motions`. The name of a motion is its file name without the extension.
 * A language model writes this name in `<|ACT {"motion":"..."}|>`. The prompt lists these names, and the Stage
 * registers each file under its name. The value is empty when the folder has no VRMA file.
 *
 * @example
 * // ./motions/peace-sign.vrma
 * motions['peace-sign'] // => '/assets/peace-sign-0f3a1b2c.vrma'
 */
export const motions: Readonly<Record<string, string>> = Object.freeze(Object.fromEntries(
  Object.entries(motionFiles).map(([path, url]) => [path.slice('./motions/'.length, -'.vrma'.length), url]),
))

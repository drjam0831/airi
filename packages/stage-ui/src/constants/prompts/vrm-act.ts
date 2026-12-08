/**
 * Builds the ACT instructions for the one-shot motions of a VRM model.
 *
 * The returned prompt contains only exact motion names. It is empty when the
 * model has no motion.
 */
export function formatVrmActPrompt(motionNames: readonly string[]): string {
  if (motionNames.length === 0)
    return ''

  const exampleMotion = JSON.stringify(motionNames[0])

  return [
    'VRM motions for the current model:',
    'Use only the exact motion values from this list.',
    `Play a motion with this format: <|ACT {"motion":${exampleMotion}}|>`,
    `An ACT token can set an emotion and play a motion together: <|ACT {"emotion":"happy","motion":${exampleMotion}}|>`,
    // The base prompt asks for an ACT token only when the emotion changes, so a model adds no motion without this instruction.
    // The Stage ignores a motion that arrives in the first seconds of another motion.
    'A motion moves the whole body for several seconds. Add a motion where a gesture fits the words. Play at most one motion in a short reply.',
    'Available motions:',
    motionNames.map(name => `- ${JSON.stringify(name)}`).join('\n'),
  ].join('\n\n')
}

/**
 * What a revision advance reports. `state` changed something a command can depend on; `progress` only moved a timer,
 * a position, or a vital that every command handler reads fresh.
 */
export type RevisionChange = 'state' | 'progress'

/** Whether nothing a command can depend on changed between the revision it names and the current one. */
export const acceptsExpectedRevision = (expected: number, floor: number, current: number): boolean =>
  floor <= expected && expected <= current

export type LatestStatePersistence<State> = {
  readonly request: (state: State) => void
  readonly drain: () => Promise<void>
}

export const createLatestStatePersistence = <State>(
  write: (state: State) => Promise<void>,
  onFailure: (failure: unknown) => void,
): LatestStatePersistence<State> => {
  let pending!: State
  let hasPending = false
  let running: Promise<void> | undefined
  let failure: unknown
  let failed = false

  const start = (): void => {
    if (running !== undefined || !hasPending || failed) return
    let complete!: () => void
    running = new Promise<void>((resolve) => { complete = resolve })
    void (async () => {
      while (hasPending) {
        const state = pending
        hasPending = false
        try {
          await write(state)
        } catch (error: unknown) {
          failure = error
          failed = true
          hasPending = false
          onFailure(error)
          return
        }
      }
    })().finally(() => {
      running = undefined
      if (hasPending && !failed) start()
      complete()
    })
  }

  return {
    request: (state) => {
      if (failed) return
      pending = state
      hasPending = true
      start()
    },
    drain: async () => {
      if (failed) throw failure
      while (running !== undefined || hasPending) {
        start()
        await running
        if (failed) throw failure
      }
    },
  }
}

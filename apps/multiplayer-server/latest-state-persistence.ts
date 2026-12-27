export type LatestStatePersistence<State> = {
  readonly request: (state: State) => void
  readonly drain: () => Promise<void>
}

export const createLatestStatePersistence = <State>(
  write: (state: State) => Promise<void>,
  onFailure: (failure: unknown) => void,
): LatestStatePersistence<State> => {
  let pending: { readonly value: State } | undefined
  let active = false
  let running: Promise<void> | undefined
  let failure: unknown
  let failed = false

  const start = (): void => {
    if (active || pending === undefined || failed) return
    active = true
    running = new Promise<void>((complete) => {
      void (async () => {
        while (pending !== undefined) {
          const { value } = pending
          pending = undefined
          try {
            await write(value)
          } catch (error: unknown) {
            failure = error
            failed = true
            pending = undefined
            onFailure(error)
            return
          }
        }
      })().finally(() => {
        running = undefined
        active = false
        if (pending !== undefined && !failed) start()
        complete()
      })
    })
  }

  return {
    request: (state) => {
      if (failed) return
      pending = { value: state }
      start()
    },
    drain: async () => {
      if (failed) throw failure
      while (running !== undefined || pending !== undefined || active) {
        start()
        await running
        if (failed) throw failure
      }
    },
  }
}

type RefreshRequest = { refreshPortal?: boolean; force?: boolean };
type RefreshContext = { readonly refreshPortal: boolean; isCurrent: () => boolean };
type Batch = {
  refreshPortal: boolean;
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
};

/** Share focus/subscription requests; mutations get one fresh trailing request. */
export function createRefreshQueue(run: (context: RefreshContext) => Promise<void>, delayMs = 150) {
  let queued: Batch | null = null;
  let running: Batch | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  function schedule() {
    if (disposed || running || timer || !queued) return;
    timer = setTimeout(() => {
      timer = undefined;
      const batch = queued!;
      queued = null;
      running = batch;
      Promise.resolve()
        .then(() =>
          run({
            get refreshPortal() {
              return batch.refreshPortal;
            },
            isCurrent: () => !disposed && running === batch,
          }),
        )
        .then(
          () => {
            running = null;
            schedule();
            batch.resolve();
          },
          (error) => {
            running = null;
            schedule();
            batch.reject(error);
          },
        );
    }, delayMs);
  }

  return {
    request({ refreshPortal = false, force = false }: RefreshRequest = {}) {
      if (disposed) return Promise.resolve();
      const existing = queued ?? (!force ? running : null);
      if (existing) {
        existing.refreshPortal ||= refreshPortal;
        return existing.promise;
      }
      let resolve!: () => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<void>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      queued = { refreshPortal, promise, resolve, reject };
      schedule();
      return promise;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      queued?.resolve();
      running?.resolve();
      queued = null;
    },
  };
}

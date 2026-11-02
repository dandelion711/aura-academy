// Share only pending work. Settled values are never cached, and a write can
// detach old reads so its follow-up read cannot reuse a pre-write snapshot.
export function createInFlightRead<T>() {
  const pending = new Map<string, Promise<T>>();
  return {
    read(key: string, load: () => Promise<T>): Promise<T> {
      const existing = pending.get(key);
      if (existing) return existing;
      const request = Promise.resolve().then(load);
      pending.set(key, request);
      const release = () => {
        if (pending.get(key) === request) pending.delete(key);
      };
      void request.then(release, release);
      return request;
    },
    invalidate() {
      pending.clear();
    },
  };
}

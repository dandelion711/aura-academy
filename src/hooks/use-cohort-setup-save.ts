import { useEffect, useRef, useState } from "react";
import {
  createSetupSaveQueue,
  setupSnapshotKey,
  type SetupSnapshot,
} from "@/lib/course-platform/setup-draft";
import { writeSetupDraft } from "@/lib/course-platform/setup-draft-api";

export function useCohortSetupSave(
  ownerId: string | undefined,
  initialVersion: number,
  snapshot: SetupSnapshot,
) {
  const mounted = useRef(true);
  const [status, setStatus] = useState<"saved" | "saving" | "error" | "idle">(
    initialVersion ? "saved" : "idle",
  );
  const [saveError, setSaveError] = useState("");
  const confirmed = useRef(initialVersion ? setupSnapshotKey(snapshot) : "");
  const [queue] = useState(() => {
    let version = initialVersion;
    return createSetupSaveQueue<SetupSnapshot>(async (value) => {
      if (!ownerId) return;
      if (mounted.current) setStatus("saving");
      try {
        version = await writeSetupDraft(ownerId, value, version);
        confirmed.current = setupSnapshotKey(value);
        if (mounted.current) {
          setStatus("saved");
          setSaveError("");
        }
      } catch (failure) {
        if (mounted.current) {
          setStatus("error");
          setSaveError(failure instanceof Error ? failure.message : "Could not save setup");
        }
        throw failure;
      }
    });
  });
  const serialized = setupSnapshotKey(snapshot);
  const lastQueued = useRef(serialized);
  useEffect(() => {
    if (!ownerId || lastQueued.current === serialized || confirmed.current === serialized) return;
    lastQueued.current = serialized;
    queue.enqueue(JSON.parse(serialized));
    void queue.flush().catch(() => {});
  }, [ownerId, queue, serialized]);
  useEffect(() => {
    mounted.current = true;
    const retry = () => {
      void queue.flush().catch(() => {});
    };
    const timer = window.setInterval(retry, 10000);
    window.addEventListener("online", retry);
    const leaving = (event: BeforeUnloadEvent) => {
      if (status === "error" || status === "saving") {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leaving);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      window.removeEventListener("online", retry);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [queue, status]);
  return {
    status,
    saveError,
    async persist(value: SetupSnapshot = snapshot) {
      if (!ownerId) return;
      if (confirmed.current === setupSnapshotKey(value)) {
        await queue.flush();
        return;
      }
      lastQueued.current = setupSnapshotKey(value);
      queue.enqueue(value);
      await queue.flush();
    },
    stop: queue.stop,
  };
}

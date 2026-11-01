import { ExamButton } from "./ExamControls";
import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track, type RemoteTrack } from "livekit-client";
import { supabase } from "@/lib/supabase";
import { addExamEvent, type Exam } from "@/lib/exams/local-store";
import { useExamCopy } from "./shared";
function Feed({ track, name }: { track: RemoteTrack; name: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [stale, setStale] = useState(true);
  useEffect(() => {
    const video = ref.current!;
    track.attach(video);
    let last = Date.now();
    let handle = 0;
    let alive = true;
    const frame = () => {
      last = Date.now();
      if (alive) handle = video.requestVideoFrameCallback(frame);
    };
    if (video.requestVideoFrameCallback) handle = video.requestVideoFrameCallback(frame);
    const timer = setInterval(
      () =>
        setStale(
          track.isMuted || (Boolean(video.requestVideoFrameCallback) && Date.now() - last > 10000),
        ),
      2000,
    );
    return () => {
      alive = false;
      clearInterval(timer);
      if (handle) video.cancelVideoFrameCallback(handle);
      track.detach(video);
    };
  }, [track]);
  const { t } = useExamCopy();
  return (
    <figure className="exam-feed">
      <video ref={ref} autoPlay playsInline muted style={{ width: "100%", borderRadius: 16 }} />
      <figcaption>
        {name} ·{" "}
        {stale ? t("Waiting for video", "Ожидание видео") : t("Receiving video", "Видео поступает")}
      </figcaption>
    </figure>
  );
}
export function ExamMedia({
  exam,
  stream,
  demo,
}: {
  exam: Exam;
  stream?: MediaStream;
  demo: boolean;
}) {
  const { t } = useExamCopy();
  const [status, setStatus] = useState("CONNECTING");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const [tracks, setTracks] = useState<{ identity: string; track: RemoteTrack }[]>([]);
  useEffect(() => {
    if (demo || exam.status !== "open") return;
    let alive = true;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    let deadline: ReturnType<typeof setTimeout>;
    let checking = false;
    let reconnect: ReturnType<typeof setTimeout>;
    const log = (code: string, level: "info" | "error" = "info") => {
      void addExamEvent(false, exam.id, code, "network", level).catch(() => {});
    };
    const credential = async () => {
      const { data, error } = await supabase!.functions.invoke("exam-media", {
        body: { id: exam.id },
      });
      if (error || !data?.token) {
        let message = "Video connection unavailable";
        try {
          const detail = await error?.context?.json();
          message = detail?.error ?? message;
        } catch {}
        throw new Error(message);
      }
      return data;
    };
    const refresh = () => {
      if (alive)
        setTracks(
          [...room.remoteParticipants.values()].flatMap((p) =>
            [...p.trackPublications.values()]
              .filter((v) => v.track?.kind === Track.Kind.Video)
              .map((v) => ({ identity: p.identity, track: v.track! })),
          ),
        );
    };
    room
      .on(RoomEvent.TrackSubscribed, refresh)
      .on(RoomEvent.TrackUnsubscribed, refresh)
      .on(RoomEvent.ParticipantDisconnected, refresh);
    room.on(RoomEvent.ConnectionStateChanged, (state) => {
      if (alive) setStatus(state);
      log(`MEDIA_${state.toUpperCase()}`);
    });
    room.on(RoomEvent.Disconnected, () => {
      if (alive) {
        setError(
          t(
            "Connection ended. You can reconnect while the exam is open.",
            "Подключение завершено. Можно войти снова, пока экзамен открыт.",
          ),
        );
        log("MEDIA_DISCONNECTED", "error");
        reconnect = setTimeout(() => {
          if (alive) setRetry((n) => n + 1);
        }, 3000);
      }
    });
    const connect = async () => {
      try {
        setError("");
        const auth = await credential();
        if (!alive) return;
        await room.connect(auth.url, auth.token, { autoSubscribe: !stream });
        if (!alive) {
          await room.disconnect();
          return;
        }
        if (stream)
          await room.localParticipant.publishTrack(stream.getVideoTracks()[0], {
            source: Track.Source.Camera,
            simulcast: true,
            videoEncoding: { maxFramerate: exam.fps },
          });
        deadline = setTimeout(
          () => {
            void room.disconnect();
            if (alive) setError(t("The exam has ended.", "Экзамен завершён."));
          },
          Math.max(0, Date.parse(auth.endsAt) - Date.now()),
        );
        refresh();
        log(stream ? "CAMERA_PUBLISHED" : "SPECTATOR_JOINED");
      } catch (cause) {
        if (alive) {
          setError(cause instanceof Error ? cause.message : "Video connection unavailable");
          setStatus("failed");
          log("MEDIA_CONNECT_FAILED", "error");
          reconnect = setTimeout(() => {
            if (alive) setRetry((n) => n + 1);
          }, 5000);
        }
      }
    };
    void connect();
    const heartbeat = setInterval(async () => {
      if (checking || !alive) return;
      checking = true;
      try {
        await credential();
      } catch {
        await room.disconnect();
      } finally {
        checking = false;
      }
    }, 15000);
    return () => {
      alive = false;
      clearTimeout(deadline);
      clearTimeout(reconnect);
      clearInterval(heartbeat);
      void room.disconnect(false);
    };
  }, [exam.id, exam.status, stream, demo, retry]);
  return (
    <section>
      <p role="status">
        {demo
          ? t(
              "Video is available with a live portal account.",
              "Видео доступно в рабочем аккаунте портала.",
            )
          : exam.status !== "open"
            ? t("The teacher has not opened this room yet.", "Преподаватель ещё не открыл комнату.")
            : status}
      </p>
      {error && (
        <p role="alert" className="exam-error">
          {error}{" "}
          <ExamButton onClick={() => setRetry((n) => n + 1)}>
            {t("Reconnect", "Подключиться снова")}
          </ExamButton>
        </p>
      )}
      {stream ? (
        <p>
          {t(
            "Keep this page open. Only authorized exam staff can receive your camera. Microphone and recording are off.",
            "Оставьте страницу открытой. Камеру видят только сотрудники экзамена. Микрофон и запись выключены.",
          )}
        </p>
      ) : (
        <div className="exam-monitor-grid">
          {exam.students.map((student) => {
            const current = tracks.find((v) => v.identity === student.id);
            return (
              <div key={student.id} className={focus === student.id ? "exam-feed-focused" : ""}>
                <ExamButton
                  className="exam-actions"
                  aria-pressed={focus === student.id}
                  onClick={() => setFocus(focus === student.id ? null : student.id)}
                >
                  {student.name} · {t("Enlarge / restore", "Увеличить / вернуть")}
                </ExamButton>
                {current ? (
                  <Feed track={current.track} name={student.name} />
                ) : (
                  <div className="exam-feed">{t("Awaiting camera", "Ожидание камеры")}</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

import { ExamButton } from "./ExamControls";
import { ExamMedia } from "./ExamMedia";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Smartphone,
  ClipboardCheck,
  Check,
  ArrowLeft,
  ArrowRight,
  VideoOff,
} from "lucide-react";
import { addExamEvent, type Exam } from "@/lib/exams/local-store";
import { useExamCopy, LocalNotice } from "./shared";

export function StudentExamSetup({
  exam,
  studentId,
  demo,
  onClose,
}: {
  exam: Exam;
  studentId: string;
  demo: boolean;
  onClose: () => void;
}) {
  const { t } = useExamCopy();
  const [step, setStep] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [positioned, setPositioned] = useState(false);
  const [settings, setSettings] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const activeStream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const emit = (
    code: string,
    level: "info" | "error" = "info",
    source: "device" | "network" = "device",
  ) => {
    try {
      void addExamEvent(demo, exam.id, code, source, level, studentId).catch(() =>
        setError(
          t(
            "Could not send the diagnostic. Check your connection.",
            "Не удалось отправить диагностику. Проверьте подключение.",
          ),
        ),
      );
    } catch {
      setError(t("The local log could not be saved.", "Не удалось сохранить локальный журнал."));
    }
  };
  const stop = () => {
    generation.current++;
    activeStream.current?.getTracks().forEach((track) => track.stop());
    activeStream.current = null;
    setStream(null);
  };
  useEffect(
    () => () => {
      generation.current++;
      activeStream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream, step]);
  useEffect(() => {
    const offline = () => emit("NETWORK_OFFLINE", "error", "network");
    const online = () => emit("NETWORK_RESTORED", "info", "network");
    const visibility = () => {
      if (document.hidden) emit("PAGE_BACKGROUNDED", "info");
    };
    const runtime = () => emit("CLIENT_RUNTIME_ERROR", "error");
    const rejection = () => emit("CLIENT_UNHANDLED_REJECTION", "error");
    window.addEventListener("error", runtime);
    window.addEventListener("unhandledrejection", rejection);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("error", runtime);
      window.removeEventListener("unhandledrejection", rejection);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [exam.id, studentId, demo]);
  useEffect(() => {
    if (["ended", "cancelled"].includes(exam.status)) {
      stop();
      setStep(0);
    }
  }, [exam.status]);
  const camera = async () => {
    stop();
    const attempt = ++generation.current;
    setBusy(true);
    setError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("CAMERA_UNAVAILABLE");
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: exam.resolution === "1080p" ? 1920 : 1280 },
          height: { ideal: exam.resolution === "1080p" ? 1080 : 720 },
          frameRate: { ideal: exam.fps, max: exam.fps },
        },
      });
      if (attempt !== generation.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      activeStream.current = media;
      setStream(media);
      const track = media.getVideoTracks()[0];
      const actual = track.getSettings();
      setSettings(
        `${actual.width ?? "—"} × ${actual.height ?? "—"} · ${Math.round(actual.frameRate ?? 0)} FPS`,
      );
      track.onended = () => {
        setStream(null);
        setError(
          t("Camera stopped. Reopen it to continue.", "Камера остановилась. Включите её снова."),
        );
        emit("CAMERA_ENDED", "error");
      };
      track.onmute = () => {
        setError(
          t(
            "Camera paused by your device. Return to this page to continue.",
            "Устройство приостановило камеру. Вернитесь на эту страницу.",
          ),
        );
        emit("CAMERA_MUTED", "error");
      };
      track.onunmute = () => {
        setError("");
        emit("CAMERA_RESUMED");
      };
      emit("CAMERA_READY");
    } catch (cause) {
      if (attempt !== generation.current) return;
      const code = cause instanceof DOMException ? cause.name : "CAMERA_UNAVAILABLE";
      emit(code, "error");
      setError(
        code === "NotAllowedError"
          ? t(
              "Allow camera access in your browser settings, then try again.",
              "Разрешите доступ к камере в настройках браузера и повторите.",
            )
          : t(
              "Camera unavailable. Close other apps using it and try again.",
              "Камера недоступна. Закройте приложения, которые её используют, и повторите.",
            ),
      );
    } finally {
      if (attempt === generation.current) setBusy(false);
    }
  };
  const titles = [
    t("Bring your desk into view.", "Покажите рабочее место."),
    t("Find the right angle.", "Выберите нужный ракурс."),
    t("Take a moment to prepare.", "Подготовьтесь к экзамену."),
    t("You’re ready.", "Всё готово."),
  ];
  const icons = [Camera, Smartphone, ClipboardCheck, Check];
  const Icon = icons[step];
  const closed = ["ended", "cancelled"].includes(exam.status);
  return (
    <div className="exam-setup">
      <LocalNotice />
      <div className="exam-step-markers" aria-label={t("Setup progress", "Этапы подготовки")}>
        {titles.map((title, i) => (
          <span
            key={title}
            aria-current={step === i ? "step" : undefined}
            className={i === step ? "selected" : ""}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <div className="exam-stage" key={step}>
        <div className="exam-phone">
          <div className="exam-phone-button" />
          <div className="exam-phone-screen">
            {stream && step < 2 ? (
              <video
                ref={video}
                autoPlay
                playsInline
                muted
                aria-label={t("Your camera preview", "Предпросмотр камеры")}
              />
            ) : (
              <Icon size={68} strokeWidth={1.1} />
            )}
            <div className="exam-frame-corner" />
          </div>
        </div>
        <h2>{titles[step]}</h2>
        {step === 0 && (
          <>
            <p>
              {t(
                "Use your phone’s rear camera. Your microphone stays off. This preview is visible only on your device.",
                "Используйте основную камеру телефона. Микрофон выключен. Предпросмотр виден только на вашем устройстве.",
              )}
            </p>
            <ExamButton className="exam-primary" onClick={camera} disabled={busy || closed}>
              {busy
                ? t("Opening camera…", "Включаем камеру…")
                : stream
                  ? t("Restart camera", "Перезапустить камеру")
                  : t("Open camera", "Включить камеру")}
            </ExamButton>
            {stream && <small>{settings}</small>}
          </>
        )}
        {step === 1 && (
          <>
            <p>
              {exam.format === "paper"
                ? t(
                    "Place the phone on a steady stand. Keep your hands, paper and desk in the frame. Connect your charger and keep this page open.",
                    "Поставьте телефон на устойчивую подставку. В кадре должны быть руки, лист и стол. Подключите зарядку и оставьте страницу открытой.",
                  )
                : t(
                    "Place your phone beside the computer. Keep your hands, keyboard and desk in the frame. Connect your charger and keep this page open.",
                    "Поставьте телефон рядом с компьютером. В кадре должны быть руки, клавиатура и стол. Подключите зарядку и оставьте страницу открытой.",
                  )}
            </p>
            <label className="exam-check">
              <input
                type="checkbox"
                checked={positioned}
                onChange={(e) => setPositioned(e.target.checked)}
              />
              {t(
                "My desk is visible and my phone is steady",
                "Стол виден, телефон стоит устойчиво",
              )}
            </label>
          </>
        )}
        {step === 2 && (
          <>
            <p>
              {t(
                "Keep this page open throughout the exam. You can return after an interruption. Your teacher reviews connection problems.",
                "Не закрывайте страницу во время экзамена. Если связь прервётся, вы сможете вернуться. Преподаватель увидит проблемы с подключением.",
              )}
            </p>
            <div className="exam-notices">
              {exam.notices ||
                t(
                  "No additional instructions from your teacher.",
                  "Дополнительных инструкций от преподавателя нет.",
                )}
            </div>
            <label className="exam-check">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              {t("I have read the exam instructions", "Я прочитал инструкции к экзамену")}
            </label>
          </>
        )}
        {step === 3 && (
          <>
            <ExamMedia exam={exam} stream={stream ?? undefined} demo={demo} />
          </>
        )}
      </div>
      {closed && <p role="status">{t("This exam is closed.", "Этот экзамен закрыт.")}</p>}
      {error && (
        <p className="exam-error" role="alert">
          {error}
        </p>
      )}
      <footer className="exam-actions">
        <ExamButton onClick={() => (step ? setStep(step === 3 ? 0 : step - 1) : onClose())}>
          <ArrowLeft size={16} />
          {step ? t("Back", "Назад") : t("Close", "Закрыть")}
        </ExamButton>
        {step < 3 ? (
          <ExamButton
            className="exam-primary"
            disabled={
              closed || !stream || (step === 1 && !positioned) || (step === 2 && !acknowledged)
            }
            onClick={() => {
              if (step === 2) {
                emit("SETUP_COMPLETE");
              }
              setStep(step + 1);
            }}
          >
            {t("Continue", "Продолжить")}
            <ArrowRight size={16} />
          </ExamButton>
        ) : (
          <ExamButton className="exam-primary" onClick={onClose}>
            {t("Return to overview", "Вернуться к обзору")}
          </ExamButton>
        )}
      </footer>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Eye } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { PortalNavigationContext } from "@/hooks/use-portal-location";
import { StudentViewContext } from "@/hooks/use-student-view";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { loadStudentData, type StudentPortalData } from "@/lib/portal-api";
import type { StudentRecord } from "@/lib/portal-data";
import type { PortalLocation } from "@/lib/notifications";
import { loadCourses, type CoursePortalSnapshot } from "@/lib/course-platform/api";
import { studentViewData } from "@/lib/student-view";
import { portalRequestError } from "@/lib/request-error";
import { StudentPortalContent } from "./StudentPortal";
import { studentNav } from "./student-navigation";
import { previewData } from "@/lib/student-portal-preview";
import { ReportContent } from "./MonthlyReports";
import { WidgetBoundary } from "./WidgetBoundary";
import { Button } from "@/components/ui/button";

export function StudentView({
  student,
  snapshot,
  onClose,
}: {
  student: StudentRecord;
  snapshot: CoursePortalSnapshot | null;
  onClose: () => void;
}) {
  const { tr } = usePortalI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const { demoMode, user } = useAuth();
  const { dataVersion } = useNotifications();
  const [location, setLocation] = useState<PortalLocation>({ view: "overview" });
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const billingVisible = user?.role === "admin";
  const active = location.view ?? "overview";
  const navigation = useMemo(
    () => ({
      location,
      active,
      open: setLocation,
      setActive: (view: string) => setLocation({ view }),
    }),
    [location, active],
  );
  useEffect(() => {
    let alive = true;
    setData(null);
    setError("");
    if (demoMode) {
      const demo = previewData(student.id, student);
      setData({
        ...demo,
        classes: demo.classes.filter((cohort) => student.cohortIds.includes(cohort.id)),
      });
      return;
    }
    if (!snapshot) {
      setError("Could not load student view. Try again.");
      return;
    }
    void Promise.all([loadStudentData(student.id, true, true), loadCourses("history")])
      .then(([result, history]) => {
        if (alive && result) setData(studentViewData(result, history, student.id));
        else if (alive) setError("Could not load student view. Try again.");
      })
      .catch((failure) => {
        if (alive) setError(portalRequestError(failure, "Student portal").message);
      });
    return () => {
      alive = false;
    };
  }, [student, snapshot, demoMode, retry, dataVersion]);
  const retryLoad = () => setRetry((value) => value + 1);
  const report = data?.publishedReports?.find((item) => item.id === location.report);
  return (
    <StudentViewContext.Provider value={{ id: student.id, name: student.name, billingVisible }}>
      <PortalNavigationContext.Provider value={navigation}>
        <section aria-label={tr("Student view")}>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <Eye aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
              <div>
                <h1
                  ref={heading}
                  tabIndex={-1}
                  className="text-base font-semibold text-slate-900 outline-none"
                >
                  {tr("Student view · {name}", { name: student.name })}
                </h1>
                <p className="mt-1 max-w-2xl text-sm text-slate-600">
                  {tr(
                    billingVisible
                      ? "Read-only preview. You are still signed in to your staff account."
                      : "Read-only preview of your cohorts with this student. Only teacher-level billing info is shown.",
                  )}
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={onClose}>
              <ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />
              {tr("Back to students")}
            </Button>
          </div>
          <nav aria-label={tr("Student view navigation")} className="mb-6 flex flex-wrap gap-2">
            {studentNav
              .filter((item) => item.id !== "notifications")
              .map((item) => (
                <button
                  type="button"
                  key={item.id}
                  aria-current={active === item.id ? "page" : undefined}
                  onClick={() => setLocation({ view: item.id })}
                  className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 ${active === item.id ? "border-sky-700 bg-sky-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                >
                  {tr(item.label)}
                </button>
              ))}
          </nav>
          <WidgetBoundary
            ready={Boolean(data)}
            error={error}
            onRetry={retryLoad}
            label="Student view"
          >
            {location.report ? (
              <>
                <Button
                  variant="outline"
                  className="mb-5"
                  onClick={() => setLocation({ view: "performance", cohort: location.cohort })}
                >
                  {tr("Back")}
                </Button>
                {report ? (
                  <ReportContent report={report} />
                ) : (
                  <p>{tr("This report isn’t available.")}</p>
                )}
              </>
            ) : (
              <StudentPortalContent
                data={data}
                studentId={student.id}
                active={active}
                onNavigate={(view) => setLocation({ view })}
                status={{ ready: Boolean(data), error, onRetry: retryLoad }}
                onUpdated={retryLoad}
              />
            )}
          </WidgetBoundary>
        </section>
      </PortalNavigationContext.Provider>
    </StudentViewContext.Provider>
  );
}

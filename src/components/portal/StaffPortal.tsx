import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  CheckCircle2,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Settings2,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { discountFromPrices } from "@/lib/billing";
import {
  applyCourses,
  loadCourses,
  reviewCourses,
  type CoursePortalSnapshot,
} from "@/lib/course-platform/api";
import {
  createAttendanceSaveQueue,
  type AttendanceMark,
} from "@/lib/course-platform/attendance-save-queue";
import { emptyState, execute, preview } from "@/lib/course-platform/domain";
import { isHistoricalCorrectionError } from "@/lib/course-platform/drafts";
import { courseLanguageName } from "@/lib/course-platform/languages";
import { portalAttendance, portalClasses } from "@/lib/course-platform/portal-adapter";
import { browserTimezone } from "@/lib/course-platform/timezones";
import {
  archiveClassSubject,
  archiveManagedTeacher,
  createClassRecord,
  createClassSubject,
  createManagedAccount,
  createTeachingAssignment,
  deleteManagedAccount,
  loadStaffData,
  loadStaffHomework,
  publishAnnouncement as publishAnnouncementRecord,
  saveAttendance,
  saveHomeworkStatuses,
  saveMonthlyClasswork,
  saveStudentBilling,
  saveTeacherPaymentProfile,
  setClassStudentMembership,
  setClassTeacherMembership,
  setCohortDates,
  updateClassRecord,
  updateManagedAccount,
  updateTeachingAssignment,
  type CohortDetailsInput,
} from "@/lib/portal-api";
import {
  classTeachingAssignments,
  demoAttendanceRecords,
  demoClasses,
  demoMonthlyClasswork,
  demoStudents,
  demoTeachers,
  type AttendanceStatus,
  type ClassRecord,
  type CohortSubject,
  type LessonAttendanceRecord,
  type StudentRecord,
  type TeacherRecord,
  type TeachingAssignment,
} from "@/lib/portal-data";
import {
  createHomeworkRecords,
  createLessonEarnings,
  createStudentBilling,
  createTeacherPaymentTerms,
  formatPriceTotals,
  loadAnnouncements,
  type Announcement,
  type HomeworkStatus,
  type StudentBilling,
  type StudentBillingSaveOptions,
  type TeacherPaymentTerms,
} from "@/lib/portal-workflows";
import { GlassSpinner } from "@/components/ui/portal-glass";
import { portalRequestError } from "@/lib/request-error";
import { AnnouncementsWorkspace } from "./AnnouncementsWorkspace";
import { AttendanceLessonCancellation } from "./AttendanceLessonCancellation";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { CalendarSubscription } from "./CalendarSubscription";
import { CohortSetup } from "./CohortSetup";
import { CohortsView, CohortWorkspace } from "./CohortWorkspace";
import { useCourseActionReview } from "./CourseActionReview";
import { CourseLessonSchedule } from "./CourseLessonSchedule";
import { CoursePlatform } from "./CoursePlatform";
import { CourseEarnings } from "./CoursePortalFinance";
import { PerformanceEditor } from "./MonthlyEvaluations";
import { PaymentsWorkspace } from "./PaymentsWorkspace";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { StaffHomework } from "./StaffHomework";
import { AttendanceManager, PerformanceWorkspace } from "./StaffLearningViews";
import { StaffOverview } from "./StaffOverview";
import { StudentsView, TeachersView } from "./StaffPeopleDirectory";
import { Panel } from "./StaffPortalPrimitives";
import { useStudentGlass } from "./StudentPortalShared";
import { TeacherCohorts } from "./TeacherCohorts";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";

const AdminAnalytics = lazy(() => import("./analytics/AdminAnalytics"));

const baseNav: PortalNavItem[] = [
  { id: "overview", label: "Overview", tabLabel: "Tab: Overview", icon: LayoutDashboard },
  { id: "classes", label: "Cohorts", tabLabel: "Tab: Cohorts", icon: GraduationCap },
  { id: "attendance", label: "Attendance", tabLabel: "Tab: Attendance", icon: CheckCircle2 },
  { id: "assignments", label: "Homework", tabLabel: "Tab: Homework", icon: BookOpenCheck },
  { id: "performance", label: "Performance", tabLabel: "Tab: Performance", icon: BarChart3 },
  {
    id: "announcements",
    label: "Announcements",
    icon: Megaphone,
    widget: '[data-widget-open="announcements"]',
  },
  { id: "notifications", label: "Notifications", icon: Bell },
  {
    id: "payments",
    label: "Payments",
    tabLabel: "Tab: Payments",
    icon: WalletCards,
    widget: '[data-widget-open="payments"]',
  },
];

export function StaffPortal() {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const { user, demoMode } = useAuth();
  const role = user?.role === "admin" ? "admin" : "teacher";
  const { active, setActive } = usePortalLocation();
  const { dataVersion } = useNotifications();
  const [dataRevision, setRefreshVersion] = useState(0);
  const analyticsActive = role === "admin" && active === "analytics";
  const readScope = active === "overview" || analyticsActive ? "current" : "history";
  const readKey = `${user?.id}/${role}/${readScope}`;
  const [loadedScope, setLoadedScope] = useState<string>(demoMode ? readKey : "");
  const [courseSnapshot, setCourseSnapshot] = useState<CoursePortalSnapshot | null>(null);
  const courseSnapshotRef = useRef<CoursePortalSnapshot | null>(null);
  const attendanceRevisionRef = useRef(0);
  const [loadError, setLoadError] = useState("");
  const [portalLoading, setPortalLoading] = useState(!demoMode);
  const [hasLoaded, setHasLoaded] = useState(demoMode);
  const courseReview = useCourseActionReview(
    () => setRefreshVersion((value) => value + 1),
    courseSnapshot,
  );
  const [classes, setClasses] = useState(() => (demoMode ? demoClasses : []));
  const [students, setStudents] = useState(() => (demoMode ? demoStudents : []));
  const [teachers, setTeachers] = useState(() => (demoMode ? demoTeachers : []));
  const [attendanceRecords, setAttendanceRecords] = useState(() =>
    demoMode ? demoAttendanceRecords : [],
  );
  const [monthlyClasswork, setMonthlyClasswork] = useState(() =>
    demoMode ? demoMonthlyClasswork : [],
  );
  const [homeworkRecords, setHomeworkRecords] = useState(() =>
    demoMode ? createHomeworkRecords(demoClasses, demoStudents) : [],
  );
  const [homeworkLoading, setHomeworkLoading] = useState(!demoMode);
  const [hasLoadedHomework, setHasLoadedHomework] = useState(demoMode);
  const [homeworkError, setHomeworkError] = useState("");
  const [homeworkRetry, setHomeworkRetry] = useState(0);
  const homeworkMutationRevision = useRef(0);
  const homeworkSavedMarks = useRef(
    new Map<string, { revision: number; status: HomeworkStatus }>(),
  );
  const retryHomework = () => setHomeworkRetry((value) => value + 1);
  const [announcements, setAnnouncements] = useState<Announcement[]>(() =>
    demoMode ? loadAnnouncements() : [],
  );
  const [studentBilling, setStudentBilling] = useState(() =>
    demoMode ? createStudentBilling(demoStudents) : [],
  );
  const [teacherTerms, setTeacherTerms] = useState(() =>
    demoMode ? createTeacherPaymentTerms(demoTeachers, demoClasses) : [],
  );
  const [lessonEarnings, setLessonEarnings] = useState(() =>
    demoMode
      ? createLessonEarnings(
          demoClasses,
          demoTeachers,
          createTeacherPaymentTerms(demoTeachers, demoClasses),
        )
      : [],
  );
  const [selectedClassId, setSelectedClassId] = useState(() => (demoMode ? demoClasses[0].id : ""));
  const [classTab, setClassTab] = useState("overview");
  const [demoCohortSetup, setDemoCohortSetup] = useState(false);
  const [demoCohortEditing, setDemoCohortEditing] = useState(false);
  const attendanceBatchSaveRef = useRef<(marks: AttendanceMark[]) => Promise<void>>(async () => {});
  const [enqueueAttendance] = useState(() =>
    createAttendanceSaveQueue((marks) => attendanceBatchSaveRef.current(marks)),
  );
  useEffect(() => {
    if (demoMode || analyticsActive) return;
    // Navigation uses the loaded workspace. Saves and notification/focus refreshes
    // invalidate it through dataRevision/dataVersion without refetching on every tab.
    let alive = true;
    setLoadError("");
    setPortalLoading(true);
    // Courses supply the authoritative cohorts and attendance for both staff roles.
    Promise.all([
      loadStaffData(role === "teacher", {
        courseManaged: true,
        includeHomework: false,
        scope: readScope,
      }),
      loadCourses(readScope),
    ])
      .then(([data, snapshot]) => {
        if (!alive) return;
        if (snapshot && data) {
          if (
            snapshot.state.revision < attendanceRevisionRef.current &&
            (!courseSnapshotRef.current ||
              courseSnapshotRef.current.state.revision < attendanceRevisionRef.current)
          ) {
            setRefreshVersion((value) => value + 1);
            return;
          }
          // A reload started before an attendance commit must not undo that save.
          if (
            courseSnapshotRef.current &&
            courseSnapshotRef.current.state.revision > snapshot.state.revision
          )
            snapshot = courseSnapshotRef.current;
          courseSnapshotRef.current = snapshot;
          setCourseSnapshot(snapshot);
          data.classes = portalClasses(snapshot);
          data.attendanceRecords = portalAttendance(snapshot);
          data.students = data.students.map((student) => ({
            ...student,
            cohortIds: data.classes
              .filter((c) => c.studentIds.includes(student.id))
              .map((c) => c.id),
          }));
        }
        if (!data) return;
        setClasses(data.classes);
        setStudents(data.students);
        setTeachers(data.teachers);
        setAttendanceRecords(data.attendanceRecords);
        setMonthlyClasswork(data.monthlyClasswork);
        const loadedTerms = data.teacherTerms;
        setStudentBilling(data.studentBilling);
        setTeacherTerms(loadedTerms);
        setLessonEarnings(data.lessonEarnings);
        setAnnouncements(data.announcements);
        setHasLoaded(true);
        setLoadedScope(readKey);
      })
      .catch((error) => {
        if (!alive) return;
        const failure = portalRequestError(error, "Staff portal");
        console.error("Portal data refresh failed", failure);
        setLoadError(failure.message);
      })
      .finally(() => {
        if (alive) setPortalLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [demoMode, role, user?.id, dataVersion, dataRevision, readScope, readKey, analyticsActive]);
  useEffect(() => {
    if (demoMode || analyticsActive) return;
    let alive = true;
    const startedBeforeRevision = homeworkMutationRevision.current;
    setHomeworkLoading(true);
    setHomeworkError("");
    void loadStaffHomework(readScope)
      .then((records) => {
        if (!alive) return;
        setHomeworkRecords(
          records.map((record) => {
            const saved = homeworkSavedMarks.current.get(record.id);
            return saved && saved.revision > startedBeforeRevision
              ? { ...record, status: saved.status }
              : record;
          }),
        );
        setHasLoadedHomework(true);
      })
      .catch((error) => {
        if (alive) setHomeworkError(portalRequestError(error, "Homework").message);
      })
      .finally(() => {
        if (alive) setHomeworkLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    demoMode,
    role,
    user?.id,
    dataVersion,
    dataRevision,
    homeworkRetry,
    readScope,
    analyticsActive,
  ]);
  // Reconcile independently loaded history with the latest cohort snapshot.
  // Cancellations/enrollment changes must take effect even if homework is late.
  const workspaceHomework = useMemo(() => {
    if (demoMode || !courseSnapshot) return homeworkRecords;
    const eligible = new Set(
      attendanceRecords.map((record) => `${record.lessonId}/${record.studentId}`),
    );
    return homeworkRecords.filter((record) =>
      eligible.has(`${record.lessonId}/${record.studentId}`),
    );
  }, [demoMode, courseSnapshot, attendanceRecords, homeworkRecords]);
  useEffect(() => {
    if (!demoMode) return;
    const generated = createHomeworkRecords(classes, students);
    setHomeworkRecords((current) =>
      generated.map((record) => current.find((item) => item.id === record.id) ?? record),
    );
  }, [classes, demoMode, students]);
  const nav = useMemo(
    () =>
      role === "admin"
        ? [
            baseNav[0],
            { id: "analytics", label: "Analytics", tabLabel: "Tab: Analytics", icon: BarChart3 },
            baseNav[1],
            { id: "students", label: tr("Students"), tabLabel: "Tab: Students", icon: Users },
            { id: "teachers", label: tr("Teachers"), icon: ShieldCheck },
            ...baseNav.slice(2),
            {
              id: "cohorts",
              label: tr("Cohort management"),
              tabLabel: "Tab: Cohorts",
              icon: Settings2,
              widget: '[data-widget-open="classes"]',
            },
          ]
        : [
            baseNav[0],
            { ...baseNav[1], widget: '[data-widget-open="classes"]' },
            { id: "students", label: tr("My students"), tabLabel: "Tab: Students", icon: Users },
            ...baseNav.slice(2),
            { id: "cohorts", label: tr("My cohorts"), tabLabel: "Tab: Cohorts", icon: Settings2 },
          ],
    [role, tr],
  );
  const visibleClasses = useMemo(() => {
    if (role === "admin" || (!demoMode && courseSnapshot)) return classes;
    const teacher = teachers.find((item) => item.id === user?.id || item.name === user?.name);
    return teacher ? classes.filter((item) => item.teacherIds.includes(teacher.id)) : [];
  }, [classes, role, teachers, user?.id, user?.name, demoMode, courseSnapshot]);
  const visibleClassIds = useMemo(
    () => new Set(visibleClasses.map((item) => item.id)),
    [visibleClasses],
  );
  const visibleStudents = useMemo(
    () =>
      role === "admin"
        ? students
        : students
            .filter((item) => item.cohortIds.some((id) => visibleClassIds.has(id)))
            .map((item) => ({
              ...item,
              cohortIds: item.cohortIds.filter((id) => visibleClassIds.has(id)),
            })),
    [role, students, visibleClassIds],
  );
  const visibleAttendanceRecords = useMemo(
    () =>
      attendanceRecords.filter(
        (item) =>
          item.lessonStatus !== "cancelled" &&
          (role === "admin" || visibleClassIds.has(item.classId)),
      ),
    [attendanceRecords, role, visibleClassIds],
  );
  const createClass = async (value: CohortDetailsInput) => {
    const result = await createClassRecord(value);
    const created: ClassRecord = {
      ...value,
      id: result.id,
      studentIds: [],
      teacherIds: [],
      subjects: [],
    };
    setClasses((items) => [...items, created]);
    setSelectedClassId(result.id);
    setClassTab("overview");
    setDemoCohortEditing(true);
    setActive("cohorts");
  };
  const editClass = async (item: ClassRecord, value: CohortDetailsInput) => {
    await updateClassRecord(item.id, value);
    setClasses((items) =>
      items.map((current) => (current.id === item.id ? { ...current, ...value } : current)),
    );
  };
  const openClass = (item: ClassRecord, tab = "overview") => {
    setSelectedClassId(item.id);
    setClassTab(tab);
    setActive("class");
  };
  const setCohortStudent = async (classId: string, studentId: string, active: boolean) => {
    await setClassStudentMembership(classId, studentId, active);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              studentIds: active
                ? [...new Set([...item.studentIds, studentId])]
                : item.studentIds.filter((id) => id !== studentId),
            }
          : item,
      ),
    );
    setStudents((items) =>
      items.map((item) =>
        item.id === studentId
          ? {
              ...item,
              cohortIds: active
                ? [...new Set([...item.cohortIds, classId])]
                : item.cohortIds.filter((id) => id !== classId),
            }
          : item,
      ),
    );
  };
  const setCohortTeacher = async (classId: string, teacherId: string, active: boolean) => {
    await setClassTeacherMembership(classId, teacherId, active);
    const classRecord = classes.find((item) => item.id === classId);
    if (!active && classRecord) {
      const assignments = classTeachingAssignments(classRecord).filter(
        (assignment) => assignment.teacherId === teacherId && assignment.status === "active",
      );
      await Promise.all(
        assignments.map((assignment) =>
          updateTeachingAssignment({ ...assignment, status: "inactive" }),
        ),
      );
    }
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              teacherIds: active
                ? [...new Set([...item.teacherIds, teacherId])]
                : item.teacherIds.filter((id) => id !== teacherId),
              subjects: active
                ? item.subjects
                : item.subjects.map((subject) => ({
                    ...subject,
                    assignments: subject.assignments.map((assignment) =>
                      assignment.teacherId === teacherId
                        ? { ...assignment, status: "inactive" }
                        : assignment,
                    ),
                  })),
            }
          : item,
      ),
    );
    setTeachers((items) =>
      items.map((item) => {
        if (item.id !== teacherId) return item;
        const cohortIds = active
          ? [...new Set([...item.cohortIds, classId])]
          : item.cohortIds.filter((id) => id !== classId);
        return { ...item, cohortIds, classCount: cohortIds.length };
      }),
    );
    if (active) {
      setTeacherTerms((items) =>
        items.map((terms) =>
          terms.teacherId === teacherId
            ? {
                ...terms,
                cohortRates: {
                  ...terms.cohortRates,
                  [classId]: terms.cohortRates[classId] ?? { amount: 0, currency: "USD" },
                },
              }
            : terms,
        ),
      );
    }
  };
  const addCohortSubject = async (classId: string, subject: CohortSubject) => {
    await createClassSubject(classId, subject);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId ? { ...item, subjects: [...item.subjects, subject] } : item,
      ),
    );
  };
  const removeCohortSubject = async (classId: string, subjectId: string) => {
    await archiveClassSubject(subjectId);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? { ...item, subjects: item.subjects.filter((subject) => subject.id !== subjectId) }
          : item,
      ),
    );
    toast.success(tr("Subject removed from this cohort"));
  };
  const addCohortAssignment = async (
    classId: string,
    subjectId: string,
    assignment: TeachingAssignment,
  ) => {
    await createTeachingAssignment(subjectId, assignment);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? { ...subject, assignments: [...subject.assignments, assignment] }
                  : subject,
              ),
            }
          : item,
      ),
    );
  };
  const removeCohortAssignment = async (
    classId: string,
    subjectId: string,
    assignment: TeachingAssignment,
  ) => {
    await updateTeachingAssignment({ ...assignment, status: "inactive" });
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? {
                      ...subject,
                      assignments: subject.assignments.map((current) =>
                        current.id === assignment.id ? { ...current, status: "inactive" } : current,
                      ),
                    }
                  : subject,
              ),
            }
          : item,
      ),
    );
    toast.success(tr("Teaching assignment ended. Past records stay in history."));
  };
  attendanceBatchSaveRef.current = async (marks) => {
    const { lessonId } = marks[0];
    const record = attendanceRecords.find((item) => item.lessonId === lessonId);
    const classRecord = classes.find((item) => item.id === record?.classId);
    if (classRecord?.engineId) {
      // Preview/apply already load authoritative state on the server. The local
      // snapshot is only needed to resolve stable lesson/course identities.
      const snapshot = courseSnapshotRef.current;
      if (!snapshot)
        throw new Error(tr("This lesson is out of date. Refresh the page and try again."));
      const lesson = snapshot.state.sessions.find(
        (item) =>
          item.courseId === classRecord.engineId && snapshot.identities[item.id] === lessonId,
      );
      if (!lesson)
        throw new Error(tr("This lesson is out of date. Refresh the page and try again."));
      let commands = marks.map(({ studentId, status }) => ({
        id: crypto.randomUUID(),
        type: "session.attendance",
        courseId: lesson.courseId,
        reason: `${students.find((student) => student.id === studentId)?.name ?? "Student"}: ${status}`,
        data: {
          id: lesson.id,
          studentId,
          status,
          ...(lesson.startsAt <= new Date().toISOString() ? { historical: true } : {}),
        },
      }));
      let review;
      try {
        review = await reviewCourses(commands);
      } catch (error) {
        if (
          commands.every((command) => command.data.historical) ||
          !isHistoricalCorrectionError(error)
        )
          throw error;
        commands = commands.map((command) => ({
          ...command,
          data: { ...command.data, historical: true },
        }));
        review = await reviewCourses(commands);
      }
      const result = await applyCourses(commands, review.token, false);
      attendanceRevisionRef.current = Math.max(
        attendanceRevisionRef.current,
        result.state.revision,
      );
      const nextSnapshot = { ...snapshot, state: result.state, balances: result.balances };
      // Concurrent course changes can introduce identities absent from the
      // cached snapshot. Reload those mappings only when they are needed.
      if (
        result.state.courses.some(
          (course) =>
            !snapshot.identities[course.id] ||
            course.subjects.some((subject) => !snapshot.identities[`${course.id}/${subject.id}`]),
        ) ||
        result.state.sessions.some((session) => !snapshot.identities[session.id])
      ) {
        // The save succeeded. Refresh new mappings in the background so a
        // failed refresh cannot incorrectly roll back the saved mark in the UI.
        setRefreshVersion((value) => value + 1);
        const savedLesson = result.state.sessions.find((session) => session.id === lesson.id)!;
        setAttendanceRecords((records) =>
          records.map((record) =>
            record.lessonId === lessonId
              ? {
                  ...record,
                  status: savedLesson.attendance?.[record.studentId]?.status ?? null,
                  lessonStatus: savedLesson.status === "delivered" ? "completed" : "scheduled",
                }
              : record,
          ),
        );
        return;
      }
      if (
        !courseSnapshotRef.current ||
        nextSnapshot.state.revision >= courseSnapshotRef.current.state.revision
      )
        courseSnapshotRef.current = nextSnapshot;
      const latestSnapshot = courseSnapshotRef.current;
      setCourseSnapshot(latestSnapshot);
      setClasses(portalClasses(latestSnapshot));
      setAttendanceRecords(portalAttendance(latestSnapshot));
      return;
    }
    const statuses = Object.fromEntries(marks.map((mark) => [mark.studentId, mark.status]));
    await saveAttendance(lessonId, statuses, user!.id);
    // Legacy cohorts do not return financial state with their attendance write.
    if (!demoMode) setRefreshVersion((value) => value + 1);
    setAttendanceRecords((records) =>
      records.map((record) =>
        record.lessonId === lessonId && statuses[record.studentId]
          ? { ...record, status: statuses[record.studentId] }
          : record,
      ),
    );
  };
  const renderAttendanceLessonActions = (record: LessonAttendanceRecord, disabled: boolean) => {
    const cohort = visibleClasses.find((item) => item.id === record.classId);
    if (demoMode || !cohort) return null;
    return (
      <AttendanceLessonCancellation
        key={record.lessonId}
        record={record}
        cohort={cohort}
        teachers={teachers}
        snapshot={courseSnapshot}
        canManage={role === "admin"}
        disabled={disabled}
        onReview={courseReview.run}
        onSaved={() => setRefreshVersion((value) => value + 1)}
      />
    );
  };
  const saveLessonAttendance = (lessonId: string, studentId: string, status: AttendanceStatus) =>
    enqueueAttendance({ lessonId, studentId, status });
  const saveClassworkScore = async (
    classId: string,
    subjectId: string,
    studentId: string,
    month: string,
    score: number,
    note: string,
    submit: boolean,
  ) => {
    await saveMonthlyClasswork(classId, subjectId, studentId, month, score, user!.id, note, submit);
    setMonthlyClasswork((records) => [
      ...records.filter(
        (record) =>
          !(
            record.classId === classId &&
            record.subjectId === subjectId &&
            record.studentId === studentId &&
            record.month === month
          ),
      ),
      {
        classId,
        subjectId,
        studentId,
        month,
        score,
        note,
        submittedAt: submit ? new Date().toISOString() : null,
      },
    ]);
  };
  const createStudent = async (value: { name: string; email: string; password: string }) => {
    const result = await createManagedAccount({
      role: "student",
      fullName: value.name,
      email: value.email,
      password: value.password,
    });
    setStudents((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        cohortIds: [],
        level: "—",
        paidThrough: tr("Not set"),
        status: "active",
      },
    ]);
    setStudentBilling((items) => [
      ...items,
      {
        studentId: result.id,
        defaultLessonPrice: 0,
        discountedLessonPrice: 0,
        currency: "USD",
        discountPercent: 0,
        paidThrough: "",
        status: "not_set",
      },
    ]);
  };
  const createTeacher = async (value: { name: string; email: string; password: string }) => {
    const result = await createManagedAccount({
      role: "teacher",
      fullName: value.name,
      email: value.email,
      password: value.password,
    });
    setTeachers((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        cohortIds: [],
        classCount: 0,
        status: "active",
      },
    ]);
    setTeacherTerms((items) => [
      ...items,
      {
        teacherId: result.id,
        cohortRates: {},
        nextPayDate: "2026-09-30",
        status: "active",
      },
    ]);
  };
  const editStudent = async (
    item: StudentRecord,
    value: {
      name: string;
      email?: string;
      password?: string;
      status?: StudentRecord["status"];
    },
  ) => {
    const email = value.email ?? item.email;
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email,
      password: value.password || undefined,
      status: value.status ?? item.status,
    });
    setStudents((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email,
              status: value.status ?? current.status,
            }
          : current,
      ),
    );
  };
  const editTeacher = async (
    item: TeacherRecord,
    value: {
      name: string;
      email: string;
      password?: string;
      status?: TeacherRecord["status"];
    },
  ) => {
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email: value.email,
      password: value.password || undefined,
      status: value.status ?? item.status,
    });
    setTeachers((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email: value.email,
              status: value.status ?? current.status,
            }
          : current,
      ),
    );
    if (value.status) {
      setTeacherTerms((items) =>
        items.map((terms) =>
          terms.teacherId === item.id
            ? { ...terms, status: value.status === "active" ? "active" : "on_hold" }
            : terms,
        ),
      );
    }
  };
  const deleteStudent = async (item: StudentRecord) => {
    await deleteManagedAccount(item.id);
    setStudents((items) => items.filter((student) => student.id !== item.id));
    setClasses((items) =>
      items.map((classRecord) => ({
        ...classRecord,
        studentIds: classRecord.studentIds.filter((studentId) => studentId !== item.id),
      })),
    );
    setStudentBilling((items) => items.filter((account) => account.studentId !== item.id));
    setAttendanceRecords((items) => items.filter((record) => record.studentId !== item.id));
    setMonthlyClasswork((items) => items.filter((record) => record.studentId !== item.id));
    setHomeworkRecords((items) => items.filter((record) => record.studentId !== item.id));
  };
  const archiveTeacher = async (item: TeacherRecord) => {
    await archiveManagedTeacher(item.id);
    setTeachers((items) => items.filter((teacher) => teacher.id !== item.id));
    setTeacherTerms((items) => items.filter((terms) => terms.teacherId !== item.id));
  };
  const changeHomework = async (recordIds: string[], status: HomeworkStatus) => {
    const targets = new Set(recordIds);
    const changedRecords = homeworkRecords
      .filter((record) => targets.has(record.id))
      .map((record) => ({ ...record, status }));
    await saveHomeworkStatuses(changedRecords, user!.id);
    const revision = ++homeworkMutationRevision.current;
    for (const record of changedRecords)
      homeworkSavedMarks.current.set(record.id, { revision, status });
    setHomeworkRecords((records) =>
      records.map((record) => (targets.has(record.id) ? { ...record, status } : record)),
    );
  };
  const publishAnnouncement = async (announcement: Announcement) => {
    await publishAnnouncementRecord(announcement, user!.id);
    setAnnouncements((items) => [announcement, ...items]);
  };
  const updateTeacherTerms = async (nextTerms: TeacherPaymentTerms) => {
    await saveTeacherPaymentProfile(nextTerms);
    setRefreshVersion((value) => value + 1);
    setTeacherTerms((items) =>
      items.map((item) => (item.teacherId === nextTerms.teacherId ? nextTerms : item)),
    );
    setLessonEarnings((items) =>
      items.map((item) =>
        item.teacherId === nextTerms.teacherId && item.status === "scheduled"
          ? {
              ...item,
              amount:
                Math.round(
                  (nextTerms.cohortRates[item.classId]?.amount ?? 0) *
                    (item.durationMinutes / 60) *
                    100,
                ) / 100,
              currency: nextTerms.cohortRates[item.classId]?.currency ?? item.currency,
            }
          : item,
      ),
    );
  };
  const updateStudentBilling = async (
    nextBilling: StudentBilling,
    options?: StudentBillingSaveOptions,
  ) => {
    nextBilling = await saveStudentBilling(nextBilling, options);
    setRefreshVersion((value) => value + 1);
    setStudentBilling((items) =>
      items.map((item) =>
        item.studentId === nextBilling.studentId && item.classId === nextBilling.classId
          ? nextBilling
          : item,
      ),
    );
    setStudents((items) =>
      items.map((item) =>
        item.id === nextBilling.studentId
          ? {
              ...item,
              paidThrough: item.cohortIds.length > 1 ? tr("By cohort") : nextBilling.paidThrough,
            }
          : item,
      ),
    );
  };
  const selectedClass =
    visibleClasses.find((item) => item.id === selectedClassId) ?? visibleClasses[0];
  const retryWorkspace = () => setRefreshVersion((value) => value + 1);
  const workspaceStatus: WidgetStatus = {
    ready: hasLoaded && (demoMode || loadedScope === readKey),
    error: portalLoading ? undefined : loadError,
    onRetry: retryWorkspace,
  };
  const content = analyticsActive ? (
    <Suspense
      fallback={
        glass ? (
          <div
            role="status"
            className="portal-card flex items-center gap-3 rounded-[22px] p-6 text-sm text-slate-600"
          >
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>{tr("Opening analytics…")}</span>
          </div>
        ) : (
          <div role="status" className="p-6 text-sm text-slate-600">
            {tr("Opening analytics…")}
          </div>
        )
      }
    >
      <AdminAnalytics key={user?.id} demoMode={demoMode} onNavigate={setActive} />
    </Suspense>
  ) : demoMode && active === "cohorts" && demoCohortSetup && role === "admin" ? (
    <CohortSetup
      students={students}
      teachers={teachers}
      timezone={browserTimezone()}
      onClose={() => setDemoCohortSetup(false)}
      onAccountCreated={(person) =>
        setStudents((items) => [
          ...items,
          {
            id: person.id,
            name: person.name,
            email: person.email ?? "",
            status: "active",
            cohortIds: [],
            level: "—",
            paidThrough: "Not set",
          },
        ])
      }
      onReview={async (commands) => {
        const { next: _next, ...review } = preview(
          emptyState(),
          commands,
          { id: user!.id, role: "admin", active: true },
          new Date().toISOString(),
        );
        return { ...review, token: "preview-only" };
      }}
      onSave={async (commands, review, _acknowledged, draft) => {
        const state = execute(
          emptyState(),
          commands,
          { id: user!.id, role: "admin", active: true },
          review.at,
          0,
        );
        const course = state.courses[0];
        const created: ClassRecord = {
          id: course.id,
          name: course.name,
          term: "",
          startsOn: course.start,
          endsOn: course.end ?? "",
          status: course.status,
          language: courseLanguageName(course.languageCode),
          level: course.level ?? "",
          color: course.color ?? "#74a9d8",
          studentIds: draft.students.map((student) => student.id),
          teacherIds: [...new Set(draft.timetables.flatMap((t) => t.teachers))],
          hasSchedulePlan: state.plans.length > 0,
          subjects: course.subjects.map((subject) => ({
            ...subject,
            color: course.color ?? "#74a9d8",
            assignments: [
              ...new Set(
                state.plans.filter((p) => p.subjectId === subject.id).flatMap((p) => p.teachers),
              ),
            ].map((id) => ({
              id: `${subject.id}/${id}`,
              teacherId: id,
              hourlyRate: Number(draft.rates[id]?.amount || 0),
              status: "active" as const,
            })),
            scheduleSlots: state.plans
              .filter((p) => p.subjectId === subject.id)
              .flatMap((p) =>
                p.days.map((day) => ({
                  id: `${p.id}/${day}`,
                  subjectId: subject.id,
                  dayOfWeek: day,
                  startTime: p.time,
                  durationMinutes: p.minutes,
                  timezone: p.timezone,
                  repeatWeeks: p.every,
                })),
              ),
          })),
        };
        setClasses((items) => [...items, created]);
        setStudents((items) =>
          items.map((item) =>
            draft.students.some((s) => s.id === item.id)
              ? {
                  ...item,
                  cohortIds: [...item.cohortIds, course.id],
                  level: course.level || item.level,
                }
              : item,
          ),
        );
        setTeachers((items) =>
          items.map((item) =>
            created.teacherIds.includes(item.id)
              ? {
                  ...item,
                  cohortIds: [...item.cohortIds, course.id],
                  classCount: item.classCount + 1,
                }
              : item,
          ),
        );
        setStudentBilling((items) => [
          ...items,
          ...draft.students.map((student) => {
            const price = Number(student.amount.trim() || draft.amount);
            const balance = review.after.find(
              (a) => a.studentId === student.id && a.courseId === course.id,
            );
            return {
              classId: course.id,
              className: course.name,
              studentId: student.id,
              defaultLessonPrice: Number(draft.amount),
              discountedLessonPrice: price,
              discountPercent: discountFromPrices(Number(draft.amount), price),
              currency: draft.currency,
              paidThrough: balance?.paidThrough ?? "",
              status: balance?.status ?? "not_set",
            };
          }),
        ]);
        const identities = Object.fromEntries(
          [
            course.id,
            ...course.subjects.map((s) => `${course.id}/${s.id}`),
            ...state.sessions.map((s) => s.id),
          ].map((id) => [id, id]),
        );
        setAttendanceRecords((items) => [
          ...items,
          ...portalAttendance({
            state,
            balances: review.after,
            now: review.at,
            identities,
            people: draft.students.map((s) => ({ ...s, role: "student" })),
          }),
        ]);
        setTeacherTerms((items) =>
          items.map((terms) => {
            const rate = draft.rates[terms.teacherId];
            return rate?.amount.trim()
              ? {
                  ...terms,
                  cohortRates: {
                    ...terms.cohortRates,
                    [course.id]: { amount: Number(rate.amount), currency: rate.currency },
                  },
                }
              : terms;
          }),
        );
        setSelectedClassId(course.id);
        setClassTab("overview");
        setDemoCohortEditing(true);
        setActive("cohorts");
        setDemoCohortSetup(false);
        toast.success(tr("Cohort created in preview mode"));
      }}
    />
  ) : role === "teacher" && active === "cohorts" ? (
    <TeacherCohorts
      key={user?.id}
      demoMode={demoMode}
      demoStudents={students}
      onChanged={() => setRefreshVersion((value) => value + 1)}
    />
  ) : !demoMode && role === "admin" && active === "cohorts" ? (
    <CoursePlatform view={active} students={students} teachers={teachers} />
  ) : active === "overview" ? (
    <StaffOverview
      status={workspaceStatus}
      role={role}
      courseSnapshot={courseSnapshot}
      students={visibleStudents}
      classes={visibleClasses}
      pendingPayment={
        courseSnapshot
          ? "View earnings"
          : formatPriceTotals(
              lessonEarnings
                .filter((earning) => {
                  if (earning.status !== "earned") return false;
                  if (role === "admin") return true;
                  const teacher = teachers.find((item) => item.name === user?.name);
                  return earning.teacherId === teacher?.id;
                })
                .map((earning) => ({ amount: earning.amount, currency: earning.currency })),
              intlLocale,
            )
      }
      attendanceRecords={visibleAttendanceRecords}
      classworkRecords={monthlyClasswork}
      homeworkRecords={workspaceHomework.filter((record) => visibleClassIds.has(record.classId))}
      homeworkLoading={homeworkLoading}
      homeworkError={homeworkError}
      onRetryHomework={retryHomework}
      announcements={announcements}
      navigate={setActive}
      openClass={openClass}
    />
  ) : active === "classes" || (active === "cohorts" && role === "admin" && !demoCohortEditing) ? (
    <CohortsView
      role={role}
      canManage={role === "admin" && active === "cohorts"}
      classes={visibleClasses}
      teachers={teachers}
      onCreate={createClass}
      onSetup={() => setDemoCohortSetup(true)}
      onOpen={(cohort) => {
        if (active === "cohorts") {
          setSelectedClassId(cohort.id);
          setClassTab("overview");
          setDemoCohortEditing(true);
        } else {
          openClass(cohort);
        }
      }}
    />
  ) : active === "students" ? (
    <StudentsView
      role={role}
      courseSnapshot={courseSnapshot}
      students={
        demoMode
          ? visibleStudents
          : visibleStudents.map((student) => ({
              ...student,
              paidThrough: tr("See cohort billing"),
            }))
      }
      classes={visibleClasses}
      onCreate={createStudent}
      onEdit={editStudent}
      onDelete={deleteStudent}
    />
  ) : active === "teachers" && role === "admin" ? (
    <TeachersView
      teachers={teachers}
      classes={classes}
      onCreate={createTeacher}
      onEdit={editTeacher}
      onArchive={archiveTeacher}
    />
  ) : active === "attendance" ? (
    <AttendanceManager
      records={visibleAttendanceRecords}
      onSave={saveLessonAttendance}
      renderLessonActions={renderAttendanceLessonActions}
      calendarAction={
        role === "teacher" ? <CalendarSubscription key={user?.id ?? "preview"} /> : undefined
      }
    />
  ) : active === "assignments" ? (
    <StaffHomework
      loading={homeworkLoading}
      hasLoaded={hasLoadedHomework}
      error={homeworkError}
      onRetry={retryHomework}
      classes={visibleClasses}
      records={workspaceHomework.filter((record) => visibleClassIds.has(record.classId))}
      onChange={changeHomework}
    />
  ) : active === "performance" ? (
    <PerformanceWorkspace
      classes={visibleClasses}
      students={visibleStudents}
      records={monthlyClasswork}
      onSave={saveClassworkScore}
    />
  ) : active === "payments" && courseSnapshot ? (
    <CourseEarnings snapshot={courseSnapshot} role={role} />
  ) : active === "payments" ? (
    <PaymentsWorkspace
      role={role}
      currentTeacherId={role === "teacher" ? user?.id : undefined}
      classes={classes}
      teachers={teachers}
      students={students}
      terms={teacherTerms}
      earnings={lessonEarnings}
      billing={studentBilling}
      onUpdateTeacherTerms={updateTeacherTerms}
      onUpdateStudentBilling={updateStudentBilling}
      onBillingRefresh={(account) => {
        setStudentBilling((items) =>
          items.map((item) =>
            item.studentId === account.studentId && item.classId === account.classId
              ? account
              : item,
          ),
        );
        setStudents((items) =>
          items.map((item) =>
            item.id === account.studentId
              ? {
                  ...item,
                  paidThrough:
                    item.cohortIds.length > 1
                      ? tr("By cohort")
                      : account.paidThrough || tr("Not set"),
                }
              : item,
          ),
        );
      }}
    />
  ) : (active === "class" ||
      (demoMode && role === "admin" && active === "cohorts" && demoCohortEditing)) &&
    selectedClass ? (
    <CohortWorkspace
      role={role}
      canManage={role === "admin" && active === "cohorts"}
      cohort={selectedClass}
      teachers={teachers}
      students={role === "admin" ? students : visibleStudents}
      tab={classTab}
      onTab={setClassTab}
      onBack={() => {
        if (active === "cohorts") setDemoCohortEditing(false);
        else setActive("classes");
      }}
      onUpdateDetails={(value) => editClass(selectedClass, value)}
      onUpdateDates={async (startsOn, endsOn) => {
        await setCohortDates(selectedClass.id, startsOn, endsOn);
        setClasses((items) =>
          items.map((item) =>
            item.id === selectedClass.id ? { ...item, startsOn, endsOn } : item,
          ),
        );
        setRefreshVersion((value) => value + 1);
      }}
      onSetStudent={(studentId, isActive) =>
        setCohortStudent(selectedClass.id, studentId, isActive)
      }
      onSetTeacher={(teacherId, isActive) =>
        setCohortTeacher(selectedClass.id, teacherId, isActive)
      }
      onAddSubject={(subject) => addCohortSubject(selectedClass.id, subject)}
      onRemoveSubject={(subjectId) => removeCohortSubject(selectedClass.id, subjectId)}
      onAddAssignment={(subjectId, assignment) =>
        addCohortAssignment(selectedClass.id, subjectId, assignment)
      }
      onRemoveAssignment={(subjectId, assignment) =>
        removeCohortAssignment(selectedClass.id, subjectId, assignment)
      }
      onScheduleChanged={() => setRefreshVersion((value) => value + 1)}
      schedule={
        courseSnapshot && selectedClass.engineId ? (
          <CourseLessonSchedule
            key={selectedClass.id}
            snapshot={courseSnapshot}
            courseId={selectedClass.engineId}
            onReview={courseReview.run}
          />
        ) : undefined
      }
      attendance={
        visibleAttendanceRecords.some((record) => record.classId === selectedClass.id) ? (
          <AttendanceManager
            records={visibleAttendanceRecords.filter(
              (record) => record.classId === selectedClass.id,
            )}
            onSave={saveLessonAttendance}
            renderLessonActions={renderAttendanceLessonActions}
            embedded
          />
        ) : (
          <Panel>
            <p className="text-sm font-semibold">{tr("No scheduled lessons yet")}</p>
            <p className="mt-2 text-sm text-slate-500">
              {tr("Add cohort dates and weekly lessons to see the attendance schedule.")}
            </p>
          </Panel>
        )
      }
      homework={
        <StaffHomework
          loading={homeworkLoading}
          hasLoaded={hasLoadedHomework}
          error={homeworkError}
          onRetry={retryHomework}
          classes={[selectedClass]}
          records={workspaceHomework.filter((record) => record.classId === selectedClass.id)}
          onChange={changeHomework}
          embedded
        />
      }
      performance={
        <PerformanceEditor
          classRecord={selectedClass}
          students={visibleStudents.filter((student) =>
            student.cohortIds.includes(selectedClass.id),
          )}
          records={monthlyClasswork}
          onSave={(subjectId, studentId, month, score, note, submit) =>
            saveClassworkScore(selectedClass.id, subjectId, studentId, month, score, note, submit)
          }
        />
      }
    />
  ) : (
    <AnnouncementsWorkspace
      role={role}
      author={user?.name ?? "Aura team"}
      classes={visibleClasses}
      announcements={announcements}
      onPublish={publishAnnouncement}
    />
  );
  return (
    <PortalShell
      active={active === "class" ? "classes" : active}
      motionKey={active === "class" ? `${selectedClass?.id}:${classTab}` : undefined}
      onNavigate={(view, options) => {
        setDemoCohortSetup(false);
        setDemoCohortEditing(false);
        setActive(view, options);
      }}
      nav={nav}
    >
      {!analyticsActive && loadError && hasLoaded && (
        <BackgroundRefreshNotice error={loadError} onRetry={retryWorkspace} />
      )}
      {active === "overview" || analyticsActive ? (
        content
      ) : (
        <WidgetBoundary
          {...workspaceStatus}
          label={nav.find((item) => item.id === active)?.label ?? "Cohorts"}
        >
          {content}
        </WidgetBoundary>
      )}
      {courseReview.dialog}
    </PortalShell>
  );
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { demoClasses, demoStudents, demoTeachers, demoAttendanceRecords } from "./portal-data.ts";
import {
  followUpStudents,
  studentDirectory,
  studentLessons,
  teacherDirectory,
} from "./staff-directory.ts";
import type { HomeworkRecord } from "./portal-workflows.ts";

const now = Date.parse("2026-09-15T00:00Z");
const lesson = demoAttendanceRecords[0];
const cohort = demoClasses.find((c) => c.id === lesson.classId)!;
const mark: HomeworkRecord = {
  ...lesson,
  id: "mark",
  subjectId: cohort.subjects[0].id,
  subjectName: lesson.lessonTitle,
  status: "poor",
};

test("a student's history joins only their visible lessons, excludes cancellations and orders the upcoming schedule", () => {
  const { past, upcoming } = studentLessons(
    lesson.studentId,
    [cohort],
    [
      lesson,
      { ...lesson, studentId: "someone else" },
      { ...lesson, classId: "private" },
      { ...lesson, lessonId: "cancelled", lessonStatus: "cancelled" },
      { ...lesson, lessonId: "later", startsAt: "2026-09-18T10:00Z" },
      { ...lesson, lessonId: "next", startsAt: "2026-09-16T10:00Z" },
    ],
    [
      mark,
      { ...mark, studentId: "someone else", status: "completed" },
      { ...mark, lessonId: "orphan" },
    ],
    now,
  );
  assert.deepEqual(
    past.map((r) => [r.lessonId, r.homework]),
    [[lesson.lessonId, "poor"]],
  );
  assert.deepEqual(
    upcoming.map((r) => r.lessonId),
    ["next", "later"],
  );
  assert.equal(
    studentLessons(lesson.studentId, [cohort], [], [mark], now, true).past[0].homework,
    "poor",
  );
});

test("follow-up filters use only the last 30 days in the selected cohorts and respect disabled homework", () => {
  const absent = { ...lesson, status: "absent" as const };
  const matches = followUpStudents(
    "absent",
    [cohort],
    [
      absent,
      { ...absent, studentId: "outside", classId: "other" },
      { ...absent, studentId: "old", startsAt: "2026-08-01T00:00Z" },
      { ...absent, studentId: "late", status: "late" },
      { ...absent, studentId: "cancelled", lessonStatus: "cancelled" },
    ],
    [],
    now,
  );
  assert.deepEqual(matches, new Set([lesson.studentId]));
  const records: HomeworkRecord[] = [
    mark,
    { ...mark, studentId: "open", status: "incomplete" },
    { ...mark, studentId: "done", status: "completed" },
    { ...mark, studentId: "future", startsAt: "2026-09-17T00:00Z" },
  ];
  assert.deepEqual(
    followUpStudents("homework", [cohort], [], records, now),
    new Set([mark.studentId, "open"]),
  );
  const disabled = {
    ...cohort,
    learningFeatures: { classwork: true, attendance: true, exams: true, homework: false },
  };
  assert.equal(followUpStudents("homework", [disabled], [], records, now)?.size, 0);
  assert.equal(
    studentLessons(lesson.studentId, [disabled], [lesson], records, now).past[0].homework,
    undefined,
  );
});

test("rosters search visible cohort and subject assignments, including assignments beyond the first three", () => {
  const teacher = demoTeachers[0];
  const classes = Array.from({ length: 5 }, (_, i) => ({
    ...cohort,
    id: String(i),
    name: "Cohort " + i,
    teacherIds: [teacher.id],
    subjects: [
      {
        ...cohort.subjects[0],
        name: "Subject " + i,
        assignments: [
          { id: String(i), teacherId: teacher.id, status: "active" as const, hourlyRate: 0 },
        ],
      },
    ],
  }));
  const [entry] = teacherDirectory([teacher], classes, null);
  assert.equal(entry.cohorts.length, 5);
  assert.ok(entry.search.includes("subject 4"));
  const [student] = studentDirectory([{ ...demoStudents[0], cohortIds: ["4", "other"] }], classes);
  assert.equal(student.cohorts.length, 1);
  assert.ok(student.search.includes("cohort 4"));
  assert.deepEqual(student.totals, []);
});

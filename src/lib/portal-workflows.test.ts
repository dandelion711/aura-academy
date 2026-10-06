import test from "node:test";
import assert from "node:assert/strict";
import {
  createHomeworkRecords,
  createLessonEarnings,
  createStudentBilling,
} from "./portal-workflows.ts";
import type { ClassRecord, StudentRecord, TeacherRecord } from "./portal-data.ts";

test("preview billing coverage dates remain calendar dates for every viewer", () => {
  const students = [
    { id: "student", cohortIds: ["course"], paidThrough: "2026-10-06" },
  ] as StudentRecord[];
  assert.equal(createStudentBilling(students)[0].paidThrough, "2026-10-06");
});

test("preview homework and earnings save the same course instant across viewer timezones", () => {
  const classes = [
    {
      id: "course",
      subjects: [
        {
          id: "subject",
          name: "Speaking",
          assignments: [
            { id: "assignment", teacherId: "teacher", hourlyRate: 10, status: "active" },
          ],
          scheduleSlots: [
            {
              id: "slot",
              dayOfWeek: 2,
              startTime: "00:30",
              timezone: "Asia/Dubai",
              durationMinutes: 60,
            },
          ],
        },
      ],
    },
  ] as ClassRecord[];
  const students = [{ id: "student", name: "Student", cohortIds: ["course"] }] as StudentRecord[];
  const teachers = [{ id: "teacher" }] as TeacherRecord[];
  const now = new Date("2026-10-05T20:00:00Z");
  const homework = createHomeworkRecords(classes, students, now);
  const earnings = createLessonEarnings(classes, teachers, [], now);
  assert.equal(homework[0].startsAt, "2026-10-05T20:30:00.000Z");
  assert.equal(earnings[0].startsAt, homework[0].startsAt);
  assert.equal(earnings[0].status, "scheduled");
  assert.ok([...homework, ...earnings].every((item) => item.startsAt.endsWith("Z")));
});

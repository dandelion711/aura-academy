import test from "node:test";
import assert from "node:assert/strict";
import { notificationBody, notificationTitle } from "./notification-presentation.ts";
import { loadPortalCatalog } from "../i18n/portal-messages.ts";

await Promise.all([loadPortalCatalog("ru"), loadPortalCatalog("zh")]);

test("homework notifications convert both lesson day and clock time for each student", () => {
  const item = {
    kind: "homework",
    title: "Homework",
    body: "Speaking",
    target: {
      lesson_starts_at: "2026-10-06T00:30:00+04:00",
      lesson_subject: "Speaking",
      homework_status: "incomplete",
    },
  };
  assert.equal(notificationTitle(item, "en-GB"), "Homework marked incomplete");
  assert.equal(notificationTitle(item, "ru-RU"), "Домашнее задание не выполнено");
  assert.equal(notificationTitle(item, "zh-CN"), "作业标记为未完成");
  assert.match(notificationBody(item, "en-GB", "America/Los_Angeles"), /5 Oct 2026.*13:30/);
  assert.match(notificationBody(item, "en-GB", "Asia/Tokyo"), /6 Oct 2026.*05:30/);
  assert.match(notificationBody(item, "ru-RU", "Asia/Tokyo"), /2026.*05:30/);
});

test("homework notifications localize poor and not_assigned titles", () => {
  assert.equal(
    notificationTitle(
      { kind: "homework", title: "Fallback", target: { homework_status: "poor" } },
      "en-GB",
    ),
    "Homework needs improvement",
  );
  assert.equal(
    notificationTitle(
      { kind: "homework", title: "Fallback", target: { homework_status: "not_assigned" } },
      "zh-CN",
    ),
    "未布置作业",
  );
});

test("homework notifications use occurrence-date daylight saving", () => {
  const item = {
    kind: "homework",
    body: "Speaking",
    target: { lesson_starts_at: "2026-01-09T12:00:00Z" },
  };
  assert.match(notificationBody(item, "en-GB", "Europe/Berlin"), /13:00/);
  item.target.lesson_starts_at = "2026-07-10T12:00:00Z";
  assert.match(notificationBody(item, "en-GB", "Europe/Berlin"), /14:00/);
});

test("legacy notifications and invalid or ambiguous timestamps preserve their message", () => {
  for (const instant of [undefined, "invalid", "2026-10-06T00:30:00"]) {
    const item = {
      kind: "homework",
      title: "Original title",
      body: "Original message",
      target: { lesson_starts_at: instant },
    };
    assert.equal(notificationTitle(item, "en-GB"), "Original title");
    assert.equal(notificationBody(item, "en-GB", "Asia/Tokyo"), item.body);
  }
  assert.equal(
    notificationBody({ kind: "announcement", body: "News", target: {} }, "en-GB"),
    "News",
  );
  assert.equal(
    notificationTitle({ kind: "announcement", title: "School News", target: {} }, "ru-RU"),
    "School News",
  );
});

test("teacher evaluation notifications localize the exam and keep the course name", () => {
  const item = {
    kind: "teacher_evaluation",
    title: "Teacher evaluation",
    body: "Server fallback",
    target: { evaluation: "midterm", course_name: "Chinese B2" },
  };
  assert.equal(notificationTitle(item, "en-GB"), "Teacher evaluation");
  assert.equal(notificationTitle(item, "ru-RU"), "Оценка преподавателя");
  assert.equal(
    notificationBody(item, "en-GB"),
    "Chinese B2 · Midterm exam. Complete the teacher evaluation to view your result.",
  );
  assert.equal(
    notificationBody({ ...item, target: { ...item.target, evaluation: "final" } }, "ru-RU"),
    "Chinese B2 · Итоговый экзамен. Заполните оценку преподавателя, чтобы увидеть результат.",
  );
  assert.equal(
    notificationBody({ kind: "teacher_evaluation", body: "Legacy text", target: {} }, "en-GB"),
    "Legacy text",
  );
});

test("monthly report notifications localize published, updated, and withdrawn states", () => {
  const published = {
    kind: "monthly_report",
    title: "Fallback",
    body: "Fallback body",
    target: { course_name: "HSK 4", month: "2026-03", subject_count: 3, is_update: false },
  };
  assert.equal(notificationTitle(published, "en-GB"), "Monthly report published");
  assert.equal(notificationTitle(published, "ru-RU"), "Ежемесячный отчёт опубликован");
  assert.equal(notificationTitle(published, "zh-CN"), "月度报告已发布");
  assert.match(
    notificationBody(published, "en-GB"),
    /HSK 4 · March 2026 \(3 subjects\)\. Your monthly scores and feedback are ready\./,
  );
  assert.match(notificationBody(published, "ru-RU"), /HSK 4 · .*2026.*3 предмета/);
  assert.match(notificationBody(published, "zh-CN"), /HSK 4 · 2026年3月（3门科目）/);

  const updated = {
    ...published,
    target: { ...published.target, is_update: true, subject_count: undefined },
  };
  assert.equal(notificationTitle(updated, "en-GB"), "Monthly report updated");
  assert.match(notificationBody(updated, "en-GB"), /Updated scores and feedback are ready\./);

  const withdrawn = {
    ...published,
    target: { course_name: "HSK 4", month: "2026-03", withdrawn: true },
  };
  assert.equal(notificationTitle(withdrawn, "ru-RU"), "Ежемесячный отчёт отозван");
  assert.match(notificationBody(withdrawn, "zh-CN"), /此版本已移除成绩/);

  assert.equal(
    notificationTitle({ kind: "monthly_report", title: "Legacy", target: {} }, "en-GB"),
    "Legacy",
  );
  assert.equal(
    notificationBody({ kind: "monthly_report", body: "Legacy body", target: {} }, "en-GB"),
    "Legacy body",
  );
});

test("payment notifications handle legacy coverage, due dates, and minor-unit currencies", () => {
  const coverage = {
    kind: "payment",
    title: "Fallback",
    body: "Fallback",
    target: { course_name: "HSK 3", paid_through: "2026-05-15", payment_state: "coverage_ending" },
  };
  assert.equal(notificationTitle(coverage, "en-GB"), "Tuition coverage ending soon");
  assert.match(notificationBody(coverage, "en-GB"), /HSK 3 · Covered through 15 May 2026\./);

  const overdue = {
    kind: "payment",
    title: "Fallback",
    body: "Fallback",
    target: { course_name: "HSK 3", due_date: "2026-05-01", payment_state: "overdue" },
  };
  assert.equal(notificationTitle(overdue, "ru-RU"), "Оплата обучения просрочена");
  assert.match(notificationBody(overdue, "zh-CN"), /付款截止日期已过/);

  const usdReceipt = {
    kind: "payment",
    title: "Fallback",
    body: "Fallback",
    target: {
      course_name: "HSK 3",
      payment_state: "received",
      amount: 12550,
      currency: "USD",
    },
  };
  assert.equal(notificationTitle(usdReceipt, "en-GB"), "Payment received");
  assert.match(notificationBody(usdReceipt, "en-GB"), /125\.50/);

  const jpyReceipt = {
    kind: "payment",
    title: "Fallback",
    body: "Fallback",
    target: { payment_state: "received", amount: 15000, currency: "JPY" },
  };
  assert.match(notificationBody(jpyReceipt, "en-GB"), /15,000/);
  assert.doesNotMatch(notificationBody(jpyReceipt, "en-GB"), /150\.00/);

  const kwdRefund = {
    kind: "payment",
    title: "Fallback",
    body: "Fallback",
    target: { payment_state: "refunded", amount: 12500, currency: "KWD" },
  };
  assert.equal(notificationTitle(kwdRefund, "zh-CN"), "已处理退款");
  assert.match(notificationBody(kwdRefund, "en-GB"), /12\.500/);

  assert.equal(
    notificationBody({ kind: "payment", body: "Legacy payment", target: {} }, "en-GB"),
    "Legacy payment",
  );
});

test("exam and certificate notifications localize across EN, RU, and ZH", () => {
  const exam = {
    kind: "exam",
    title: "Fallback",
    body: "Fallback",
    target: { course_name: "Chinese A2", exam: "midterm" },
  };
  assert.equal(notificationTitle(exam, "en-GB"), "Midterm exam result published");
  assert.equal(notificationTitle(exam, "ru-RU"), "Опубликован результат промежуточного экзамена");
  assert.equal(notificationTitle(exam, "zh-CN"), "期中考试成绩已发布");
  assert.equal(
    notificationBody(exam, "en-GB"),
    "Chinese A2 · Midterm exam score is now available.",
  );

  const cert = {
    kind: "certificate",
    title: "Fallback",
    body: "Fallback",
    target: { course_name: "Chinese A2" },
  };
  assert.equal(notificationTitle(cert, "en-GB"), "Certificate issued");
  assert.equal(notificationTitle(cert, "ru-RU"), "Выдан сертификат");
  assert.equal(notificationTitle(cert, "zh-CN"), "证书已颁发");
  assert.equal(notificationBody(cert, "zh-CN"), "Chinese A2 · 您的课程证书已可查看。");
});

test("schedule, attendance, and earnings notifications localize with timezone, counts, and currency", () => {
  const cancelled = {
    kind: "schedule",
    title: "Fallback",
    body: "Fallback",
    target: {
      course_name: "HSK 2",
      lesson_starts_at: "2026-10-06T09:00:00Z",
      schedule_action: "cancelled",
    },
  };
  assert.equal(notificationTitle(cancelled, "en-GB"), "Lesson cancelled");
  assert.match(
    notificationBody(cancelled, "en-GB", "Asia/Tokyo"),
    /HSK 2 · Lesson on 6 Oct 2026.*18:00/,
  );

  const rescheduled = {
    kind: "schedule",
    title: "Fallback",
    body: "Fallback",
    target: {
      course_name: "HSK 2",
      lesson_starts_at: "2026-10-06T09:00:00Z",
      new_lesson_starts_at: "2026-10-07T10:30:00Z",
      schedule_action: "rescheduled",
    },
  };
  assert.equal(notificationTitle(rescheduled, "ru-RU"), "Занятие перенесено");
  assert.match(
    notificationBody(rescheduled, "en-GB", "UTC"),
    /Moved from 6 Oct 2026.*09:00.*to 7 Oct 2026.*10:30/,
  );

  const assigned = {
    kind: "schedule",
    title: "Fallback",
    body: "Fallback",
    target: { course_name: "HSK 5", schedule_action: "assigned" },
  };
  assert.equal(notificationTitle(assigned, "zh-CN"), "已分配班级");
  assert.equal(
    notificationBody(assigned, "ru-RU"),
    "Вы назначены преподавателем в группу «HSK 5».",
  );

  const attendance = {
    kind: "attendance",
    title: "Fallback",
    body: "Fallback",
    target: { unmarked_count: 2, digest_date: "2026-04-10" },
  };
  assert.equal(notificationTitle(attendance, "en-GB"), "Unmarked attendance");
  assert.match(
    notificationBody(attendance, "en-GB"),
    /2 lessons still need attendance marks \(10 Apr 2026\)\./,
  );
  assert.match(notificationBody(attendance, "ru-RU"), /2 занятия/);
  assert.match(notificationBody(attendance, "zh-CN"), /2节课/);

  const earnings = {
    kind: "earnings",
    title: "Fallback",
    body: "Fallback",
    target: {
      course_name: "HSK 5",
      earning_action: "paid",
      amount: 45000,
      currency: "CNY",
    },
  };
  assert.equal(notificationTitle(earnings, "en-GB"), "Earnings paid");
  assert.equal(notificationTitle(earnings, "ru-RU"), "Оплата за занятия выплачена");
  assert.match(notificationBody(earnings, "en-GB"), /HSK 5 · .*450\.00 paid out\./);
});

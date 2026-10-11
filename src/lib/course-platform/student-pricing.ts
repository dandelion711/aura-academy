import { discountFromPrices } from "../billing.ts";
import { cohortTuition, tuitionUnitPrice, type State, type Tuition } from "./domain.ts";

/** Resolve the same student/subject precedence as billing, without changing any charges. */
export function studentTuitionPrices(
  state: State,
  courseId: string,
  studentId: string,
  now: string,
) {
  const course = state.courses.find((item) => item.id === courseId);
  if (!course) return [];
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: course.timezone,
  }).format(new Date(now));
  const day = today < course.start ? course.start : today;
  const terms = state.terms
    .filter(
      (term) =>
        !term.retired &&
        term.courseId === courseId &&
        (!term.studentId || term.studentId === studentId) &&
        term.from <= day &&
        (!term.until || day < term.until),
    )
    .sort(
      (a, b) =>
        Number(!!b.studentId) * 2 +
        Number(!!b.subjectId) -
        (Number(!!a.studentId) * 2 + Number(!!a.subjectId)),
    );
  const selected = new Map<string, { term: Tuition; subjects: string[] }>();
  for (const subject of course.subjects) {
    const term = terms.find((item) => !item.subjectId || item.subjectId === subject.id);
    if (!term) continue;
    const entry = selected.get(term.id) ?? { term, subjects: [] };
    entry.subjects.push(subject.name);
    selected.set(term.id, entry);
  }
  return [...selected.values()].map(({ term, subjects }) => {
    const standard = cohortTuition(state, courseId, term.from, term.subjectId);
    const comparable =
      standard &&
      standard.currency === term.currency &&
      standard.basis === term.basis &&
      (term.basis !== "package" || standard.units === term.units);
    // Exact-price agreements retain the full price recorded when they were agreed.
    const fullPrice =
      term.discountedAmount !== undefined || !comparable ? term.amount : standard.amount;
    const studentPrice = tuitionUnitPrice(term);
    return {
      id: term.id,
      currency: term.currency,
      basis: term.basis,
      units: term.units,
      subjects: subjects.length === course.subjects.length ? [] : subjects,
      fullPrice,
      studentPrice,
      savings: Math.max(0, fullPrice - studentPrice),
      discountPercent: discountFromPrices(fullPrice, studentPrice),
    };
  });
}

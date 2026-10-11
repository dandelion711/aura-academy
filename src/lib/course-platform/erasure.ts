import type { Command, State } from "./domain.ts";

/** Remove stale commands without discarding unrelated changes in a shared draft. */
export function commandsAfterErasure(
  commands: Command[],
  before: State,
  courseId: string,
): Command[] {
  const owned = new Set([
    courseId,
    ...[
      before.plans,
      before.sessions,
      before.enrollments,
      before.terms,
      before.obligations,
      before.rates,
      before.earnings,
    ].flatMap((rows) => rows.filter((row) => row.courseId === courseId).map((row) => row.id)),
    ...before.events
      .filter(
        (event) => event.legs.length > 0 && event.legs.every((leg) => leg.courseId === courseId),
      )
      .map((event) => event.id),
  ]);
  const referencesErased = (value: unknown): boolean => {
    if (!value || typeof value !== "object") return false;
    if (Array.isArray(value)) return value.some(referencesErased);
    return Object.entries(value).some(
      ([key, item]) =>
        (["id", "courseId", "toCourseId", "sessionId"].includes(key) &&
          typeof item === "string" &&
          owned.has(item)) ||
        (key === "ids" && Array.isArray(item) && item.some((id) => owned.has(id))) ||
        referencesErased(item),
    );
  };
  return commands.flatMap((original) => {
    const command = structuredClone(original);
    if (command.type === "receipt.record" && Array.isArray(command.data.legs)) {
      command.data.legs = command.data.legs.filter(
        (leg: { courseId: string }) => leg.courseId !== courseId,
      );
      if (!command.data.legs.length) return [];
      command.data.amount = command.data.legs.reduce(
        (sum: number, leg: { amount: number }) => sum + leg.amount,
        0,
      );
      if (command.courseId === courseId) delete command.courseId;
    }
    return referencesErased(command) ? [] : [command];
  });
}

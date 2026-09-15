import type { Command } from "./domain.ts";

export function prepareDraftCommands(commands: Command[], allowHistoricalCorrections: boolean) {
  if (!allowHistoricalCorrections) return commands;
  return commands.map((command) =>
    command.courseId ? { ...command, data: { ...command.data, historical: true } } : command,
  );
}

export function removeHistoricalCorrections(commands: Command[]) {
  return commands.map((command) => {
    if (!("historical" in command.data)) return command;
    const data = { ...command.data };
    delete data.historical;
    return { ...command, data };
  });
}

export function isHistoricalCorrectionError(error: unknown) {
  return error instanceof Error && /historical correction/i.test(error.message);
}

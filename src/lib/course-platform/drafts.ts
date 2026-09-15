import type { Command } from "./domain.ts";

export function prepareDraftCommands(commands: Command[], allowHistoricalCorrections: boolean) {
  if (!allowHistoricalCorrections) return commands;
  return commands.map((command) =>
    command.courseId ? { ...command, data: { ...command.data, historical: true } } : command,
  );
}

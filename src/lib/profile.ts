export function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function normalizeProfileInput(
  input: { name: string; birthDate: string },
  today = localDateString(),
) {
  const name = input.name.trim();
  const birthDate = input.birthDate.trim();
  if (!name) throw new Error("Name is required.");
  if (name.length > 200) throw new Error("Name must contain at most 200 characters.");
  if (birthDate) {
    const parsed = new Date(`${birthDate}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
      birthDate < "0001-01-01" ||
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== birthDate
    )
      throw new Error("Enter a valid birth date.");
    if (birthDate > today) throw new Error("Birth date cannot be in the future.");
  }
  return { name, birthDate: birthDate || null };
}

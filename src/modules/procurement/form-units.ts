// Convert human-facing decimal units to the existing integer API contract.
export function hundredths(value: string, label: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match)
    throw Error(label + ": enter a number with up to two decimal places.");
  const result =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(result))
    throw Error(label + ": number is too large.");
  return String(result);
}

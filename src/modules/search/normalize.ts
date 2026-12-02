/**
 * Normalized search value for a part number. The original value must always be
 * stored separately; this is only for lookup (case, spaces and punctuation removed).
 * Leading zeros are preserved.
 */
export function normalizePartNumber(raw: string): string {
  return raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

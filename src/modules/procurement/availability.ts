// Use the directory's database clock and public status. Unknown statuses
// require confirmation and must never count as positive stock.
export function availabilityReport<T extends { availability: string }>(
  rows: T[],
) {
  const available: T[] = [],
    unavailable: T[] = [],
    check: T[] = [];
  for (const row of rows) {
    if (row.availability === "Supplier-reported available") available.push(row);
    else if (row.availability === "Supplier-reported unavailable")
      unavailable.push(row);
    else check.push(row);
  }
  return {
    ordered: [...available, ...check, ...unavailable],
    summary: `Listings shown: ${available.length} reported available · ${check.length} need confirmation · ${unavailable.length} reported unavailable`,
  };
}

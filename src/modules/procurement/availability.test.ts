import { expect, it } from "vitest";
import { availabilityReport } from "./availability";
it("prioritizes positive reports in directory order without inferring stale or unknown stock", () => {
  const rows = [
    "Supplier-reported unavailable",
    "Update required",
    "Supplier-reported available",
    "unknown",
    "Supplier-reported available",
  ].map((availability, id) => ({ availability, id }));
  const report = availabilityReport(rows);
  expect(report.ordered.map((r) => r.id)).toEqual([2, 4, 1, 3, 0]);
  expect(report.summary).toContain(
    "2 reported available · 2 need confirmation · 1 reported unavailable",
  );
  expect(rows[0].id).toBe(0);
});

import { normalizePartNumber } from "../search/normalize";
import type { EpcItem } from "./schema";

export type MasterCandidate = {
  item: string;
  references: string[];
  number: string;
  name: string;
  normalized: string;
  status: "ready" | "existing" | "conflict" | "missing";
  reason: string;
};

export type ExistingMaster = {
  original_number: string;
  normalized_number: string;
  name: string;
  owner_org: string;
};

export function masterCandidates(
  items: EpcItem[],
  existing: ExistingMaster[],
  org: string,
): MasterCandidate[] {
  const groups = new Map<string, EpcItem[]>();
  for (const item of items) {
    const normalized = normalizePartNumber(item.number);
    const key = normalized ? "number:" + normalized : "item:" + item.item;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const first = group[0];
    const normalized = normalizePartNumber(first.number);
    const sameName = (name: string) =>
      name.trim().toLowerCase() === first.name.trim().toLowerCase();
    const sameNumber = (number: string) =>
      number.trim().toLowerCase() === first.number.trim().toLowerCase();
    const matches = existing.filter((p) => p.normalized_number === normalized);
    let status: MasterCandidate["status"] = "ready";
    let reason = "Ready for category and rights review";
    if (!normalized) {
      status = "missing";
      reason = "Missing or invalid printed part number";
    } else if (group.some((i) => !sameName(i.name) || !sameNumber(i.number))) {
      status = "conflict";
      reason = "Conflicting printed numbers or descriptions in this assembly";
    } else if (matches.length) {
      if (
        matches.length === 1 &&
        matches[0].owner_org === org &&
        sameNumber(matches[0].original_number) &&
        sameName(matches[0].name)
      ) {
        status = "existing";
        reason = "Existing exact master record; no duplicate needed";
      } else {
        status = "conflict";
        reason = "Possible existing master collision; review manually";
      }
    }
    return {
      item: first.item,
      references: group.map((i) => i.item),
      number: first.number,
      name: first.name,
      normalized,
      status,
      reason,
    };
  });
}

export function suggestedCategory(
  name: string,
  categories: { id: string; name: string }[],
) {
  const rules: [RegExp, string[]][] = [
    [/\b(?:washer|nut|bolt|fastener)\b/i, ["Fasteners", "Nuts and bolts"]],
    [/\b(?:bush|polybush)\b/i, ["Suspension bushes"]],
    [/\b(?:torque arm|torque rod)\b/i, ["Torque rods"]],
    [/\bleaf spring\b/i, ["Leaf springs"]],
    [/\b(?:hanger|bracket|equalis[ez]er|wear pad)\b/i, ["Suspension systems"]],
  ];
  const rule = rules.find(([pattern]) => pattern.test(name));
  if (!rule) return "";
  return (
    categories.find((c) =>
      rule[1].some((n) => n.toLowerCase() === c.name.toLowerCase()),
    )?.id ?? ""
  );
}

export function sourceChecks(candidates: MasterCandidate[]) {
  return candidates
    .filter((c) => c.status === "conflict" || c.status === "missing")
    .map((c) => ({
      references: c.references,
      reason: c.reason,
      guidance:
        c.status === "missing"
          ? "Check the source for a separately orderable number. Leave unnumbered kit items unlinked unless documented."
          : "Compare each marking and description with the original page and master record before linking. Never infer a replacement number.",
    }));
}

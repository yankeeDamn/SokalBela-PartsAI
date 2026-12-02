export const VERIFICATION_STATES = [
  "draft",
  "submitted",
  "under_review",
  "verified",
  "published",
  "needs_correction",
  "rejected",
  "suspended",
  "archived",
] as const;
export type VerificationState = (typeof VERIFICATION_STATES)[number];

const transitions: Record<VerificationState, VerificationState[]> = {
  draft: ["submitted", "archived"],
  submitted: ["under_review", "archived"],
  under_review: ["verified", "needs_correction", "rejected"],
  verified: ["published", "suspended", "archived"],
  published: ["suspended", "archived"],
  needs_correction: ["submitted", "archived"],
  rejected: ["archived"],
  suspended: ["under_review", "archived"],
  archived: [],
};

export function canTransition(
  from: VerificationState,
  to: VerificationState,
): boolean {
  return transitions[from].includes(to);
}

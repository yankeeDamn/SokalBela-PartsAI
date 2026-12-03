// Both discovery projections use k for the claim. An alternative may be
// withdrawn independently of the source part after its original review.
export const publishedClaim = `k.approved_at IS NOT NULL
  AND (k.kind <> 'compatibility' OR k.vehicle_model IS NOT NULL)
  AND (k.kind <> 'alternative' OR EXISTS (
    SELECT 1 FROM parts target WHERE target.id=k.alternative AND target.state='published'
  ))`;

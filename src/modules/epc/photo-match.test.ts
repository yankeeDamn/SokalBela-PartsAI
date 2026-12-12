import { it, expect } from "vitest";
import { photoMatch, photoStatus } from "./photo-match";
const row = {
  item: "1",
  number: "00-X",
  id: "one",
  name: "Test",
  canUpload: true,
  blocked: false,
  media: [],
};
it("preserves punctuation and leading zeroes and allows repeated identical references", () => {
  expect(photoMatch("00-x.JPG", [row, row]).target).toBe("one");
  for (const file of ["00X.jpg", "0-X.jpg", "00-X (1).jpg", "00-X.pdf"])
    expect(photoMatch(file, [row]).target).toBeUndefined();
});
it("excludes unresolved identities and inaccessible records", () => {
  for (const change of [
    { blocked: true },
    { name: "Different" },
    { id: "two" },
    { canUpload: false },
  ])
    expect(
      photoMatch("00-X.png", [row, { ...row, ...change }]).error,
    ).toBeTruthy();
  expect(photoStatus(row)).toBe("Missing photograph");
  const m = {
    id: "photo",
    view_type: "front",
    licence: "",
    attribution: "",
    approved: true,
    removed: false,
    is_primary: false,
    illustrative: false,
    quality_warning: null,
    pending_change: null,
  };
  expect(photoStatus({ ...row, media: [m] })).toBe("");
  expect(
    photoStatus({ ...row, media: [{ ...m, quality_warning: "blur" }] }),
  ).toBe("Check sharpness");
  expect(photoStatus({ ...row, media: [{ ...m, removed: true }] })).toBe(
    "Missing photograph",
  );
});

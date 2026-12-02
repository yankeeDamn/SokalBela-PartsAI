import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";
import { normalizePartNumber } from "../modules/search/normalize";
import { canTransition } from "../modules/catalogue/lifecycle";
import { searchSamples } from "../modules/search/samples";

describe("public runtime configuration", () => {
  it("runs locally without a database or mailbox", () => {
    expect(parseEnv({})).toMatchObject({
      AI_PROVIDER_ENABLED: false,
      APP_ENV: "development",
      NEXT_PUBLIC_PILOT_EMAIL: "",
    });
  });
  it("accepts independent HTTPS staging without private credentials", () => {
    expect(
      parseEnv({
        APP_ENV: "staging",
        NEXT_PUBLIC_APP_URL: "https://staging.example.invalid",
      }).APP_ENV,
    ).toBe("staging");
  });
  it.each([
    { APP_ENV: "production" },
    { NEXT_PUBLIC_APP_URL: "javascript:alert(1)" },
    { NEXT_PUBLIC_PILOT_EMAIL: "invalid" },
    { AI_PROVIDER_ENABLED: "true" },
    { NEXT_PUBLIC_APP_URL: "https://user@localhost/" },
  ])("rejects invalid configuration", (config) =>
    expect(() => parseEnv(config)).toThrow(),
  );
});

describe("sample discovery", () => {
  it("preserves leading zeroes and returns the canonical reference", () => {
    expect(normalizePartNumber(" 00a-12/3 ")).toBe("00A123");
    expect(searchSamples("demo 002")[0]?.reference).toBe("DEMO-002");
    expect(searchSamples("demo2")).toHaveLength(0);
  });
  it.each(["Brake Drum", "ব্রেক ড্রাম", "ब्रेक ड्रम"])(
    "finds an approved demo alias %s",
    (query) =>
      expect(searchSamples(query).map((x) => x.reference)).toEqual([
        "DEMO-002",
      ]),
  );
  it("combines search and family filters", () =>
    expect(searchSamples("brake drum", "Hydraulics")).toEqual([]));
});
describe("verification lifecycle", () => {
  it("requires review before verification and publication", () => {
    expect(canTransition("draft", "published")).toBe(false);
    expect(canTransition("under_review", "verified")).toBe(true);
    expect(canTransition("archived", "published")).toBe(false);
  });
});

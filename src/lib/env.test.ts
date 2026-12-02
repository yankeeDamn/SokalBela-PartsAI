import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";
import { normalizePartNumber } from "../modules/search/normalize";
import { canTransition } from "../modules/catalogue/lifecycle";

describe("parseEnv", () => {
  it("applies safe defaults in development", () => {
    const env = parseEnv({});
    expect(env.AI_PROVIDER_ENABLED).toBe(false);
    expect(env.APP_ENV).toBe("development");
  });
  it("requires secrets outside development", () => {
    expect(() => parseEnv({ APP_ENV: "production" })).toThrow();
  });
});

describe("normalizePartNumber", () => {
  it("strips punctuation, keeps leading zeros", () => {
    expect(normalizePartNumber(" 00a-12/3 ")).toBe("00A123");
  });
});

describe("verification lifecycle", () => {
  it("does not allow draft to jump to published", () => {
    expect(canTransition("draft", "published")).toBe(false);
    expect(canTransition("under_review", "verified")).toBe(true);
  });
});

import { z } from "zod";

const schema = z.object({
  APP_ENV: z
    .enum(["development", "staging", "production"])
    .default("development"),
  NEXT_PUBLIC_APP_URL: z
    .url({ protocol: /^https?$/ })
    .default("http://localhost:3000"),
  NEXT_PUBLIC_PILOT_EMAIL: z.union([z.email(), z.literal("")]).default(""),
  AI_PROVIDER_ENABLED: z
    .literal("false")
    .default("false")
    .transform(() => false),
});

export function parseEnv(source: Record<string, string | undefined>) {
  const config = schema.safeParse(source);
  if (!config.success) {
    throw new Error(
      "Invalid environment setting(s): " +
        config.error.issues.map((issue) => issue.path.join(".")).join(", "),
    );
  }
  const env = config.data;
  const url = new URL(env.NEXT_PUBLIC_APP_URL);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("NEXT_PUBLIC_APP_URL must be an origin");
  }
  if (
    env.APP_ENV !== "development" &&
    (url.protocol !== "https:" || !source.NEXT_PUBLIC_APP_URL)
  ) {
    throw new Error("Set an explicit HTTPS origin for staging or production");
  }
  return env;
}

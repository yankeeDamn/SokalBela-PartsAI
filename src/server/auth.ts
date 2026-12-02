import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { users } from "./schema/identity";
import nodemailer from "nodemailer";
import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { pool, Problem } from "./db";
function createAuth() {
  if ((process.env.AUTH_SECRET?.length ?? 0) < 32)
    throw new Error("Set an independent AUTH_SECRET of at least 32 characters");
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const smtp =
    process.env.SMTP_URL && process.env.MAIL_FROM
      ? nodemailer.createTransport(process.env.SMTP_URL)
      : undefined;
  async function sendLink(to: string, subject: string, url: string) {
    if (smtp)
      await smtp.sendMail({
        from: process.env.MAIL_FROM,
        to,
        subject,
        text: url,
      });
  }
  return betterAuth({
    baseURL: origin,
    secret: process.env.AUTH_SECRET,
    database: pool(),
    trustedOrigins: [origin],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: Boolean(smtp),
      revokeSessionsOnPasswordReset: true,
      ...(smtp
        ? {
            sendResetPassword: ({
              user,
              url,
            }: {
              user: { email: string };
              url: string;
            }) => sendLink(user.email, "Reset your SokalBela password", url),
          }
        : {}),
    },
    emailVerification: smtp
      ? {
          sendOnSignUp: true,
          sendVerificationEmail: ({ user, url }) =>
            sendLink(user.email, "Verify your SokalBela email", url),
        }
      : undefined,
    user: { modelName: "users" },
    session: {
      modelName: "user_sessions",
      expiresIn: 3600,
      updateAge: 900,
      cookieCache: { enabled: false },
    },
    account: { modelName: "accounts" },
    verification: { modelName: "verifications" },
    rateLimit: { enabled: true, storage: "database", modelName: "rate_limits" },
    advanced: {
      cookiePrefix: "sokalbela",
      useSecureCookies: origin.startsWith("https:"),
    },
  });
}
let singleton: ReturnType<typeof createAuth> | undefined;
export function auth() {
  return (singleton ??= createAuth());
}
export async function currentUser() {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const [user] = await drizzle(pool())
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.id, s.user.id), eq(users.suspended, false)))
    .limit(1);
  return user;
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) throw new Problem(401, "Sign in to continue");
  return u;
}

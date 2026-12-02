import {
  expect,
  type APIRequest,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
export const origin = "http://127.0.0.1:4173";
export async function post(
  c: APIRequestContext,
  path: string,
  data: unknown,
  org = "",
) {
  return c.post(path, { headers: { origin, "x-organization": org }, data });
}
export async function success(
  c: APIRequestContext,
  path: string,
  data: unknown,
  org = "",
) {
  let response = await post(c, path, data, org);
  for (let n = 0; n < 3 && response.status() === 429; n++) {
    await new Promise((r) => setTimeout(r, 11000));
    response = await post(c, path, data, org);
  }
  expect(response.ok(), path + " " + response.status()).toBeTruthy();
  return response.json();
}
export async function account(p: { request: APIRequest }, tag: string) {
  const c = await p.request.newContext({ baseURL: origin });
  const email = randomUUID() + "@example.invalid";
  const password = "Local-pilot-password-12345";
  const u = await success(c, "/api/auth/sign-up/email", {
    name: tag,
    email,
    password,
  });
  return { c, id: u.user.id, email, password };
}

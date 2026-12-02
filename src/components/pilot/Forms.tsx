"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
type Choice = { id: string; name: string };
export type Field = {
  key: string;
  label: string;
  options?: Choice[];
  type?: string;
  optional?: boolean;
  initial?: string;
  max?: number;
  min?: number;
};
export function choices(...names: string[]) {
  return names.map((name) => ({ id: name, name }));
}
export async function send(
  path: string,
  fields: Record<string, unknown>,
  org = "",
) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-organization": org },
    body: JSON.stringify(fields),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(
      data.error?.message ?? data.error ?? data.message ?? "Request failed",
    );
  return data;
}
export function Task({
  title,
  op,
  fields = [],
  org = "",
  fixed = {},
  path,
}: {
  title: string;
  op: string;
  fields?: Field[];
  org?: string;
  fixed?: Record<string, string>;
  path?: string;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const result = await send(
        path ?? "/api/v1/workspace/" + op,
        { ...Object.fromEntries(new FormData(form)), ...fixed },
        org,
      );
      setMessage("Saved" + (result.id ? " · " + result.id : ""));
      form.reset();
      if (op === "organization") router.push("/workspace/?org=" + result.id);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="task" onSubmit={submit}>
      {fields.map((f) => (
        <label key={f.key}>
          {f.label}
          {f.options ? (
            <select
              name={f.key}
              required={!f.optional}
              defaultValue={f.initial ?? ""}
            >
              <option value="">Select…</option>
              {f.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              name={f.key}
              type={f.type ?? "text"}
              min={f.min}
              max={f.max}
              maxLength={1200}
              defaultValue={f.initial}
              required={!f.optional}
            />
          )}
        </label>
      ))}
      <button className="button primary" disabled={busy}>
        {busy ? "Saving…" : title}
      </button>
      <output aria-live="polite">{message}</output>
    </form>
  );
}
export function Login() {
  const [register, setRegister] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form
      className="enquiry"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const data = Object.fromEntries(new FormData(e.currentTarget));
        try {
          await send(
            "/api/auth/" + (register ? "sign-up" : "sign-in") + "/email",
            data,
          );
          router.refresh();
        } catch (err) {
          setMessage(
            err instanceof Error ? err.message : "Authentication failed",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {register && (
        <label>
          Name
          <input name="name" required autoComplete="name" />
        </label>
      )}
      <label>
        Email
        <input type="email" name="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          minLength={register ? 12 : 1}
          required
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      <div className="actions">
        <button className="button primary" disabled={busy}>
          {register ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setRegister(!register);
            setMessage("");
          }}
        >
          {register ? "Use an existing account" : "Register a new account"}
        </button>
      </div>
      <output>{message}</output>
    </form>
  );
}
export function Logout() {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="text-link"
        onClick={async () => {
          try {
            await send("/api/auth/sign-out", {});
            router.refresh();
          } catch {
            setError("Sign-out failed. Try again.");
          }
        }}
      >
        Sign out
      </button>
      <output>{error}</output>
    </>
  );
}

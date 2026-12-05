"use client";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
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
  if (path.startsWith("/api/v1/") || path === "/api/studio") {
    try {
      window.localStorage.setItem("partsai-last-change", String(Date.now()));
    } catch {
      /* Optional in private browsing. */
    }
  }
  return data;
}
function renderField(f: Field) {
  return (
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
  );
}
export function Task({
  title,
  op,
  fields = [],
  children,
  org = "",
  fixed = {},
  path,
  quote,
  captureMarking,
  confirmation,
  optionalSection,
  organizationHome = "/workspace/",
}: {
  title: string;
  confirmation?: string;
  optionalSection?: string;
  op: string;
  fields?: Field[];
  children?: ReactNode;
  org?: string;
  fixed?: Record<string, string>;
  path?: string;
  organizationHome?: "/workspace/" | "/supplier/" | "/customer/";
  captureMarking?: string;
  quote?: { part: string; region: string };
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null),
    formRef = useRef<HTMLFormElement>(null),
    saving = useRef(false);
  const dialogTitle = useId();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving.current) return;
    if (confirmation && dialog.current) {
      if (!dialog.current.open) dialog.current.showModal();
      return;
    }
    void save(e.currentTarget);
  }
  async function save(form: HTMLFormElement) {
    if (saving.current) return;
    saving.current = true;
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
      if (op === "organization")
        router.push(
          quote
            ? "/operations/?" +
                new URLSearchParams({
                  ...quote,
                  org: result.id,
                  section: "rfq",
                }) +
                "#rfq"
            : captureMarking !== undefined
              ? "/operations/?" +
                new URLSearchParams({
                  org: result.id,
                  section: "capture",
                  marking: captureMarking,
                }) +
                "#capture"
              : organizationHome + "?org=" + result.id,
        );
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Unable to save");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <form ref={formRef} className="task" onSubmit={submit}>
      {children}
      {(optionalSection ? fields.filter((f) => !f.optional) : fields).map(
        renderField,
      )}
      {optionalSection && (
        <details className="optional-fields">
          <summary>{optionalSection}</summary>
          <div>{fields.filter((f) => f.optional).map(renderField)}</div>
        </details>
      )}
      <button className="button primary" disabled={busy}>
        {busy ? "Saving…" : title}
      </button>
      {confirmation && (
        <dialog
          ref={dialog}
          className="confirm-dialog"
          aria-labelledby={dialogTitle}
        >
          <h3 id={dialogTitle}>{title}?</h3>
          <p>{confirmation}</p>
          <div className="actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() => {
                dialog.current?.close();
                if (formRef.current) void save(formRef.current);
              }}
            >
              Confirm
            </button>
          </div>
        </dialog>
      )}
      <output aria-live="polite">{message}</output>
    </form>
  );
}
type LoginProps = {
  initialRegister?: boolean;
  allowRegistration?: boolean;
  destination?: string;
};
export function Login({
  destination,
  initialRegister = false,
  allowRegistration = true,
}: LoginProps) {
  const [register, setRegister] = useState(initialRegister),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form
      className="enquiry"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage("");
        const data = Object.fromEntries(new FormData(e.currentTarget));
        try {
          const result = await send(
            "/api/auth/" + (register ? "sign-up" : "sign-in") + "/email",
            data,
          );
          if (register && !result.token) {
            setMessage(
              "Check your email to verify your account, then sign in.",
            );
            setRegister(false);
            return;
          }
          window.dispatchEvent(new Event("partsai-session-changed"));
          if (destination) window.location.replace(destination);
          else router.refresh();
        } catch (err) {
          setMessage(
            err instanceof Error ? err.message : "Authentication failed",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="auth-form-title">
        {register ? "Create your account" : "Sign in"}
      </h2>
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
        {allowRegistration && (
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
        )}
      </div>
      <output aria-live="polite">{message}</output>
    </form>
  );
}
export function Logout({
  className = "text-link",
  redirectToWorkspace = false,
}: {
  className?: string;
  redirectToWorkspace?: boolean;
} = {}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await send("/api/auth/sign-out", {});
            window.dispatchEvent(new Event("partsai-session-changed"));
            if (redirectToWorkspace) router.replace("/workspace/?mode=signin");
            router.refresh();
          } catch {
            setError("Sign-out failed. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Sign out
      </button>
      {error && <output role="alert">{error}</output>}
    </>
  );
}

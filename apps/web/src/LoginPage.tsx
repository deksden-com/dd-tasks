import { type FormEvent, useId, useState } from "react";
import { ApiError, login, register, type User } from "./api";

export interface LoginPageProps {
  onAuthenticated: (user: User) => void;
}

type Mode = "login" | "register";

export function LoginPage({ onAuthenticated }: LoginPageProps) {
  const emailId = useId();
  const passwordId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(mode: Mode) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const credentials = { email, password };
      const user =
        mode === "login"
          ? await login(credentials)
          : await register(credentials);
      onAuthenticated(user);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to reach the server. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("login");
  }

  return (
    <section className="mx-auto w-full max-w-sm px-4 py-8">
      <h2 className="mb-4 text-xl font-semibold">Account</h2>
      <form className="flex w-full flex-col gap-4" onSubmit={handleSubmit}>
        <div className="flex w-full flex-col gap-1">
          <label htmlFor={emailId} className="text-sm font-medium">
            Email
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-w-0 rounded border border-gray-300 px-3 py-2"
          />
        </div>
        <div className="flex w-full flex-col gap-1">
          <label htmlFor={passwordId} className="text-sm font-medium">
            Password
          </label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-w-0 rounded border border-gray-300 px-3 py-2"
          />
        </div>
        {error ? (
          <p
            role="alert"
            className="w-full break-words rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        ) : null}
        <div className="flex w-full flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded bg-gray-900 px-4 py-2 text-white disabled:opacity-60"
          >
            Sign in
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (form && !form.reportValidity()) return;
              void submit("register");
            }}
            className="w-full rounded border border-gray-300 px-4 py-2 disabled:opacity-60"
          >
            Create account
          </button>
        </div>
      </form>
    </section>
  );
}

import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ApiError, getMe, logout, type User } from "./api.js";
import { LoginPage } from "./LoginPage.js";
import { WorkspaceApp } from "./WorkspaceApp.js";

interface HealthState {
  status: "loading" | "connected" | "error";
  detail?: string;
}

// Only two routes exist (spec §3.6). Any other pathname is treated as "/".
type Route = "/login" | "/";

function currentRoute(): Route {
  return window.location.pathname === "/login" ? "/login" : "/";
}

// undefined = session bootstrap still pending; null = not signed in.
type Session = User | null | undefined;

function useHealth(): HealthState {
  const [health, setHealth] = useState<HealthState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { ok?: boolean; db?: string };
        if (active && data.ok && data.db === "connected") {
          setHealth({ status: "connected" });
        } else if (active) {
          setHealth({ status: "error", detail: "Unexpected health payload" });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setHealth({
          status: "error",
          detail: err instanceof Error ? err.message : "Failed to reach API",
        });
      });
    return () => {
      active = false;
    };
  }, []);

  return health;
}

export function App() {
  const health = useHealth();
  const [route, setRoute] = useState<Route>(currentRoute);
  const [session, setSession] = useState<Session>(undefined);
  const [bootError, setBootError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const navigate = useCallback((to: Route) => {
    if (window.location.pathname !== to) {
      window.history.pushState(null, "", to);
    }
    setRoute(to);
  }, []);

  // Keep route state in sync with back/forward navigation.
  useEffect(() => {
    const onPopState = () => setRoute(currentRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Session bootstrap: GET /api/auth/me.
  useEffect(() => {
    let active = true;
    getMe()
      .then((user) => {
        if (active) setSession(user);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (!(err instanceof ApiError && err.status === 401)) {
          setBootError(
            err instanceof Error ? err.message : "Failed to load session",
          );
        }
        setSession(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Route guards: anonymous on "/" -> /login; signed in on /login -> "/".
  useEffect(() => {
    if (session === undefined) return;
    if (session === null && route === "/") navigate("/login");
    else if (session !== null && route === "/login") navigate("/");
  }, [session, route, navigate]);

  const handleAuthenticated = useCallback(
    (user: User) => {
      setBootError(null);
      setSession(user);
      navigate("/");
    },
    [navigate],
  );

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // The local session is dropped regardless; the server cookie expires on its own.
    } finally {
      setSigningOut(false);
      setSession(null);
      navigate("/login");
    }
  }

  let content: ReactNode = null;
  if (session === undefined) {
    content = <p className="text-sm text-slate-600">Loading…</p>;
  } else if (session === null && route === "/login") {
    content = <LoginPage onAuthenticated={handleAuthenticated} />;
  } else if (session !== null && route === "/") {
    content = <WorkspaceApp />;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-3xl flex-col gap-4 px-4 py-6 sm:py-10">
      <header className="flex min-w-0 flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            dd-tasks
          </h1>
          <p
            data-testid="health-status"
            className="inline-flex items-center rounded-md bg-slate-100 px-3 py-1 text-sm font-medium text-slate-800"
          >
            {health.status}
          </p>
        </div>
        {health.detail ? (
          <p className="break-words text-xs text-red-600">{health.detail}</p>
        ) : null}
        {session ? (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span
              data-testid="user-email"
              className="min-w-0 break-all text-sm text-slate-700"
            >
              {session.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 disabled:opacity-50"
            >
              Sign out
            </button>
          </div>
        ) : null}
      </header>
      {bootError ? (
        <p role="alert" className="break-words text-sm text-red-600">
          {bootError}
        </p>
      ) : null}
      {content}
    </main>
  );
}

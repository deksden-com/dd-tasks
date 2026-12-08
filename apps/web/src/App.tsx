import { useEffect, useState } from "react";

interface HealthState {
  status: "loading" | "connected" | "error";
  detail?: string;
}

export function App() {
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

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-10">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          dd-tasks
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Foundation runtime status:
        </p>
        <p
          data-testid="health-status"
          className="mt-2 inline-flex items-center rounded-md bg-slate-100 px-3 py-1 text-sm font-medium text-slate-800"
        >
          {health.status}
        </p>
        {health.detail ? (
          <p className="mt-2 text-xs text-red-600">{health.detail}</p>
        ) : null}
      </section>
    </main>
  );
}

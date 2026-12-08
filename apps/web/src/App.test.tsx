import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";

// Note: Testing Library ByRole queries have no `exact` option; a string `name`
// already matches the full accessible name exactly. ByText/ByLabelText pass
// { exact: true } explicitly.

const USER = { id: "u1", email: "ada@example.com" };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function unauthorized(): Response {
  return json(
    { error: { code: "UNAUTHORIZED", message: "Authentication required" } },
    401,
  );
}

// URL-aware fetch mock: /api/health is always healthy, /api/auth/me depends on
// the `authed` flag, /api/workspaces returns an empty list.
function mockApi(initial: { authed: boolean }) {
  const state = { authed: initial.authed };
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const path = new URL(url, "http://localhost").pathname;
      const method = (init?.method ?? "GET").toUpperCase();

      if (path === "/api/health") return json({ ok: true, db: "connected" });
      if (path === "/api/auth/me") {
        return state.authed ? json({ user: USER }) : unauthorized();
      }
      if (path === "/api/auth/login" && method === "POST") {
        state.authed = true;
        return json({ user: USER });
      }
      if (path === "/api/auth/logout" && method === "POST") {
        state.authed = false;
        return new Response(null, { status: 204 });
      }
      if (path === "/api/workspaces" && method === "GET") {
        return state.authed ? json({ workspaces: [] }) : unauthorized();
      }
      return json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
    });
  return fetchMock;
}

describe("App shell", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("SCN-001: renders the dd-tasks heading and connected health status", async () => {
    mockApi({ authed: false });
    render(<App />);

    expect(
      screen.getByRole("heading", { level: 1, name: "dd-tasks" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveTextContent(
        /^connected$/,
      );
    });
  });

  it("redirects an unauthenticated visitor on / to /login and shows Sign in", async () => {
    mockApi({ authed: false });
    render(<App />);

    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(screen.getByLabelText("Email", { exact: true })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign out" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "dd-tasks" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("health-status")).toBeInTheDocument();
  });

  it("shows the user email and Sign out when authenticated, redirecting /login to /", async () => {
    window.history.replaceState(null, "", "/login");
    mockApi({ authed: true });
    render(<App />);

    expect(
      await screen.findByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
    expect(screen.getByText(USER.email, { exact: true })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
    expect(
      screen.queryByRole("button", { name: "Sign in" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Create workspace" }),
    ).toBeInTheDocument();
  });

  it("signs in from /login and signs out back to /login", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ authed: false });
    render(<App />);

    await user.type(
      await screen.findByLabelText("Email", { exact: true }),
      USER.email,
    );
    await user.type(
      screen.getByLabelText("Password", { exact: true }),
      "correct-horse-battery",
    );
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).endsWith("/api/auth/logout") && init?.method === "POST",
      ),
    ).toBe(true);
  });

  it("follows popstate back to / and re-applies the auth guard", async () => {
    mockApi({ authed: false });
    render(<App />);
    await screen.findByRole("button", { name: "Sign in" });
    expect(window.location.pathname).toBe("/login");

    window.history.pushState(null, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));

    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
    });
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});

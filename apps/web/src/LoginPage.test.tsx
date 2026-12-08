import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(response: Response) {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

async function fillCredentials(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email", { exact: true }), email);
  await user.type(screen.getByLabelText("Password", { exact: true }), password);
  return user;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("LoginPage", () => {
  it("renders Email, Password (type=password), Sign in and Create account", () => {
    render(<LoginPage onAuthenticated={() => {}} />);
    expect(screen.getByLabelText("Email", { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Sign in calls POST /api/auth/login and invokes onAuthenticated", async () => {
    const fetchMock = mockFetch(
      jsonResponse(200, { user: { id: "u1", email: "a@example.com" } }),
    );
    const onAuthenticated = vi.fn();
    render(<LoginPage onAuthenticated={onAuthenticated} />);

    const user = await fillCredentials("a@example.com", "secret-pass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith({
        id: "u1",
        email: "a@example.com",
      });
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/login");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      email: "a@example.com",
      password: "secret-pass",
    });
  });

  it("Create account calls POST /api/auth/register and invokes onAuthenticated", async () => {
    const fetchMock = mockFetch(
      jsonResponse(201, { user: { id: "u2", email: "b@example.com" } }),
    );
    const onAuthenticated = vi.fn();
    render(<LoginPage onAuthenticated={onAuthenticated} />);

    const user = await fillCredentials("b@example.com", "another-pass");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith({
        id: "u2",
        email: "b@example.com",
      });
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/register");
    expect(init.method).toBe("POST");
  });

  it("401 renders the API error message in role=alert", async () => {
    mockFetch(
      jsonResponse(401, {
        error: { code: "UNAUTHORIZED", message: "Invalid email or password" },
      }),
    );
    const onAuthenticated = vi.fn();
    render(<LoginPage onAuthenticated={onAuthenticated} />);

    const user = await fillCredentials("a@example.com", "wrong-pass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid email or password");
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });
});

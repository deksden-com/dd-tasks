import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkspaceApp } from "./WorkspaceApp.js";

// Note: Testing Library ByRole string `name` matching is already exact
// (full-string, case-sensitive); `{ exact: true }` is used on label/text queries.
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const workspace = {
  id: "w1",
  name: "Acme",
  role: "owner",
  createdAt: "2026-01-01T00:00:00Z",
};

const archivedProject = {
  id: "p1",
  workspaceId: "w1",
  name: "Legacy",
  archivedAt: "2026-01-02T00:00:00Z",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
};

describe("WorkspaceApp", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows only the create-workspace form when the user has no workspaces", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/workspaces") return json(200, { workspaces: [] });
      return json(404, { error: { code: "NOT_FOUND", message: "nope" } });
    });

    render(<WorkspaceApp />);

    expect(
      await screen.findByRole("button", {
        name: "Create workspace",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Workspace name", { exact: true }),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Active workspace", { exact: true }),
    ).toBeNull();
    expect(
      screen.queryByLabelText("Active project", { exact: true }),
    ).toBeNull();
  });

  it("creates a workspace from the empty state and selects it", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        if (url === "/api/workspaces" && method === "GET")
          return json(200, { workspaces: [] });
        if (url === "/api/workspaces" && method === "POST")
          return json(201, { workspace });
        if (url === "/api/workspaces/w1/members")
          return json(200, {
            members: [{ userId: "u1", email: "a@b.co", role: "owner" }],
          });
        if (url === "/api/workspaces/w1/projects")
          return json(200, { projects: [] });
        return json(404, { error: { code: "NOT_FOUND", message: "nope" } });
      });

    render(<WorkspaceApp />);
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText("Workspace name", { exact: true }),
      "Acme",
    );
    await user.click(screen.getByRole("button", { name: "Create workspace" }));

    const select = await screen.findByLabelText("Active workspace", {
      exact: true,
    });
    expect(select).toHaveValue("w1");
    expect(await screen.findByText("a@b.co")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add member" }),
    ).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST",
    );
    expect(post?.[1]?.body).toBe(JSON.stringify({ name: "Acme" }));
  });

  it("marks archived projects and offers Restore project to owners", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/workspaces")
        return json(200, { workspaces: [workspace] });
      if (url === "/api/workspaces/w1/members")
        return json(200, { members: [] });
      if (url === "/api/workspaces/w1/projects")
        return json(200, { projects: [archivedProject] });
      if (url === "/api/projects/p1/tasks") return json(200, { tasks: [] });
      return json(404, { error: { code: "NOT_FOUND", message: "nope" } });
    });

    render(<WorkspaceApp />);

    expect(
      await screen.findByRole("option", {
        name: "Legacy (archived)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restore project" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Archive project" }),
    ).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByText("This project is archived. Tasks are read-only.", {
          exact: true,
        }),
      ).toBeInTheDocument(),
    );
  });
});

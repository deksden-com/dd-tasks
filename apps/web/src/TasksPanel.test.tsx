import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project, Task } from "./api.js";
import { TasksPanel } from "./TasksPanel.js";

// Note: Testing Library ByRole string `name` matching is already exact
// (full-string, case-sensitive); `{ exact: true }` is used on label/text queries.
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeProject(archivedAt: string | null): Project {
  return {
    id: "p1",
    workspaceId: "w1",
    name: "Alpha",
    archivedAt,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

const existing: Task = {
  id: "t1",
  projectId: "p1",
  title: "Existing",
  description: "Old notes",
  priority: "medium",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("TasksPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("archived project shows the banner and hides Add task and edit/delete", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json(200, { tasks: [existing] }),
    );

    render(<TasksPanel project={makeProject("2026-01-02T00:00:00Z")} />);

    expect(
      await screen.findByText("Existing", { exact: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This project is archived. Tasks are read-only.", {
        exact: true,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add task" })).toBeNull();
    expect(screen.queryByLabelText("Task title", { exact: true })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Edit task Existing" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: "Delete task Existing",
      }),
    ).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("create task calls POST /api/projects/:id/tasks and lists the task", async () => {
    const created: Task = {
      ...existing,
      id: "t2",
      title: "Write spec",
      description: "Details",
    };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        if (init?.method === "POST") return json(201, { task: created });
        return json(200, { tasks: [] });
      });

    render(<TasksPanel project={makeProject(null)} />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText("Task title", { exact: true }),
      "Write spec",
    );
    await user.type(
      screen.getByLabelText("Task description", { exact: true }),
      "Details",
    );
    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(
      await screen.findByRole("button", {
        name: "Edit task Write spec",
      }),
    ).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST",
    );
    expect(String(post?.[0])).toBe("/api/projects/p1/tasks");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      title: "Write spec",
      description: "Details",
      priority: "medium",
    });
  });

  it("edits and deletes a task", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        if (init?.method === "PATCH")
          return json(200, {
            task: { ...existing, title: "Renamed", description: null },
          });
        if (init?.method === "DELETE")
          return new Response(null, { status: 204 });
        return json(200, { tasks: [existing] });
      });

    render(<TasksPanel project={makeProject(null)} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Edit task Existing",
      }),
    );
    const title = screen.getByLabelText("Edit title", { exact: true });
    await user.clear(title);
    await user.type(title, "Renamed");
    await user.clear(
      screen.getByLabelText("Edit description", { exact: true }),
    );
    await user.click(screen.getByRole("button", { name: "Save task" }));

    await user.click(
      await screen.findByRole("button", {
        name: "Delete task Renamed",
      }),
    );
    await waitFor(() =>
      expect(screen.queryAllByRole("listitem")).toHaveLength(0),
    );

    const patch = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH",
    );
    expect(String(patch?.[0])).toBe("/api/tasks/t1");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({
      title: "Renamed",
      description: null,
      priority: "medium",
    });
  });

  it("create form sends the chosen priority and resets to medium", async () => {
    const created: Task = {
      ...existing,
      id: "t2",
      title: "Urgent",
      description: null,
      priority: "high",
    };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        if (init?.method === "POST") return json(201, { task: created });
        return json(200, { tasks: [] });
      });

    render(<TasksPanel project={makeProject(null)} />);
    const user = userEvent.setup();
    const select = screen.getByLabelText("Task priority", {
      exact: true,
    }) as HTMLSelectElement;
    expect(select.value).toBe("medium");

    await user.type(
      screen.getByLabelText("Task title", { exact: true }),
      "Urgent",
    );
    await user.selectOptions(select, "high");
    expect(select.value).toBe("high");
    await user.click(screen.getByRole("button", { name: "Add task" }));

    await screen.findByRole("button", { name: "Edit task Urgent" });
    const post = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST",
    );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      title: "Urgent",
      description: null,
      priority: "high",
    });
    const [item] = screen.getAllByRole("listitem");
    expect(
      within(item).getByText("Priority: High", { exact: true }),
    ).toBeInTheDocument();
    expect(
      (
        screen.getByLabelText("Task priority", {
          exact: true,
        }) as HTMLSelectElement
      ).value,
    ).toBe("medium");
  });

  it("edit form preloads priority and sends the changed value", async () => {
    const highTask: Task = { ...existing, priority: "high" };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        if (init?.method === "PATCH")
          return json(200, { task: { ...highTask, priority: "low" } });
        return json(200, { tasks: [highTask] });
      });

    render(<TasksPanel project={makeProject(null)} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Edit task Existing" }),
    );
    const select = screen.getByLabelText("Edit priority", {
      exact: true,
    }) as HTMLSelectElement;
    expect(select.value).toBe("high");
    await user.selectOptions(select, "low");
    await user.click(screen.getByRole("button", { name: "Save task" }));

    await screen.findByRole("button", { name: "Edit task Existing" });
    const patch = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH",
    );
    expect(String(patch?.[0])).toBe("/api/tasks/t1");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({
      title: "Existing",
      description: "Old notes",
      priority: "low",
    });
    const [item] = screen.getAllByRole("listitem");
    expect(
      within(item).getByText("Priority: Low", { exact: true }),
    ).toBeInTheDocument();
  });

  it("archived project shows priority text without priority controls", async () => {
    const tasks: Task[] = [
      { ...existing, priority: "high" },
      { ...existing, id: "t2", title: "Second", priority: "low" },
    ];
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json(200, { tasks }),
    );

    render(<TasksPanel project={makeProject("2026-01-02T00:00:00Z")} />);

    await screen.findByText("Second", { exact: true });
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(
      within(items[0]).getByText("Priority: High", { exact: true }),
    ).toBeInTheDocument();
    expect(
      within(items[1]).getByText("Priority: Low", { exact: true }),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Task priority", { exact: true }),
    ).toBeNull();
    expect(
      screen.queryByLabelText("Edit priority", { exact: true }),
    ).toBeNull();
  });
});

// Typed client for the dd-tasks HTTP API (spec §3.5).
// All requests use same-origin cookies; errors surface as ApiError.

export type Role = "owner" | "member";

export interface User {
  id: string;
  email: string;
}

export interface Workspace {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
}

export interface Member {
  userId: string;
  email: string;
  role: Role;
}

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  createdAt: string;
  updatedAt: string;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface TaskInput {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
}

export type TaskPatch = Partial<TaskInput>;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function request<T>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<T> {
  const init: RequestInit = {
    method,
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  const response = await fetch(path, init);

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: unknown;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!response.ok) {
    const error = (data as { error?: { code?: unknown; message?: unknown } })
      ?.error;
    const code = typeof error?.code === "string" ? error.code : "HTTP_ERROR";
    const message =
      typeof error?.message === "string"
        ? error.message
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, code, message);
  }

  return data as T;
}

const seg = encodeURIComponent;

// Auth
export async function getMe(): Promise<User> {
  return (await request<{ user: User }>("GET", "/api/auth/me")).user;
}

export async function login(credentials: Credentials): Promise<User> {
  return (await request<{ user: User }>("POST", "/api/auth/login", credentials))
    .user;
}

export async function register(credentials: Credentials): Promise<User> {
  return (
    await request<{ user: User }>("POST", "/api/auth/register", credentials)
  ).user;
}

export async function logout(): Promise<void> {
  await request<void>("POST", "/api/auth/logout");
}

// Workspaces & members
export async function listWorkspaces(): Promise<Workspace[]> {
  return (await request<{ workspaces: Workspace[] }>("GET", "/api/workspaces"))
    .workspaces;
}

export async function createWorkspace(name: string): Promise<Workspace> {
  return (
    await request<{ workspace: Workspace }>("POST", "/api/workspaces", {
      name,
    })
  ).workspace;
}

export async function listMembers(workspaceId: string): Promise<Member[]> {
  return (
    await request<{ members: Member[] }>(
      "GET",
      `/api/workspaces/${seg(workspaceId)}/members`,
    )
  ).members;
}

export async function addMember(
  workspaceId: string,
  email: string,
): Promise<Member> {
  return (
    await request<{ member: Member }>(
      "POST",
      `/api/workspaces/${seg(workspaceId)}/members`,
      { email },
    )
  ).member;
}

// Projects
export async function listProjects(workspaceId: string): Promise<Project[]> {
  return (
    await request<{ projects: Project[] }>(
      "GET",
      `/api/workspaces/${seg(workspaceId)}/projects`,
    )
  ).projects;
}

export async function createProject(
  workspaceId: string,
  name: string,
): Promise<Project> {
  return (
    await request<{ project: Project }>(
      "POST",
      `/api/workspaces/${seg(workspaceId)}/projects`,
      { name },
    )
  ).project;
}

export async function renameProject(
  projectId: string,
  name: string,
): Promise<Project> {
  return (
    await request<{ project: Project }>(
      "PATCH",
      `/api/projects/${seg(projectId)}`,
      { name },
    )
  ).project;
}

export async function archiveProject(projectId: string): Promise<Project> {
  return (
    await request<{ project: Project }>(
      "POST",
      `/api/projects/${seg(projectId)}/archive`,
    )
  ).project;
}

export async function restoreProject(projectId: string): Promise<Project> {
  return (
    await request<{ project: Project }>(
      "POST",
      `/api/projects/${seg(projectId)}/restore`,
    )
  ).project;
}

// Tasks
export async function listTasks(projectId: string): Promise<Task[]> {
  return (
    await request<{ tasks: Task[] }>(
      "GET",
      `/api/projects/${seg(projectId)}/tasks`,
    )
  ).tasks;
}

export async function createTask(
  projectId: string,
  input: TaskInput,
): Promise<Task> {
  return (
    await request<{ task: Task }>(
      "POST",
      `/api/projects/${seg(projectId)}/tasks`,
      input,
    )
  ).task;
}

export async function updateTask(
  taskId: string,
  patch: TaskPatch,
): Promise<Task> {
  return (
    await request<{ task: Task }>("PATCH", `/api/tasks/${seg(taskId)}`, patch)
  ).task;
}

export async function deleteTask(taskId: string): Promise<void> {
  await request<void>("DELETE", `/api/tasks/${seg(taskId)}`);
}

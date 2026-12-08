import { type FormEvent, useEffect, useId, useState } from "react";
import {
  ApiError,
  addMember,
  archiveProject,
  createProject,
  createWorkspace,
  listMembers,
  listProjects,
  listWorkspaces,
  type Member,
  type Project,
  renameProject,
  restoreProject,
  type Workspace,
} from "./api.js";
import { TasksPanel } from "./TasksPanel.js";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}

const inputClass =
  "w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm";
const selectClass =
  "w-full min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";
const buttonClass =
  "rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50";
const secondaryButtonClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 disabled:opacity-50";
const cardClass =
  "flex min-w-0 flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4";
const formRowClass = "flex min-w-0 flex-wrap items-end gap-2";
const fieldClass = "flex min-w-0 flex-1 basis-48 flex-col gap-1";

export function WorkspaceApp() {
  const ids = {
    workspace: useId(),
    workspaceName: useId(),
    member: useId(),
    project: useId(),
    projectName: useId(),
    renameTo: useId(),
  };

  const [loaded, setLoaded] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [workspaceName, setWorkspaceName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [projectName, setProjectName] = useState("");
  const [renameTo, setRenameTo] = useState("");

  const workspace = workspaces.find((w) => w.id === workspaceId) ?? null;
  const project = projects.find((p) => p.id === projectId) ?? null;
  const isOwner = workspace?.role === "owner";

  useEffect(() => {
    let active = true;
    listWorkspaces()
      .then((list) => {
        if (!active) return;
        setWorkspaces(list);
        setWorkspaceId(list[0]?.id ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setMembers([]);
    setProjects([]);
    setProjectId(null);
    if (!workspaceId) return;
    let active = true;
    Promise.all([listMembers(workspaceId), listProjects(workspaceId)])
      .then(([memberList, projectList]) => {
        if (!active) return;
        setMembers(memberList);
        setProjects(projectList);
        setProjectId(projectList[0]?.id ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function replaceProject(updated: Project) {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }

  function onCreateWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const created = await createWorkspace(workspaceName);
      setWorkspaces((prev) => [...prev, created]);
      setWorkspaceId(created.id);
      setWorkspaceName("");
    });
  }

  function onAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) return;
    void run(async () => {
      const member = await addMember(workspaceId, memberEmail);
      setMembers((prev) => [...prev, member]);
      setMemberEmail("");
    });
  }

  function onCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) return;
    void run(async () => {
      const created = await createProject(workspaceId, projectName);
      setProjects((prev) => [...prev, created]);
      setProjectId(created.id);
      setProjectName("");
    });
  }

  function onRenameProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectId) return;
    void run(async () => {
      replaceProject(await renameProject(projectId, renameTo));
      setRenameTo("");
    });
  }

  function onToggleArchive() {
    if (!project) return;
    void run(async () => {
      replaceProject(
        project.archivedAt
          ? await restoreProject(project.id)
          : await archiveProject(project.id),
      );
    });
  }

  const errorAlert = error ? (
    <p role="alert" className="text-sm text-red-600">
      {error}
    </p>
  ) : null;

  const createWorkspaceForm = (
    <form onSubmit={onCreateWorkspace} className={formRowClass}>
      <div className={fieldClass}>
        <label htmlFor={ids.workspaceName} className="text-sm font-medium">
          Workspace name
        </label>
        <input
          id={ids.workspaceName}
          className={inputClass}
          value={workspaceName}
          onChange={(e) => setWorkspaceName(e.target.value)}
          required
          maxLength={100}
        />
      </div>
      <button type="submit" className={buttonClass} disabled={busy}>
        Create workspace
      </button>
    </form>
  );

  if (!loaded) {
    return <p className="text-sm text-slate-600">Loading workspaces…</p>;
  }

  if (workspaces.length === 0 || !workspace) {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-slate-900">
            Create your first workspace
          </h2>
          {createWorkspaceForm}
        </section>
        {errorAlert}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-slate-900">Workspace</h2>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={ids.workspace} className="text-sm font-medium">
            Active workspace
          </label>
          <select
            id={ids.workspace}
            className={selectClass}
            value={workspace.id}
            onChange={(e) => setWorkspaceId(e.target.value)}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        {createWorkspaceForm}
      </section>

      {errorAlert}

      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-slate-900">Members</h2>
        <ul aria-label="Members" className="flex min-w-0 flex-col gap-1">
          {members.map((m) => (
            <li
              key={m.userId}
              className="flex min-w-0 flex-wrap justify-between gap-2 text-sm"
            >
              <span className="min-w-0 break-all">{m.email}</span>
              <span className="text-slate-600">{m.role}</span>
            </li>
          ))}
        </ul>
        {isOwner ? (
          <form onSubmit={onAddMember} className={formRowClass}>
            <div className={fieldClass}>
              <label htmlFor={ids.member} className="text-sm font-medium">
                Member address
              </label>
              <input
                id={ids.member}
                type="email"
                className={inputClass}
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                required
              />
            </div>
            <button type="submit" className={buttonClass} disabled={busy}>
              Add member
            </button>
          </form>
        ) : null}
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-slate-900">Projects</h2>
        {projects.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor={ids.project} className="text-sm font-medium">
              Active project
            </label>
            <select
              id={ids.project}
              className={selectClass}
              value={projectId ?? ""}
              onChange={(e) => setProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.archivedAt ? `${p.name} (archived)` : p.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <form onSubmit={onCreateProject} className={formRowClass}>
          <div className={fieldClass}>
            <label htmlFor={ids.projectName} className="text-sm font-medium">
              Project name
            </label>
            <input
              id={ids.projectName}
              className={inputClass}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              required
              maxLength={100}
            />
          </div>
          <button type="submit" className={buttonClass} disabled={busy}>
            Create project
          </button>
        </form>
        {isOwner && project ? (
          <div className="flex min-w-0 flex-col gap-2">
            <form onSubmit={onRenameProject} className={formRowClass}>
              <div className={fieldClass}>
                <label htmlFor={ids.renameTo} className="text-sm font-medium">
                  Rename to
                </label>
                <input
                  id={ids.renameTo}
                  className={inputClass}
                  value={renameTo}
                  onChange={(e) => setRenameTo(e.target.value)}
                  required
                  maxLength={100}
                />
              </div>
              <button
                type="submit"
                className={secondaryButtonClass}
                disabled={busy}
              >
                Rename project
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={onToggleArchive}
                disabled={busy}
              >
                {project.archivedAt ? "Restore project" : "Archive project"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {project ? (
        <section className={cardClass}>
          <TasksPanel project={project} />
        </section>
      ) : null}
    </div>
  );
}

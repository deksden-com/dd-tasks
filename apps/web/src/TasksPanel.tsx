import { type FormEvent, useEffect, useId, useState } from "react";
import {
  ApiError,
  createTask,
  deleteTask,
  listTasks,
  type Project,
  type Task,
  type TaskPriority,
  updateTask,
} from "./api.js";

export const ARCHIVED_BANNER = "This project is archived. Tasks are read-only.";

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const PRIORITIES: TaskPriority[] = ["low", "medium", "high"];

export interface TasksPanelProps {
  project: Project;
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}

const inputClass =
  "w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm";
const buttonClass =
  "rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50";
const secondaryButtonClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800";

export function TasksPanel({ project }: TasksPanelProps) {
  const projectId = project.id;
  const archived = project.archivedAt !== null;
  const ids = {
    title: useId(),
    description: useId(),
    priority: useId(),
    editTitle: useId(),
    editDescription: useId(),
    editPriority: useId(),
  };

  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] = useState<TaskPriority>("medium");

  useEffect(() => {
    let active = true;
    setTasks([]);
    setEditingId(null);
    setError(null);
    listTasks(projectId)
      .then((list) => {
        if (active) setTasks(list);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  useEffect(() => {
    if (archived) setEditingId(null);
  }, [archived]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const task = await createTask(projectId, {
        title,
        description: description.trim() === "" ? null : description,
        priority,
      });
      setTasks((prev) => [...prev, task]);
      setTitle("");
      setDescription("");
      setPriority("medium");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function startEdit(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description ?? "");
    setEditPriority(task.priority);
  }

  async function onSave(event: FormEvent<HTMLFormElement>, taskId: string) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await updateTask(taskId, {
        title: editTitle,
        description: editDescription.trim() === "" ? null : editDescription,
        priority: editPriority,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      setEditingId(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(taskId: string) {
    setBusy(true);
    setError(null);
    try {
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      if (editingId === taskId) setEditingId(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="text-lg font-semibold text-slate-900">Tasks</h2>

      {archived ? (
        <p
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          {ARCHIVED_BANNER}
        </p>
      ) : (
        <form onSubmit={onCreate} className="flex min-w-0 flex-col gap-2">
          <label htmlFor={ids.title} className="text-sm font-medium">
            Task title
          </label>
          <input
            id={ids.title}
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
          />
          <label htmlFor={ids.description} className="text-sm font-medium">
            Task description
          </label>
          <textarea
            id={ids.description}
            className={inputClass}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={5000}
            rows={3}
          />
          <label htmlFor={ids.priority} className="text-sm font-medium">
            Task priority
          </label>
          <select
            id={ids.priority}
            className={inputClass}
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={buttonClass} disabled={busy}>
              Add task
            </button>
          </div>
        </form>
      )}

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      <ul aria-label="Tasks" className="flex min-w-0 flex-col gap-2">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="min-w-0 rounded-md border border-slate-200 bg-white p-3"
          >
            {!archived && editingId === task.id ? (
              <form
                onSubmit={(e) => onSave(e, task.id)}
                className="flex min-w-0 flex-col gap-2"
              >
                <label htmlFor={ids.editTitle} className="text-sm font-medium">
                  Edit title
                </label>
                <input
                  id={ids.editTitle}
                  className={inputClass}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  maxLength={200}
                />
                <label
                  htmlFor={ids.editDescription}
                  className="text-sm font-medium"
                >
                  Edit description
                </label>
                <textarea
                  id={ids.editDescription}
                  className={inputClass}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={5000}
                  rows={3}
                />
                <label
                  htmlFor={ids.editPriority}
                  className="text-sm font-medium"
                >
                  Edit priority
                </label>
                <select
                  id={ids.editPriority}
                  className={inputClass}
                  value={editPriority}
                  onChange={(e) =>
                    setEditPriority(e.target.value as TaskPriority)
                  }
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className={buttonClass} disabled={busy}>
                    Save task
                  </button>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex min-w-0 flex-col gap-2">
                <p className="break-words font-medium text-slate-900">
                  {task.title}
                </p>
                <p className="text-sm text-slate-700">
                  {`Priority: ${PRIORITY_LABELS[task.priority]}`}
                </p>
                {task.description ? (
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                    {task.description}
                  </p>
                ) : null}
                {archived ? null : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      aria-label={`Edit task ${task.title}`}
                      onClick={() => startEdit(task)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      aria-label={`Delete task ${task.title}`}
                      onClick={() => onDelete(task.id)}
                      disabled={busy}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

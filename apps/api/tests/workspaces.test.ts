import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createHarness,
  expectError,
  randomUuid,
  type TestUser,
  uniqueEmail,
} from "./helpers.js";

type Workspace = { id: string; name: string; role: string; createdAt: string };

// SCN-003: tenant isolation and roles (spec AC10–AC16).
describe("SCN-003 tenant isolation and roles", () => {
  const h = createHarness();
  const { req } = h;

  let owner: TestUser;
  let outsider: TestUser;
  let wsId: string;
  let projectId: string;
  let taskId: string;

  beforeAll(async () => {
    owner = await h.register(uniqueEmail("owner"));
    outsider = await h.register(uniqueEmail("outsider"));
    wsId = await h.createWorkspace(owner, "Owner workspace");
    projectId = await h.createProject(owner, wsId, "Owner project");
    taskId = (await h.createTask(owner, projectId, { title: "Secret task" }))
      .id;
  });

  afterAll(async () => {
    await h.close();
  });

  type Call = {
    name: string;
    method: string;
    path: (ids: { ws: string; project: string; task: string }) => string;
    body?: unknown;
  };

  const calls: Call[] = [
    {
      name: "GET workspace",
      method: "GET",
      path: (i) => `/api/workspaces/${i.ws}`,
    },
    {
      name: "GET members",
      method: "GET",
      path: (i) => `/api/workspaces/${i.ws}/members`,
    },
    {
      name: "POST member",
      method: "POST",
      path: (i) => `/api/workspaces/${i.ws}/members`,
      body: { email: uniqueEmail("nobody") },
    },
    {
      name: "GET projects",
      method: "GET",
      path: (i) => `/api/workspaces/${i.ws}/projects`,
    },
    {
      name: "POST project",
      method: "POST",
      path: (i) => `/api/workspaces/${i.ws}/projects`,
      body: { name: "Intruder project" },
    },
    {
      name: "PATCH project",
      method: "PATCH",
      path: (i) => `/api/projects/${i.project}`,
      body: { name: "Hijacked" },
    },
    {
      name: "archive project",
      method: "POST",
      path: (i) => `/api/projects/${i.project}/archive`,
    },
    {
      name: "restore project",
      method: "POST",
      path: (i) => `/api/projects/${i.project}/restore`,
    },
    {
      name: "GET tasks",
      method: "GET",
      path: (i) => `/api/projects/${i.project}/tasks`,
    },
    {
      name: "POST task",
      method: "POST",
      path: (i) => `/api/projects/${i.project}/tasks`,
      body: { title: "Intruder task" },
    },
    {
      name: "PATCH task",
      method: "PATCH",
      path: (i) => `/api/tasks/${i.task}`,
      body: { title: "Hijacked" },
    },
    {
      name: "DELETE task",
      method: "DELETE",
      path: (i) => `/api/tasks/${i.task}`,
    },
  ];

  it.each(calls)(
    "AC10/AC11: non-member gets the same 404 as a random UUID on $name",
    async (call) => {
      const real = await expectError(
        await req(
          call.method,
          call.path({ ws: wsId, project: projectId, task: taskId }),
          {
            cookie: outsider.cookie,
            body: call.body,
          },
        ),
        404,
        "NOT_FOUND",
      );
      const random = await expectError(
        await req(
          call.method,
          call.path({
            ws: randomUuid(),
            project: randomUuid(),
            task: randomUuid(),
          }),
          { cookie: outsider.cookie, body: call.body },
        ),
        404,
        "NOT_FOUND",
      );
      expect(real.error.code).toBe(random.error.code);
      expect(real).toEqual(random);
    },
  );

  it("AC10: non-member requests left owner data untouched", async () => {
    const ws = await req("GET", `/api/workspaces/${wsId}/projects`, {
      cookie: owner.cookie,
    });
    const { projects } = (await ws.json()) as {
      projects: { id: string; name: string; archivedAt: string | null }[];
    };
    expect(projects).toHaveLength(1);
    expect(projects[0]?.name).toBe("Owner project");
    expect(projects[0]?.archivedAt).toBeNull();

    const t = await req("GET", `/api/projects/${projectId}/tasks`, {
      cookie: owner.cookie,
    });
    const { tasks } = (await t.json()) as { tasks: { title: string }[] };
    expect(tasks.map((x) => x.title)).toEqual(["Secret task"]);

    const m = await req("GET", `/api/workspaces/${wsId}/members`, {
      cookie: owner.cookie,
    });
    const { members } = (await m.json()) as { members: unknown[] };
    expect(members).toHaveLength(1);
  });

  it.each(calls)(
    "AC12: malformed id -> 404 (not 500) on $name",
    async (call) => {
      await expectError(
        await req(
          call.method,
          call.path({
            ws: "not-a-uuid",
            project: "not-a-uuid",
            task: "not-a-uuid",
          }),
          { cookie: owner.cookie, body: call.body },
        ),
        404,
        "NOT_FOUND",
      );
    },
  );

  it("AC13: GET /api/workspaces lists only the caller's workspaces", async () => {
    const otherWs = await h.createWorkspace(outsider, "Outsider workspace");

    const mine = await req("GET", "/api/workspaces", { cookie: owner.cookie });
    expect(mine.status).toBe(200);
    const ownerList = ((await mine.json()) as { workspaces: Workspace[] })
      .workspaces;
    expect(ownerList.map((w) => w.id)).toEqual([wsId]);
    expect(ownerList[0]).toMatchObject({
      id: wsId,
      name: "Owner workspace",
      role: "owner",
    });

    const theirs = await req("GET", "/api/workspaces", {
      cookie: outsider.cookie,
    });
    const outsiderList = ((await theirs.json()) as { workspaces: Workspace[] })
      .workspaces;
    expect(outsiderList.map((w) => w.id)).toEqual([otherWs]);
  });

  it("POST /api/workspaces -> 201 owner; GET workspace returns caller role", async () => {
    const res = await req("POST", "/api/workspaces", {
      cookie: owner.cookie,
      body: { name: "  Second  " },
    });
    expect(res.status).toBe(201);
    const { workspace } = (await res.json()) as { workspace: Workspace };
    expect(workspace).toMatchObject({ name: "Second", role: "owner" });

    const get = await req("GET", `/api/workspaces/${workspace.id}`, {
      cookie: owner.cookie,
    });
    expect(get.status).toBe(200);
    expect(
      ((await get.json()) as { workspace: Workspace }).workspace,
    ).toMatchObject({ id: workspace.id, role: "owner" });

    await expectError(
      await req("POST", "/api/workspaces", {
        cookie: owner.cookie,
        body: { name: "   " },
      }),
      400,
      "VALIDATION_ERROR",
    );
  });

  describe("AC14–AC16: members", () => {
    let member: TestUser;
    let memberWs: string;
    let memberProject: string;

    beforeAll(async () => {
      member = await h.register(uniqueEmail("member"));
      memberWs = await h.createWorkspace(owner, "Shared workspace");
      memberProject = await h.createProject(owner, memberWs, "Shared project");
    });

    it("AC16: adding an unregistered email -> 404", async () => {
      await expectError(
        await h.addMember(owner, memberWs, uniqueEmail("unregistered")),
        404,
        "NOT_FOUND",
      );
    });

    it("add member: invalid email -> 400", async () => {
      await expectError(
        await h.addMember(owner, memberWs, "nope"),
        400,
        "VALIDATION_ERROR",
      );
    });

    it("AC14: owner adds B by email (case-insensitive) -> 201; AC16: again -> 409", async () => {
      const res = await h.addMember(
        owner,
        memberWs,
        member.email.toUpperCase(),
      );
      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({
        member: { userId: member.id, email: member.email, role: "member" },
      });

      await expectError(
        await h.addMember(owner, memberWs, member.email),
        409,
        "CONFLICT",
      );
      // The owner is already a member as well.
      await expectError(
        await h.addMember(owner, memberWs, owner.email),
        409,
        "CONFLICT",
      );

      const list = await req("GET", `/api/workspaces/${memberWs}/members`, {
        cookie: member.cookie,
      });
      expect(list.status).toBe(200);
      const { members } = (await list.json()) as {
        members: { userId: string; email: string; role: string }[];
      };
      expect(members).toEqual(
        expect.arrayContaining([
          { userId: owner.id, email: owner.email, role: "owner" },
          { userId: member.id, email: member.email, role: "member" },
        ]),
      );
      expect(members).toHaveLength(2);

      const ws = await req("GET", "/api/workspaces", { cookie: member.cookie });
      const { workspaces } = (await ws.json()) as { workspaces: Workspace[] };
      expect(workspaces.find((w) => w.id === memberWs)?.role).toBe("member");
    });

    it("AC14: member can list projects, create a project and CRUD tasks", async () => {
      const list = await req("GET", `/api/workspaces/${memberWs}/projects`, {
        cookie: member.cookie,
      });
      expect(list.status).toBe(200);
      const { projects } = (await list.json()) as {
        projects: { id: string }[];
      };
      expect(projects.map((p) => p.id)).toContain(memberProject);

      const created = await h.createProject(member, memberWs, "Member project");
      expect(created).toBeTruthy();

      for (const pid of [memberProject, created]) {
        const task = await h.createTask(member, pid, {
          title: "Member task",
          description: "by member",
        });
        const patch = await req("PATCH", `/api/tasks/${task.id}`, {
          cookie: member.cookie,
          body: { title: "Member task edited" },
        });
        expect(patch.status).toBe(200);
        expect(
          ((await patch.json()) as { task: { title: string } }).task.title,
        ).toBe("Member task edited");
        const del = await req("DELETE", `/api/tasks/${task.id}`, {
          cookie: member.cookie,
        });
        expect(del.status).toBe(204);
      }
    });

    it("AC15: member gets 403 on rename, archive, restore and add member", async () => {
      await expectError(
        await req("PATCH", `/api/projects/${memberProject}`, {
          cookie: member.cookie,
          body: { name: "Renamed by member" },
        }),
        403,
        "FORBIDDEN",
      );
      await expectError(
        await req("POST", `/api/projects/${memberProject}/archive`, {
          cookie: member.cookie,
        }),
        403,
        "FORBIDDEN",
      );
      await expectError(
        await req("POST", `/api/projects/${memberProject}/restore`, {
          cookie: member.cookie,
        }),
        403,
        "FORBIDDEN",
      );
      await expectError(
        await h.addMember(member, memberWs, outsider.email),
        403,
        "FORBIDDEN",
      );
      // 403 precedes 400: invalid body from a member is still forbidden.
      await expectError(
        await h.addMember(member, memberWs, "not-an-email"),
        403,
        "FORBIDDEN",
      );

      const list = await req("GET", `/api/workspaces/${memberWs}/projects`, {
        cookie: owner.cookie,
      });
      const { projects } = (await list.json()) as {
        projects: { id: string; name: string; archivedAt: string | null }[];
      };
      const p = projects.find((x) => x.id === memberProject);
      expect(p).toMatchObject({ name: "Shared project", archivedAt: null });
    });
  });

  it("protected routes without a cookie -> 401 before 404", async () => {
    for (const call of calls) {
      await expectError(
        await req(
          call.method,
          call.path({ ws: wsId, project: projectId, task: taskId }),
          {
            body: call.body,
          },
        ),
        401,
        "UNAUTHORIZED",
      );
    }
  });
});

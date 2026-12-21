import { openLocalWorkspaceDatabase } from "./crm-local-workspace";
import type { WorkspaceClaims } from "./epic0-claim-shape";

export type TaskMutation =
  | { action: "create"; title: string; description: string | null }
  | { action: "update"; taskId: string; title: string; description: string | null; status: "Open" | "Done" }
  | { action: "delete"; taskId: string };

export function openCrmTaskStore(databaseUrl: string, claims: WorkspaceClaims) {
  const { sql, context } = openLocalWorkspaceDatabase(databaseUrl, claims);

  return {
    async read(projectId: string) {
      const [, , access, tasks] = await sql.transaction([
        ...context(),
        sql`SELECT public.gw_project_action(${projectId}, 'view_tasks') AS allowed`,
        sql`SELECT id, title, notes AS description, status, created_at, updated_at
          FROM public.tasks WHERE property_id = ${projectId} AND user_id = ${claims.gw_wid}
          ORDER BY CASE status WHEN 'Done' THEN 1 ELSE 0 END, created_at DESC`,
      ], { readOnly: true, isolationLevel: "RepeatableRead" });
      return access[0]?.allowed === true ? tasks : null;
    },

    async mutate(projectId: string, input: TaskMutation) {
      const now = new Date().toISOString();
      const id = input.action === "create" ? crypto.randomUUID() : input.taskId;
      const remove = input.action === "delete";
      const access = sql`SELECT public.gw_task_action(${claims.gw_wid}, ${projectId}, NULL, ${remove}) AS allowed`;
      const change = input.action === "create"
        ? sql`INSERT INTO public.tasks (id, user_id, title, status, property_id, notes, created_at, updated_at)
          SELECT ${id}, ${claims.gw_wid}, ${input.title}, 'Open', ${projectId}, ${input.description}, ${now}, ${now}
          WHERE public.gw_task_action(${claims.gw_wid}, ${projectId}, NULL, false) RETURNING id`
        : input.action === "update"
          ? sql`UPDATE public.tasks SET title = ${input.title}, notes = ${input.description},
              status = ${input.status}, updated_at = ${now}
            WHERE id = ${id} AND property_id = ${projectId} AND user_id = ${claims.gw_wid} RETURNING id`
          : sql`DELETE FROM public.tasks
            WHERE id = ${id} AND property_id = ${projectId} AND user_id = ${claims.gw_wid} RETURNING id`;
      const [, , permission, changed] = await sql.transaction([...context(), access, change], {
        isolationLevel: "RepeatableRead",
      });
      if (permission[0]?.allowed !== true) return { status: "denied" } as const;
      if (!changed[0]) return { status: "missing" } as const;
      return { status: "ok", id } as const;
    },
  };
}

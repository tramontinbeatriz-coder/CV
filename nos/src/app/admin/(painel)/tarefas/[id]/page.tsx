import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm, ConfirmButton } from "@/components/admin/client";
import { DueText, TaskFields, TaskStatusPill } from "@/components/admin/workspace-ui";
import { deleteTaskAndBackAction, saveTaskAction } from "@/app/admin/workspace-actions";
import { formatDateTime, todayISO } from "@/lib/format";
import { eventOptions, getTask } from "@/lib/workspace-queries";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const today = todayISO();
  const [task, events] = await Promise.all([getTask(id), eventOptions(today)]);
  if (!task) notFound();
  const back = task.eventId ? `/admin/eventos/${task.eventId}` : "/admin/tarefas";

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/admin/tarefas" className="underline">← central de tarefas</Link>
        {task.eventId && <Link href={`/admin/eventos/${task.eventId}#organizacao`} className="underline">← checklist do encontro</Link>}
      </div>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-4xl text-green md:text-5xl">{task.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <TaskStatusPill status={task.status} /> <DueText task={task} today={today} /> · criada em {formatDateTime(task.createdAt)}
            {task.completedAt && ` · concluída em ${formatDateTime(task.completedAt)}`}
          </p>
        </div>
        <ConfirmButton action={deleteTaskAndBackAction.bind(null, task.id, back)} message={`apagar a tarefa “${task.title}”?`}>
          apagar tarefa
        </ConfirmButton>
      </header>
      <AdminForm action={saveTaskAction.bind(null, task.id)} submitLabel="salvar tarefa" className="a-card">
        <TaskFields task={task} events={events} />
      </AdminForm>
    </div>
  );
}

import Link from "next/link";
import { AdminForm, ConfirmButton } from "@/components/admin/client";
import { FilterForm, KanbanBoard, LiveRefresh, TaskField, type KanbanTask } from "@/components/admin/workspace-client";
import { ASSIGNEE_OPTIONS, PRIORITY_OPTIONS, ProgressBar, STATUS_OPTIONS, StatCard, TaskChecklist, TaskFields } from "@/components/admin/workspace-ui";
import { deleteTaskAction, saveTaskAction } from "@/app/admin/workspace-actions";
import { getSession } from "@/lib/auth";
import { PARTNERS, TASK_PRIORITIES, TASK_STATUSES, type Partner } from "@/lib/db/schema";
import { todayISO } from "@/lib/format";
import { eventOptions, listTasks, type TaskRow } from "@/lib/workspace-queries";
import {
  DUE_COLOR,
  PARTNER_LABEL,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  TASK_STATUS_LABEL,
  addDays,
  assigneesLabel,
  countTasks,
  dueLabel,
  dueState,
  guessPartner,
  parseAssignees,
} from "@/lib/workspace";

type Search = { visao?: string; quem?: string; resp?: string; evento?: string; tipo?: string; status?: string; prioridade?: string; prazo?: string; q?: string; nova?: string };
const VIEWS = [
  ["tabela", "tabela"],
  ["kanban", "kanban"],
  ["minhas", "minhas tarefas"],
] as const;

function applyFilters(list: TaskRow[], sp: Search, today: string) {
  const q = (sp.q ?? "").trim().toLowerCase();
  return list.filter((t) => {
    if (q && !t.title.toLowerCase().includes(q)) return false;
    if (sp.resp && !parseAssignees(t.assignees).includes(sp.resp as Partner)) return false;
    if (sp.tipo && t.category !== sp.tipo) return false;
    if (sp.evento && t.eventId !== sp.evento) return false;
    if (sp.status && t.status !== sp.status) return false;
    if (sp.prioridade && t.priority !== sp.prioridade) return false;
    if (sp.prazo) {
      const s = dueState(t, today);
      if (sp.prazo === "atrasadas" && s !== "overdue") return false;
      if (sp.prazo === "hoje" && s !== "today") return false;
      if (sp.prazo === "semana" && !(t.status !== "done" && t.dueDate && t.dueDate >= today && t.dueDate <= addDays(today, 7))) return false;
      if (sp.prazo === "mes" && !(t.status !== "done" && t.dueDate && t.dueDate >= today && t.dueDate <= addDays(today, 30))) return false;
      if (sp.prazo === "sem" && t.dueDate) return false;
    }
    return true;
  });
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const today = todayISO();
  const [all, events, session] = await Promise.all([listTasks(), eventOptions(today), getSession()]);
  const view = VIEWS.some(([v]) => v === sp.visao) ? sp.visao! : "tabela";
  const me: Partner = (PARTNERS as readonly string[]).includes(sp.quem ?? "") ? (sp.quem as Partner) : guessPartner(session?.name || session?.email) ?? "nana";
  const list = applyFilters(all, sp, today);
  const counts = countTasks(list, today);
  const filtered = list.length !== all.length;

  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => !!v) as [string, string][]);
    return `/admin/tarefas?${p}`;
  };

  return (
    <div className="space-y-6">
      <LiveRefresh />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-5xl text-green">central de tarefas</h1>
          <p className="mt-1 text-sm text-muted">tudo o que precisa ser feito: tarefas gerais da nós e o checklist de cada encontro.</p>
        </div>
        <nav className="flex rounded-full bg-white p-1 text-sm shadow-sm" aria-label="visualização">
          {VIEWS.map(([v, label]) => (
            <Link key={v} href={href({ visao: v, nova: undefined })} aria-current={view === v ? "page" : undefined} className={`rounded-full px-4 py-1.5 font-semibold ${view === v ? "bg-green text-cream" : "text-green"}`}>
              {label}
            </Link>
          ))}
        </nav>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="pendentes" value={counts.total - counts.done} href={href({ status: undefined, prazo: undefined })} />
        <StatCard label="em andamento" value={counts.doing} href={href({ status: "doing" })} />
        <StatCard label="aguardando terceiros" value={counts.waiting} href={href({ status: "waiting" })} />
        <StatCard label="concluídas" value={counts.done} tone="good" href={href({ status: "done" })} />
        <StatCard label="atrasadas" value={counts.overdue} tone={counts.overdue ? "alert" : "default"} href={href({ prazo: "atrasadas", status: undefined })} />
      </section>
      <div className="a-card !py-4">
        <ProgressBar counts={counts} label={filtered ? "concluídas (com os filtros)" : "concluídas"} />
      </div>

      <details className="a-card group" open={all.length === 0 || !!sp.nova}>
        <summary className="cursor-pointer list-none text-lg font-semibold text-green">
          <span className="group-open:hidden">+ nova tarefa</span>
          <span className="hidden group-open:inline">nova tarefa</span>
        </summary>
        <AdminForm action={saveTaskAction.bind(null, null)} submitLabel="adicionar tarefa" stickyFooter={false} resetOnSuccess className="mt-4">
          <TaskFields events={events} compact />
          <p className="a-help">descrição, observações e status dá para completar depois, clicando na tarefa.</p>
        </AdminForm>
      </details>

      <section className="a-card space-y-5">
        <FilterForm keep={["visao", "quem"]}>
          <label className="block min-w-40 flex-1">
            <span className="a-label">buscar</span>
            <input name="q" type="search" defaultValue={sp.q ?? ""} className="a-input !py-2" placeholder="nome da tarefa" />
          </label>
          {view !== "minhas" && (
            <Select name="resp" label="responsável" value={sp.resp} options={PARTNERS.map((p) => [p, PARTNER_LABEL[p]])} all="as duas" />
          )}
          <Select name="tipo" label="tipo" value={sp.tipo} options={[["event", "de encontro"], ["general", "gerais da nós"]]} />
          <Select name="evento" label="encontro" value={sp.evento} options={events.map((e) => [e.id, e.title])} />
          {view !== "kanban" && <Select name="status" label="status" value={sp.status} options={TASK_STATUSES.map((s) => [s, TASK_STATUS_LABEL[s]])} />}
          <Select name="prioridade" label="prioridade" value={sp.prioridade} options={TASK_PRIORITIES.map((p) => [p, PRIORITY_LABEL[p]])} all="todas" />
          <Select
            name="prazo"
            label="prazo"
            value={sp.prazo}
            all="qualquer"
            options={[["atrasadas", "atrasadas"], ["hoje", "vence hoje"], ["semana", "próximos 7 dias"], ["mes", "próximos 30 dias"], ["sem", "sem prazo"]]}
          />
        </FilterForm>

        {all.length === 0 ? (
          <p className="text-sm text-muted">nenhuma tarefa ainda. crie a primeira ali em cima, ou abra um encontro e use “checklist básico”.</p>
        ) : view === "kanban" ? (
          <KanbanBoard tasks={list.map((t) => toKanban(t, today))} />
        ) : view === "minhas" ? (
          <MyTasks list={list} me={me} today={today} href={href} />
        ) : list.length === 0 ? (
          <p className="text-sm text-muted">nenhuma tarefa com esses filtros.</p>
        ) : (
          <TaskTable list={list} events={events} today={today} />
        )}
      </section>
    </div>
  );
}

function toKanban(t: TaskRow, today: string): KanbanTask {
  const s = dueState(t, today);
  return {
    id: t.id,
    title: t.title,
    status: t.status,
    priorityLabel: PRIORITY_LABEL[t.priority],
    priorityColor: PRIORITY_COLOR[t.priority],
    assignees: assigneesLabel(t.assignees),
    due: (s === "overdue" ? "⚠ " : "") + dueLabel(t, today),
    dueColor: DUE_COLOR[s],
    dueState: s,
    eventTitle: t.eventTitle,
  };
}

function Select({ name, label, value, options, all = "todos" }: { name: string; label: string; value?: string; options: [string, string][]; all?: string }) {
  return (
    <label className="block">
      <span className="a-label">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="a-input !w-auto max-w-56 !py-2">
        <option value="">{all}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function TaskTable({ list, events, today }: { list: TaskRow[]; events: { id: string; title: string }[]; today: string }) {
  const eventOpts: [string, string][] = [["", "— geral da nós —"], ...events.map((e) => [e.id, e.title] as [string, string])];
  return (
    <div className="overflow-x-auto">
      <table className="a-table">
        <thead>
          <tr><th>tarefa</th><th>encontro</th><th>responsável</th><th>prazo</th><th>prioridade</th><th>status</th><th></th></tr>
        </thead>
        <tbody>
          {list.map((t) => {
            const s = dueState(t, today);
            return (
              <tr key={t.id} className={s === "overdue" ? "bg-[#fbe9ee]/50" : s === "today" || s === "soon" ? "bg-[#fff3c4]/40" : ""}>
                <td className="min-w-52">
                  <Link href={`/admin/tarefas/${t.id}`} className={`font-semibold text-green hover:underline ${t.status === "done" ? "line-through opacity-60" : ""}`}>{t.title}</Link>
                  {t.notes && <span className="block max-w-72 truncate text-xs text-muted" title={t.notes}>obs.: {t.notes}</span>}
                </td>
                <td><TaskField taskId={t.id} field="eventId" value={t.eventId ?? ""} options={eventOpts} label="encontro" className="max-w-44" /></td>
                <td><TaskField taskId={t.id} field="assignees" value={parseAssignees(t.assignees).join(",")} options={ASSIGNEE_OPTIONS} label="responsável" /></td>
                <td className="whitespace-nowrap">
                  <TaskField taskId={t.id} field="dueDate" value={t.dueDate ?? ""} type="date" label="prazo" />
                  <span className={`mt-1 block text-xs ${DUE_COLOR[s]}`}>{s === "overdue" ? "⚠ atrasada" : s === "today" ? "vence hoje" : s === "soon" ? "prazo próximo" : ""}</span>
                </td>
                <td><TaskField taskId={t.id} field="priority" value={t.priority} options={PRIORITY_OPTIONS} label="prioridade" /></td>
                <td><TaskField taskId={t.id} field="status" value={t.status} options={STATUS_OPTIONS} label="status" /></td>
                <td className="whitespace-nowrap text-right">
                  <Link href={`/admin/tarefas/${t.id}`} className="a-btn a-btn-soft !py-1 text-xs">editar</Link>{" "}
                  <ConfirmButton action={deleteTaskAction.bind(null, t.id)} message={`apagar a tarefa “${t.title}”?`} className="a-btn !py-1 text-xs text-muted hover:text-[#b23b5a]">
                    apagar
                  </ConfirmButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MyTasks({ list, me, today, href }: { list: TaskRow[]; me: Partner; today: string; href: (p: Record<string, string | undefined>) => string }) {
  const mine = list.filter((t) => parseAssignees(t.assignees).includes(me));
  const counts = countTasks(mine, today);
  const open = mine.filter((t) => t.status !== "done");
  const groups: [string, TaskRow[]][] = [
    ["atrasadas", open.filter((t) => dueState(t, today) === "overdue")],
    ["hoje e próximos dias", open.filter((t) => ["today", "soon"].includes(dueState(t, today)))],
    ["mais para frente", open.filter((t) => dueState(t, today) === "later")],
    ["sem prazo", open.filter((t) => !t.dueDate)],
    ["concluídas", mine.filter((t) => t.status === "done").slice(0, 15)],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {PARTNERS.map((p) => (
          <Link key={p} href={href({ quem: p })} className={`a-btn ${p === me ? "a-btn-primary" : "a-btn-soft"}`}>
            tarefas da {PARTNER_LABEL[p]}
          </Link>
        ))}
      </div>
      <div className="max-w-md"><ProgressBar counts={counts} /></div>
      {mine.length === 0 ? (
        <p className="text-sm text-muted">nenhuma tarefa para a {PARTNER_LABEL[me]} {list.length ? "com esses filtros" : ""}. 🤍</p>
      ) : (
        groups
          .filter(([, l]) => l.length)
          .map(([title, l]) => (
            <section key={title}>
              <h3 className={`mb-1 text-sm font-semibold uppercase tracking-wide ${title === "atrasadas" ? "text-[#9d2748]" : "text-muted"}`}>
                {title} ({l.length})
              </h3>
              <TaskChecklist list={l} today={today} showEvent empty="" />
            </section>
          ))
      )}
    </div>
  );
}

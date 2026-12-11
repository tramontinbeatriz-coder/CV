import Link from "next/link";
import { IDEA_OWNERS, IDEA_STATUSES, TASK_PRIORITIES, TASK_STATUSES, type Idea, type Task } from "@/lib/db/schema";
import { centsToInput } from "@/lib/format";
import {
  DUE_COLOR,
  IDEA_STATUS_COLOR,
  IDEA_STATUS_LABEL,
  MONTH_NAMES,
  OWNER_LABEL,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  TASK_STATUS_COLOR,
  TASK_STATUS_LABEL,
  assigneesLabel,
  dueLabel,
  dueState,
  parseAssignees,
  type TaskCounts,
} from "@/lib/workspace";
import { Field } from "./ui";
import { TaskCheck, TaskField } from "./workspace-client";

export const STATUS_OPTIONS = TASK_STATUSES.map((s) => [s, TASK_STATUS_LABEL[s]] as [string, string]);
export const PRIORITY_OPTIONS = TASK_PRIORITIES.map((p) => [p, PRIORITY_LABEL[p]] as [string, string]);
export const ASSIGNEE_OPTIONS: [string, string][] = [["nana,bia", "Nana e Bia"], ["nana", "Nana"], ["bia", "Bia"]];

export function ProgressBar({ counts, label = "concluídas" }: { counts: TaskCounts; label?: string }) {
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={counts.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${counts.pct}% ${label}`}>
        <div className="bg-green transition-all" style={{ width: `${counts.pct}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">
        {counts.done} de {counts.total} {label} · {counts.pct}%
        {counts.overdue > 0 && <span className="font-semibold text-[#9d2748]"> · {counts.overdue} atrasada{counts.overdue > 1 ? "s" : ""}</span>}
      </p>
    </div>
  );
}

export function TaskStatusPill({ status }: { status: Task["status"] }) {
  return <span className={`a-pill ${TASK_STATUS_COLOR[status]}`}>{TASK_STATUS_LABEL[status]}</span>;
}
export function PriorityPill({ priority }: { priority: Task["priority"] }) {
  return <span className={`a-pill ${PRIORITY_COLOR[priority]}`}>{PRIORITY_LABEL[priority]}</span>;
}
export function IdeaStatusPill({ status }: { status: Idea["status"] }) {
  return <span className={`a-pill ${IDEA_STATUS_COLOR[status]}`}>{IDEA_STATUS_LABEL[status]}</span>;
}

export function DueText({ task, today }: { task: Pick<Task, "status" | "dueDate">; today: string }) {
  const s = dueState(task, today);
  return (
    <span className={`text-xs ${DUE_COLOR[s]}`}>
      {s === "overdue" && "⚠ "}
      {dueLabel(task, today)}
    </span>
  );
}

/** Lista em formato checklist (página do encontro, minhas tarefas, visão geral). */
export function TaskChecklist({ list, today, showEvent = false, empty }: { list: (Task & { eventTitle?: string | null })[]; today: string; showEvent?: boolean; empty: React.ReactNode }) {
  if (list.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {list.map((t) => {
        const s = dueState(t, today);
        return (
          <li key={t.id} className={`flex items-start gap-3 py-3 ${s === "overdue" ? "-mx-2 rounded-lg bg-[#fbe9ee]/50 px-2" : ""}`}>
            <TaskCheck taskId={t.id} done={t.status === "done"} title={t.title} />
            <div className="min-w-0 flex-1">
              <Link href={`/admin/tarefas/${t.id}`} className={`font-medium text-green hover:underline ${t.status === "done" ? "line-through opacity-60" : ""}`}>
                {t.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <DueText task={t} today={today} />
                <span className="text-xs text-muted">· {assigneesLabel(t.assignees)}</span>
                {showEvent && t.eventTitle && <span className="text-xs text-muted">· {t.eventTitle}</span>}
                {t.priority === "high" && t.status !== "done" && <PriorityPill priority="high" />}
                {t.status !== "todo" && t.status !== "done" && <TaskStatusPill status={t.status} />}
              </div>
            </div>
            <TaskField taskId={t.id} field="status" value={t.status} options={STATUS_OPTIONS} label="status" className="hidden sm:block" />
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------- formulários */

type EventOption = { id: string; title: string; date: string };
const br = (iso: string) => iso.split("-").reverse().join("/");

/** Campos da tarefa. `compact` mostra só o essencial (cadastro rápido). */
export function TaskFields({ task, events, fixedEventId, compact = false }: { task?: Task | null; events: EventOption[]; fixedEventId?: string; compact?: boolean }) {
  const assigned = parseAssignees(task?.assignees);
  return (
    <div className="grid gap-4 md:grid-cols-6">
      <Field label="tarefa *" className={compact ? "md:col-span-3" : "md:col-span-6"}>
        <input name="title" required defaultValue={task?.title} className="a-input" placeholder="ex.: fechar o buffet" />
      </Field>
      {!compact && (
        <Field label="descrição ou detalhes" className="md:col-span-6">
          <textarea name="description" defaultValue={task?.description ?? ""} className="a-input !min-h-20" />
        </Field>
      )}
      <fieldset className={compact ? "md:col-span-3" : "md:col-span-2"}>
        <legend className="a-label">responsável</legend>
        <div className="flex gap-4 py-2">
          {(["nana", "bia"] as const).map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="assignees" value={p} defaultChecked={!task || assigned.includes(p)} className="h-5 w-5 accent-[var(--green)]" />
              {p === "nana" ? "Nana" : "Bia"}
            </label>
          ))}
        </div>
        <span className="a-help !mt-0">marque as duas se ambas participam.</span>
      </fieldset>
      <Field label="prazo" className="md:col-span-2">
        <input type="date" name="dueDate" defaultValue={task?.dueDate ?? ""} className="a-input" />
      </Field>
      <Field label="prioridade" className="md:col-span-2">
        <select name="priority" defaultValue={task?.priority ?? "medium"} className="a-input">
          {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
        </select>
      </Field>
      {fixedEventId ? (
        <input type="hidden" name="eventId" value={fixedEventId} />
      ) : (
        <>
          <Field label="categoria" className="md:col-span-2">
            <select name="category" defaultValue={task?.category ?? "general"} className="a-input">
              <option value="general">tarefa geral da nós</option>
              <option value="event">tarefa de encontro</option>
            </select>
          </Field>
          <Field label="encontro relacionado (opcional)" help="escolher um encontro já marca como tarefa de encontro" className="md:col-span-4">
            <select name="eventId" defaultValue={task?.eventId ?? ""} className="a-input">
              <option value="">— nenhum (tarefa geral) —</option>
              {events.map((e) => <option key={e.id} value={e.id}>{e.title} ({br(e.date)})</option>)}
            </select>
          </Field>
        </>
      )}
      {!compact && (
        <>
          <Field label="status" className="md:col-span-2">
            <select name="status" defaultValue={task?.status ?? "todo"} className="a-input">
              {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field label="observações" className="md:col-span-6">
            <textarea name="notes" defaultValue={task?.notes ?? ""} className="a-input !min-h-20" placeholder="contatos, links, combinados…" />
          </Field>
        </>
      )}
    </div>
  );
}

export function IdeaFields({ idea, categories }: { idea?: Idea | null; categories: string[] }) {
  const year = new Date().getFullYear();
  return (
    <div className="grid gap-4 md:grid-cols-6">
      <Field label="nome da ideia *" className="md:col-span-4">
        <input name="title" required defaultValue={idea?.title} className="a-input" placeholder="ex.: piquenique literário no parque" />
      </Field>
      <Field label="categoria" help="ex.: bem-estar, gastronomia, arte" className="md:col-span-2">
        <input name="category" list="idea-categories" defaultValue={idea?.category ?? ""} className="a-input" autoComplete="off" />
        <datalist id="idea-categories">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
      </Field>
      <Field label="descrição" className="md:col-span-6">
        <textarea name="description" defaultValue={idea?.description ?? ""} className="a-input !min-h-24" placeholder="como seria a experiência?" />
      </Field>
      <Field label="mês previsto" className="md:col-span-2">
        <select name="plannedMonth" defaultValue={idea?.plannedMonth ?? ""} className="a-input">
          <option value="">— a definir —</option>
          {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </Field>
      <Field label="ano previsto" className="md:col-span-1">
        <select name="plannedYear" defaultValue={idea?.plannedYear ?? ""} className="a-input">
          <option value="">—</option>
          {Array.from({ length: 5 }, (_, i) => year - 1 + i)
            .concat(idea?.plannedYear && (idea.plannedYear < year - 1 || idea.plannedYear > year + 3) ? [idea.plannedYear] : [])
            .map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </Field>
      <Field label="responsável" className="md:col-span-1">
        <select name="owner" defaultValue={idea?.owner ?? "ambas"} className="a-input">
          {IDEA_OWNERS.map((o) => <option key={o} value={o}>{OWNER_LABEL[o]}</option>)}
        </select>
      </Field>
      <Field label="orçamento estimado (R$)" className="md:col-span-2">
        <input name="budget" inputMode="decimal" defaultValue={idea?.budgetCents != null ? centsToInput(idea.budgetCents) : ""} className="a-input" placeholder="opcional" />
      </Field>
      <Field label="status" className="md:col-span-2">
        <select name="status" defaultValue={idea?.status ?? "inicial"} className="a-input">
          {IDEA_STATUSES.map((s) => <option key={s} value={s}>{IDEA_STATUS_LABEL[s]}</option>)}
        </select>
      </Field>
      <Field label="observações e referências" help="links, perfis, fornecedores, inspirações" className="md:col-span-4">
        <textarea name="notes" defaultValue={idea?.notes ?? ""} className="a-input !min-h-20" />
      </Field>
    </div>
  );
}

export function StatCard({ label, value, tone = "default", href }: { label: string; value: number | string; tone?: "default" | "alert" | "good"; href?: string }) {
  const color = tone === "alert" ? "border-[#e8a6b8] bg-[#fbe9ee]/60" : tone === "good" ? "border-lime bg-lime/25" : "";
  const inner = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className={`display mt-2 text-4xl normal-case ${tone === "alert" ? "text-[#9d2748]" : "text-green"}`}>{value}</p>
    </>
  );
  return href ? (
    <Link href={href} className={`a-card block transition-colors hover:border-green ${color}`}>{inner}</Link>
  ) : (
    <div className={`a-card ${color}`}>{inner}</div>
  );
}

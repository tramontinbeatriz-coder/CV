/**
 * Workspace das sócias: rótulos e regras puras (sem banco), usadas pelas
 * telas de ideias, tarefas, calendário e pela visão geral. Testado em tests/workspace.test.ts.
 */
import type { IdeaOwner, IdeaStatus, Partner, Task, TaskPriority, TaskStatus } from "./db/schema";

export const MONTH_NAMES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export const PARTNER_LABEL: Record<Partner, string> = { nana: "Nana", bia: "Bia" };
export const OWNER_LABEL: Record<IdeaOwner, string> = { nana: "Nana", bia: "Bia", ambas: "ambas" };

export const IDEA_STATUS_LABEL: Record<IdeaStatus, string> = {
  inicial: "ideia inicial",
  avaliacao: "em avaliação",
  aprovada: "aprovada",
  planejamento: "em planejamento",
  realizada: "realizada",
  arquivada: "arquivada",
};
export const IDEA_STATUS_COLOR: Record<IdeaStatus, string> = {
  inicial: "bg-mist text-ink",
  avaliacao: "bg-[#fff3c4] text-[#6b5400]",
  aprovada: "bg-lime text-green",
  planejamento: "bg-pink/60 text-green",
  realizada: "bg-green text-cream",
  arquivada: "bg-mist text-muted",
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "não iniciada",
  doing: "em andamento",
  waiting: "aguardando terceiros",
  done: "concluída",
};
export const TASK_STATUS_COLOR: Record<TaskStatus, string> = {
  todo: "bg-mist text-ink",
  doing: "bg-[#fff3c4] text-[#6b5400]",
  waiting: "bg-pink/40 text-green",
  done: "bg-lime text-green",
};
export const PRIORITY_LABEL: Record<TaskPriority, string> = { low: "baixa", medium: "média", high: "alta" };
export const PRIORITY_COLOR: Record<TaskPriority, string> = {
  low: "bg-mist text-muted",
  medium: "bg-[#fff3c4] text-[#6b5400]",
  high: "bg-[#fbe9ee] text-[#9d2748]",
};
export const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

/** Quantos dias antes do prazo a tarefa passa a ser "prazo próximo". */
export const DUE_SOON_DAYS = 3;
/** Ideias previstas até quantos meses à frente contam como "próximos meses". */
export const UPCOMING_IDEA_MONTHS = 3;

/* --------------------------------------------------------- responsáveis */

/** "nana,bia" → ["nana","bia"]. Ignora valores desconhecidos; vazio = as duas. */
export function parseAssignees(value: string | null | undefined): Partner[] {
  const list = (value ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter((v): v is Partner => v === "nana" || v === "bia");
  const unique = [...new Set(list)];
  return unique.length ? unique : ["nana", "bia"];
}

/** Lê os responsáveis de um formulário: checkboxes "assignees" (nana/bia) ou um select "assignees" = "ambas". */
export function assigneesFromValues(values: string[]): string {
  const flat = values.flatMap((v) => (v === "ambas" ? ["nana", "bia"] : [v]));
  return parseAssignees(flat.join(",")).join(",");
}

export function assigneesLabel(value: string | null | undefined) {
  const list = parseAssignees(value);
  return list.length === 2 ? "Nana e Bia" : PARTNER_LABEL[list[0]];
}

/** Nome da sessão/e-mail → qual sócia é (para abrir "minhas tarefas" já na pessoa certa). */
export function guessPartner(nameOrEmail: string | null | undefined): Partner | null {
  const v = (nameOrEmail ?? "").toLowerCase();
  if (/\bbia\b|beatriz|tramontin/.test(v)) return "bia";
  if (/\bnana\b|mariana/.test(v)) return "nana";
  return null;
}

/* ----------------------------------------------------------------- prazos */

/** Diferença em dias entre duas datas YYYY-MM-DD (b - a). */
export function daysBetween(a: string, b: string) {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export type DueState = "done" | "overdue" | "today" | "soon" | "later" | "none";

export function dueState(task: Pick<Task, "status" | "dueDate">, today: string): DueState {
  if (task.status === "done") return "done";
  if (!task.dueDate) return "none";
  const diff = daysBetween(today, task.dueDate);
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  if (diff <= DUE_SOON_DAYS) return "soon";
  return "later";
}

export function dueLabel(task: Pick<Task, "status" | "dueDate">, today: string) {
  if (!task.dueDate) return "sem prazo";
  const diff = daysBetween(today, task.dueDate);
  const date = task.dueDate.split("-").reverse().slice(0, 2).join("/");
  if (task.status === "done") return date;
  if (diff < -1) return `atrasada ${-diff} dias · ${date}`;
  if (diff === -1) return `atrasada desde ontem · ${date}`;
  if (diff === 0) return "vence hoje";
  if (diff === 1) return "vence amanhã";
  if (diff <= DUE_SOON_DAYS) return `vence em ${diff} dias · ${date}`;
  return date;
}

export const DUE_COLOR: Record<DueState, string> = {
  done: "text-muted",
  overdue: "font-semibold text-[#9d2748]",
  today: "font-semibold text-[#9d2748]",
  soon: "font-semibold text-[#6b5400]",
  later: "text-ink",
  none: "text-muted",
};

/** Ordem padrão: atrasadas e próximas primeiro, depois prioridade; concluídas no fim. */
export function compareTasks(a: Pick<Task, "status" | "dueDate" | "priority" | "createdAt">, b: typeof a) {
  if ((a.status === "done") !== (b.status === "done")) return a.status === "done" ? 1 : -1;
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  if (a.priority !== b.priority) return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  return a.createdAt < b.createdAt ? -1 : 1;
}

export type TaskCounts = { total: number; todo: number; doing: number; waiting: number; done: number; overdue: number; soon: number; pct: number };

export function countTasks(list: Pick<Task, "status" | "dueDate">[], today: string): TaskCounts {
  const c: TaskCounts = { total: list.length, todo: 0, doing: 0, waiting: 0, done: 0, overdue: 0, soon: 0, pct: 0 };
  for (const t of list) {
    c[t.status]++;
    const s = dueState(t, today);
    if (s === "overdue") c.overdue++;
    if (s === "today" || s === "soon") c.soon++;
  }
  c.pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
  return c;
}

/* ------------------------------------------------------------------ ideias */

/** Valor ordenável do mês previsto (sem previsão vai para o fim). */
export function plannedKey(i: { plannedYear: number | null; plannedMonth: number | null }) {
  if (!i.plannedYear) return 999_999;
  return i.plannedYear * 100 + (i.plannedMonth ?? 12);
}

export function plannedLabel(i: { plannedYear: number | null; plannedMonth: number | null }) {
  if (!i.plannedYear && !i.plannedMonth) return "sem data prevista";
  if (!i.plannedYear) return MONTH_NAMES[(i.plannedMonth ?? 1) - 1];
  if (!i.plannedMonth) return String(i.plannedYear);
  return `${MONTH_NAMES[i.plannedMonth - 1]} ${i.plannedYear}`;
}

/** A ideia está prevista para este mês ou para os próximos `months` meses? */
export function isUpcomingIdea(
  i: { plannedYear: number | null; plannedMonth: number | null; status: IdeaStatus },
  today: string,
  months = UPCOMING_IDEA_MONTHS,
) {
  if (!i.plannedYear || !i.plannedMonth) return false;
  if (i.status === "realizada" || i.status === "arquivada") return false;
  const [y, m] = today.split("-").map(Number);
  const now = y * 12 + (m - 1);
  const planned = i.plannedYear * 12 + (i.plannedMonth - 1);
  return planned >= now && planned <= now + months;
}

/** Data sugerida para o encontro criado a partir de uma ideia: dia 1 do mês previsto (ou daqui a 30 dias). */
export function suggestedEventDate(i: { plannedYear: number | null; plannedMonth: number | null }, today: string) {
  if (i.plannedYear && i.plannedMonth) {
    const candidate = `${i.plannedYear}-${String(i.plannedMonth).padStart(2, "0")}-01`;
    if (candidate >= today) return candidate;
    // mês já começou: usa um dia a partir de hoje dentro do mesmo mês, se ainda der
    if (candidate.slice(0, 7) === today.slice(0, 7)) return today;
  }
  return addDays(today, 30);
}

/* -------------------------------------------------------------- calendário */

/** "2026-12" válido? */
export function parseMonthParam(value: string | undefined, today: string) {
  if (value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value;
  return today.slice(0, 7);
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** Semanas (domingo→sábado) do mês, com null nos dias de fora. */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function monthTitle(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

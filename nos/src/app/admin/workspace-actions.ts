"use server";

/**
 * Ações do workspace das sócias: ideias, tarefas (checklist dos encontros) e datas importantes.
 * Todas checam login, como as demais ações do painel.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  IDEA_OWNERS,
  IDEA_STATUSES,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  events,
  ideas,
  keyDates,
  tasks,
  type IdeaStatus,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/db/schema";
import { parsePriceToCents, slugify, todayISO } from "@/lib/format";
import { addDays, assigneesFromValues, suggestedEventDate } from "@/lib/workspace";
import type { ActionState } from "./actions";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const optional = (fd: FormData, key: string) => str(fd, key) || null;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function refreshPanel() {
  revalidatePath("/admin", "layout");
}

async function eventExists(id: string) {
  const [e] = await db.select({ id: events.id }).from(events).where(eq(events.id, id));
  return !!e;
}

// ------------------------------------------------------------------ ideias
const ideaSchema = z.object({
  title: z.string().min(2, "dê um nome à ideia"),
  plannedMonth: z.coerce.number().int().min(1).max(12).nullable(),
  plannedYear: z.coerce.number().int().min(2020, "ano inválido").max(2100, "ano inválido").nullable(),
  owner: z.enum(IDEA_OWNERS),
  status: z.enum(IDEA_STATUSES),
});

export async function saveIdeaAction(id: string | null, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = ideaSchema.safeParse({
    title: str(fd, "title"),
    plannedMonth: str(fd, "plannedMonth") || null,
    plannedYear: str(fd, "plannedYear") || null,
    owner: str(fd, "owner") || "ambas",
    status: str(fd, "status") || "inicial",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const budget = str(fd, "budget");
  const values = {
    ...parsed.data,
    description: optional(fd, "description"),
    category: optional(fd, "category")?.toLowerCase() ?? null,
    notes: optional(fd, "notes"),
    budgetCents: budget ? parsePriceToCents(budget) : null,
    updatedAt: new Date().toISOString(),
  };
  if (id) {
    const res = await db.update(ideas).set(values).where(eq(ideas.id, id)).returning({ id: ideas.id });
    if (!res.length) return { error: "ideia não encontrada (talvez a outra sócia tenha apagado)." };
  } else {
    await db.insert(ideas).values(values);
  }
  refreshPanel();
  return { ok: true, message: id ? "ideia salva ✓" : "ideia adicionada ✓" };
}

export async function setIdeaStatusAction(id: string, status: string) {
  await requireAdmin();
  if (!(IDEA_STATUSES as readonly string[]).includes(status)) return;
  await db.update(ideas).set({ status: status as IdeaStatus, updatedAt: new Date().toISOString() }).where(eq(ideas.id, id));
  refreshPanel();
}

export async function deleteIdeaAction(id: string): Promise<ActionState> {
  await requireAdmin();
  await db.delete(ideas).where(eq(ideas.id, id));
  refreshPanel();
  return { ok: true };
}

export async function deleteIdeaAndBackAction(id: string) {
  await deleteIdeaAction(id);
  redirect("/admin/ideias");
}

async function uniqueEventSlug(base: string) {
  const root = slugify(base) || "encontro";
  let candidate = root;
  for (let n = 2; ; n++) {
    const [hit] = await db.select({ id: events.id }).from(events).where(eq(events.slug, candidate)).limit(1);
    if (!hit) return candidate;
    candidate = `${root}-${n}`;
  }
}

/**
 * Transforma uma ideia em encontro oficial (rascunho, fora do site).
 * Aproveita nome, descrição e mês previsto; a ideia fica ligada ao encontro
 * (sem copiar observações/orçamento: eles continuam na ideia, que aparece no encontro).
 */
export async function ideaToEventAction(id: string) {
  await requireAdmin();
  const [idea] = await db.select().from(ideas).where(eq(ideas.id, id));
  if (!idea) redirect("/admin/ideias");
  if (idea.eventId && (await eventExists(idea.eventId))) redirect(`/admin/eventos/${idea.eventId}`);

  const today = todayISO();
  const firstParagraph = idea.description?.split(/\n\s*\n/)[0]?.trim() ?? null;
  const [created] = await db
    .insert(events)
    .values({
      title: idea.title,
      slug: await uniqueEventSlug(idea.title),
      summary: firstParagraph ? firstParagraph.slice(0, 280) : null,
      description: idea.description,
      date: suggestedEventDate(idea, today),
      time: "19:00",
      published: false,
      totalSpots: 20,
    })
    .returning({ id: events.id });
  await db
    .update(ideas)
    .set({ eventId: created.id, status: idea.status === "realizada" ? "realizada" : "planejamento", updatedAt: new Date().toISOString() })
    .where(eq(ideas.id, id));
  refreshPanel();
  redirect(`/admin/eventos/${created.id}?da_ideia=1`);
}

// ------------------------------------------------------------------ tarefas
const taskSchema = z.object({
  title: z.string().min(2, "dê um nome à tarefa"),
  category: z.enum(TASK_CATEGORIES),
  priority: z.enum(TASK_PRIORITIES),
  status: z.enum(TASK_STATUSES),
  dueDate: z.string().regex(isoDate, "prazo inválido").nullable(),
});

export async function saveTaskAction(id: string | null, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const eventId = optional(fd, "eventId");
  const parsed = taskSchema.safeParse({
    title: str(fd, "title"),
    category: eventId ? "event" : str(fd, "category") || "general",
    priority: str(fd, "priority") || "medium",
    status: str(fd, "status") || "todo",
    dueDate: optional(fd, "dueDate"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (eventId && !(await eventExists(eventId))) return { error: "encontro não encontrado." };
  const assignees = fd.getAll("assignees").filter((v): v is string => typeof v === "string");

  const now = new Date().toISOString();
  const values = {
    ...parsed.data,
    eventId,
    assignees: assigneesFromValues(assignees),
    description: optional(fd, "description"),
    notes: optional(fd, "notes"),
    updatedAt: now,
  };
  if (id) {
    const [current] = await db.select({ status: tasks.status, completedAt: tasks.completedAt }).from(tasks).where(eq(tasks.id, id));
    if (!current) return { error: "tarefa não encontrada (talvez a outra sócia tenha apagado)." };
    const completedAt = values.status === "done" ? current.completedAt ?? now : null;
    await db.update(tasks).set({ ...values, completedAt }).where(eq(tasks.id, id));
  } else {
    await db.insert(tasks).values({ ...values, completedAt: values.status === "done" ? now : null });
  }
  refreshPanel();
  return { ok: true, message: id ? "tarefa salva ✓" : "tarefa adicionada ✓" };
}

/** Edição rápida de um campo (tabela, kanban, checklist do encontro). */
export async function updateTaskFieldAction(id: string, field: string, value: string): Promise<ActionState> {
  await requireAdmin();
  const now = new Date().toISOString();
  let patch: Partial<typeof tasks.$inferInsert>;
  switch (field) {
    case "status": {
      if (!(TASK_STATUSES as readonly string[]).includes(value)) return { error: "status inválido" };
      patch = { status: value as TaskStatus, completedAt: value === "done" ? now : null };
      break;
    }
    case "priority":
      if (!(TASK_PRIORITIES as readonly string[]).includes(value)) return { error: "prioridade inválida" };
      patch = { priority: value as TaskPriority };
      break;
    case "assignees":
      patch = { assignees: assigneesFromValues(value.split(",")) };
      break;
    case "dueDate":
      if (value && !isoDate.test(value)) return { error: "prazo inválido" };
      patch = { dueDate: value || null };
      break;
    case "eventId":
      if (value && !(await eventExists(value))) return { error: "encontro não encontrado" };
      patch = value ? { eventId: value, category: "event" } : { eventId: null, category: "general" };
      break;
    default:
      return { error: "campo inválido" };
  }
  const res = await db.update(tasks).set({ ...patch, updatedAt: now }).where(eq(tasks.id, id)).returning({ id: tasks.id });
  if (!res.length) return { error: "tarefa não encontrada (talvez tenha sido apagada)." };
  refreshPanel();
  return { ok: true };
}

export async function deleteTaskAction(id: string): Promise<ActionState> {
  await requireAdmin();
  await db.delete(tasks).where(eq(tasks.id, id));
  refreshPanel();
  return { ok: true };
}

export async function deleteTaskAndBackAction(id: string, back: string) {
  await deleteTaskAction(id);
  redirect(back.startsWith("/admin") ? back : "/admin/tarefas");
}

/** Checklist básico de organização (prazos contados a partir da data do encontro). */
const CHECKLIST_TEMPLATE: { title: string; offset: number; priority: TaskPriority }[] = [
  { title: "definir conceito, formato e parceiras", offset: -45, priority: "high" },
  { title: "fechar local e data", offset: -40, priority: "high" },
  { title: "definir valor e número de vagas", offset: -35, priority: "medium" },
  { title: "criar arte e textos de divulgação", offset: -30, priority: "medium" },
  { title: "publicar no site e abrir inscrições", offset: -28, priority: "high" },
  { title: "divulgar no instagram", offset: -21, priority: "medium" },
  { title: "confirmar fornecedores e materiais", offset: -10, priority: "high" },
  { title: "mandar lembrete para as inscritas", offset: -2, priority: "medium" },
  { title: "montar o espaço e conferir tudo no dia", offset: 0, priority: "high" },
  { title: "pós-encontro: fotos, agradecimento e financeiro", offset: 3, priority: "low" },
];

export async function addEventChecklistAction(eventId: string): Promise<ActionState> {
  await requireAdmin();
  const [e] = await db.select({ date: events.date }).from(events).where(eq(events.id, eventId));
  if (!e) return { error: "encontro não encontrado." };
  const existing = new Set(
    (await db.select({ title: tasks.title }).from(tasks).where(eq(tasks.eventId, eventId))).map((t) => t.title.toLowerCase()),
  );
  const today = todayISO();
  const toAdd = CHECKLIST_TEMPLATE.filter((t) => !existing.has(t.title)).map((t) => {
    const due = addDays(e.date, t.offset);
    return {
      title: t.title,
      category: "event" as const,
      eventId,
      priority: t.priority,
      assignees: "nana,bia",
      dueDate: due < today && t.offset < 0 ? (e.date < today ? due : today) : due,
    };
  });
  if (toAdd.length) await db.insert(tasks).values(toAdd);
  refreshPanel();
  return { ok: true, message: toAdd.length ? `${toAdd.length} tarefas adicionadas ✓` : "o checklist básico já está aqui." };
}

// ------------------------------------------------------- datas importantes
export async function saveKeyDateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const title = str(fd, "title");
  const date = str(fd, "date");
  if (title.length < 2) return { error: "dê um nome para a data." };
  if (!isoDate.test(date)) return { error: "escolha a data." };
  await db.insert(keyDates).values({ title, date, notes: optional(fd, "notes") });
  refreshPanel();
  return { ok: true, message: "data adicionada ✓" };
}

export async function deleteKeyDateAction(id: string): Promise<ActionState> {
  await requireAdmin();
  await db.delete(keyDates).where(eq(keyDates.id, id));
  refreshPanel();
  return { ok: true };
}

import "server-only";
import { asc, desc, eq, gte, and, lte } from "drizzle-orm";
import { db } from "./db";
import { events, ideas, keyDates, tasks, type Idea, type Task } from "./db/schema";
import { compareTasks, countTasks, type TaskCounts } from "./workspace";

export type TaskRow = Task & { eventTitle: string | null; eventDate: string | null };
export type IdeaRow = Idea & { eventTitle: string | null };

export async function listTasks(): Promise<TaskRow[]> {
  const rows = await db
    .select({ t: tasks, eventTitle: events.title, eventDate: events.date })
    .from(tasks)
    .leftJoin(events, eq(events.id, tasks.eventId));
  return rows.map((r) => ({ ...r.t, eventTitle: r.eventTitle, eventDate: r.eventDate })).sort(compareTasks);
}

export async function getTask(id: string) {
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id));
  return t ?? null;
}

export async function getEventTasks(eventId: string) {
  const list = await db.select().from(tasks).where(eq(tasks.eventId, eventId));
  return list.sort(compareTasks);
}

/** Progresso do checklist de cada encontro (só encontros com tarefas). */
export async function taskCountsByEvent(today: string) {
  const list = await db.select({ eventId: tasks.eventId, status: tasks.status, dueDate: tasks.dueDate }).from(tasks);
  const groups = new Map<string, typeof list>();
  for (const t of list) {
    if (!t.eventId) continue;
    groups.set(t.eventId, [...(groups.get(t.eventId) ?? []), t]);
  }
  return new Map<string, TaskCounts>([...groups].map(([id, l]) => [id, countTasks(l, today)]));
}

export async function listIdeas(): Promise<IdeaRow[]> {
  const rows = await db
    .select({ i: ideas, eventTitle: events.title })
    .from(ideas)
    .leftJoin(events, eq(events.id, ideas.eventId))
    .orderBy(desc(ideas.createdAt));
  return rows.map((r) => ({ ...r.i, eventTitle: r.eventTitle }));
}

export async function getIdea(id: string) {
  const [i] = await db.select().from(ideas).where(eq(ideas.id, id));
  return i ?? null;
}

export async function getIdeaForEvent(eventId: string) {
  const [i] = await db.select().from(ideas).where(eq(ideas.eventId, eventId)).limit(1);
  return i ?? null;
}

export async function listKeyDates(from?: string, to?: string) {
  const where = from && to ? and(gte(keyDates.date, from), lte(keyDates.date, to)) : undefined;
  return db.select().from(keyDates).where(where).orderBy(asc(keyDates.date));
}

/** Encontros para os selects de "encontro relacionado" (próximos primeiro, depois os passados recentes). */
export async function eventOptions(today: string) {
  const all = await db.select({ id: events.id, title: events.title, date: events.date }).from(events).orderBy(asc(events.date));
  const upcoming = all.filter((e) => e.date >= today);
  const past = all.filter((e) => e.date < today).reverse();
  return [...upcoming, ...past];
}

/** Desliga tarefas e ideias de um encontro antes de ele ser excluído (nada é apagado). */
export async function detachEventFromWorkspace(eventId: string) {
  const now = new Date().toISOString();
  await db.update(tasks).set({ eventId: null, category: "general", updatedAt: now }).where(eq(tasks.eventId, eventId));
  await db
    .update(ideas)
    .set({ status: "aprovada", updatedAt: now })
    .where(and(eq(ideas.eventId, eventId), eq(ideas.status, "planejamento")));
  await db.update(ideas).set({ eventId: null, updatedAt: now }).where(eq(ideas.eventId, eventId));
}

import Link from "next/link";
import { AdminForm, ConfirmButton } from "@/components/admin/client";
import { LiveRefresh } from "@/components/admin/workspace-client";
import { IdeaStatusPill } from "@/components/admin/workspace-ui";
import { deleteKeyDateAction, saveKeyDateAction } from "@/app/admin/workspace-actions";
import { getAllEventsForAdmin } from "@/lib/events";
import { formatTime, todayISO, weekdayOf } from "@/lib/format";
import { listIdeas, listKeyDates, listTasks } from "@/lib/workspace-queries";
import { assigneesLabel, dueState, monthGrid, monthTitle, parseMonthParam, shiftMonth } from "@/lib/workspace";

type Item = { kind: "event" | "draft" | "task" | "task-done" | "task-late" | "date"; label: string; href?: string; title: string };

const CHIP: Record<Item["kind"], string> = {
  event: "bg-green text-cream",
  draft: "border border-dashed border-green bg-pink/30 text-green",
  task: "bg-lime/70 text-green",
  "task-late": "bg-[#fbe9ee] text-[#9d2748]",
  "task-done": "bg-mist text-muted line-through",
  date: "bg-[#fff3c4] text-[#6b5400]",
};
const ICON: Record<Item["kind"], string> = { event: "●", draft: "◌", task: "☐", "task-late": "⚠", "task-done": "☑", date: "★" };
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const today = todayISO();
  const month = parseMonthParam(mes, today);
  const from = `${month}-01`;
  const to = `${month}-31`;
  const [events, tasks, dates, ideas] = await Promise.all([getAllEventsForAdmin(), listTasks(), listKeyDates(from, to), listIdeas()]);
  const [y, m] = month.split("-").map(Number);

  const byDay = new Map<string, Item[]>();
  const add = (day: string, item: Item) => byDay.set(day, [...(byDay.get(day) ?? []), item]);
  for (const e of events.filter((e) => e.date.startsWith(month))) {
    add(e.date, {
      kind: e.published ? "event" : "draft",
      label: `${formatTime(e.time)} ${e.title}`,
      title: `${e.published ? "encontro programado" : "encontro em planejamento (rascunho)"}: ${e.title}`,
      href: `/admin/eventos/${e.id}`,
    });
  }
  for (const d of dates) add(d.date, { kind: "date", label: d.title, title: `data importante: ${d.title}${d.notes ? ` — ${d.notes}` : ""}` });
  for (const t of tasks.filter((t) => t.dueDate?.startsWith(month))) {
    const s = dueState(t, today);
    add(t.dueDate!, {
      kind: s === "done" ? "task-done" : s === "overdue" ? "task-late" : "task",
      label: t.title,
      title: `prazo de tarefa: ${t.title} · ${assigneesLabel(t.assignees)}${t.eventTitle ? ` · ${t.eventTitle}` : ""}`,
      href: `/admin/tarefas/${t.id}`,
    });
  }
  const monthIdeas = ideas.filter((i) => i.plannedYear === y && i.plannedMonth === m && i.status !== "arquivada");
  const days = [...byDay.keys()].sort();

  return (
    <div className="space-y-6">
      <LiveRefresh />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-5xl text-green">calendário</h1>
          <p className="mt-1 text-sm text-muted">encontros, prazos das tarefas e datas importantes da nós, mês a mês.</p>
        </div>
        <nav className="flex items-center gap-2" aria-label="mês">
          <Link href={`/admin/calendario?mes=${shiftMonth(month, -1)}`} className="a-btn a-btn-soft" aria-label="mês anterior">←</Link>
          <span className="min-w-40 text-center text-lg font-semibold text-green">{monthTitle(month)}</span>
          <Link href={`/admin/calendario?mes=${shiftMonth(month, 1)}`} className="a-btn a-btn-soft" aria-label="próximo mês">→</Link>
          {month !== today.slice(0, 7) && <Link href="/admin/calendario" className="text-sm underline">hoje</Link>}
        </nav>
      </header>

      <ul className="flex flex-wrap gap-2 text-xs" aria-label="legenda">
        {(
          [
            ["event", "encontro programado"],
            ["draft", "encontro em planejamento"],
            ["task", "prazo de tarefa"],
            ["task-late", "tarefa atrasada"],
            ["task-done", "tarefa concluída"],
            ["date", "data importante"],
          ] as [Item["kind"], string][]
        ).map(([k, l]) => (
          <li key={k} className={`a-pill ${CHIP[k]}`}>{ICON[k]} {l}</li>
        ))}
      </ul>

      {/* computador: grade do mês */}
      <section className="a-card hidden !p-3 md:block">
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-wide text-muted">
          {WEEK.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        {monthGrid(month).map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-1">
            {week.map((day, di) =>
              day ? (
                <div key={day} className={`min-h-28 rounded-lg border p-1.5 ${day === today ? "border-green bg-lime/20" : "border-line"}`}>
                  <p className={`text-right text-xs ${day === today ? "font-bold text-green" : "text-muted"}`}>{Number(day.slice(8))}</p>
                  <ul className="mt-1 space-y-1">
                    {(byDay.get(day) ?? []).map((it, i) => (
                      <li key={i}><Chip item={it} /></li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div key={`v${di}`} />
              ),
            )}
          </div>
        ))}
      </section>

      {/* celular: agenda do mês */}
      <section className="a-card md:hidden">
        {days.length === 0 ? (
          <p className="text-sm text-muted">nada marcado em {monthTitle(month)}.</p>
        ) : (
          <ul className="divide-y divide-line">
            {days.map((day) => (
              <li key={day} className="flex gap-3 py-3">
                <div className={`w-12 shrink-0 text-center ${day === today ? "text-green" : ""}`}>
                  <p className="display text-2xl normal-case text-green">{Number(day.slice(8))}</p>
                  <p className="text-xs text-muted">{weekdayOf(day).slice(0, 3)}</p>
                </div>
                <ul className="min-w-0 flex-1 space-y-1">
                  {byDay.get(day)!.map((it, i) => <li key={i}><Chip item={it} /></li>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="a-card">
          <h2 className="mb-3 text-lg font-semibold text-green">ideias previstas para {monthTitle(month)}</h2>
          {monthIdeas.length === 0 ? (
            <p className="text-sm text-muted">nenhuma ideia prevista para este mês. <Link href="/admin/ideias" className="underline">banco de ideias</Link></p>
          ) : (
            <ul className="divide-y divide-line">
              {monthIdeas.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <Link href={`/admin/ideias/${i.id}`} className="font-medium text-green hover:underline">{i.title}</Link>
                  <IdeaStatusPill status={i.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="a-card space-y-4">
          <h2 className="text-lg font-semibold text-green">datas importantes da nós em {monthTitle(month)}</h2>
          {dates.length > 0 && (
            <ul className="divide-y divide-line">
              {dates.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <span>
                    <strong className="text-green">{d.date.split("-").reverse().slice(0, 2).join("/")}</strong> · {d.title}
                    {d.notes && <span className="block text-xs text-muted">{d.notes}</span>}
                  </span>
                  <ConfirmButton action={deleteKeyDateAction.bind(null, d.id)} message={`apagar a data “${d.title}”?`} className="a-btn !px-2 !py-1 text-xs text-muted hover:text-[#b23b5a]">
                    apagar
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          )}
          <AdminForm action={saveKeyDateAction} submitLabel="adicionar data" stickyFooter={false} resetOnSuccess>
            <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
              <label className="block">
                <span className="a-label">o quê</span>
                <input name="title" required className="a-input" placeholder="ex.: aniversário da nós" />
              </label>
              <label className="block">
                <span className="a-label">data</span>
                <input name="date" type="date" required defaultValue={month === today.slice(0, 7) ? today : from} className="a-input" />
              </label>
              <label className="block sm:col-span-2">
                <span className="a-label">observação (opcional)</span>
                <input name="notes" className="a-input" />
              </label>
            </div>
          </AdminForm>
        </section>
      </div>
    </div>
  );
}

function Chip({ item }: { item: Item }) {
  const cls = `block truncate rounded-md px-1.5 py-0.5 text-left text-xs font-medium ${CHIP[item.kind]}`;
  const content = <>{ICON[item.kind]} {item.label}</>;
  return item.href ? (
    <Link href={item.href} title={item.title} className={`${cls} hover:opacity-80`}>{content}</Link>
  ) : (
    <span title={item.title} className={cls}>{content}</span>
  );
}

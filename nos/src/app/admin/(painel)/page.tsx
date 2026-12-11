import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, partnershipRequests, registrations, waitlistEntries } from "@/lib/db/schema";
import { getContent, isPlaceholder, CONTENT_FIELDS, type ContentKey } from "@/lib/content";
import { getAllEventsForAdmin, getUpcomingEvents } from "@/lib/events";
import { formatDateTime, formatDayMonth, formatPrice, formatTime, todayISO } from "@/lib/format";
import { PARTNERS } from "@/lib/db/schema";
import { listIdeas, listTasks } from "@/lib/workspace-queries";
import { PARTNER_LABEL, UPCOMING_IDEA_MONTHS, countTasks, isUpcomingIdea, parseAssignees, plannedKey, plannedLabel } from "@/lib/workspace";
import { IdeaStatusPill, ProgressBar, StatCard, TaskChecklist } from "@/components/admin/workspace-ui";
import { LiveRefresh } from "@/components/admin/workspace-client";
import { config } from "@/lib/config";
import { PaymentPill, SpotsBar, StatusPill } from "@/components/admin/ui";

export default async function Dashboard() {
  const today = todayISO();
  const [upcoming, content, recent, [totals], [wait], [partners], allTasks, allIdeas, allEvents] = await Promise.all([
    getUpcomingEvents(),
    getContent(),
    db
      .select({ r: registrations, title: events.title })
      .from(registrations)
      .innerJoin(events, eq(events.id, registrations.eventId))
      .orderBy(desc(registrations.createdAt))
      .limit(8),
    db
      .select({
        paid: sql<number>`sum(case when ${registrations.paymentStatus} = 'paid' then 1 else 0 end)`,
        revenue: sql<number>`sum(case when ${registrations.paymentStatus} = 'paid' then ${registrations.amountCents} else 0 end)`,
      })
      .from(registrations),
    db.select({ n: sql<number>`count(*)` }).from(waitlistEntries),
    db.select({ n: sql<number>`count(*)` }).from(partnershipRequests).where(eq(partnershipRequests.answered, false)),
    listTasks(),
    listIdeas(),
    getAllEventsForAdmin(),
  ]);
  const taskCounts = countTasks(allTasks, today);
  const nextTasks = allTasks.filter((t) => t.status !== "done" && t.dueDate).slice(0, 8); // já vem ordenada por prazo
  const upcomingIdeas = allIdeas.filter((i) => isUpcomingIdea(i, today)).sort((a, b) => plannedKey(a) - plannedKey(b));
  const planningEvents = allEvents.filter((e) => !e.published && e.date >= today).reverse();
  const placeholders = (Object.keys(CONTENT_FIELDS) as ContentKey[]).filter((k) => isPlaceholder(content[k]));

  return (
    <div className="space-y-8">
      <LiveRefresh />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">oi! 🤍</p>
          <h1 className="display text-5xl text-green">visão geral</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/eventos/novo" className="a-btn a-btn-primary">+ novo encontro</Link>
          <Link href="/admin/tarefas?nova=1" className="a-btn a-btn-soft">+ tarefa</Link>
          <Link href="/admin/ideias?nova=1" className="a-btn a-btn-soft">+ ideia</Link>
          <Link href="/admin/galeria" className="a-btn a-btn-soft">adicionar fotos</Link>
        </div>
      </header>

      {config.paymentProvider === "mock" && (
        <div className="a-card border-pink bg-pink/15">
          <p className="font-semibold text-green">pagamentos em modo teste</p>
          <p className="mt-1 text-sm">
            ninguém é cobrado de verdade enquanto <code>PAYMENT_PROVIDER=mock</code>. para receber pagamentos, siga o passo a passo em
            <code> docs/PAGAMENTOS.md</code>.
          </p>
        </div>
      )}
      {Number(partners?.n ?? 0) > 0 && (
        <div className="a-card border-pink bg-pink/15">
          <p className="font-semibold text-green">
            {partners.n} {Number(partners.n) === 1 ? "pedido de parceria aguardando resposta" : "pedidos de parceria aguardando resposta"}
          </p>
          <p className="mt-1 text-sm">
            <Link className="underline" href="/admin/parcerias">ver parcerias</Link>
          </p>
        </div>
      )}
      {placeholders.length > 0 && (
        <div className="a-card border-lime bg-lime/25">
          <p className="font-semibold text-green">{placeholders.length} textos ainda estão como [placeholder]</p>
          <p className="mt-1 text-sm">
            {placeholders.map((k) => CONTENT_FIELDS[k].label).join(" · ")} —{" "}
            <Link href="/admin/conteudo" className="underline">editar agora</Link>
          </p>
        </div>
      )}

      <section className="space-y-4" aria-labelledby="organizacao-titulo">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="organizacao-titulo" className="text-lg font-semibold text-green">organização da nós</h2>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/tarefas" className="a-btn a-btn-soft">central de tarefas</Link>
            <Link href="/admin/calendario" className="a-btn a-btn-soft">calendário</Link>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="tarefas pendentes" value={taskCounts.total - taskCounts.done} href="/admin/tarefas" />
          <StatCard label="em andamento" value={taskCounts.doing} href="/admin/tarefas?status=doing" />
          <StatCard label="concluídas" value={taskCounts.done} tone="good" href="/admin/tarefas?status=done" />
          <StatCard label="atrasadas" value={taskCounts.overdue} tone={taskCounts.overdue ? "alert" : "default"} href="/admin/tarefas?prazo=atrasadas" />
        </div>
        {taskCounts.total > 0 && <div className="a-card !py-4"><ProgressBar counts={taskCounts} label="tarefas concluídas" /></div>}

        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          <div className="a-card">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold text-green">próximos prazos</h3>
              <Link href="/admin/tarefas?prazo=semana" className="text-sm underline">ver todos</Link>
            </div>
            <TaskChecklist list={nextTasks} today={today} showEvent empty={<>nenhuma tarefa com prazo pendente. <Link className="underline" href="/admin/tarefas">criar tarefa</Link></>} />
          </div>
          <div className="a-card">
            <h3 className="mb-3 font-semibold text-green">tarefas por responsável</h3>
            <ul className="space-y-4">
              {PARTNERS.map((p) => {
                const mine = allTasks.filter((t) => parseAssignees(t.assignees).includes(p));
                const c = countTasks(mine, today);
                return (
                  <li key={p}>
                    <Link href={`/admin/tarefas?visao=minhas&quem=${p}`} className="flex items-baseline justify-between gap-2 hover:underline">
                      <span className="font-semibold text-green">{PARTNER_LABEL[p]}</span>
                      <span className="text-sm">
                        {c.total - c.done} pendentes · {c.doing} em andamento
                      </span>
                    </Link>
                    <div className="mt-1"><ProgressBar counts={c} /></div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="a-card">
            <h3 className="mb-3 font-semibold text-green">encontros em planejamento (rascunhos)</h3>
            {planningEvents.length === 0 ? (
              <p className="text-sm text-muted">nenhum rascunho com data futura.</p>
            ) : (
              <ul className="divide-y divide-line">
                {planningEvents.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <Link href={`/admin/eventos/${e.id}#organizacao`} className="font-medium text-green hover:underline">{e.title}</Link>
                    <span className="whitespace-nowrap text-muted">{formatDayMonth(e.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="a-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-green">ideias para os próximos meses</h3>
              <Link href="/admin/ideias" className="text-sm underline">banco de ideias</Link>
            </div>
            {upcomingIdeas.length === 0 ? (
              <p className="text-sm text-muted">nenhuma ideia prevista para os próximos {UPCOMING_IDEA_MONTHS} meses.</p>
            ) : (
              <ul className="divide-y divide-line">
                {upcomingIdeas.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <Link href={`/admin/ideias/${i.id}`} className="font-medium text-green hover:underline">{i.title}</Link>
                    <span className="flex items-center gap-2 text-muted">{plannedLabel(i)} <IdeaStatusPill status={i.status} /></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="próximos encontros" value={String(upcoming.length)} />
        <Stat label="inscrições pagas" value={String(totals?.paid ?? 0)} />
        <Stat label="valor confirmado" value={formatPrice(Number(totals?.revenue ?? 0))} />
        <Stat label="na lista de espera" value={String(wait?.n ?? 0)} />
      </section>

      <section className="a-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-green">próximos encontros</h2>
          <Link href="/admin/eventos" className="text-sm underline">ver todos</Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">nenhum encontro publicado. <Link className="underline" href="/admin/eventos/novo">criar o primeiro</Link></p>
        ) : (
          <div className="overflow-x-auto">
            <table className="a-table">
              <thead>
                <tr><th>encontro</th><th>data</th><th>status</th><th>vagas</th><th></th></tr>
              </thead>
              <tbody>
                {upcoming.map((e) => (
                  <tr key={e.id}>
                    <td className="font-semibold text-green">{e.title}</td>
                    <td>{formatDayMonth(e.date)} · {formatTime(e.time)}</td>
                    <td><StatusPill status={e.effective} /></td>
                    <td className="min-w-44"><SpotsBar event={e} /></td>
                    <td className="text-right"><Link className="a-btn a-btn-soft !py-1" href={`/admin/eventos/${e.id}`}>editar</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="a-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-green">últimas inscrições</h2>
          <Link href="/admin/inscricoes" className="text-sm underline">ver todas</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="a-table">
            <thead><tr><th>nome</th><th>encontro</th><th>pagamento</th><th>quando</th></tr></thead>
            <tbody>
              {recent.map(({ r, title }) => (
                <tr key={r.id}>
                  <td>{r.name}<span className="block text-xs text-muted">{r.email}</span></td>
                  <td>{title}</td>
                  <td><PaymentPill registration={r} /></td>
                  <td className="whitespace-nowrap text-muted">{formatDateTime(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="a-card">
      <p className="text-sm text-muted">{label}</p>
      <p className="display mt-2 text-4xl normal-case text-green">{value}</p>
    </div>
  );
}

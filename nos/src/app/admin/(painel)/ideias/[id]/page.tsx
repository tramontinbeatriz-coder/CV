import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm, ConfirmButton } from "@/components/admin/client";
import { IdeaFields, IdeaStatusPill } from "@/components/admin/workspace-ui";
import { deleteIdeaAndBackAction, ideaToEventAction, saveIdeaAction } from "@/app/admin/workspace-actions";
import { getEventById } from "@/lib/events";
import { formatDateTime, formatDayMonth, todayISO } from "@/lib/format";
import { getIdea, listIdeas } from "@/lib/workspace-queries";
import { plannedLabel, suggestedEventDate } from "@/lib/workspace";

export default async function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const idea = await getIdea(id);
  if (!idea) notFound();
  const [all, event] = await Promise.all([listIdeas(), idea.eventId ? getEventById(idea.eventId) : null]);
  const categories = [...new Set(all.map((i) => i.category).filter((c): c is string => !!c))].sort();
  const canConvert = !event && idea.status !== "arquivada" && idea.status !== "realizada";

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/admin/ideias" className="text-sm underline">← banco de ideias</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-5xl text-green">{idea.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <IdeaStatusPill status={idea.status} /> previsão: {plannedLabel(idea)} · cadastrada em {formatDateTime(idea.createdAt)}
          </p>
        </div>
        <ConfirmButton
          action={deleteIdeaAndBackAction.bind(null, idea.id)}
          message={`apagar a ideia “${idea.title}”?${event ? " o encontro criado a partir dela continua." : ""}`}
        >
          apagar ideia
        </ConfirmButton>
      </header>

      {event ? (
        <section className="a-card border-lime bg-lime/25">
          <p className="font-semibold text-green">✓ esta ideia virou o encontro “{event.title}” ({formatDayMonth(event.date)})</p>
          <p className="mt-1 text-sm">a organização (checklist e tarefas) fica na página do encontro.</p>
          <Link href={`/admin/eventos/${event.id}`} className="a-btn a-btn-primary mt-3">abrir o encontro →</Link>
        </section>
      ) : (
        canConvert && (
          <section className={`a-card ${idea.status === "aprovada" ? "border-pink bg-pink/10" : ""}`}>
            <p className="font-semibold text-green">transformar em encontro oficial</p>
            <p className="mt-1 text-sm text-muted">
              cria um encontro em rascunho (fora do site) com o nome e a descrição desta ideia, na data sugerida de{" "}
              <strong>{formatDayMonth(suggestedEventDate(idea, todayISO()))}</strong>. depois é só ajustar data, local, valor e vagas.
              {idea.status !== "aprovada" && idea.status !== "planejamento" && " (dica: normalmente só ideias aprovadas viram encontro.)"}
            </p>
            <form action={ideaToEventAction.bind(null, idea.id)} className="mt-3">
              <button className="a-btn a-btn-primary">virar encontro →</button>
            </form>
          </section>
        )
      )}

      <AdminForm action={saveIdeaAction.bind(null, idea.id)} submitLabel="salvar ideia" className="a-card">
        <IdeaFields idea={idea} categories={categories} />
      </AdminForm>
    </div>
  );
}

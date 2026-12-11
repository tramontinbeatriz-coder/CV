import Link from "next/link";
import { AdminForm, ConfirmButton } from "@/components/admin/client";
import { FilterForm, IdeaStatusSelect, LiveRefresh } from "@/components/admin/workspace-client";
import { IdeaFields, IdeaStatusPill } from "@/components/admin/workspace-ui";
import { deleteIdeaAction, ideaToEventAction, saveIdeaAction } from "@/app/admin/workspace-actions";
import { IDEA_STATUSES, type IdeaStatus } from "@/lib/db/schema";
import { formatDateTime, formatPrice, todayISO } from "@/lib/format";
import { listIdeas, type IdeaRow } from "@/lib/workspace-queries";
import { IDEA_STATUS_LABEL, MONTH_NAMES, OWNER_LABEL, isUpcomingIdea, plannedKey, plannedLabel } from "@/lib/workspace";

type Search = { q?: string; categoria?: string; mes?: string; ano?: string; status?: string; visao?: string; ordem?: string; nova?: string };

export default async function IdeasPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const all = await listIdeas();
  const today = todayISO();
  const view = sp.visao === "tabela" ? "tabela" : "cards";
  const categories = [...new Set(all.map((i) => i.category).filter((c): c is string => !!c))].sort();
  const years = [...new Set(all.map((i) => i.plannedYear).filter((y): y is number => !!y))].sort();

  const q = (sp.q ?? "").trim().toLowerCase();
  const list = all
    .filter((i) => !q || i.title.toLowerCase().includes(q))
    .filter((i) => !sp.categoria || i.category === sp.categoria)
    .filter((i) => !sp.mes || String(i.plannedMonth) === sp.mes)
    .filter((i) => !sp.ano || String(i.plannedYear) === sp.ano)
    .filter((i) => (sp.status ? i.status === sp.status : true))
    .sort((a, b) => {
      if (sp.ordem === "recentes") return a.createdAt < b.createdAt ? 1 : -1;
      // arquivadas e realizadas vão para o fim; o resto por mês previsto
      const done = (i: IdeaRow) => (i.status === "arquivada" || i.status === "realizada" ? 1 : 0);
      return done(a) - done(b) || plannedKey(a) - plannedKey(b) || (a.createdAt < b.createdAt ? 1 : -1);
    });
  const upcoming = all.filter((i) => isUpcomingIdea(i, today)).sort((a, b) => plannedKey(a) - plannedKey(b));
  const viewHref = (v: string) => {
    const p = new URLSearchParams(Object.entries(sp).filter(([, v]) => !!v) as [string, string][]);
    p.set("visao", v);
    p.delete("nova");
    return `/admin/ideias?${p}`;
  };

  return (
    <div className="space-y-6">
      <LiveRefresh />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-5xl text-green">banco de ideias</h1>
          <p className="mt-1 text-sm text-muted">experiências e encontros que a gente quer fazer. quando uma ideia é aprovada, vira encontro com um clique.</p>
        </div>
        <div className="flex rounded-full bg-white p-1 text-sm shadow-sm" role="tablist" aria-label="formato">
          {(["cards", "tabela"] as const).map((v) => (
            <Link key={v} href={viewHref(v)} role="tab" aria-selected={view === v} className={`rounded-full px-4 py-1.5 font-semibold ${view === v ? "bg-green text-cream" : "text-green"}`}>
              {v}
            </Link>
          ))}
        </div>
      </header>

      <details className="a-card group" open={all.length === 0 || !!sp.nova}>
        <summary className="cursor-pointer list-none text-lg font-semibold text-green">
          <span className="group-open:hidden">+ nova ideia</span>
          <span className="hidden group-open:inline">nova ideia</span>
        </summary>
        <AdminForm action={saveIdeaAction.bind(null, null)} submitLabel="adicionar ideia" stickyFooter={false} resetOnSuccess className="mt-4">
          <IdeaFields categories={categories} />
        </AdminForm>
      </details>

      {upcoming.length > 0 && (
        <section className="a-card border-pink bg-pink/10">
          <h2 className="text-lg font-semibold text-green">previstas para os próximos meses</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {upcoming.map((i) => (
              <li key={i.id}>
                <Link href={`/admin/ideias/${i.id}`} className="a-pill border border-pink bg-white text-green hover:bg-lime/40">
                  {i.title} · {plannedLabel(i)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="a-card space-y-5">
        <FilterForm keep={["visao"]}>
          <label className="block min-w-48 flex-1">
            <span className="a-label">buscar pelo nome</span>
            <input name="q" type="search" defaultValue={sp.q ?? ""} className="a-input !py-2" placeholder="ex.: cerâmica" />
          </label>
          <Select name="categoria" label="categoria" value={sp.categoria} options={categories.map((c) => [c, c])} />
          <Select name="mes" label="mês" value={sp.mes} options={MONTH_NAMES.map((m, i) => [String(i + 1), m])} />
          <Select name="ano" label="ano" value={sp.ano} options={years.map((y) => [String(y), String(y)])} />
          <Select name="status" label="status" value={sp.status} options={IDEA_STATUSES.map((s) => [s, IDEA_STATUS_LABEL[s]])} />
          <Select name="ordem" label="ordenar" value={sp.ordem} all="mês previsto" options={[["recentes", "cadastradas por último"]]} />
        </FilterForm>

        <p className="text-sm text-muted">{list.length} {list.length === 1 ? "ideia" : "ideias"}{list.length !== all.length && ` de ${all.length}`}</p>

        {all.length === 0 ? (
          <p className="text-sm text-muted">o banco está vazio. comece pela primeira ideia ali em cima 🤍</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted">nenhuma ideia com esses filtros.</p>
        ) : view === "cards" ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((i) => <IdeaCard key={i.id} idea={i} today={today} />)}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="a-table">
              <thead>
                <tr><th>ideia</th><th>previsão</th><th>categoria</th><th>responsável</th><th>orçamento</th><th>status</th><th>cadastrada</th><th></th></tr>
              </thead>
              <tbody>
                {list.map((i) => (
                  <tr key={i.id} className={i.status === "arquivada" ? "opacity-60" : ""}>
                    <td className="min-w-48">
                      <Link href={`/admin/ideias/${i.id}`} className="font-semibold text-green hover:underline">{i.title}</Link>
                      {isUpcomingIdea(i, today) && <span className="a-pill ml-2 bg-pink text-green">em breve</span>}
                      {i.eventTitle && <span className="block text-xs text-muted">virou encontro: {i.eventTitle}</span>}
                    </td>
                    <td className="whitespace-nowrap">{plannedLabel(i)}</td>
                    <td>{i.category ?? "—"}</td>
                    <td>{OWNER_LABEL[i.owner]}</td>
                    <td className="whitespace-nowrap">{i.budgetCents != null ? formatPrice(i.budgetCents) : "—"}</td>
                    <td><IdeaStatusSelect ideaId={i.id} value={i.status} /></td>
                    <td className="whitespace-nowrap text-muted">{formatDateTime(i.createdAt).split(",")[0]}</td>
                    <td className="text-right"><IdeaActions idea={i} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Select({ name, label, value, options, all = "todos" }: { name: string; label: string; value?: string; options: [string, string][]; all?: string }) {
  return (
    <label className="block">
      <span className="a-label">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="a-input !w-auto !py-2">
        <option value="">{all}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

const CAN_CONVERT: IdeaStatus[] = ["aprovada", "planejamento"];

function IdeaActions({ idea }: { idea: IdeaRow }) {
  return (
    <span className="inline-flex flex-wrap justify-end gap-2">
      {idea.eventId ? (
        <Link href={`/admin/eventos/${idea.eventId}`} className="a-btn a-btn-soft !py-1 text-xs">ver encontro</Link>
      ) : (
        CAN_CONVERT.includes(idea.status) && (
          <form action={ideaToEventAction.bind(null, idea.id)}>
            <button className="a-btn a-btn-primary !py-1 text-xs">virar encontro →</button>
          </form>
        )
      )}
      <Link href={`/admin/ideias/${idea.id}`} className="a-btn a-btn-soft !py-1 text-xs">editar</Link>
      <ConfirmButton action={deleteIdeaAction.bind(null, idea.id)} message={`apagar a ideia “${idea.title}”?${idea.eventId ? " o encontro criado a partir dela continua." : ""}`} className="a-btn !py-1 text-xs text-muted hover:text-[#b23b5a]">
        apagar
      </ConfirmButton>
    </span>
  );
}

function IdeaCard({ idea: i, today }: { idea: IdeaRow; today: string }) {
  const soon = isUpcomingIdea(i, today);
  return (
    <li className={`flex flex-col rounded-2xl border bg-white p-5 ${soon ? "border-pink shadow-[0_0_0_2px_var(--pink)]" : "border-line"} ${i.status === "arquivada" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <IdeaStatusPill status={i.status} />
        {soon && <span className="a-pill bg-pink text-green">em breve</span>}
        {i.category && <span className="a-pill bg-mist text-ink">{i.category}</span>}
      </div>
      <Link href={`/admin/ideias/${i.id}`} className="mt-3 text-lg font-semibold leading-snug text-green hover:underline">{i.title}</Link>
      {i.description && <p className="mt-1 line-clamp-3 text-sm text-muted">{i.description}</p>}
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted">previsão</dt><dd className="font-medium">{plannedLabel(i)}</dd>
        <dt className="text-muted">responsável</dt><dd className="font-medium">{OWNER_LABEL[i.owner]}</dd>
        {i.budgetCents != null && (<><dt className="text-muted">orçamento</dt><dd className="font-medium">{formatPrice(i.budgetCents)}</dd></>)}
        <dt className="text-muted">cadastrada</dt><dd>{formatDateTime(i.createdAt).split(",")[0]}</dd>
      </dl>
      {i.eventTitle && <p className="mt-3 text-xs font-medium text-green">✓ virou encontro: {i.eventTitle}</p>}
      <div className="mt-auto flex flex-col items-start gap-3 pt-4">
        <IdeaStatusSelect ideaId={i.id} value={i.status} />
        <IdeaActions idea={i} />
      </div>
    </li>
  );
}

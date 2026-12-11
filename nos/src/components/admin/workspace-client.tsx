"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import type { ActionState } from "@/app/admin/actions";
import { setIdeaStatusAction, updateTaskFieldAction } from "@/app/admin/workspace-actions";
import { IDEA_STATUSES, TASK_STATUSES, type IdeaStatus, type TaskStatus } from "@/lib/db/schema";
import { IDEA_STATUS_LABEL, TASK_STATUS_COLOR, TASK_STATUS_LABEL } from "@/lib/workspace";

/**
 * Mantém a tela em dia com o que a outra sócia mudou: recarrega os dados quando a aba volta
 * a ficar visível e a cada 30 s enquanto está aberta (só os dados, sem recarregar a página).
 */
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const id = setInterval(refresh, seconds * 1000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [router, seconds]);
  return null;
}

/** Mostra erro de uma ação rápida por alguns segundos. */
function useQuickAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<ActionState | void>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r && r.error) setError(r.error);
      router.refresh();
    });
  return { pending, error, run };
}

/** Campo de tarefa editável na hora (status, prioridade, responsáveis, prazo, encontro). */
export function TaskField({
  taskId,
  field,
  value,
  options,
  type = "select",
  className = "",
  label,
}: {
  taskId: string;
  field: "status" | "priority" | "assignees" | "dueDate" | "eventId";
  value: string;
  options?: [string, string][];
  type?: "select" | "date";
  className?: string;
  label: string;
}) {
  const { pending, error, run } = useQuickAction();
  const save = (v: string) => v !== value && run(() => updateTaskFieldAction(taskId, field, v));
  return (
    <span className="inline-flex flex-col">
      {type === "date" ? (
        <input
          type="date"
          aria-label={label}
          defaultValue={value}
          disabled={pending}
          className={`a-input !w-auto !py-1 text-xs ${className}`}
          onChange={(e) => save(e.target.value)}
        />
      ) : (
        <select
          aria-label={label}
          defaultValue={value}
          key={value}
          disabled={pending}
          className={`a-input !w-auto !py-1 text-xs ${className}`}
          onChange={(e) => save(e.target.value)}
        >
          {options?.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      )}
      {error && <span className="mt-1 text-xs text-[#9d2748]">{error}</span>}
    </span>
  );
}

/** Caixinha de "concluída" (checklist). */
export function TaskCheck({ taskId, done, title }: { taskId: string; done: boolean; title: string }) {
  const { pending, run } = useQuickAction();
  const [checked, setChecked] = useOptimistic(done);
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={pending}
      aria-label={`${title}: marcar como ${done ? "não concluída" : "concluída"}`}
      className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[var(--green)]"
      onChange={() =>
        run(async () => {
          setChecked(!done);
          return updateTaskFieldAction(taskId, "status", done ? "todo" : "done");
        })
      }
    />
  );
}

export function IdeaStatusSelect({ ideaId, value }: { ideaId: string; value: IdeaStatus }) {
  const { pending, run } = useQuickAction();
  return (
    <select
      aria-label="status da ideia"
      defaultValue={value}
      key={value}
      disabled={pending}
      className="a-input !w-auto !py-1 text-xs"
      onChange={(e) => {
        const v = e.target.value;
        run(() => setIdeaStatusAction(ideaId, v));
      }}
    >
      {IDEA_STATUSES.map((s) => (
        <option key={s} value={s}>{IDEA_STATUS_LABEL[s]}</option>
      ))}
    </select>
  );
}

/** Botão que roda uma ação e mostra a resposta ao lado. */
export function ActionButton({ action, children, className = "a-btn a-btn-soft", confirm }: { action: () => Promise<ActionState | void>; children: React.ReactNode; className?: string; confirm?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            setState((await action()) || {});
            router.refresh();
          });
        }}
      >
        {pending ? "aguarde…" : children}
      </button>
      {state.message && <span className="text-xs font-medium text-green">{state.message}</span>}
      {state.error && <span className="text-xs text-[#9d2748]">{state.error}</span>}
    </span>
  );
}

/**
 * Filtros que se aplicam assim que muda um campo (sem botão), guardados no endereço
 * da página — dá para recarregar ou mandar o link para a outra sócia com o mesmo filtro.
 */
export function FilterForm({ children, keep = [] }: { children: React.ReactNode; keep?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const apply = (form: HTMLFormElement) => {
    const next = new URLSearchParams();
    for (const k of keep) {
      const v = params.get(k);
      if (v) next.set(k, v);
    }
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim()) next.set(k, v.trim());
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        apply(e.currentTarget);
      }}
      onChange={(e) => {
        if ((e.target as HTMLElement).tagName === "SELECT") apply(e.currentTarget);
      }}
    >
      {children}
      <button className="a-btn a-btn-soft !py-2 text-sm" type="submit">filtrar</button>
      {[...params.keys()].some((k) => !keep.includes(k) && k !== "nova") && (
        <Link href={(() => {
          const next = new URLSearchParams();
          for (const k of keep) {
            const v = params.get(k);
            if (v) next.set(k, v);
          }
          const qs = next.toString();
          return qs ? `${pathname}?${qs}` : pathname;
        })()} className="py-2 text-sm underline">limpar filtros</Link>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ kanban */

export type KanbanTask = {
  id: string;
  title: string;
  status: TaskStatus;
  priorityLabel: string;
  priorityColor: string;
  assignees: string;
  due: string;
  dueColor: string;
  dueState: string;
  eventTitle: string | null;
};

/** Quadro por status: arraste o cartão (computador) ou troque o status no próprio cartão (celular). */
export function KanbanBoard({ tasks }: { tasks: KanbanTask[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistic, move] = useOptimistic(tasks, (list, { id, status }: { id: string; status: TaskStatus }) =>
    list.map((t) => (t.id === id ? { ...t, status } : t)),
  );
  const [over, setOver] = useState<TaskStatus | null>(null);

  const changeStatus = (id: string, status: TaskStatus) =>
    start(async () => {
      setError(null);
      move({ id, status });
      const r = await updateTaskFieldAction(id, "status", status);
      if (r.error) setError(r.error);
      router.refresh();
    });

  return (
    <div>
      {error && <p className="mb-3 text-sm text-[#9d2748]">{error}</p>}
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {TASK_STATUSES.map((status) => {
          const col = optimistic.filter((t) => t.status === status);
          return (
            <section
              key={status}
              aria-label={TASK_STATUS_LABEL[status]}
              className={`w-72 shrink-0 snap-start rounded-2xl border-2 p-3 transition-colors md:w-auto ${over === status ? "border-green bg-lime/20" : "border-transparent bg-mist"}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(status);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData("text/plain");
                const t = optimistic.find((x) => x.id === id);
                if (t && t.status !== status) changeStatus(id, status);
              }}
            >
              <h3 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold text-green">
                <span className={`a-pill ${TASK_STATUS_COLOR[status]}`}>{TASK_STATUS_LABEL[status]}</span>
                <span className="text-muted">{col.length}</span>
              </h3>
              <ul className="space-y-2">
                {col.length === 0 && <li className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">nada aqui</li>}
                {col.map((t) => (
                  <li
                    key={t.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                    className={`cursor-grab rounded-xl border bg-white p-3 shadow-sm active:cursor-grabbing ${
                      t.dueState === "overdue" ? "border-[#9d2748]/60" : t.dueState === "today" || t.dueState === "soon" ? "border-[#e0b100]" : "border-line"
                    }`}
                  >
                    <Link href={`/admin/tarefas/${t.id}`} className={`block font-semibold text-green hover:underline ${t.status === "done" ? "line-through opacity-70" : ""}`}>
                      {t.title}
                    </Link>
                    {t.eventTitle && <p className="mt-0.5 text-xs text-muted">encontro: {t.eventTitle}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className={`a-pill ${t.priorityColor}`}>{t.priorityLabel}</span>
                      <span className="a-pill bg-cream text-green">{t.assignees}</span>
                      <span className={t.dueColor}>{t.due}</span>
                    </div>
                    <select
                      aria-label="mudar status"
                      value={t.status}
                      onChange={(e) => changeStatus(t.id, e.target.value as TaskStatus)}
                      className="a-input mt-2 !py-1 text-xs md:hidden"
                    >
                      {TASK_STATUSES.map((s) => (
                        <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="mt-1 hidden text-xs text-muted md:block">dica: arraste os cartões entre as colunas para mudar o status.</p>
    </div>
  );
}

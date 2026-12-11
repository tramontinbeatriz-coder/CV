import { describe, expect, it } from "vitest";
import {
  addDays,
  assigneesFromValues,
  assigneesLabel,
  compareTasks,
  countTasks,
  dueLabel,
  dueState,
  guessPartner,
  isUpcomingIdea,
  monthGrid,
  parseAssignees,
  parseMonthParam,
  plannedKey,
  shiftMonth,
  suggestedEventDate,
} from "../src/lib/workspace";

const today = "2026-12-11";

describe("responsáveis", () => {
  it("lê e normaliza", () => {
    expect(parseAssignees("bia")).toEqual(["bia"]);
    expect(parseAssignees("nana, bia, bia")).toEqual(["nana", "bia"]);
    expect(parseAssignees("")).toEqual(["nana", "bia"]);
    expect(parseAssignees("x")).toEqual(["nana", "bia"]);
    expect(assigneesFromValues(["ambas"])).toBe("nana,bia");
    expect(assigneesFromValues(["bia"])).toBe("bia");
    expect(assigneesFromValues([])).toBe("nana,bia");
    expect(assigneesLabel("nana,bia")).toBe("Nana e Bia");
    expect(assigneesLabel("nana")).toBe("Nana");
  });
  it("reconhece a sócia pela conta", () => {
    expect(guessPartner("Beatriz Tramontin")).toBe("bia");
    expect(guessPartner("nana@nos.com")).toBe("nana");
    expect(guessPartner("admin")).toBeNull();
  });
});

describe("prazos", () => {
  it("classifica atrasada, hoje, próxima e depois", () => {
    expect(dueState({ status: "todo", dueDate: "2026-12-10" }, today)).toBe("overdue");
    expect(dueState({ status: "doing", dueDate: today }, today)).toBe("today");
    expect(dueState({ status: "todo", dueDate: "2026-12-14" }, today)).toBe("soon");
    expect(dueState({ status: "todo", dueDate: "2026-12-30" }, today)).toBe("later");
    expect(dueState({ status: "done", dueDate: "2026-12-01" }, today)).toBe("done");
    expect(dueState({ status: "todo", dueDate: null }, today)).toBe("none");
  });
  it("textos", () => {
    expect(dueLabel({ status: "todo", dueDate: "2026-12-08" }, today)).toBe("atrasada 3 dias · 08/12");
    expect(dueLabel({ status: "todo", dueDate: "2026-12-12" }, today)).toBe("vence amanhã");
  });
  it("soma dias atravessando o ano", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("conta e ordena", () => {
    const base = { priority: "medium" as const, createdAt: "2026-01-01" };
    const list = [
      { ...base, status: "done" as const, dueDate: "2026-12-01" },
      { ...base, status: "todo" as const, dueDate: null },
      { ...base, status: "doing" as const, dueDate: "2026-12-09" },
      { ...base, status: "waiting" as const, dueDate: "2026-12-12" },
    ];
    const c = countTasks(list, today);
    expect(c).toMatchObject({ total: 4, done: 1, doing: 1, waiting: 1, todo: 1, overdue: 1, soon: 1, pct: 25 });
    expect([...list].sort(compareTasks).map((t) => t.status)).toEqual(["doing", "waiting", "todo", "done"]);
  });
});

describe("ideias", () => {
  it("próximos meses", () => {
    expect(isUpcomingIdea({ plannedYear: 2027, plannedMonth: 2, status: "aprovada" }, today)).toBe(true);
    expect(isUpcomingIdea({ plannedYear: 2026, plannedMonth: 12, status: "inicial" }, today)).toBe(true);
    expect(isUpcomingIdea({ plannedYear: 2027, plannedMonth: 6, status: "aprovada" }, today)).toBe(false);
    expect(isUpcomingIdea({ plannedYear: 2027, plannedMonth: 1, status: "arquivada" }, today)).toBe(false);
    expect(isUpcomingIdea({ plannedYear: null, plannedMonth: 1, status: "inicial" }, today)).toBe(false);
  });
  it("ordena sem previsão por último", () => {
    expect(plannedKey({ plannedYear: 2027, plannedMonth: 3 })).toBeLessThan(plannedKey({ plannedYear: null, plannedMonth: null }));
  });
  it("data sugerida para o encontro", () => {
    expect(suggestedEventDate({ plannedYear: 2027, plannedMonth: 3 }, today)).toBe("2027-03-01");
    expect(suggestedEventDate({ plannedYear: 2026, plannedMonth: 12 }, today)).toBe(today);
    expect(suggestedEventDate({ plannedYear: 2026, plannedMonth: 5 }, today)).toBe("2027-01-10");
    expect(suggestedEventDate({ plannedYear: null, plannedMonth: null }, today)).toBe("2027-01-10");
  });
});

describe("calendário", () => {
  it("mês do endereço", () => {
    expect(parseMonthParam("2027-02", today)).toBe("2027-02");
    expect(parseMonthParam("2027-13", today)).toBe("2026-12");
    expect(parseMonthParam(undefined, today)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
  it("grade começa no domingo", () => {
    const g = monthGrid("2026-12"); // 1/12/2026 é terça
    expect(g[0].slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });
});

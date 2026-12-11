/**
 * Teste ponta a ponta com navegador real (Chromium via playwright-core).
 * Sobe o site em modo produção na porta 3100 com um banco SÓ DE TESTE
 * (data/e2e.db) — não mexe nos seus dados.
 *
 *   npm run build && npm run test:e2e
 *   (CHROME_PATH=/caminho/do/chrome se o Chromium não estiver no caminho padrão)
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";

const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const SHOTS = path.resolve(process.env.E2E_SHOTS ?? "test-results");
const ADMIN = { email: "e2e@nos.test", password: "senha-de-teste-123" };
const BIA = { email: "bia@nos.test", password: "senha-da-bia-123" }; // segunda sócia (workspace compartilhado)
const env = {
  ...process.env,
  NODE_ENV: "production" as const,
  PORT: String(PORT),
  SITE_URL: BASE,
  DATABASE_URL: "file:./data/e2e.db",
  DATABASE_AUTH_TOKEN: "",
  UPLOAD_DIR: "./data/e2e-uploads",
  STORAGE_PROVIDER: "local",
  PAYMENT_PROVIDER: "mock",
  AUTH_SECRET: "segredo-apenas-para-o-teste-e2e-com-mais-de-32-caracteres",
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  EMAIL_PROVIDER: "console",
  WHATSAPP_PROVIDER: "none",
  INSTAGRAM_ACCESS_TOKEN: "",
  LAST_SPOTS_THRESHOLD: "1",
};

let passed = 0;
const failures: string[] = [];
async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  ✗ ${name}\n     ${(err as Error).message.split("\n")[0]}`);
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

/** Rola a página inteira (carrega fotos "lazy"), mostra as animações e espera terminarem. */
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, 0);
    document.querySelectorAll(".reveal").forEach((e) => e.classList.add("is-visible"));
  });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

function inDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("servidor não respondeu");
}

async function register(page: Page, slug: string, who: { name: string; email: string }) {
  await page.goto(`${BASE}/inscricao/${slug}`);
  await page.fill("#name", who.name);
  await page.fill("#email", who.email);
  await page.fill("#phone", "51 99999-0000");
  await page.fill("#instagram", "@teste");
  await page.selectOption("#discoverySource", "instagram");
  await page.check('input[name="terms"]');
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/checkout\/teste\//);
}

async function spots(slug: string) {
  const html = await (await fetch(`${BASE}/eventos/${slug}`)).text();
  // o número de vagas não aparece mais na página; vem dos atributos data-* do <article>
  const m = html.match(/data-vagas="(\d+)"/);
  return { html, available: m ? Number(m[1]) : null, soldOut: html.includes('data-status="sold_out"') };
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  for (const f of ["data/e2e.db", "data/e2e.db-wal", "data/e2e.db-shm"]) rmSync(f, { force: true });
  rmSync("data/e2e-uploads", { recursive: true, force: true });

  console.log("• preparando banco de teste");
  for (const args of [["scripts/migrate.ts"], ["scripts/seed.ts"], ["scripts/create-admin.ts", BIA.email, BIA.password, "Bia"]]) {
    const r = spawnSync("npx", ["tsx", ...args], { env, stdio: "inherit" });
    if (r.status !== 0) throw new Error(`${args[0]} falhou`);
  }
  if (!existsSync(".next/BUILD_ID")) throw new Error("rode `npm run build` antes do teste e2e");

  console.log("• subindo o site em modo produção");
  const busy = await fetch(BASE).then(() => true, () => false);
  if (busy) throw new Error(`a porta ${PORT} já está em uso — feche o outro servidor e rode de novo`);
  // inicia o Next direto (sem npx) para conseguir encerrá-lo no final
  const server: ChildProcess = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const serverLog: string[] = [];
  server.stdout?.on("data", (d) => serverLog.push(String(d)));
  server.stderr?.on("data", (d) => serverLog.push(String(d)));

  let browser: Browser | undefined;
  try {
    await waitForServer();
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium" });
    const admin = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    const slug = "teste-e2e-oficina";

    console.log("\npainel administrativo");
    await step("login recusa senha errada", async () => {
      await admin.goto(`${BASE}/admin`);
      await admin.waitForURL(/\/admin\/login/);
      await admin.fill('input[name="email"]', ADMIN.email);
      await admin.fill('input[name="password"]', "errada");
      await admin.click('button[type="submit"]');
      await admin.getByText("e-mail ou senha incorretos").waitFor();
    });
    await step("login com a senha certa abre o painel", async () => {
      await admin.fill('input[name="password"]', ADMIN.password);
      await admin.click('button[type="submit"]');
      await admin.waitForURL(`${BASE}/admin`);
      await admin.getByText("visão geral").waitFor();
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-dashboard.png`, fullPage: true });
    });
    await step("API do painel exige login", async () => {
      const r = await fetch(`${BASE}/api/admin/export`, { redirect: "manual" });
      assert(r.status === 401, `esperado 401, veio ${r.status}`);
    });

    await step("criar encontro (com foto de capa)", async () => {
      await admin.goto(`${BASE}/admin/eventos/novo`);
      await admin.fill('input[name="title"]', "teste e2e oficina");
      await admin.fill('input[name="tagline"]', "uma tarde para testar tudo.");
      await admin.fill('textarea[name="summary"]', "encontro criado pelo teste automático.");
      await admin.fill('input[name="date"]', inDays(10));
      await admin.fill('input[name="time"]', "18:00");
      await admin.fill('input[name="price"]', "50,00");
      await admin.fill('input[name="totalSpots"]', "3");
      await admin.fill('textarea[name="importantInfo"]', "chegue 10 minutos antes");
      await admin.check('input[name="published"]');
      await admin.setInputFiles('input[name="cover"]', "public/samples/amostra-04.jpg");
      await admin.waitForTimeout(500);
      await admin.click('button[type="submit"]');
      await admin.waitForURL(/\/admin\/eventos\/[^/]+\?criado=1/);
      const html = await (await fetch(`${BASE}/eventos/${slug}`)).text();
      assert(html.includes("teste e2e oficina"), "página pública não mostra o encontro");
      assert(html.includes("/media/capas/"), "foto de capa não foi salva");
    });
    const editUrl = admin.url().split("?")[0];

    await step("editar encontro (local) reflete no site", async () => {
      await admin.fill('input[name="locationName"]', "Local de Teste");
      await admin.getByRole("button", { name: "salvar alterações" }).click();
      await admin.getByText("alterações salvas").waitFor();
      const { html } = await spots(slug);
      assert(html.includes("Local de Teste"), "local editado não apareceu no site");
    });

    console.log("\ninscrição e pagamento (modo teste)");
    const visitor = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    await step("formulário valida campos obrigatórios", async () => {
      await visitor.goto(`${BASE}/inscricao/${slug}`);
      await visitor.click('button[type="submit"]');
      await visitor.getByText("conta pra gente seu nome completo").waitFor();
      await visitor.getByText("é preciso aceitar para continuar").waitFor();
      await settle(visitor);
      await visitor.screenshot({ path: `${SHOTS}/mobile-formulario-erros.png`, fullPage: true });
    });

    let firstConfirmation = "";
    await step("inscrição + pagamento aprovado → confirmação", async () => {
      await register(visitor, slug, { name: "Ana Teste", email: "ana@teste.com" });
      await settle(visitor);
      await visitor.screenshot({ path: `${SHOTS}/mobile-checkout-teste.png`, fullPage: true });
      await visitor.getByRole("button", { name: "simular pagamento aprovado" }).click();
      await visitor.waitForURL(/\/confirmacao\//);
      await visitor.getByText("dentro!").first().waitFor();
      await visitor.getByText("seu lugar na nós está confirmado").first().waitFor();
      firstConfirmation = visitor.url();
      await settle(visitor);
      await visitor.screenshot({ path: `${SHOTS}/mobile-confirmacao.png`, fullPage: true });
      const s = await spots(slug);
      assert(s.available === 2, `esperado 2 vagas restantes, veio ${s.available}`);
    });

    await step("arquivo de agenda (.ics) da confirmação", async () => {
      const token = firstConfirmation.split("/confirmacao/")[1];
      const r = await fetch(`${BASE}/api/calendario/${token}`);
      const text = await r.text();
      assert(r.ok && text.includes("BEGIN:VEVENT") && text.includes("teste e2e oficina"), "ics inválido");
    });

    await step("pagamento recusado não ocupa a vaga", async () => {
      await register(visitor, slug, { name: "Bia Teste", email: "bia@teste.com" });
      await visitor.getByRole("button", { name: "simular recusa" }).click();
      await visitor.waitForURL(/falhou=1/);
      await visitor.getByText("o pagamento não foi aprovado").first().waitFor();
      const s = await spots(slug);
      assert(s.available === 2, `esperado 2 vagas restantes, veio ${s.available}`);
    });

    await step("mesmo e-mail não se inscreve duas vezes", async () => {
      await visitor.goto(`${BASE}/inscricao/${slug}`);
      await visitor.fill("#name", "Ana Teste");
      await visitor.fill("#email", "ana@teste.com");
      await visitor.fill("#phone", "51 99999-0000");
      await visitor.check('input[name="terms"]');
      await visitor.click('button[type="submit"]');
      await visitor.getByText("já tem um lugar confirmado").waitFor();
    });

    await step("status automático vira “últimas vagas”", async () => {
      await register(visitor, slug, { name: "Carla Teste", email: "carla@teste.com" });
      await visitor.getByRole("button", { name: "simular pagamento aprovado" }).click();
      await visitor.waitForURL(/\/confirmacao\//);
      const s = await spots(slug);
      assert(s.available === 1, `esperado 1 vaga, veio ${s.available}`);
      assert(s.html.includes("últimas vagas"), "status não mudou para últimas vagas");
    });

    let pendingCheckout = "";
    await step("vaga fica reservada enquanto alguém paga (limite de vagas)", async () => {
      await register(visitor, slug, { name: "Dani Teste", email: "dani@teste.com" });
      pendingCheckout = visitor.url();
      const s = await spots(slug);
      assert(s.soldOut, "com a última vaga reservada, o encontro deveria aparecer esgotado");
    });

    await step("esgotado: botão vira “lista de espera” e formulário some", async () => {
      await visitor.goto(`${BASE}/eventos/${slug}`);
      await visitor.getByText("esgotado").first().waitFor();
      await settle(visitor);
      await visitor.screenshot({ path: `${SHOTS}/mobile-evento-esgotado.png`, fullPage: true });
      await visitor.goto(`${BASE}/inscricao/${slug}`);
      await visitor.getByRole("button", { name: "entrar na lista de espera" }).waitFor();
      assert((await visitor.locator("#discoverySource").count()) === 0, "formulário de inscrição ainda aparece");
    });

    await step("lista de espera registra a pessoa", async () => {
      await visitor.fill("#w-name", "Eva Espera");
      await visitor.fill("#w-email", "eva@teste.com");
      await visitor.fill("#w-phone", "51 98888-0000");
      await visitor.click('button[type="submit"]');
      await visitor.getByText("anotado!").waitFor();
    });

    await step("reserva concluída completa o encontro (3/3)", async () => {
      await visitor.goto(pendingCheckout);
      await visitor.getByRole("button", { name: "simular pagamento aprovado" }).click();
      await visitor.waitForURL(/\/confirmacao\//);
      await visitor.getByText("dentro!").first().waitFor();
      const s = await spots(slug);
      assert(s.soldOut, "deveria estar esgotado");
    });

    console.log("\npainel: inscrições, exportação, duplicar/excluir");
    await step("painel lista inscrições e lista de espera", async () => {
      await admin.goto(`${BASE}/admin/inscricoes`);
      await admin.getByText("Ana Teste").waitFor();
      await admin.getByText("Dani Teste").waitFor();
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-inscricoes.png`, fullPage: true });
      await admin.goto(`${BASE}/admin/inscricoes?tipo=espera`);
      await admin.getByText("Eva Espera").waitFor();
    });

    await step("exporta CSV", async () => {
      const cookies = await admin.context().cookies();
      const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
      const csv = await (await fetch(`${BASE}/api/admin/export`, { headers: { cookie } })).text();
      assert(csv.includes("Ana Teste") && csv.includes("pago ✓") && csv.includes("teste e2e oficina"), "CSV incompleto");
    });

    await step("cancelar inscrição no painel libera a vaga", async () => {
      await admin.goto(`${BASE}/admin/inscricoes?q=carla`);
      admin.once("dialog", (d) => d.accept());
      await admin.locator("table select").first().selectOption("cancelled");
      await admin.waitForTimeout(1500);
      const s = await spots(slug);
      assert(s.available === 1, `esperado 1 vaga liberada, veio ${s.available}`);
    });

    await step("parcerias: formulário envia e aparece no painel", async () => {
      await visitor.goto(`${BASE}/parcerias`);
      await visitor.fill("#name", "Ana Parceira");
      await visitor.fill("#company", "Marca de Teste");
      await visitor.fill("#email", "parceria@example.com");
      await visitor.fill("#idea", "um encontro de teste com a nossa marca, para umas 20 pessoas.");
      await visitor.click('button[type="submit"]');
      await visitor.getByText("recebemos!").waitFor();
      await admin.goto(`${BASE}/admin/parcerias`);
      await admin.getByText("Marca de Teste").waitFor();
      await admin.getByRole("button", { name: /marcar como respondido/ }).first().click();
      await admin.getByRole("button", { name: /marcar como não respondido/ }).first().waitFor();
    });

    await step("duplicar encontro cria rascunho", async () => {
      await admin.goto(editUrl);
      await admin.getByRole("button", { name: "duplicar" }).click();
      await admin.waitForURL(/duplicado=1/);
      await admin.getByText("cópia criada como rascunho").waitFor();
      const r = await fetch(`${BASE}/eventos/teste-e2e-oficina-copia`);
      assert(r.status === 404, "rascunho não deveria aparecer no site");
    });

    await step("excluir encontro sem inscrições pagas", async () => {
      admin.once("dialog", (d) => d.accept());
      await admin.getByRole("button", { name: "excluir" }).click();
      await admin.waitForURL(/excluido=1/);
    });

    await step("não deixa excluir encontro com inscrições pagas", async () => {
      await admin.goto(editUrl);
      admin.once("dialog", (d) => d.accept());
      await admin.getByRole("button", { name: "excluir" }).click();
      await admin.getByText("tem inscrições pagas").waitFor();
    });

    await step("editar texto da home no painel", async () => {
      await admin.goto(`${BASE}/admin/conteudo`);
      await admin.fill('input[name="hero_title"]', "frase editada pelo teste.");
      await admin.getByRole("button", { name: "salvar conteúdo" }).click();
      await admin.getByText("conteúdo salvo").waitFor();
      const html = await (await fetch(BASE)).text();
      assert(html.includes("frase editada pelo teste."), "home não mostra o texto editado");
    });

    await step("galeria: criar, enviar fotos e destacar na home", async () => {
      await admin.goto(`${BASE}/admin/galeria/novo`);
      await admin.fill('input[name="title"]', "galeria do teste");
      await admin.fill('input[name="date"]', inDays(-20));
      await admin.click('button[type="submit"]');
      await admin.waitForURL(/\/admin\/galeria\/[^/]+\?criado=1/);
      await admin.setInputFiles('input[type="file"][multiple]', ["public/samples/amostra-05.jpg", "public/samples/amostra-06.jpg"]);
      await admin.getByText("fotos (2)").waitFor({ timeout: 20000 });
      await admin.getByRole("button", { name: "★ destacar" }).first().click();
      await admin.getByText("★ na home").waitFor();
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-galeria.png`, fullPage: true });
      const html = await (await fetch(`${BASE}/`)).text();
      assert(html.includes("/media/galeria/"), "foto destacada não apareceu na home");
    });

    console.log("\nworkspace das sócias (ideias, tarefas, calendário)");
    const nextMonth = inDays(35).slice(0, 7);
    const [nmYear, nmMonth] = nextMonth.split("-").map(Number);
    let ideaUrl = "";
    await step("ideias: cadastrar ideia (fica salva depois de recarregar)", async () => {
      await admin.goto(`${BASE}/admin/ideias?nova=1`);
      await admin.fill('input[name="title"]', "piquenique literário");
      await admin.fill('input[name="category"]', "cultura");
      await admin.fill('textarea[name="description"]', "uma tarde de leitura no parque.\n\ncada uma leva um livro.");
      await admin.selectOption('select[name="plannedMonth"]', String(nmMonth));
      await admin.selectOption('select[name="plannedYear"]', String(nmYear));
      await admin.selectOption('select[name="owner"]', "bia");
      await admin.fill('input[name="budget"]', "350,00");
      await admin.selectOption('select[name="status"]', "aprovada");
      await admin.fill('textarea[name="notes"]', "ref: @livrariaexemplo");
      await admin.getByRole("button", { name: "adicionar ideia" }).click();
      await admin.getByText("ideia adicionada").waitFor();
      await admin.reload();
      await admin.getByRole("link", { name: "piquenique literário" }).first().waitFor();
      assert(await admin.getByText("em breve").first().isVisible(), "ideia do próximo mês não ficou destacada");
      ideaUrl = (await admin.getByRole("link", { name: "piquenique literário" }).last().getAttribute("href"))!;
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-ideias.png`, fullPage: true });
    });
    await step("ideias: buscar, filtrar e ver em tabela", async () => {
      await admin.goto(`${BASE}/admin/ideias?q=piquenique&status=aprovada&visao=tabela`);
      await admin.locator("table").getByText("piquenique literário").waitFor();
      await admin.goto(`${BASE}/admin/ideias?q=nada-a-ver`);
      await admin.getByText("nenhuma ideia com esses filtros").waitFor();
    });
    await step("ideias: editar", async () => {
      await admin.goto(`${BASE}${ideaUrl}`);
      await admin.fill('input[name="title"]', "piquenique literário no parque");
      await admin.getByRole("button", { name: "salvar ideia" }).click();
      await admin.getByText("ideia salva").waitFor();
    });
    let ideaEventUrl = "";
    await step("ideia aprovada vira encontro (rascunho) com os dados aproveitados", async () => {
      await admin.getByRole("button", { name: "virar encontro →" }).click();
      await admin.waitForURL(/\/admin\/eventos\/[^/]+\?da_ideia=1/);
      ideaEventUrl = admin.url().split("?")[0];
      const form = admin.locator("form", { has: admin.getByRole("button", { name: "salvar alterações" }) });
      assert((await form.locator('input[name="title"]').inputValue()) === "piquenique literário no parque", "nome não veio da ideia");
      assert((await admin.inputValue('textarea[name="summary"]')) === "uma tarde de leitura no parque.", "descrição não veio da ideia");
      assert((await admin.inputValue('input[name="date"]')).startsWith(nextMonth), "data não veio do mês previsto");
      assert(!(await admin.isChecked('input[name="published"]')), "deveria nascer como rascunho");
      await admin.getByRole("link", { name: /piquenique/ }).first().waitFor(); // link de volta para a ideia
      await admin.goto(`${BASE}${ideaUrl}`);
      await admin.getByText("esta ideia virou o encontro").waitFor();
      await admin.getByText("em planejamento").first().waitFor();
    });
    await step("encontro: checklist básico + progresso", async () => {
      await admin.goto(ideaEventUrl);
      await admin.getByRole("button", { name: "+ usar checklist básico" }).click();
      await admin.getByText("10 tarefas adicionadas").waitFor();
      await admin.getByText("0 de 10 tarefas concluídas").waitFor();
      await admin.getByRole("checkbox", { name: /fechar local e data/ }).check();
      await admin.getByText("1 de 10 tarefas concluídas").waitFor();
      await admin.reload();
      assert(await admin.getByRole("checkbox", { name: /fechar local e data/ }).isChecked(), "tarefa concluída não ficou salva");
      await settle(admin);
      await admin.locator("#organizacao").screenshot({ path: `${SHOTS}/admin-encontro-checklist.png` });
    });
    await step("encontro: adicionar tarefa direto no checklist", async () => {
      await admin.getByText("+ adicionar tarefa a este encontro").click();
      await admin.locator("#organizacao").locator('input[name="title"]').fill("comprar mantas");
      await admin.locator("#organizacao").getByRole("button", { name: "adicionar" }).click();
      await admin.getByText("1 de 11 tarefas concluídas").waitFor();
    });
    await step("tarefas: tarefa geral atrasada para a Bia", async () => {
      await admin.goto(`${BASE}/admin/tarefas?nova=1`);
      await admin.fill('input[name="title"]', "renovar domínio do site");
      await admin.uncheck('input[name="assignees"][value="nana"]');
      await admin.fill('input[name="dueDate"]', inDays(-2));
      await admin.selectOption('select[name="priority"]', "high");
      await admin.getByRole("button", { name: "adicionar tarefa" }).click();
      await admin.getByText("tarefa adicionada").waitFor();
      await admin.goto(`${BASE}/admin/tarefas?prazo=atrasadas`);
      await admin.locator("table").getByText("renovar domínio do site").waitFor();
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-tarefas-tabela.png`, fullPage: true });
    });
    await step("tarefas: edição rápida na tabela fica salva", async () => {
      await admin.goto(`${BASE}/admin/tarefas?q=mantas`);
      await admin.locator("table").getByLabel("prioridade").first().selectOption("high");
      await admin.waitForTimeout(800);
      await admin.reload();
      assert((await admin.locator("table").getByLabel("prioridade").first().inputValue()) === "high", "prioridade não foi salva");
    });
    await step("a outra sócia vê as mesmas tarefas e conclui a dela", async () => {
      const ctx = await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const bia = await ctx.newPage();
      await bia.goto(`${BASE}/admin/login`);
      await bia.fill('input[name="email"]', BIA.email);
      await bia.fill('input[name="password"]', BIA.password);
      await bia.click('button[type="submit"]');
      await bia.waitForURL(`${BASE}/admin`);
      await bia.goto(`${BASE}/admin/tarefas?visao=minhas`);
      await bia.getByRole("link", { name: "tarefas da Bia" }).waitFor();
      await bia.getByText("renovar domínio do site").waitFor();
      await bia.getByText(/atrasadas \(\d+\)/).waitFor();
      await settle(bia);
      await bia.screenshot({ path: `${SHOTS}/mobile-minhas-tarefas.png`, fullPage: true });
      const overflow = await bia.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `minhas tarefas tem rolagem horizontal no celular (${overflow}px)`);
      await bia.getByRole("checkbox", { name: /renovar domínio do site/ }).check();
      await bia.waitForTimeout(800);
      await ctx.close();
      await admin.goto(`${BASE}/admin/tarefas?q=renovar`);
      assert((await admin.locator("table").getByLabel("status").first().inputValue()) === "done", "a conclusão da Bia não apareceu para a Nana");
    });
    await step("kanban: arrastar cartão muda o status", async () => {
      await admin.goto(`${BASE}/admin/tarefas?visao=kanban&q=mantas`);
      const card = admin.locator("li[draggable]").filter({ hasText: "comprar mantas" });
      await card.dragTo(admin.locator('section[aria-label="em andamento"]'));
      await admin.waitForTimeout(1000);
      await admin.reload();
      await admin.locator('section[aria-label="em andamento"]').getByText("comprar mantas").waitFor();
      await settle(admin);
      await admin.goto(`${BASE}/admin/tarefas?visao=kanban`);
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-tarefas-kanban.png`, fullPage: true });
    });
    await step("visão geral mostra os indicadores das tarefas", async () => {
      await admin.goto(`${BASE}/admin`);
      await admin.getByText("organização da nós").waitFor();
      const stat = async (label: string) => Number(await admin.locator("a.a-card", { hasText: label }).locator("p").nth(1).innerText());
      assert((await stat("concluídas")) === 2, "concluídas deveria ser 2");
      assert((await stat("em andamento")) === 1, "em andamento deveria ser 1");
      assert((await stat("tarefas pendentes")) === 10, "pendentes deveria ser 10");
      await admin.getByText("piquenique literário no parque").first().waitFor();
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-dashboard-workspace.png`, fullPage: true });
    });
    await step("calendário mostra encontro em planejamento, prazos e datas importantes", async () => {
      await admin.goto(`${BASE}/admin/calendario?mes=${nextMonth}`);
      await admin.locator("a", { hasText: "piquenique literário no parque" }).first().waitFor();
      await admin.fill('input[name="title"]', "aniversário da nós");
      await admin.fill('input[name="date"]', `${nextMonth}-15`);
      await admin.getByRole("button", { name: "adicionar data" }).click();
      await admin.getByText("data adicionada").waitFor();
      await admin.locator("span", { hasText: "aniversário da nós" }).first().waitFor();
      await settle(admin);
      await admin.screenshot({ path: `${SHOTS}/admin-calendario.png`, fullPage: true });
    });
    await step("excluir o encontro mantém as tarefas e a ideia", async () => {
      await admin.goto(ideaEventUrl);
      admin.once("dialog", (d) => d.accept());
      await admin.getByRole("button", { name: "excluir" }).click();
      await admin.waitForURL(/excluido=1/);
      await admin.goto(`${BASE}/admin/tarefas?q=mantas`);
      await admin.locator("table").getByText("comprar mantas").waitFor();
      await admin.goto(`${BASE}${ideaUrl}`);
      await admin.getByText("transformar em encontro oficial").waitFor();
    });
    await step("apagar tarefa e ideia", async () => {
      await admin.goto(`${BASE}/admin/tarefas?q=renovar`);
      admin.once("dialog", (d) => d.accept());
      await admin.locator("table").getByRole("button", { name: "apagar" }).first().click();
      await admin.getByText("nenhuma tarefa com esses filtros").waitFor();
      await admin.goto(`${BASE}${ideaUrl}`);
      admin.once("dialog", (d) => d.accept());
      await admin.getByRole("button", { name: "apagar ideia" }).click();
      await admin.waitForURL(`${BASE}/admin/ideias`);
    });

    console.log("\nvisual");
    await step("páginas públicas no celular e desktop", async () => {
      const desktop = await browser!.newPage({ viewport: { width: 1440, height: 900 } });
      for (const [route, name] of [["/", "home"], ["/eventos", "eventos"], [`/eventos/defesa-pessoal-com-fran`, "evento"], ["/parcerias", "parcerias"], ["/sobre", "sobre"]]) {
        for (const [p, label] of [[visitor, "mobile"], [desktop, "desktop"]] as const) {
          const r = await p.goto(`${BASE}${route}`);
          assert(r?.ok(), `${route} respondeu ${r?.status()}`);
          await settle(p);
          await p.screenshot({ path: `${SHOTS}/${label}-${name}.png`, fullPage: true });
        }
      }
      // sem rolagem horizontal no celular
      await visitor.goto(BASE);
      const overflow = await visitor.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `home tem rolagem horizontal no celular (${overflow}px)`);
    });

    await step("calendário: dia com evento abre a página do evento", async () => {
      await visitor.goto(BASE);
      const cta = await visitor.locator("#encontros .cal-cta").getAttribute("href");
      assert(cta?.endsWith("#inscricao"), `comprar ingresso aponta para ${cta}`);
      await visitor.locator("#encontros a.cal-dia--evento").first().click();
      await visitor.waitForURL(/\/eventos\/[^/]+$/);
      await visitor.locator("#inscricao").waitFor();
    });
  } finally {
    await browser?.close();
    server.kill();
    if (failures.length) console.log("\n--- log do servidor ---\n" + serverLog.join("").slice(-4000));
  }

  console.log(`\n${passed} passaram, ${failures.length} falharam. screenshots em ${SHOTS}/`);
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

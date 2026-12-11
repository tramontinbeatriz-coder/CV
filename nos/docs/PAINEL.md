# como usar o painel

Endereço: **`/admin`** (ex.: `https://seusite.com.br/admin`). Entre com e-mail e senha.
O painel funciona no celular também.

## workspace das sócias (tarefas, ideias e calendário)

Tudo fica no mesmo banco do site: o que uma sócia cadastra aparece para a outra (as telas se
atualizam sozinhas a cada 30 segundos e quando você volta para a aba).

### central de tarefas

- **+ nova tarefa**: nome, responsável (marque Nana, Bia ou as duas), prazo, prioridade e, se for de
  um encontro, o encontro. Descrição, observações e status dá para completar clicando na tarefa.
- **tabela**: tudo numa lista, com edição rápida (encontro, responsável, prazo, prioridade e status
  salvam assim que você muda). Atrasadas aparecem em rosa; prazo nos próximos 3 dias, em amarelo.
- **kanban**: colunas por status. No computador, arraste o cartão; no celular, troque o status no cartão.
- **minhas tarefas**: as tarefas de cada sócia, separadas em atrasadas, próximos dias, mais para frente,
  sem prazo e concluídas. A caixinha marca como concluída.
- Filtros por responsável, tipo (geral ou de encontro), encontro, status, prioridade e prazo. O filtro
  fica no endereço da página: dá para mandar o link para a outra sócia.

### organização de cada encontro

Na página do encontro, **organização do encontro** mostra o checklist (as tarefas daquele encontro),
a barra de progresso e as pendências. **+ usar checklist básico** cria 10 tarefas comuns com prazos
contados a partir da data do encontro (dá para apagar ou editar qualquer uma). A lista de encontros
mostra o progresso de cada um. Excluir um encontro **não apaga** as tarefas: elas viram tarefas gerais.

### banco de ideias

Cadastre ideias com mês/ano previstos, responsável, categoria, orçamento e referências. Busque,
filtre, veja em cards ou tabela. Ideias previstas para os próximos 3 meses ganham o selo **em breve**.
Quando uma ideia está **aprovada**, o botão **virar encontro →** cria o encontro como rascunho com nome,
descrição e data sugerida (dia 1 do mês previsto) e liga a ideia ao encontro (status muda para
*em planejamento*). Observações e orçamento continuam na ideia, com link a partir do encontro.

### calendário

Mês a mês: encontros publicados, rascunhos (em planejamento), prazos das tarefas e **datas importantes**
da nós (cadastradas na própria página). No celular vira uma agenda por dia.

### visão geral

O início do painel mostra tarefas pendentes, em andamento, concluídas e atrasadas, os próximos prazos,
as tarefas de cada sócia, os encontros em planejamento e as ideias dos próximos meses.

> As sócias entram cada uma com o seu acesso (**minha conta → dar acesso**). Se o nome da conta tiver
> “Bia”/“Beatriz” ou “Nana”/“Mariana”, *minhas tarefas* já abre na pessoa certa.

## criar um novo encontro

1. **encontros → + novo encontro**
2. Preencha:
   - **nome do encontro** (ex.: *defesa pessoal com fran*) — escreva em minúsculas, é o estilo da nós;
   - **frase de destaque** — a frase curtinha que aparece em itálico;
   - **descrição curta** (cards da agenda) e **descrição completa** (página do encontro; deixe uma
     linha em branco entre parágrafos);
   - **data, horário, duração, local, endereço** e, se quiser, o **link do Google Maps**;
   - **valor** (ex.: `90,00`; `0` = gratuito) e **número total de vagas**;
   - **foto principal** — pode escolher direto do celular, o painel reduz o tamanho sozinho;
   - **o que está incluso** e **informações importantes** — um item por linha.
3. Deixe **publicado no site** desmarcado se quiser revisar antes. Logada no painel, você consegue abrir
   a página do rascunho pelo botão **ver no site**.
4. Clique em **criar encontro**. Depois é só marcar **publicado** e salvar.

**Dica:** para repetir um formato, abra um encontro antigo e clique em **duplicar** — a cópia nasce
como rascunho, com as vagas zeradas. Troque a data e publique.

## status e vagas

- **automático (recomendado):** o site mostra *inscrições abertas*, muda para *últimas vagas* quando
  restam poucas e para *esgotado* quando acabam. Quando a data passa, vira *encerrado*.
- Você pode **forçar** um status (ex.: *encerrado* para parar as inscrições antes).
- Quando esgota, o botão vira **lista de espera**. Quem entra na lista aparece na página do encontro
  no painel e em **inscrições → lista de espera**.
- Enquanto alguém está pagando, a vaga fica **reservada** por 30 minutos (aparece em rosa na barra de vagas).
- Não dá para reduzir o total de vagas abaixo do número de inscrições já pagas.

## inscrições

**inscrições** mostra todo mundo: nome, e-mail, telefone (clique abre o WhatsApp), encontro, status
do pagamento e data. Filtre por encontro, status ou busca e clique em **baixar CSV** para abrir no
Excel/Google Planilhas.

Mudar o status manualmente:
- **pago ✓** — ex.: alguém pagou por Pix direto. Ocupa a vaga e envia a confirmação.
- **cancelado** / **reembolsado** — libera a vaga. (O estorno do dinheiro é feito no painel do Mercado Pago/Stripe.)

## financeiro

receita, gastos e lucro por encontro, juntando as vendas do site com a planilha de gastos no Google Sheets. como ligar a planilha e como preencher: `docs/FINANCEIRO.md`.

## excluir um encontro

Só é possível excluir encontros **sem inscrições pagas** (para não perder registros). Para tirar um
encontro com inscrições do ar, desmarque **publicado** ou use o status **encerrado**.

## fotos (nós em fotos)

**fotos (nós em fotos) → + nova galeria** → preencha nome, data e local → **adicionar fotos**
(pode arrastar várias de uma vez). Em cada foto:
- **← →** muda a ordem;
- **★ destacar** coloca a foto na home, na seção *nós em fotos*;
- escreva uma **descrição** curta (ajuda quem usa leitor de tela) e clique em **ok**;
- **apagar** remove.

Atalho: na página de um encontro que já aconteceu, **criar galeria de fotos** cria a galeria com a
foto de capa e as fotos extras do encontro.

## textos, contato e cores

**textos, contato e cores** tem tudo o que não é evento: frases da home, página *sobre*, Instagram,
e-mail, WhatsApp, textos de SEO (Google/WhatsApp), política de privacidade, regras de cancelamento,
fotos da home/sobre e a **paleta de cores**. Salvou, está no ar. Campos em amarelo ainda são
`[placeholder]`. Em cores, **restaurar cores originais** volta para a identidade do manual.

## acessos

- **minha conta** → trocar senha.
- Para dar acesso a outra pessoa (precisa do terminal do projeto):
  `npm run admin:create -- email@exemplo.com "senha-forte" "Nome"`

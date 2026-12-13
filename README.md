# CVCerto

Aplicação web (SPA/PWA) para gestão de currículo mestre ("Base da Verdade"), análise inteligente de vagas com IA (Google Gemini / Supabase Edge Functions), geração de currículos sob medida sem alucinação de fatos (PDF e texto limpo ATS), CRM Kanban de candidaturas, métricas de funil e preparação para entrevistas.

## Stack Principal

- **Frontend:** React 19, TypeScript, Vite, `styled-components`, `react-router-dom`
- **Backend / Dados:** Supabase (Auth, PostgreSQL com RLS, Storage e Edge Functions)
- **IA & Validação:** Google Gemini API + `zod`
- **PDF & Gráficos:** `@react-pdf/renderer`, `recharts`, `lucide-react`
- **Qualidade & Governança:** `AGENTS.md`, ESLint, Playwright E2E, `graphify`

## Como Executar

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Configure o arquivo `.env` a partir do `.env.example` com suas credenciais do Supabase e Gemini.
3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```

## Currículo para desenvolvimento

Em **Visualizar Currículo**, selecione **Dev** na barra da prévia ou **Dev · Projetos em destaque** no painel lateral. Os projetos do Perfil Mestre aparecem em cartões logo após o resumo profissional, antes das experiências. Cada cartão exibe o nome, as tecnologias, a descrição e o link cadastrado, quando houver. Use **Baixar PDF Oficial** para exportar o currículo em A4 com o layout selecionado. No layout Dev, nomes cadastrados no formato legado com letras espaçadas aparecem com espaçamento convencional entre palavras.

## Radar Diário de Vagas IA (Exclusivo Supervisor)

A aba **Portais de Vagas** inclui o **Radar Diário de Vagas IA**, exclusivo do supervisor. Para perfis técnicos, o Radar busca vagas de desenvolvimento júnior e pleno, Azure e cloud, suporte e infraestrutura, usando o Perfil Mestre para escolher termos e avaliar aderência. Cada frente tem espaço reservado na triagem Gemini de até 12 anúncios. A busca inclui vagas remotas ou com localização indicada em Brasília-DF. Menções ao atendimento remoto contam como atividade da vaga. As vagas podem ser levadas ao analisador ou salvas no CRM como rascunho.

A frente Azure/cloud prioriza vagas de entrada, suporte e operações. Com fundamentos de Azure no perfil, a busca também inclui serviços próximos ao AI-200, como Azure Monitor e Azure Functions. Essa cobertura serve para descobrir oportunidades de transição.

O Radar consulta **Adzuna**, **Himalayas** e **Jobicy** nas três frentes. Himalayas e Jobicy complementam a busca com vagas remotas abertas a candidatos no Brasil e podem retornar anúncios em outros idiomas. As vagas aparecem com a fonte e o link correspondente. Em bancos existentes, aplique `005_daily_job_radar_source_expiry.sql` antes de publicar a nova Edge Function. As duas APIs públicas funcionam sem credenciais para a operação de baixo volume do Radar. [API Himalayas](https://himalayas.app/pt-BR/api) · [API Jobicy](https://jobicy.com/jobs-rss-feed)

## Candidatura pelo Outlook

1. No Microsoft Entra, registre um aplicativo que aceite os tipos de conta Outlook usados pela equipe. Habilite a permissão delegada Microsoft Graph `Mail.Send`.
2. Cadastre a URL de plataforma **SPA** com o caminho `/outlook-redirect.html` para cada origem que usar o envio. Defina o ID público em `VITE_MICROSOFT_CLIENT_ID` e publique um novo build. [Configuração do MSAL](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/initialization)
3. No workspace do supervisor, conecte a conta Outlook e selecione o Perfil Mestre ou a versão de uma candidatura salva. Confira endereço, assunto e mensagem antes de enviar. Vagas de desenvolvimento usam o layout Dev automaticamente. O anexo segue o padrão `cv-primeiro.ultimo.pdf`.

O Outlook confirma a aceitação para processamento com HTTP 202. Em caso de resultado incerto, confira os Itens Enviados antes de repetir. [Microsoft Graph sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0)

## RBAC, Painel do Supervisor & Cota Diária de IA

* **Papéis (`user` e `admin`/Supervisor):** Contas comuns iniciam com Perfil Mestre zerado (exigindo dados pessoais/cabeçalho, resumo profissional, ao menos 1 experiência e 1 formação acadêmica antes de liberar análise de vagas) e possuem cota diária compartilhada de 10 requisições de IA (análise de vaga e análise de habilidades via Edge Functions).
* **Painel do Supervisor:** Disponível para `admin`, permite criar contas com senha temporária (troca obrigatória no primeiro acesso), aprovar auto-cadastros pendentes (`PendingApprovalGate`), ativar/desativar/excluir usuários, ajustar cotas individuais e acompanhar consumo diário de IA e vagas enviadas.
* **Módulos Restritos:** A interface de Outlook e Radar exige supervisor. A Edge Function do Radar valida o papel no servidor. O Graph autoriza o envio a partir da conta Microsoft conectada.

> **Segurança (Edge Secrets):** As credenciais `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` e `GEMINI_API_KEY` devem ser configuradas **exclusivamente** nos Secrets das Edge Functions do Supabase (nunca com prefixo `VITE_`).

## Scripts Disponíveis

- `npm run dev` — Inicia o servidor Vite em modo desenvolvimento
- `npm run build` — Executa `tsc -b && vite build` para produção
- `npm run preview` — Visualiza a build de produção localmente
- `npm run lint` — Executa verificação estática com ESLint
- `npm run test:e2e` — Executa os testes funcionais E2E com Playwright
- `npm run graphify` — Atualiza o grafo estrutural do código em `graphify-out/`

## Documentação para Agentes de IA

Consulte [AGENTS.md](./AGENTS.md) para regras obrigatórias de arquitetura, Git, testes, segurança e convenções do projeto.


## Desempenho do workspace

O PDF é gerado ao clicar em **Baixar PDF Oficial** ou **Baixar CV da Vaga**. O download usa o primeiro e o último nome do currículo exportado, em minúsculas e sem acentos, como `cv-ana.silva.pdf`. No Kanban, **Baixar CV da Vaga** usa o layout Dev quando o título indica uma vaga de desenvolvimento. O login não antecipa os módulos de PDF e gráficos. A PWA mantém o precache completo para uso offline após a instalação.

A análise de vaga entrega aderência, requisitos ATS e carta. No CRM, **Dicas & Vaga** abre a preparação já salva ou oferece **Gerar dossiê de entrevista**. Ao editar o Perfil Mestre ou salvar uma nova descrição na candidatura, use **Atualizar dossiê** quando quiser gerar uma nova versão. Você pode consultar a versão anterior durante o processamento e continua com ela se a atualização falhar. A versão concluída é salva na candidatura e cada geração usa uma unidade da cota de usuários comuns. Reabrir o card após recarregar usa o dossiê salvo, sem nova chamada à IA. Publique a versão atual da Edge Function `analyze-job` antes do frontend.

Ao reabrir **Portais de Vagas** após uma execução concluída, o Radar consulta os itens atuais e reaproveita a execução da data em São Paulo. O botão de nova tentativa aparece quando a execução registrada falha.

O selo **Atualizada hoje** identifica as vagas triadas na execução do dia em São Paulo. Use o filtro **Hoje** para ver apenas esse lote. **Salvar no Kanban** tira a vaga do Radar e a coloca em **Rascunho** no CRM. Tanto no Radar quanto no Kanban, o analisador preenche a descrição com o texto disponível e permite que você o edite antes de analisar. Nas novas vagas de Himalayas e Jobicy, o Radar preserva a descrição fornecida pela fonte quando disponível. Anúncios que só oferecem um resumo e vagas antigas usam o texto armazenado. O currículo otimizado fica na mesma candidatura e o rascunho avança para **Currículo Gerado**. Quando a empresa encerrar o anúncio, mova o card para **Vaga encerrada**.

Em bancos existentes, aplique `006_radar_kanban_workflow.sql` antes de publicar o frontend com esse fluxo.

## Uso no celular

A barra inferior dá acesso ao currículo, à análise e ao Kanban. Supervisores também têm acesso direto aos Portais de Vagas. O menu **Mais** reúne as demais funções disponíveis para a conta.

O currículo abre em modo leitura, com o seletor de layout do PDF e as opções do currículo disponíveis na mesma tela. No Kanban, use **Etapa** para filtrar a lista e o seletor do cartão para mover a candidatura. Em **Dicas & Vaga**, escolha a seção do dossiê no menu do próprio modal.

O frontend e as Edge Functions registram durações e um identificador aleatório de correlação. O [roteiro de validação](./00-anything/05%20-%20melhorias-desempenho%202026-12-03/validacao.md) documenta as medições e o cálculo de percentis.

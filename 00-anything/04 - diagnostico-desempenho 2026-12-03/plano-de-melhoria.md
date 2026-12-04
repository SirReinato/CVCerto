# Plano de execução copiável

O Linear recusou as cinco criações porque o workspace atingiu o limite gratuito de issues. Cada atividade abaixo pode ser transferida para o projeto CVCerto, time SIR. Executar a primeira antes de comparar as melhorias. PDF e IA podem avançar de forma independente após a linha de base.

## 1. perf(métricas): medir clique, primeiro resultado e etapas da IA

Prioridade alta. Estimativa sugerida de 3 pontos.

Em src/presentation/components/JobAnalyzer.tsx e NewSkillView.tsx medir clique → feedback pintado e clique → resultado válido. Em supabase/functions/analyze-job/index.ts e analyze-skill/index.ts correlacionar duração de autenticação, cota, tentativa Gemini e gravação por ID opaco. Aceite: p50/p95, taxa de erro e quantidade de tentativas por fluxo/versão, sem conteúdo pessoal. Comparar mesmo perfil e rede.

## 2. perf(ia): limitar tentativas e reduzir espera pelo primeiro resultado

Prioridade alta. Estimativa sugerida de 5 pontos.

Em supabase/functions/analyze-job/index.ts e analyze-skill/index.ts aplicar orçamento total e por tentativa, classificar erros e validar resposta. Em src/domain/entities/JobAnalysis.ts e src/presentation/components/InterviewPrepModal.tsx prever dossiê sob demanda com reutilização por vaga e versão do perfil. Validar compatibilidade legada, qualidade factual, falhas do provedor e cota única conforme política. Aceite proposto: p95 do primeiro resultado 30% menor em amostras equivalentes.

## 3. perf(pdf): gerar documentos sob demanda no workspace e no Kanban

Prioridade alta. Estimativa sugerida de 3 pontos.

Em src/presentation/components/WorkspaceLayout.tsx e ApplicationsKanban.tsx iniciar renderer/template por import dinâmico ao exportar. Em src/rotas/AppRoutes.tsx separar Home do login. Rever precache em vite.config.ts preservando a experiência offline. Aceite: abrir CRM com 50 cartões inicia zero gerações, exportar um cartão inicia uma, arquivo e nome corretos nos dois templates.

## 4. perf(dados): reduzir leituras de histórico e revalidação de acesso

Prioridade alta. Estimativa sugerida de 5 pontos.

Em src/infrastructure/supabase/JobApplicationsRepository.ts paginar resumos e buscar dossiê/versão ao abrir. Em src/screens/Home.tsx evitar recarregar lista inteira ao adicionar do Radar, manter contadores e métricas globais corretos. Em src/context/AuthContext.tsx deduplicar acesso concorrente por sessão e atualizar saldo com cota autoritativa. Aceite: entrada sem download dos currículos históricos, sem mistura entre usuários e bloqueio de contas inativas preservado.

## 5. perf(radar): reutilizar execução diária e medir etapas da triagem

Prioridade normal. Estimativa sugerida de 3 pontos.

Em src/presentation/components/DailyAiJobsRadar.tsx reutilizar execução concluída do dia ao remontar. Em supabase/functions/daily-ai-jobs-radar/index.ts medir Adzuna, deduplicação, Gemini e persistência. Aceite: reabrir Portais no mesmo dia após sucesso não invoca a função e mostra itens atuais, retry de falha e trava concorrente continuam válidos.

Em cada implementação, partir da linha de base registrada no diagnóstico, seguir AGENTS.md, atualizar graphify e verificar os fluxos afetados com Playwright. A execução e as evidências ficam na pasta 05. A meta de p95 depende de uma comparação com tráfego equivalente por versão.

# Descrição preenchida no analisador

## fix(radar) Pré-preencher o texto editável

Em `Home.tsx`, `DailyAiJobsRadar.tsx` e `JobAnalyzer.tsx`, preencher a descrição com o texto da vaga ao abrir o analisador pelo Radar ou Kanban. O usuário pode editar o texto antes da IA. Validar em `radar.spec.ts` que a descrição aparece preenchida, que a edição chega à análise e que a versão/descrição revisada fica na mesma candidatura.

## fix(radarsources) Preservar descrição fornecida pelas fontes remotas

Em `RemoteJobSources.ts`, `JobSourceAdapter.ts` e na Edge Function `daily-ai-jobs-radar`, preservar a descrição de Himalayas e Jobicy no campo existente, com resumo como alternativa e limite de 1.200 caracteres na triagem. Validar em `radar-fontes.spec.ts` que o conteúdo depois de 1.200 caracteres está disponível para a análise individual.

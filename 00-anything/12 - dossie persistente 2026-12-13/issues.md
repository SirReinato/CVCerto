# Dossiê de entrevista persistente

## Persistir a geração por candidatura

Em `supabase/functions/analyze-job/index.ts` e no contrato compartilhado `supabase/functions/_shared/jobAnalysis.ts`, validar o vínculo entre o usuário autenticado e a candidatura. Persistir o resultado do Gemini em `ai_generations` com o identificador da candidatura. Consultar dossiês válidos antes de consumir cota. Aceite. Consultas repetidas retornam o dossiê salvo e candidaturas de outro usuário são recusadas.

## Exibir o dossiê salvo no Kanban

Em `JobApplicationsRepository.ts`, `ApplicationsKanban.tsx`, `AiJobAnalysisService.ts` e `InterviewPrepModal.tsx`, abrir o resultado persistido junto aos detalhes, preservando dossiês já embutidos em análises anteriores. Em `tests/e2e/radar.spec.ts`, verificar geração, fechamento, recarga e reabertura com apenas uma chamada à Edge Function. Atualizar a documentação e o Graphify.

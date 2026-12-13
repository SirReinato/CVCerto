# Atualização manual do dossiê

## feat(kanban) Atualizar dossiê sob demanda

Em `InterviewPrepModal.tsx` e `ApplicationsKanban.tsx`, incluir o botão Atualizar dossiê na visualização da versão salva. Enviar a descrição salva e o Perfil Mestre atual pelo `AiJobAnalysisService.ts`. Manter o conteúdo visível durante a solicitação e em caso de erro, indicando o estado sem impedir a consulta.

## feat(ia) Gravar uma nova versão somente após uma atualização bem-sucedida

Em `supabase/functions/analyze-job/index.ts`, aceitar o pedido explícito de atualização do dossiê, validar a propriedade da candidatura e aplicar as regras de cota. Manter o registro anterior em `ai_generations` e gravar a versão nova antes de apresentá-la. Em `tests/e2e/radar.spec.ts`, validar recarga sem nova requisição, versão antiga durante o processamento e após falha, uso dos dados atualizados e reabertura com a versão mais recente após sucesso.

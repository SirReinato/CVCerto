# Fluxo Radar → Kanban

## feat(radar): destacar vagas do dia e mover rascunhos para o CRM

Exibir o selo e filtro Hoje usando a execução diária de São Paulo. Atualizar DailyAiJobsRadar, JobPortalsView, Home e DailyJobRadarRepository. Criar RPC transacional para salvar e vincular a vaga. Aceite: vagas antigas seguem visíveis no filtro Todas, vagas salvas somem dos Portais após salvar e recarregar, e tentativas repetidas não duplicam a candidatura.

## feat(kanban): analisar rascunho e gerar currículo no mesmo card

Pré-preencher JobAnalyzer a partir do Kanban e pedir a descrição completa. Atualizar Home, ApplicationsKanban, JobAnalyzer e JobApplicationsRepository para persistir pontuações, análise e versão no mesmo registro em uma transação. Aceite: rascunho vira Currículo Gerado sem card duplicado e etapas posteriores são preservadas.

## feat(kanban): adicionar etapa Vaga encerrada e validar o fluxo

Adicionar vaga_encerrada ao enum e aos controles do Kanban. Atualizar tests/e2e/radar.spec.ts, AGENTS.md, README.md e o mapa Graphify. Aceite: o status permanece após recarregar e os testes cobrem selo, ocultação, análise, geração e avanço no mesmo card.

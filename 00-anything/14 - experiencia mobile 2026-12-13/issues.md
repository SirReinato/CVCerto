# Experiência mobile

## feat(mobile) Navegação e leitura do currículo

Em `WorkspaceLayout.tsx`, `ResumeCanvas.tsx`, `ResumeWebPreview.tsx` e `GlobalStyle.ts`, disponibilizar navegação por toque, acesso a todos os módulos conforme a permissão e currículo com leitura contínua em telas estreitas. Preservar seleção de layout, exportação, comparação e controles de seção. Aceite. Ações principais alcançáveis a 320 px e prévia A4 disponível no desktop e na impressão.

## feat(mobile) Candidaturas, busca, formulários e painéis

Em `ApplicationsKanban.tsx`, Radar, Portais, formulários e modais, adaptar colunas e controles para toque. Manter o quadro desktop e a mudança de etapa por seletor no celular. Aceite. Fluxos existentes operáveis com teclado virtual e sem rolagem horizontal na página.

## test(mobile) Validação e publicação

Ampliar `radar.spec.ts`, `rbac-supervisor.spec.ts` e `rotas.spec.ts` para validar telas desktop e mobile em 320 e 390 pixels. Atualizar documentação e Graphify, rodar build, lint e Playwright. Publicar depois das verificações por merge fast-forward e push de main.

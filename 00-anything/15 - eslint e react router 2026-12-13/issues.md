# Correções de ESLint e do React Router

## fix(types) Corrigir os erros do ESLint

Em `database.types.ts`, tipar a tabela de empresas conforme a migration existente. Usar os tipos do Supabase nos repositórios de candidaturas e versões de currículo e no Home e Kanban. Tipar o formulário de perfil e sincronizar o rascunho quando os dados de origem mudarem. Mover o hook de notificações para `src/context/useToast.ts` e atualizar seus consumidores. Aceite. ESLint e TypeScript passam.

## sec(router) Atualizar o React Router

Atualizar `package.json` e `package-lock.json` na série 7.18, cobrindo GHSA-2rq8-3rm6-2w8f e GHSA-qhgm-jj2j-75wj. Aceite. A árvore de dependências e a auditoria confirmam a resolução dos dois avisos.

## test(release) Validar e integrar a correção

Atualizar o AGENTS.md e o Graphify. Rodar lint, auditoria, build e a suíte Playwright completa em desktop e mobile. Enviar a branch, integrar por fast-forward à main e verificar o push após os testes.

Executar também os testes auxiliares de telemetria e Gemini em `00-anything/05 - melhorias-desempenho 2026-12-03/`. O teste de timeout do Gemini usa um relógio controlado para verificar o limite total diante da cadeia atual de modelos.

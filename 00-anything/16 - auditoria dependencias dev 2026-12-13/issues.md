# Auditoria das dependências de desenvolvimento

## sec(deps) Corrigir a árvore de dependências

Em `package.json` e `package-lock.json`, atualizar ESLint, typescript-eslint e serve dentro das respectivas versões principais. Atualizar as dependências transitivas afetadas pelo relatório e limitar a substituição de glob à cadeia do Workbox. Aceite. `npm audit` retorna zero alertas e a árvore de dependências de produção permanece nas mesmas versões.

## test(release) Validar o build e os fluxos desktop e mobile

Instalar pelo lockfile, rodar ESLint, build, Semgrep, Graphify, Playwright e os testes auxiliares de Gemini e telemetria. Conferir o service worker e o precache do build. Após as verificações, enviar a branch, integrar à main por fast-forward e confirmar o push.

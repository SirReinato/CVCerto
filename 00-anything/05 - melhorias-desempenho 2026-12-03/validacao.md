# Validação das melhorias de desempenho

A linha de base é o commit `8b58906`. O teste original e os critérios de aceite ficam na pasta 04. As medições abaixo usam o build local, Chromium headless 1254, Playwright 1.65.1, API simulada e service worker bloqueado.

| Etapa | Evidência |
| --- | --- |
| 1. Telemetria | Teste verifica ID opaco, duração por etapa, número de tentativas e status. O navegador estima pintura com dois frames de animação. |
| 2. IA | Teste de provedor simulado cobre 503, 401, aborto e JSON fora do contrato. A análise inicial devolve dados de vaga sem aguardar o dossiê. A geração do dossiê tem orçamento próprio e o cliente reaproveita resultados por vaga e versão do perfil em memória. A cobrança segue uma unidade por nova operação de IA para usuários comuns. |
| 3. PDF | Com 20 cartões, mediana de 820 para 423 ms no teste isolado da etapa. Com 50 cartões, zero gerações ao abrir o CRM e uma geração ao clicar em um cartão. O cabeçalho baixou PDF nos três templates. O HTML inicial deixa PDF e gráficos para importação sob demanda. |
| 4. Dados e acesso | Com 101 candidaturas, duas leituras de resumos paginados e zero leituras de versões antes da ação. A exportação consultou uma versão. Testes de acesso cobrem conta pendente, primeiro acesso, usuário comum e supervisor. |
| 5. Radar | O teste reproduziu uma chamada desnecessária ao reabrir Portais antes do ajuste e passou com zero chamadas depois dele. Itens continuam sendo lidos do banco na abertura. A trava de execução continua no banco. |

Os tempos locais incluem o Playwright e os custos de renderização. A mediana de 423 ms corresponde ao commit isolado de PDF. No build final, os três tempos com 20 cartões foram 329, 520 e 352 ms, com mediana de 352 ms. No ensaio da etapa seguinte, a mediana foi de 537 ms para 20 cartões, com build e testes concorrentes. Use a mesma máquina, rede e carga ao repetir uma comparação.

## Reproduzir localmente

Na raiz do repositório, gere o build com `npm run build` usando as credenciais fictícias do ambiente padrão. Rode o script com o binário do Chromium disponível. O script intercepta o Supabase e não precisa dos serviços de produção.

```powershell
$env:CHROMIUM_EXECUTABLE = '<caminho do chrome-headless-shell.exe>'
node '00-anything/05 - melhorias-desempenho 2026-12-03/validar-pdf.mjs'
node --experimental-strip-types --test '00-anything/05 - melhorias-desempenho 2026-12-03/*.test.mjs'
npx playwright test --config '00-anything/05 - melhorias-desempenho 2026-12-03/playwright.config.ts'
```

## Medir p50 e p95 de IA

Colete linhas JSON dos eventos `ai_interaction` no navegador e `ai_edge` nas funções. Use o mesmo perfil sintético, tipo de vaga, dispositivo e rede na linha de base instrumentada (`72b32e8`, versão v1) e na versão v2. Identificadores e tempos permitem correlacionar os eventos sem incluir texto de vaga, prompt, currículo ou anexo. A v2 registra dossiê e habilidade com anexo em fluxos próprios. Na v1, colete habilidade com e sem anexo em ensaios separados.

```powershell
Get-Content 'telemetria.jsonl' | node '00-anything/05 - melhorias-desempenho 2026-12-03/resumir-telemetria.mjs'
```

Compare `ui.result.ms` de `analyze-job`, a taxa de erros com o número de amostras e as tentativas. O objetivo proposto é p95 pelo menos 30% menor em condições equivalentes. A confirmação depende da execução das Edge Functions em ambiente com Gemini e Supabase configurados. Para disponibilizar todos os ganhos, publique as funções `analyze-job`, `analyze-skill` e `daily-ai-jobs-radar` pelo fluxo de implantação do projeto.

## Verificações do repositório

Passaram o build de produção, 16 testes Playwright, cinco testes de contrato e telemetria e a checagem de tipos das três Edge Functions. O ESLint reportou 22 erros remanescentes, ante 26 erros e 3 avisos na linha de base. O Semgrep executou os conjuntos JavaScript e TypeScript sem ocorrências. A auditoria de produção ainda reporta duas ocorrências altas em React Router. A correção Zod 4.6.6 cobre a dependência usada pelos novos validadores da Edge e do frontend.

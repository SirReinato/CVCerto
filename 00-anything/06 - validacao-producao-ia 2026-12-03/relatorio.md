# Deploy e validação de IA em produção

Em 03/12/2026, o [CVCerto em produção](https://cv-certo.vercel.app) apontava para o projeto Supabase em São Paulo listado no [painel de funções](https://supabase.com/dashboard/project/ddmvdkvvbeskxppqaelt/functions). As três funções foram publicadas a partir do commit `0c67f6a`.

| Função | Versão anterior | Versão publicada | Verificação |
| --- | ---: | ---: | --- |
| analyze-job | 2 | 3 | Ativa com JWT, resposta validada e cabeçalho de cota |
| analyze-skill | 2 | 3 | Ativa com JWT, resposta válida em chamada com texto sintético |
| daily-ai-jobs-radar | 5 | 6 | Ativa com JWT, HTTP 403 esperado para a identidade comum de teste |

## Latência e taxa de erro

| Ensaio | Respostas válidas | Falhas | p50 das válidas | p95 das válidas |
| --- | ---: | ---: | ---: | ---: |
| Linha de base, analyze-job v2 | 29 de 32 | 3 de 32 (9,4%) | 11,46 s | 41,22 s |
| Nova versão, pares consecutivos | 21 de 32 | 11 de 32 (34,4%) | 5,72 s | 6,64 s |
| Nova versão, ritmo da linha de base | 30 de 32 | 2 de 32 (6,2%) | 5,99 s | 7,22 s |

**O p95 caiu 82,5% com o ritmo equivalente**, ante a meta de 30%. A taxa de falha observada passou de 9,4% para 6,2%. O ensaio sem espaçamento, com o próximo par iniciado assim que o anterior terminava, registrou uma taxa de falha maior. Em dois casos 502 desse ensaio, a telemetria mostrou autenticação e cota concluídas e duas tentativas no Gemini.

## Protocolo

- Comparação na função real de produção, com as mesmas 32 vagas sintéticas, perfil sintético, máquina cliente, região de execução `sa-east-1` e duas chamadas concorrentes por par. O código anterior baixado do Supabase corresponde ao commit `8b58906`.
- Após a primeira rodada pós-deploy, o ensaio foi repetido usando como intervalo mínimo de cada par o tempo da chamada mais lenta do par correspondente na linha de base, com 100 ms de margem. Esse ajuste controla a frequência de chegada, que subiu quando os pares da nova versão começaram a terminar mais rápido.
- O cronômetro cobre a requisição HTTP até receber e validar o JSON com o mesmo esquema. Dois aquecimentos por rodada ficam fora da amostra. O cálculo usa o posto mais próximo, com falhas registradas à parte. O ensaio do Radar verificou o controle de acesso.
- Foram usadas identidades temporárias com a mesma função e cota, removidas ao final de cada execução. As amostras exportadas contêm tempos, status e região.

Os dados estão em [amostras.json](amostras.json) e o roteiro executado em [medir-producao.mjs](medir-producao.mjs). O roteiro consome cota do provedor e executa autenticação com uma identidade temporária no ambiente-alvo. Ele espera a confirmação do deploy depois da linha de base. O parâmetro `--replay-baseline-pace` repete somente a fase pós-deploy, com os intervalos derivados da linha de base registrada.

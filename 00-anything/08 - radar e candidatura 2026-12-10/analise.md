# Radar orientado pelo currículo e candidatura pelo CVCerto

Análise de 10 de dezembro de 2026 sobre o commit `0cfd6dd` e as duas alterações locais do Radar. O diagnóstico vem do código. O Perfil Mestre privado, os resultados da conta, as credenciais dos provedores e a versão implantada não foram consultados.

## Por que as vagas de hoje podem parecer genéricas

| Etapa | Comportamento observado | Consequência |
| --- | --- | --- |
| Coleta | Em `supabase/functions/daily-ai-jobs-radar/index.ts`, a Edge lê os fatos ativos, mas chama `AdzunaBrAdapter.fetchJobs` sem palavras do perfil. A busca usa a primeira página de até 50 anúncios dos últimos 14 dias, por data. | Dois perfis com objetivos opostos fazem a mesma busca. A lista versionada concentra IA generativa. A edição local acrescenta suporte, infraestrutura e automação, mas continua igual para todos. |
| Elegibilidade | `filters/deterministicFilter.ts` exige indícios de português e de trabalho remoto ou localização no DF. A edição local assume presencial quando detecta DF sem modalidade. | Um anúncio curto ou bilíngue pode desaparecer. “Suporte remoto aos usuários” pode descrever a atividade de um cargo presencial. Local anunciado e modalidade precisam de evidências distintas. |
| Seleção | A Edge deduplica contra Radar e CRM e toma os primeiros 12 sobreviventes na ordem da fonte. | A vaga mais compatível pode estar na posição 13 e jamais receber nota. |
| Triagem | Gemini recebe os fatos brutos e o resumo do anúncio sob a perspectiva de um recrutador de IA. Os fatos correspondentes voltam como frases livres. Um resultado ausente para um fingerprint vira zero. | Dados de contato podem seguir no prompt. Há risco de viés profissional, evidência não rastreável e baixa aderência artificial em resposta incompleta. |
| Exibição | A Edge lista itens ativos por data de criação. A tela filtra por categoria e modalidade. Uma execução concluída é reaproveitada no dia. | Histórico e atual podem se misturar. Salvar uma edição no currículo não reavalia automaticamente os itens já pontuados. |

O banco já grava resumo, experiências, formação, certificações, habilidades e projetos na RPC `save_master_profile` da migração 004. O primeiro investimento pode aproveitar esses dados. A busca da Adzuna disponibiliza trecho do anúncio e URL de redirecionamento. Um requisito omitido no trecho deve aparecer como desconhecido. [Adzuna Search](https://developer.adzuna.com/docs/search)

## Como as recomendações deveriam mudar

1. **Interpretar fatos e intenção separadamente.** Extrair cargos exercidos, atividades recorrentes, ferramentas aplicadas, projetos e certificações. Vincular cada sinal à sua origem. Dar mais peso a uma atividade praticada recentemente e repetida em experiências do que à menção isolada em um curso. Permitir que o candidato confirme cargo-alvo, possível transição e preferências de modalidade, idioma e região. Manter os padrões atuais até haver escolha explícita.
2. **Buscar em trilhas pequenas.** Executar, como hipótese inicial, até três consultas por dia para cargo principal, função adjacente e transição escolhida. Usar apenas termos profissionais necessários para a busca. Exemplo ilustrativo: experiência em suporte corporativo e projeto de automação podem gerar buscas por suporte N2 e automação de processos. Um curso de IA pode sustentar uma trilha de transição se esse for o objetivo. O exemplo precisa ser confirmado pelo perfil real.
3. **Ordenar antes de gastar IA.** Unir páginas, preservar URL original e ID da fonte, deduplicar e pontuar coincidências de função, atividades e tecnologias. Dar preferência à atividade no contexto do cargo. Usar data para desempate. Reservar espaço no lote para a trilha de transição quando habilitada. Limitar consultas por orçamento Adzuna e manter inicialmente um lote Gemini de até 12.
4. **Explicar o resultado.** Por requisito, mostrar o trecho da vaga, o fato comprovado e eventual lacuna. Validar IDs dos fatos e correspondência um a um dos anúncios da resposta. Para dados ausentes mostrar “evidência insuficiente”. Usar Zod e excluir contatos, endereços e identificadores pessoais do conteúdo destinado aos provedores. Preservar a distinção entre aderência atual e possibilidade de adaptação.
5. **Tratar atualização e histórico.** Associar a avaliação a uma versão dos fatos profissionais e preferências. Ao mudar o perfil, indicar resultados anteriores e reordenar vagas salvas com os novos sinais. Respeitar a trava por usuário/dia em São Paulo, deduplicação, descartes e acesso de supervisor. Adiar embeddings até medir onde sinônimos e ordenação simples falham.

## Candidatura por vaga

| Informação disponível | Ação para o candidato | Evidência registrada |
| --- | --- | --- |
| Apenas URL da Adzuna ou do portal | Revisar CV e carta, abrir anúncio, voltar ao mesmo cartão e confirmar se concluiu | Rascunho ao abrir. Confirmação manual identificada como tal. |
| Anúncio aceita candidatura por e-mail e fornece destinatário | Conferir endereço, assunto, carta e PDF da versão selecionada, então autorizar envio | Resultado do Graph, hora, canal e versão. HTTP 202 significa aceito para processamento. |
| Empresa parceira permite submissão por API | Preencher no CVCerto as perguntas específicas da vaga, revisar anexos e consentimentos e enviar | Confirmação retornada pelo ATS, com protocolo quando disponível. |

O serviço Outlook existente chama `ms-send-mail`, ausente das funções versionadas. Em erro ele tenta gravar uma simulação e o modal anuncia sucesso. O modal passa o nome do arquivo, sem os bytes do PDF, e inclui identidade e qualificações fixas nos textos padrão. O callback em Home troca para a aba Kanban. Antes de habilitar o botão, substituir esse caminho por envio do documento revisado, consentimento delegado Mail.Send e confirmação coerente com a resposta. Não inferir e-mail do recrutador a partir do domínio. [Microsoft Graph sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0)

Greenhouse é candidato a piloto quando houver empresa parceira real. O catálogo público permite consultar vagas e perguntas. A submissão usa credencial do job board da empresa. Guardar segredo na Edge, mapear empresa, board e vaga e tratar anexos, perguntas obrigatórias e consentimentos antes de transmitir o currículo. Para os demais portais, manter o fluxo pelo link até verificar integração autorizada e cobertura. [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)

Persistir uma tentativa por usuário, vaga e ação confirmada, com chave de idempotência, estados de processamento, aceitação, falha e resultado incerto. Usar JWT, RLS e verificação de propriedade do PDF. Distinguir tentativa de envio da etapa de recrutamento no Kanban. Em timeout após transmissão, mostrar pendência e reconciliar antes de permitir nova tentativa. Oferecer a ação adequada inclusive para itens antigos com apenas source_url. Medir por canal vagas elegíveis, candidaturas iniciadas, aceitas e confirmadas manualmente.

## Como decidir se melhorou

Com o candidato, classificar uma amostra inicial de 30–50 anúncios como “eu me candidataria”, “transição” ou “fora do alvo”, com motivo. Incluir anúncios relevantes encontrados fora do Radar, descrições curtas e casos com a mesma tecnologia em funções diferentes. Reservar parte da amostra para avaliação final. Rodar a versão atual e a proposta sobre o mesmo conjunto congelado para testar ordenação. Comparar também as coletas do mesmo período para testar descoberta. Apurar quantas das cinco primeiras são desejadas, quantas desejadas chegam às 12 e quantas foram eliminadas por idioma, modalidade ou falta de evidência. Informar contagens, denominadores, latência e chamadas por dia. Promover a mudança se melhorar o topo e a cobertura dentro do orçamento acordado.

Na mesma amostra, contar anúncios com e-mail explícito, com ATS parceiro e apenas com link. Isso determina o alcance real de cada investimento. Testar o e-mail com uma caixa controlada e conferir o PDF recebido. Para o ATS exigir uma candidatura de teste visível do lado da empresa. Cobrir no Playwright sucesso, desistência, clique duplicado, falha e retorno do portal. Manter como critérios de aceite zero sucesso simulado e zero avanço automático por simples clique.

## Roteiro copiável

Começar pela avaliação e pela correção de falso sucesso. O piloto ATS depende de parceiro e da distribuição de canais medida. O Linear recusou a criação por limite de issues do plano. Os cinco itens abaixo podem ser copiados independentemente. Em cada implementação, seguir AGENTS.md, atualizar documentação e grafo, preservar RBAC e validar os fluxos modificados.

### 1. test(radar): medir cobertura e relevância antes da mudança

Criar amostra anonimizada em 00-anything/08 - radar e candidatura 2026-12-10/avaliacao.md e estender tests/e2e/radar.spec.ts para a apresentação. Rotular vagas como alvo, transição ou fora do alvo. Registrar relevância nas cinco primeiras, perdas antes das 12 e cobertura de canais por vaga. Aceite quando o mesmo conjunto puder comparar busca atual e proposta sem dados pessoais.

### 2. feat(radar): buscar e ordenar vagas a partir dos fatos profissionais

Em supabase/functions/daily-ai-jobs-radar/index.ts, adapters/JobSourceAdapter.ts e filters/deterministicFilter.ts, projetar fatos profissionais sem contatos, gerar consultas por trilha, deduplicar e ordenar antes do limite de 12. Em src/presentation/components/DailyAiJobsRadar.tsx, ordenar por aderência e explicar com evidências verificadas por Zod. Aceite com dois perfis gerando consultas distintas, perfil vazio tratado, ausência de evidência explícita e melhoria na amostra rotulada sob o orçamento de chamadas.

### 3. fix(email): vincular o resultado do envio ao anexo e à resposta do provedor

Em src/presentation/components/EmailSenderModal.tsx e src/infrastructure/mail/OutlookGraphMailService.ts remover confirmação simulada e conteúdo pessoal fixo. Implementar supabase/functions/ms-send-mail/index.ts com OAuth delegado, vínculo de usuário e versão, PDF real e validação do destinatário indicado pela vaga. Aceite com anexo conferido em caixa de teste, 202 rotulado como aceito, 401/429 e timeout tratados, sem segundo envio automático quando o resultado for incerto.

### 4. feat(candidatura): apresentar o canal por vaga e registrar a confirmação

Em src/domain/entities/DailyJobRadar.ts, src/presentation/components/DailyAiJobsRadar.tsx, src/screens/Home.tsx e src/infrastructure/supabase/JobApplicationsRepository.ts ligar revisão do currículo, canal e histórico. Definir migração compatível com itens existentes e atualizar tipos/schema consolidado. Aceite com anúncio antigo redirecionado, rascunho único no Kanban, clique externo sem confirmação automática e Playwright cobrindo retorno e duplo clique.

### 5. feat(candidatura): pilotar envio por ATS com empresa autorizada

Condicionar implementação a empresa parceira, credencial de teste e volume medido. Para Greenhouse, criar supabase/functions/submit-application/index.ts e ligar o formulário a src/presentation/components/DailyAiJobsRadar.tsx. Buscar campos por vaga, validar consentimentos, anexo e credencial por empresa. Aceite com confirmação em ambiente do parceiro, rejeição de campo obrigatório, vaga encerrada e acesso cruzado bloqueado.

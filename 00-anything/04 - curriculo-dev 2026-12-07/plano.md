# Plano do layout Dev

1. **feat(curriculo): adicionar layout Dev.** Alterar ResumeCanvas.tsx, WorkspaceLayout.tsx e ResumePDFTemplate.tsx e compartilhar a configuração visual e de links dentro de presentation/templates. O currículo ativo fornece todo o conteúdo. Aceite: controlar o mesmo quarto layout pelos dois seletores; mostrar os projetos cadastrados depois do resumo e antes das experiências, com até três cartões por linha; omitir a seção vazia.
2. **test(curriculo): verificar seleção, ordem e PDF.** Reutilizar a sessão simulada em tests/e2e/rbac-supervisor.spec.ts; verificar dados, ordem, troca de layout e download pelo workspace. Renderizar o PDF com dados de teste para revisar paginação e legibilidade. Atualizar README.md, AGENTS.md e graphify; rodar lint e build antes do commit e push.

Linear P-SIR-8 identificou o projeto CVCerto. A criação de issues foi recusada pelo limite de issues do plano gratuito.

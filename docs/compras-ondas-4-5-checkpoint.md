# Checkpoint de implementação — Ondas 4 e 5

Data: 15/12/2026
Repositório: `municipiopitangueiraspr-arch/inteligencia-municipal`
Base: `main` em `99ca7ad` (`docs(compras): fechar contrato e dependencias da fase 0`)
Branch: `manus/ondas-4-5-governanca`
Estado neste checkpoint: alterações validadas localmente; integração e publicação pendentes.

## Entregas implementadas

- A auditoria consulta `compras_eventos_auditoria` com filtros server-side, escopo municipal, ordenação estável, contagem exata e paginação de até 100 linhas. A interface não carrega nem exibe `registro_anterior` ou `registro_novo`.
- Atas e saldos usam RPCs paginadas, com total, filtros e escopo derivados da sessão autenticada. A lista de pedidos usa `count: 'exact'`, filtros e `range` no backend.
- Indicadores e listas do painel passam a ser consultados separadamente. `compras_onda4_resumo` agrega atas, saldos, reservas ativas, pedidos e entregas no município da sessão.
- A tela de empenhos consulta `compras_execucoes_contratuais`, a entidade canônica com RLS habilitado. A lista tem busca e paginação. Os totais de execução são obtidos por contagem server-side, sem carregar linhas completas e sem converter registros legados de `consumos` em eventos de empenho.
- O serviço de leitura exige o município autorizado nas consultas paginadas. A interface informa que as ações de gravação financeira não estão disponíveis.
- O detalhe de pedido ainda limita itens, eventos, entregas e ocorrências a 100 registros por seção. A interface informa o limite. Paginação individual dessas quatro subseções permanece pendente.

## Migrations e segurança no Supabase

Projeto Supabase: `qgkjnzcqjhhqdgxmvtew`.

As três migrations abaixo foram aplicadas sem alterar dados operacionais:

- `20261215155223_compras_onda4_server_pagination`
- `20261215155935_compras_onda4_resumo_server_side`
- `20261215160256_compras_onda4_rpc_access_hardening`

A verificação dos privilégios confirmou execução das três RPCs para `authenticated` e ausência de execução para `anon`. A tabela `compras_execucoes_contratuais` tem RLS habilitado, SELECT para `authenticated` e policy de leitura que valida acesso municipal. Os arquivos locais de migration usam os mesmos nomes e versões registrados remotamente.

## Validação executada

- `npm run build`: aprovado. O Vite registrou o aviso existente de bundle acima de 500 kB.
- `npm run lint`: código de saída 0, sem erros; oxlint emitiu avisos já presentes no repositório.
- `npm run test:census-map`: aprovado.
- `npm run test:census-questionnaires`: aprovado.
- `npm run test:governance-access`: aprovado.
- `npm run test:pwa`: aprovado.
- `git diff --check`: aprovado.
- `npm run test:census-territory`: falhou na asserção da linha 169, que espera a referência a `census_visits` em `CensusOverview`. O teste e os arquivos do Censo estão fora das alterações desta branch.

O `package.json` não contém `test:h13` nem uma suíte E2E autenticada. Não há fixtures ou credenciais disponíveis para validar sessão real, isolamento entre municípios, concorrência ou auditoria pós-operação.

## Lacunas ainda abertas no plano

- A RPC legada `compras_relatorio_pagina` continua usando internamente uma janela fixa de 5.000 registros. A nova agregação do painel não substitui esse contrato.
- Filtros de fornecedor, número do pedido e responsável ainda não estão disponíveis em todos os relatórios.
- Exportação autorizada, com estimativa, retenção e trilha de auditoria, não foi implementada nem homologada.
- As filas de alertas server-side para saldo insuficiente, entrega atrasada e ocorrência bloqueante continuam pendentes.
- As quatro subseções do detalhe de pedido ainda não têm paginação própria.
- A homologação autenticada das jornadas e a verificação de RLS com contas de teste permanecem pendentes.

## Publicação

Ainda não houve commit, integração na `main`, push ou deploy do GitHub Pages. A workflow `.github/workflows/deploy-pages.yml` publica automaticamente em push para `main`. O checkpoint será atualizado depois de acompanhar a execução e confirmar a resposta HTTP do site.

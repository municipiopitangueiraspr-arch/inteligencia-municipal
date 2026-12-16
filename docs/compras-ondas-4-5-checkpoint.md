# Checkpoint de implementação — Ondas 4 e 5

Data: 15/12/2026
Repositório: `municipiopitangueiraspr-arch/inteligencia-municipal`
Base integrada: `main` em `63ed9b1` (PR #10)
Branch de trabalho: `manus/ondas-4-5-governanca`
Estado: alterações integradas; deploy do GitHub Pages concluído; o endereço oficial respondeu HTTP 200.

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
- `npm run lint`: código de saída 0, sem erros; oxlint emitiu 7.571 avisos no repositório.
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

O PR [#10](https://github.com/municipiopitangueiraspr-arch/inteligencia-municipal/pull/10) foi integrado em `63ed9b12b9c52edefc6b4ea57805b40b63da693a`, em 15/12/2026 às 16:14:14 UTC. A integração iniciou o [run 49586524191](https://github.com/municipiopitangueiraspr-arch/inteligencia-municipal/actions/runs/49586524191), que ainda estava em execução no último registro. O GitHub Pages está configurado em modo workflow e informa o endereço [municipiopitangueiraspr-arch.github.io/inteligencia-municipal](https://municipiopitangueiraspr-arch.github.io/inteligencia-municipal/). A resposta HTTP será verificada antes de encerrar a publicação.

### Confirmação final do deploy

O run [49586524191](https://github.com/municipiopitangueiraspr-arch/inteligencia-municipal/actions/runs/49586524191) concluiu com sucesso para o commit `63ed9b12b9c52edefc6b4ea57805b40b63da693a`. Em 15/12/2026 às 16:15 UTC, o endereço oficial do [GitHub Pages](https://municipiopitangueiraspr-arch.github.io/inteligencia-municipal/) respondeu HTTP 200. Esta confirmação substitui o status provisório descrito no parágrafo anterior.


## Checkpoint adicional — fundação de jornadas e operações idempotentes

Data: 15/12/2026

A inspeção do projeto Supabase confirmou que a produção já possui `compras_jornadas` e as RPCs de salvar, retomar, expirar e cancelar jornadas. O frontend passou a conter o contrato serializável, a máquina de estados pura e o adaptador `journeyStore.ts` para essas RPCs. As ações de aprovação, rejeição, cancelamento e encerramento no detalhe do pedido passaram a persistir a jornada antes da confirmação, registrar confirmação recusada, concluir após a RPC ou marcar falha com próxima ação.

Também foi criada a camada `comprasWriteService.ts` para as variantes idempotentes confirmadas de ajuste de saldo, liberação de reserva, devolução, resposta à devolução, solicitação/decisão de estorno, ajuste/substituição de itens e conciliação de consumo. Ela ainda aguarda integração visual individual para cada jornada sensível.

Validação executada neste checkpoint:

- `npm run build`: aprovado;
- `git diff --check`: aprovado;
- RPCs de jornadas e operações idempotentes confirmadas por catálogo `pg_proc` do projeto `qgkjnzcqjhhqdgxmvtew`.

Pendências que permanecem: retomada visual da jornada ativa ao abrir o módulo, `JourneyRunner` com coleta uma informação por vez, jornadas completas de criação/edição de pedido, entrega e ocorrência, telas para saldo/reserva/devolução/estorno/conciliação, alertas server-side, filtros completos de relatórios, exportação auditada e homologação autenticada com contas concorrentes.


## Checkpoint adicional — jornadas de criação e edição de pedido

Data: 15/12/2026

Foi integrada a jornada guiada `OrderJourneyPanel` à lista de pedidos. Operadores autorizados podem iniciar a criação de um pedido em rascunho e, no detalhe, editar itens de pedidos em `RASCUNHO` ou `DEVOLVIDO_AJUSTE`. A jornada coleta contexto, itens, logística, justificativa e observações, apresenta resumo final, solicita confirmação explícita e persiste os estados na fundação de jornadas.

A criação usa `compras_criar_pedido_rascunho_com_itens`; a edição usa `compras_substituir_itens_pedido_idempotente`, ambas com payloads oficiais e sem simulação local. Consultas de atas, fornecedores, unidades, unidades organizacionais e itens da ata são limitadas ao município autorizado. Quantidades são validadas contra o saldo consultado, sem substituir a validação transacional do backend.

Validação executada neste checkpoint:

- `npm run build`: aprovado; permanece o aviso existente de bundle acima de 500 kB;
- `git diff --check`: aprovado.

Limitações declaradas: a retomada automática da jornada ativa ao reabrir o módulo ainda não foi conectada à interface; justificativas e metadados completos de edição dependem dos contratos existentes das RPCs; homologação autenticada com contas concorrentes permanece pendente. As jornadas de aprovação, entrega, ocorrência, saldo, reserva, devolução, estorno e conciliação continuam sendo as próximas migrações visuais.

## Checkpoint adicional — relatórios auditados e filas server-side

Data: 16/12/2026

A camada de relatórios passou a consultar o catálogo oficial `compras_relatorios_catalogo` e a RPC `compras_relatorio_pagina`, com filtros de período, ata e órgão, paginação por janela, total retornado e indicação explícita de `truncado`. A interface não apresenta a janela parcial como se fosse uma exportação ilimitada: informa a página atual e a existência de limite interno do contrato. Os filtros de fornecedor, número do pedido e responsável permanecem indisponíveis porque não fazem parte da assinatura confirmada da RPC; não foram inventados argumentos no cliente.

A exportação disponível nesta etapa é CSV da página atualmente consultada. Antes de criar o download, o cliente chama `compras_iniciar_exportacao_auditada` com `ata_id`, `orgao_id`, `limite_aplicado` e `truncado`, além do período, tipo, formato, contagem, correlação e `request_id`. Ao terminar, chama `compras_finalizar_exportacao_auditada` com `CONCLUIDA`; falhas após a abertura tentam registrar `FALHOU`. A interface nomeia a operação como “Exportar página CSV” para não sugerir extração além dos registros visualizados. PDF e exportação de todas as páginas ainda não estão expostos, pois exigem validação adicional do contrato e de retenção.

Foi criada a fila navegável `Filas de alertas`, inicialmente com três consultas server-side e paginação de até 100 linhas por requisição: itens de ata com `saldo_quantidade <= 0`, pedidos com `data_prevista_entrega` vencida e situação não encerrada/cancelada/rejeitada, e ocorrências não resolvidas marcadas como bloqueantes. Naquele checkpoint, ainda não havia job nem persistência de notificações; essa lacuna foi preenchida no checkpoint seguinte com `compras_alertas` e `pg_cron`.

Validação deste checkpoint: `npm run build` aprovado; `npm run lint` terminou com código 0 e 7.577 avisos preexistentes/gerais, sem erros; `git diff --check` aprovado. `npm run test:governance-access` e `npm run test:pwa` aprovados. O projeto não possui suíte de testes de compras nem `test:h13`; homologação autenticada ponta a ponta, RLS entre municípios com contas dedicadas, concorrência real, auditoria pós-operação e benchmark ampliado continuam pendentes. O teste `test:census-territory` permanece com a falha histórica documentada na linha 169, fora desta alteração.

## Checkpoint adicional — fila persistente e processamento assíncrono de alertas

Data: 16/12/2026

A fila de alertas de compras deixou de ser uma consulta derivada diretamente das tabelas operacionais. Foi criada a tabela `compras_alertas`, com escopo municipal, RLS, chave de deduplicação, severidade, status `ABERTA/LIDA/RESOLVIDA/RESOLVIDA_SISTEMA`, timestamps de detecção/leitura/resolução e referências textuais às entidades de origem.

A função `compras_processar_fila_alertas()` executa um sweep idempotente das três condições: saldo insuficiente, entrega atrasada e ocorrência bloqueante não resolvida. O sweep reabre uma condição que voltou a existir, evita duplicação pela chave municipal/tipo/entidade e marca como `RESOLVIDA_SISTEMA` as condições que desapareceram. O `pg_cron` do Supabase está ativo com o job `compras-processar-fila-alertas`, a cada cinco minutos. Um sweep inicial foi executado em 16/12/2026 e detectou 84 alertas de saldo insuficiente; não havia registros ativos das outras duas categorias naquele momento.

A interface agora lê `compras_alertas` com paginação server-side, exibe o status persistido e permite marcar um alerta como lido ou resolvê-lo com observação via RPC protegida. A resolução automática permanece separada da resolução manual para manter a origem do estado explícita.

A migration local é `supabase/migrations/202612160810_compras_alertas_queue.sql`. A aplicação remota foi confirmada no projeto Supabase `qgkjnzcqjhhqdgxmvtew`. Persistem como decisões futuras as notificações externas (e-mail/push/webhook), atribuição individual por responsável e políticas de autorização mais específicas para resolução, caso o catálogo de tarefas municipal exija esse nível de granularidade.

## Checkpoint adicional — auditoria transacional da fila de alertas

Data: 16/12/2026

A fila passou a registrar eventos específicos na trilha `compras_eventos_auditoria`. São auditados `ALERTA_CRIADO`, `ALERTA_REABERTO`, `ALERTA_MARCADO_LIDO`, `ALERTA_RESOLVIDO_MANUALMENTE` e `ALERTA_RESOLVIDO_AUTOMATICAMENTE`. Cada evento referencia o UUID do alerta como `entidade_id`, registra o município, o ator quando existe e a origem da operação.

A observação da resolução manual é armazenada em `registro_novo.observacao`, protegida pela mesma política administrativa de leitura da trilha. A resolução automática usa ator nulo e informa `origem: processador_assincrono`; o backfill inicial usa `origem: backfill_auditoria_fila`. A constraint de operações da trilha foi ampliada de forma compatível, preservando `INSERT/UPDATE/DELETE` e aceitando os novos eventos semânticos.

Foram aplicadas as migrations `compras_alertas_audit`, `compras_alertas_audit_operations` e `compras_alertas_audit_backfill_v2` no Supabase. Os 84 alertas já existentes receberam eventos `ALERTA_CRIADO` de backfill. Novos sweeps, leituras e resoluções passam a gerar os eventos correspondentes dentro da mesma transação da alteração da fila.


## Checkpoint adicional — permissões granulares da fila de alertas

Data: 16/12/2026

A fila passou a ter três tarefas estáveis e independentes no catálogo municipal: `compras.alertas.consultar`, `compras.alertas.marcar_lida` e `compras.alertas.resolver`. A concessão é armazenada em `municipal_assignment_tasks`, separada do vínculo ao módulo, com vigência, desativação e administrador responsável. A RPC `municipal_governance_save_task_grants` valida no servidor que cada tarefa pertence a um módulo associado à atribuição e não concede tarefas implicitamente pelo módulo.

O helper `municipal_user_has_task(text)` resolve o acesso efetivo usando sessão autenticada, usuário ativo, atribuição vigente, papel e unidade ativos, módulo associado e grant vigente. Administradores de governança permanecem cobertos pelo bypass administrativo existente. A policy de SELECT da fila exige a tarefa ampla de consulta ou a tarefa de categoria correspondente (`saldos_insuficientes`, `atrasos` ou `ocorrencias_bloqueantes`). As RPCs de marcar como lido e resolver exigem, respectivamente, `compras.alertas.marcar_lida` e `compras.alertas.resolver`, sem confiar em flags do cliente. A confirmação explícita, a observação mínima na resolução e a auditoria transacional foram preservadas.

Foram aplicadas no projeto Supabase `qgkjnzcqjhhqdgxmvtew` as migrations `202612160830_compras_alertas_task_permissions` e `202612160831_compras_alertas_task_enforcement`. O teste determinístico passou a verificar catálogo, tabela de grants, helper, RPCs protegidas e policy por categoria.

Não foi criada uma tela nova de administração de grants nesta etapa: o repositório não possui uma tela de Governança que exponha o catálogo de tarefas nem serviço frontend para chamar `municipal_governance_save_task_grants`. Isso não reduz a proteção — a concessão já pode ser feita pela RPC administrativa —, mas a UX de seleção de tarefas para administradores continua uma lacuna de frontend explicitamente identificada. A homologação com usuário não administrador, revogação/expiração real e isolamento entre municípios depende de contas/fixtures autenticadas e permanece pendente.

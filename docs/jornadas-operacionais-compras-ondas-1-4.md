# Onda 1 — Jornadas de operação diária

Módulo: `compras` — Atas, Saldos e Pedidos
Secretaria: Administração e Finanças
Status do catálogo: cadastrado no banco municipal

## Tarefas

| ID | Tarefa | Operação | Risco | Backend principal |
|---|---|---|---|---|
| compras.saldos.consultar | Consultar saldos | read | consulta | `gestao_atas_consulta_saldos_paginado` |
| compras.pedidos.criar_rascunho | Criar pedido | write | gravacao | `compras_criar_pedido_rascunho_com_itens` |
| compras.pedidos.editar_rascunho | Editar rascunho | write | gravacao | `compras_ajustar_itens_pedido` / `compras_substituir_itens_pedido` |
| compras.pedidos.enviar_aprovacao | Enviar pedido para aprovação | status | status | `compras_enviar_pedido_aprovacao` |
| compras.pedidos.aprovar | Aprovar pedido | sensitive | sensivel | `compras_aprovar_pedido` |
| compras.pedidos.rejeitar | Rejeitar pedido | sensitive | sensivel | `compras_rejeitar_pedido` |
| compras.pedidos.devolver_ajuste | Devolver pedido para ajuste | sensitive | sensivel | `compras_devolver_pedido` |
| compras.pedidos.registrar_entrega | Registrar entrega parcial ou final | sensitive | sensivel | `compras_registrar_entrega_idempotente` |
| compras.pedidos.acompanhar_pendentes | Acompanhar pedidos pendentes | read | consulta | `compras_vw_pedidos_entregas` |

## Contrato de jornada

Toda jornada deve manter `journeyId`, `type`, `origin`, `step`, `ids`, `data`, `status`, `expiresAt`, `events` e `error`. Estados permitidos: `active`, `awaiting_confirmation`, `completed`, `cancelled`, `expired` e `blocked`.

As operações de aprovação, rejeição, devolução, entrega e envio de pedido devem mostrar um resumo final e exigir confirmação explícita. A confirmação deve enviar uma chave de requisição idempotente quando a RPC oferecer suporte.

## Regras essenciais

### Consultar saldos

Coletar ata/item ou filtros de consulta, unidade e paginação. Mostrar estados `loading`, `error`, `empty` e `ready`. Não tratar falha como lista vazia. Exibir saldo disponível e, quando fornecido pelo backend, saldo reservado, consumido e quantidade de registros.

### Criar pedido

Coletar unidade solicitante, ata, fornecedor, itens, quantidades, local e data prevista. Validar item disponível, quantidade positiva, saldo suficiente, unidade autorizada e duplicidade de item. Antes de gravar, resumir itens, quantidades, valores e efeitos de reserva. Criar como rascunho.

### Editar rascunho

Selecionar somente pedido próprio em estado `RASCUNHO` ou equivalente. Preservar contexto e versão. Validar novamente itens, quantidades e saldo antes de salvar. Informar conflito de versão e não sobrescrever alteração concorrente.

### Enviar para aprovação

Verificar que o pedido está completo, possui itens válidos, unidade autorizada e não possui bloqueio. Mostrar resumo e informar que o estado será alterado para `AGUARDANDO_APROVACAO` ou estado canônico equivalente. Após sucesso, mostrar o evento registrado e o próximo responsável.

### Aprovar pedido

Verificar escopo do aprovador, estado elegível, reservas e saldo. Bloquear quando houver item sem reserva, saldo insuficiente ou ocorrência bloqueante. Exigir confirmação com pedido, valor, itens e efeitos. Registrar aprovador, data e evento.

### Rejeitar pedido

Verificar estado e escopo do decisor. Exigir justificativa antes da confirmação. Mostrar impacto: pedido não seguirá para entrega e quais reservas/efeitos serão tratados pelo backend. Registrar decisão e evento.

### Devolver para ajuste

Verificar estado elegível. Exigir justificativa objetiva. Mostrar ao solicitante o motivo da devolução e manter o pedido retomável. Não tratar devolução como rejeição definitiva.

### Registrar entrega parcial ou final

Selecionar pedido aprovado e itens pendentes. Coletar data, tipo, documento de referência, recebedor, observação e quantidades por item. Bloquear quantidade acima do pendente. Detectar ocorrência bloqueante. Antes de gravar, informar se a entrega será parcial ou final e os efeitos sobre saldo, consumo e estado do pedido.

### Acompanhar pedidos pendentes

Consultar server-side com filtros, ordenação e paginação. Separar pedidos aguardando aprovação, pedidos aprovados sem entrega, pedidos parcialmente recebidos, entregas atrasadas e pedidos devolvidos para ajuste. Cada resultado deve abrir a próxima ação compatível com o estado e o escopo do usuário.

## Critérios de aceite

- As nove tarefas aparecem para usuários com permissão correspondente.
- Cada jornada coleta uma informação por vez e mantém contexto após re-renderização.
- Consultas distinguem carregamento, erro, vazio e resultado.
- Operações sensíveis exigem confirmação explícita com resumo e efeito.
- A interface chama as RPCs existentes, sem duplicar regras de saldo, estado, escopo ou idempotência.
- Sucesso mostra protocolo/ID, estado resultante, evento e próximo passo.
- Bloqueios explicam a causa e indicam a ação possível.
- Falha de concorrência não sobrescreve alteração de outro operador.
- Todas as operações graváveis produzem evento de auditoria no backend.

## Lacuna atual

O catálogo foi cadastrado no banco, mas o frontend do projeto não estava anexado nesta sessão. Portanto, telas, rotas, componentes e testes de interação ainda precisam ser implementados no workspace Webdev do projeto.


# Onda 2 — Controle operacional

## Tarefas

| ID | Tarefa | Operação | Risco | Backend principal ou evidência |
|---|---|---|---|---|
| compras.pedidos.registrar_ocorrencia | Registrar ocorrência | write | gravacao | tabela `pedidos_ocorrencias` e evento `OCORRENCIA_REGISTRADA` |
| compras.pedidos.resolver_ocorrencia | Resolver ocorrência | sensitive | sensivel | campos de resolução em `pedidos_ocorrencias`; RPC transacional própria ainda não confirmada |
| compras.pedidos.atualizar_previsao_entrega | Atualizar previsão de entrega | status | status | `compras_atualizar_data_prevista_entrega` |
| compras.pedidos.encerrar | Encerrar pedido | sensitive | sensivel | `compras_encerrar_pedido` / `compras_encerrar_pedido_idempotente` |
| compras.pedidos.consultar_eventos_historico | Consultar eventos e histórico | read | consulta | `pedidos_eventos` e eventos do pedido |
| compras.pedidos.conciliar_consumo | Conciliar consumo | sensitive | sensivel | `compras_conciliar_consumo_pedido_idempotente` |
| compras.entregas.consultar_atrasadas | Consultar entregas atrasadas | read | consulta | `compras_vw_pedidos_entregas` e previsão de entrega |

## Regras essenciais

### Registrar ocorrência

Coletar pedido, entrega opcional, tipo, severidade, descrição, bloqueio, responsável e prazo. Validar que pedido e entrega pertencem ao escopo do operador. Se for bloqueante, mostrar o impacto no fluxo e encaminhar a ação de resolução.

### Resolver ocorrência

Selecionar ocorrência aberta, apresentar contexto e exigir resolução objetiva. Antes de gravar, confirmar quem resolve, qual resolução será registrada e se o bloqueio será removido. A interface não deve simular a alteração se não houver RPC transacional para atualizar `resolvida`, `resolvida_por`, `resolvida_em`, `resolucao` e `status` de forma atômica.

### Atualizar previsão de entrega

Selecionar pedido elegível, coletar nova data e justificativa quando exigida pela regra. Mostrar data anterior, nova data e impacto sobre atraso. Confirmar a alteração e registrar o evento correspondente.

### Encerrar pedido

Validar que não existem quantidades pendentes, ocorrências bloqueantes ou conciliações obrigatórias. Mostrar itens solicitados, entregues, pendências e estado resultante. Exigir confirmação e usar operação idempotente quando disponível.

### Consultar eventos e histórico

Consultar server-side por pedido, tipo de evento, período e paginação. Apresentar linha do tempo com ator, data, estado anterior, estado novo, justificativa e metadados autorizados. Diferenciar erro de consulta de histórico vazio.

### Conciliar consumo

Selecionar consumo, pedido, item e entrega. Validar quantidade, vínculo e idempotência. Antes de gravar, informar o efeito esperado sobre o saldo e o evento de conciliação. Bloquear duplicidade ou divergência sem solução autorizada.

### Consultar entregas atrasadas

Consultar somente pedidos aprovados ou em execução cuja data prevista tenha passado e cuja quantidade pendente seja positiva. Separar atrasos por unidade, fornecedor, pedido e severidade. Não calcular atraso apenas no cliente quando o filtro puder ser realizado server-side.

## Critérios de aceite da Onda 2

- As sete tarefas aparecem no catálogo do módulo `compras`.
- Ocorrências bloqueantes impedem encerramento ou avanço incompatível.
- Resolver ocorrência não altera dados parcialmente.
- Atualização de previsão mantém histórico da data anterior e da nova data.
- Encerramento exige validação de entregas e pendências.
- Histórico possui paginação e linha do tempo auditável.
- Conciliação de consumo é idempotente.
- Entregas atrasadas são consultadas no servidor e distinguem lista vazia de erro.
- Operações sensíveis exigem confirmação explícita com resumo dos efeitos.

## Lacuna técnica identificada

O banco possui a estrutura de ocorrências e campos de resolução, mas não foi confirmada uma RPC pública específica para resolver ocorrência de modo atômico. Antes de expor essa jornada como gravação concluída na interface, deve-se confirmar ou criar a operação transacional correspondente. O frontend do projeto também continua não anexado nesta sessão; as telas e testes de interação permanecem pendentes.


# Onda 3 — Operações sensíveis

Todas as tarefas desta onda exigem confirmação explícita antes de gravar, justificativa quando indicada, verificação de escopo, registro de auditoria e proteção contra repetição da operação.

## Tarefas

| ID | Tarefa | Operação | Risco | Backend principal ou evidência |
|---|---|---|---|---|
| compras.saldos.ajustar | Ajustar saldo | sensitive | sensivel | `gestao_atas_ajustar_saldo`; tabela `ajustes_saldo_itens` |
| compras.saldos.liberar_reserva | Liberar saldo reservado | sensitive | sensivel | trigger `liberar_reserva_pedido`; operação pública própria ainda não confirmada |
| compras.pedidos.solicitar_devolucao | Solicitar devolução de pedido | sensitive | sensivel | `compras_devolver_pedido`; tabelas `pedidos_devolucoes` e itens |
| compras.pedidos.responder_devolucao | Responder devolução de pedido | sensitive | sensivel | `compras_responder_devolucao` |
| compras.pedidos.solicitar_estorno | Solicitar estorno de pedido | sensitive | sensivel | `compras_solicitar_estorno`; tabelas `pedidos_estornos` e itens |
| compras.pedidos.decidir_estorno | Decidir estorno de pedido | sensitive | sensivel | `compras_aprovar_estorno` e status do estorno |
| compras.pedidos.corrigir_itens | Corrigir ou substituir itens do pedido | sensitive | sensivel | `compras_ajustar_itens_pedido` / `compras_substituir_itens_pedido` |

## Regras essenciais

### Ajustar saldo

Coletar item de ata, saldo atual, novo saldo, justificativa e origem. Mostrar a divergência calculada, saldo anterior, saldo posterior e impacto em reservas/consumos. Bloquear valor inválido, item inexistente ou alteração concorrente. Confirmar a alteração com resumo completo e registrar operador, data e evento.

### Liberar saldo reservado

Selecionar reserva vinculada a pedido e apresentar pedido, item, quantidade, valor e estado. Validar que a liberação é permitida pelo estado do pedido e que não há consumo ou entrega incompatível. Como foi encontrada apenas uma trigger de domínio, a interface não deve inventar uma chamada pública: é necessário confirmar a RPC/operação transacional autorizada.

### Solicitar devolução

Selecionar pedido elegível, coletar justificativa, itens e quantidades sugeridas. Validar que as quantidades não excedem o pedido e que o solicitante pertence à unidade autorizada. Confirmar a abertura da devolução e apresentar protocolo/status.

### Responder devolução

Apresentar a devolução pendente, pedido, itens, quantidades e justificativa original. Coletar resposta e decisão de aceitar ou contestar. Confirmar a decisão e registrar responsável, data e justificativa da resposta.

### Solicitar estorno

Coletar pedido, itens, quantidades, valores e justificativa. Recalcular valor total a partir dos itens autorizados, sem confiar apenas em valor informado pelo cliente. Confirmar a solicitação e deixar o estorno no estado adequado para decisão.

### Decidir estorno

Verificar escopo do decisor e estorno pendente. Mostrar itens, quantidades, valor, justificativa e efeitos esperados. Coletar aprovação, rejeição ou cancelamento e observação da decisão. Confirmar explicitamente e registrar decisor, data, status e evento.

### Corrigir ou substituir itens

Selecionar pedido devolvido ou em estado elegível. Mostrar versão atual, alterações propostas, impacto no saldo e nos valores. Validar novamente itens, quantidades e unidade. Confirmar a substituição e preservar o histórico da versão anterior.

## Critérios de aceite da Onda 3

- As sete tarefas estão ativas no catálogo do módulo `compras`.
- Nenhuma operação sensível grava sem resumo e confirmação explícita.
- Ajustes de saldo exibem saldo anterior, novo saldo, divergência e justificativa.
- Devoluções e estornos mantêm itens, quantidades, valores, responsáveis e decisões auditáveis.
- Alterações de itens preservam versão e não sobrescrevem mudança concorrente.
- Operações repetidas não geram duplicidade quando houver RPC idempotente ou chave de requisição.
- Bloqueios de escopo, estado, saldo, reserva e quantidade são explicados ao operador.
- A liberação de reserva só será exposta após confirmação da operação transacional pública correspondente.

## Lacunas técnicas

1. Foi localizada a trigger `liberar_reserva_pedido`, mas não uma RPC pública específica para a jornada de liberação de reserva.
2. A solicitação de devolução aparece no domínio por `compras_devolver_pedido`, mas a diferença entre devolver pedido para ajuste e solicitar devolução material deve ser validada na regra funcional antes de conectar a interface.
3. O frontend ainda não está anexado à sessão; portanto, as telas e os testes de interação destas operações permanecem pendentes.


# Onda 4 — Governança e escala

## Tarefas

| ID | Tarefa | Operação | Risco | Backend principal ou evidência |
|---|---|---|---|---|
| compras.relatorios.saldos.consultar | Consultar relatório de saldos | read | consulta | `gestao_atas_consulta_saldos_paginado` / `rel_saldos` |
| compras.relatorios.pedidos.consultar | Consultar relatório de pedidos | read | consulta | `rel_pedidos` / `compras_vw_pedidos_entregas` |
| compras.relatorios.entregas.consultar | Consultar relatório de entregas | read | consulta | `compras_vw_pedidos_entregas` e tabelas de entregas |
| compras.relatorios.exportar | Exportar relatório autorizado | export | saida_dados | contrato de exportação específico ainda não confirmado |
| compras.auditoria.consultar | Consultar auditoria do módulo | read | consulta | `pedidos_eventos`, `auditoria_eventos` e visões de auditoria |
| compras.alertas.saldos_insuficientes | Consultar alertas de saldo insuficiente | read | consulta | saldos, reservas, consumos e pedidos |
| compras.alertas.atrasos | Consultar alertas de atraso | read | consulta | `compras_vw_pedidos_entregas` e datas previstas |
| compras.alertas.ocorrencias_bloqueantes | Consultar ocorrências bloqueantes | read | consulta | `pedidos_ocorrencias.bloqueante`, status e prazo |

## Regras essenciais

### Relatórios de saldos

Usar filtros server-side, paginação e indicadores separados da lista detalhada. Exibir saldo disponível, reservado, consumido, divergências e data de referência somente quando fornecidos pelo contrato do backend. Diferenciar erro, vazio e resultado.

### Relatórios de pedidos

Permitir período, unidade, situação, fornecedor e responsável dentro do escopo autorizado. Exibir totais e lista detalhada separadamente. Não expor dados de pedidos fora da unidade ou perfil do operador.

### Relatórios de entregas

Separar realizadas, parciais, pendentes e atrasadas. Usar quantidade solicitada, entregue e pendente do servidor. A listagem deve suportar paginação, ordenação e filtros sem carregar todo o conjunto no cliente.

### Exportação

Exigir permissão específica, apresentar filtros e quantidade estimada de registros, informar campos exportados e registrar solicitante, escopo, momento e finalidade. Não iniciar exportação se o contrato de autorização, limite ou auditoria não estiver disponível.

### Auditoria

Consultar eventos de pedido, saldo, entrega, ocorrência, devolução e estorno em linha do tempo paginada. Restringir dados sensíveis ao perfil autorizado. Preservar ator, data, operação, estado anterior, estado novo, justificativa e correlação quando existentes.

### Alertas de saldo insuficiente

Calcular no servidor a diferença entre saldo disponível, reserva, consumo e quantidade solicitada. Não usar indicador aproximado nem mascarar ausência de dados. Cada alerta deve levar à ação possível: ajustar saldo, revisar pedido, liberar reserva ou encaminhar pendência.

### Alertas de atraso

Considerar somente pedidos ou entregas com data prevista ultrapassada e quantidade pendente positiva. Informar dias de atraso, unidade, fornecedor, pedido, próxima ação e eventual ocorrência associada.

### Ocorrências bloqueantes

Listar ocorrências abertas com `bloqueante=true`, prazo, severidade, responsável e etapa afetada. Cada alerta deve abrir a ocorrência e oferecer resolução ou encaminhamento compatível; não permitir encerramento silencioso quando houver bloqueio ativo.

## Critérios de aceite da Onda 4

- As oito tarefas estão ativas no catálogo do módulo `compras`.
- Relatórios usam paginação e filtros server-side.
- Indicadores resumidos não são confundidos com a lista detalhada.
- Consultas distinguem `loading`, `error`, `empty` e `ready`.
- Exportação exige autorização, escopo e auditoria.
- Auditoria não expõe dados além do escopo do operador.
- Alertas de saldo, atraso e bloqueio têm origem rastreável e próxima ação.
- Listas grandes não são obtidas por `slice` local nem por carga integral no cliente.

## Lacunas técnicas

1. Foram localizadas funções e visões para relatórios de saldos e pedidos, mas os contratos de filtros, paginação, indicadores e exportação precisam ser conferidos na camada de aplicação.
2. Não foi confirmada uma operação específica de exportação do módulo com limite, autorização e registro de auditoria.
3. A implementação da interface continua pendente porque o frontend do projeto não está anexado nesta sessão.

## Atualização da Fase 0 — verificação do backend remoto

Em 14/12/2026, o projeto Supabase `qgkjnzcqjhhqdgxmvtew` foi consultado diretamente. As RPCs de criação de pedido, edição de itens, devolução para ajuste, entrega idempotente, resolução de ocorrência, atualização de previsão, conciliação idempotente, ajuste de saldo, resposta de devolução, solicitação e decisão de estorno, relatórios e exportação auditada existem no banco remoto.

Também foram confirmadas as tabelas `pedidos_devolucoes`, `pedidos_estornos`, `pedidos_ocorrencias`, `pedidos_reservas`, `pedidos_eventos`, `compras_eventos_auditoria` e `auditoria_exportacoes`. As 32 tarefas do catálogo `municipal_module_tasks` estão ativas.

As lacunas técnicas foram corrigidas para: persistência do contexto de jornada; idempotência das operações que ainda não possuem variante com `request_id`; hardening da RPC de atualização de previsão; criação de uma RPC pública para liberar reserva; sincronização entre as migrations versionadas localmente e as funções existentes no banco remoto.

O detalhe completo da verificação, incluindo assinaturas, entidades e dependências, está em `docs/compras-context-pack.md` e `docs/compras-dependencias-fase-0.md`.

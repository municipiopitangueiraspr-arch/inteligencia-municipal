# Contrato da fundação de jornadas de compras

Data da confirmação: 15/12/2026
Projeto Supabase: `qgkjnzcqjhhqdgxmvtew`

## Contrato confirmado em produção

A persistência das jornadas existe em `public.compras_jornadas` e é protegida pelo contexto autenticado de município e usuário. O contrato contém `journey_id`, `municipio_id`, `usuario_id`, `type`, `origin`, `step`, `ids`, `data`, `status`, `expires_at`, `events`, `error`, `created_at` e `updated_at`.

As RPCs disponíveis são:

- `compras_salvar_jornada`: cria ou atualiza uma jornada do usuário no município da sessão;
- `compras_obter_jornada`: retoma uma jornada pelo identificador e marca jornadas vencidas como `expired`;
- `compras_obter_jornada_ativa`: retorna a jornada ativa mais recente do usuário e expira jornadas vencidas;
- `compras_cancelar_jornada`: conclui, cancela ou expira uma jornada pertencente à sessão.

A política RLS confirmada para leitura exige simultaneamente município atual, usuário atual e acesso ao município. As RPCs usam `SECURITY DEFINER`, exigem sessão autenticada e validam os estados permitidos e os limites de tamanho do contexto.

## Implementação no frontend

- `src/components/compras/journeys/journeyTypes.ts`: contrato serializável, estados, eventos, expiração e criação de contexto;
- `src/components/compras/journeys/journeyMachine.ts`: transições puras, bloqueio explicado, confirmação, falha, cancelamento, expiração e retomada;
- `src/components/compras/journeys/journeyStore.ts`: adaptador das RPCs reais de persistência e retomada;
- `src/components/compras/comprasWriteService.ts`: operações sensíveis idempotentes separadas das consultas.

Esta camada ainda não substitui todas as telas existentes. O CRUD de retaguarda permanece preservado até cada jornada ter coleta guiada, resumo, confirmação, resultado e teste de interface.

## Operações sensíveis confirmadas

O backend também expõe variantes idempotentes para ajuste de saldo, liberação de reserva, devolução, resposta à devolução, solicitação e decisão de estorno, ajuste/substituição de itens e conciliação de consumo. A camada de escrita usa `request_id` novo por operação; a integração visual deve manter a confirmação explícita antes da chamada.

## Pendências após este checkpoint

Ainda faltam integrar o `JourneyRunner` às telas, criar as jornadas de criação/edição de pedido e migrar aprovação, devolução, entrega, conciliação, saldo, reserva e estorno para o fluxo guiado. Também permanecem a consulta server-side dedicada de alertas, os filtros completos dos relatórios, a exportação autorizada e a homologação autenticada com contas de teste.

## Jornada de criação e edição de pedido — checkpoint 15/12/2026

`OrderJourneyPanel.tsx` passou a conduzir criação e edição em quatro etapas: contexto (número, ata, fornecedor e unidades), itens e quantidades, logística/justificativa e resumo para confirmação. O painel carrega apenas opções do município autorizado, exige item não vazio, valida quantidade contra saldo disponível e não simula gravação quando o backend não responde.

A criação chama `compras_criar_pedido_rascunho_com_itens` com os itens no contrato `item_ata_id`, `quantidade` e `lote_numero`. A edição chama `compras_substituir_itens_pedido_idempotente` com novo `request_id`. Ambas persistem a jornada antes da confirmação, registram cancelamento quando a confirmação é recusada, concluem após a RPC e registram falha com próxima ação em caso de recusa.

A edição visual é oferecida somente para pedidos em `RASCUNHO` ou `DEVOLVIDO_AJUSTE`; o backend permanece a autoridade final para escopo, permissão, saldo, reserva, estado e concorrência. A jornada está integrada à lista de pedidos com ação de criação e ao detalhe do pedido com ação de edição elegível.

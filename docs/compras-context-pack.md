# Context pack — módulo Atas, Saldos e Pedidos

Data da revisão: 14/12/2026
Repositório: `municipiopitangueiraspr-arch/inteligencia-municipal`
Commit local revisado: `ef8a632`
Projeto Supabase: `qgkjnzcqjhhqdgxmvtew` — Inteligência Municipal
Modo do domínio: **migração**. O banco possui entidades e RPCs operacionais; o frontend atual expõe apenas parte do fluxo.

## Objetivo operacional

Permitir que as secretarias consultem saldos e conduzam pedidos desde o rascunho até aprovação, entrega, conciliação e encerramento, com devoluções, estornos, auditoria, relatórios e alertas dentro do escopo municipal e organizacional autorizado.

## Entidades confirmadas

- `atas` e `itens_ata`: atas, itens, quantidade contratada, saldo e valores.
- `pedidos`: pedido, unidade, usuário, ata, fornecedor, estados, previsão de entrega, `estado_fluxo`, `versao` e correlação.
- `itens_pedido`: itens e quantidades solicitadas.
- `pedidos_reservas`: reserva ativa, quantidade, valor, liberação e motivo de liberação.
- `pedidos_eventos`: linha do tempo, ator, estado anterior, estado novo, justificativa e metadados.
- `pedidos_entregas` e `pedidos_entregas_itens`: entregas parciais/finais e quantidades.
- `pedidos_ocorrencias`: ocorrência, severidade, bloqueio, responsável, prazo, resolução e status.
- `pedidos_devolucoes` e `pedidos_devolucoes_itens`: devolução para ajuste, itens originais e quantidades sugeridas.
- `pedidos_estornos` e `pedidos_estornos_itens`: solicitação e decisão de estorno.
- `compras_eventos_auditoria`: auditoria de operações do domínio de compras.
- `auditoria_exportacoes`: auditoria de exportações autorizadas.
- `compras_notificacoes`: notificações operacionais.
- `municipal_module_tasks`: catálogo das 32 tarefas, todas ativas na consulta realizada.

Não foi encontrada uma entidade persistente `compras_jornadas` ou equivalente no projeto consultado. A persistência de `JourneyContext` continua sendo uma dependência da Fase 1.

## Frontend atual

Arquivo principal: `src/components/compras/ComprasModule.tsx`.

Serviço atual: `src/components/compras/comprasReadService.ts`.

Views disponíveis: `overview`, `atas`, `demandas`, `pedidos`, `aprovacoes`, `saldos`, `empenhos`, `entregas`, `relatorios` e `governanca`.

Operações chamadas atualmente:

- leitura de saldos, atas, pedidos, detalhe, dashboard e relatórios;
- `compras_enviar_pedido_aprovacao`;
- `compras_aprovar_pedido`;
- `compras_rejeitar_pedido`;
- `compras_cancelar_pedido`;
- `compras_encerrar_pedido`;
- `compras_registrar_entrega`;
- `compras_registrar_ocorrencia`.

A entrega ainda chama a RPC não idempotente, embora exista `compras_registrar_entrega_idempotente` no backend. O histórico e as listas usam limites fixos no cliente.

## Estados confirmados

A tabela `pedidos` possui os campos `status`, `status_aprovacao` e `estado_fluxo`. As RPCs consultadas usam, entre outros, os estados:

- `RASCUNHO`;
- `AGUARDANDO_APROVACAO`;
- `DEVOLVIDO_AJUSTE`;
- `APROVADO`;
- `EM_RECEBIMENTO`;
- `PARCIALMENTE_RECEBIDO`;
- `RECEBIDO`;
- `COM_DIVERGENCIA`.

O frontend atual usa inferência textual de estado. A Fase 1 deve consumir `compras_mapear_estado_pedido` ou uma resposta canônica do backend, em vez de manter regex locais.

## Regras e permissões observadas

As RPCs de escrita consultadas obtêm usuário e município por `app_private.current_user_id()` e `app_private.current_municipio_id()`.

As operações sensíveis consultadas normalmente validam perfil `ADMIN` ou `SECRETARIO` e escopo por `app_private.can_access_pedido(...)`. A aplicação, porém, também usa os papéis de interface `admin`, `gestor`, `prefeito`, `operador` e `consulta`; o mapeamento entre esses papéis e os perfis do banco precisa ser documentado antes da implementação da Fase 1.

A edição de itens usa `pedidos.versao` como campo de concorrência, mas a assinatura atual de `compras_ajustar_itens_pedido` e `compras_substituir_itens_pedido` não recebe explicitamente uma versão esperada. A regra de conflito deve ser fechada antes de expor a edição.

## Jornadas e operações confirmadas

### Onda 1

- Consultar saldos: `gestao_atas_consulta_saldos_paginado`.
- Criar pedido: `compras_criar_pedido_rascunho_com_itens`.
- Editar rascunho: `compras_ajustar_itens_pedido` e `compras_substituir_itens_pedido`.
- Enviar aprovação: `compras_enviar_pedido_aprovacao`.
- Aprovar: `compras_aprovar_pedido`.
- Rejeitar: `compras_rejeitar_pedido`.
- Devolver para ajuste: `compras_devolver_pedido`.
- Entrega idempotente: `compras_registrar_entrega_idempotente`.
- Pendências: view `compras_vw_pedidos_entregas`.

### Onda 2

- Registrar ocorrência: `compras_registrar_ocorrencia`.
- Resolver ocorrência: `compras_resolver_ocorrencia`.
- Atualizar previsão: `compras_atualizar_data_prevista_entrega`.
- Encerrar idempotente: `compras_encerrar_pedido_idempotente`.
- Eventos/histórico: `pedidos_eventos`.
- Conciliar consumo: `compras_conciliar_consumo_pedido_idempotente`.
- Atrasadas: view `compras_vw_pedidos_entregas` e `pedidos.data_prevista_entrega`.

### Onda 3

- Ajustar saldo: `gestao_atas_ajustar_saldo`.
- Liberar reserva: não foi encontrada RPC pública `compras_liberar_reserva` nem equivalente direto. Há colunas de liberação em `pedidos_reservas`.
- Solicitar devolução: `compras_devolver_pedido`.
- Responder devolução: `compras_responder_devolucao`.
- Solicitar estorno: `compras_solicitar_estorno`.
- Decidir estorno: `compras_aprovar_estorno`.
- Corrigir/substituir itens: `compras_ajustar_itens_pedido` e `compras_substituir_itens_pedido`.

### Onda 4

- Relatórios: `compras_relatorio`, `compras_relatorios_catalogo` e consultas canônicas existentes.
- Exportação auditada: `compras_iniciar_exportacao_auditada` e `compras_finalizar_exportacao_auditada`, com `auditoria_exportacoes`.
- Auditoria: `compras_eventos_auditoria`, `auditoria_eventos_relatorio`, `vw_auditoria_timeline` e `vw_auditoria_timeline_contextualizada`.
- Notificações: `compras_listar_notificacoes` e `compras_marcar_notificacao_lida`.
- Alertas: entidades de ocorrências, saldos, atrasos e notificações existentes; falta confirmar uma consulta canônica para cada fila.

## Lacunas que bloqueiam a Fase 1

1. Não há persistência confirmada para `JourneyContext`.
2. Não há contrato frontend para `request_id` e correlação.
3. A RPC pública de liberação de reserva não foi encontrada.
4. A RPC de atualização de previsão altera a data, mas a definição consultada não mostrou validação de papel, estado, justificativa ou evento de histórico.
5. `compras_resolver_ocorrencia` é transacional, mas não possui argumento `request_id`.
6. `compras_devolver_pedido`, `compras_solicitar_estorno`, `compras_aprovar_estorno`, `compras_responder_devolucao` e `gestao_atas_ajustar_saldo` não têm variante idempotente confirmada.
7. Aprovação, rejeição, envio, cancelamento e registro de ocorrência também não têm variantes idempotentes confirmadas.
8. O contrato de paginação do frontend ainda usa limites fixos em vez de `count` e `range`.
9. O repositório local não contém as migrations que definem todas as RPCs confirmadas no banco remoto. Há divergência entre o código versionado e o estado do Supabase.

## Próximo checkpoint

Antes de criar código de jornada, deve ser aprovada a decisão técnica sobre:

- migration de `compras_jornadas` ou outra estratégia persistente autorizada;
- contrato de `request_id` e idempotência para cada escrita sensível;
- hardening da RPC de previsão e das operações sem variante idempotente;
- RPC pública de liberação de reserva;
- sincronização das migrations reais do backend com o repositório;
- matriz de papéis da interface versus perfis do banco.

# Fase 0 — matriz de dependências técnicas

Data: 14/12/2026
Backend consultado: projeto Supabase `qgkjnzcqjhhqdgxmvtew`
Status: **Fase 0 concluída documentalmente; implementação bloqueada apenas nas decisões indicadas como pendentes**.

## Classificação das dependências

| Dependência | Evidência atual | Situação | Decisão para a próxima fase |
|---|---|---|---|
| Catálogo das jornadas | `municipal_module_tasks` | Confirmada; 32 tarefas ativas | Consumir o catálogo no frontend e manter IDs estáveis |
| Criação de pedido | `compras_criar_pedido_rascunho_com_itens` | Confirmada | Construir jornada da Onda 1 |
| Edição de itens | `compras_ajustar_itens_pedido` e `compras_substituir_itens_pedido` | Confirmada, com regras diferentes | Separar edição de ajuste e substituição; fechar concorrência |
| Envio/aprovação/rejeição | RPCs correspondentes | Confirmadas | Migrar ações atuais para jornada com resumo e confirmação |
| Devolução para ajuste | `compras_devolver_pedido` | Confirmada | Implementar justificativa e itens sugeridos |
| Entrega idempotente | `compras_registrar_entrega_idempotente` | Confirmada | Trocar chamada atual não idempotente |
| Fila de pendências | `compras_vw_pedidos_entregas` | Confirmada | Criar paginação e filtros server-side |
| Registro de ocorrência | `compras_registrar_ocorrencia` | Confirmada, sem idempotência | Avaliar wrapper idempotente antes da jornada de gravação |
| Resolução de ocorrência | `compras_resolver_ocorrencia` | Confirmada e transacional | Expor depois de definir request ID ou proteção de repetição |
| Atualização de previsão | `compras_atualizar_data_prevista_entrega` | RPC existe; hardening incompleto | Ajustar autorização, estados, justificativa e evento antes da UI |
| Encerramento | `compras_encerrar_pedido_idempotente` | Confirmada | Trocar chamada atual não idempotente |
| Histórico | `pedidos_eventos` | Confirmada | Paginar e expor ator, estados, justificativa e metadados autorizados |
| Conciliação | `compras_conciliar_consumo_pedido_idempotente` | Confirmada | Construir jornada da Onda 2 |
| Entregas atrasadas | view e `data_prevista_entrega` | Dados confirmados; consulta dedicada pendente | Criar serviço server-side para atraso |
| Ajuste de saldo | `gestao_atas_ajustar_saldo` | Confirmada, sem request ID | Fechar proteção de repetição e concorrência |
| Liberação de reserva | colunas `liberada_em` e `motivo_liberacao` | RPC pública não encontrada | Criar operação transacional antes da interface |
| Devolução material | `pedidos_devolucoes` e `compras_devolver_pedido` | Confirmada | Diferenciar de devolução para ajuste no contrato e na UX |
| Resposta à devolução | `compras_responder_devolucao` | Confirmada, sem idempotência | Criar jornada com confirmação e proteção de repetição |
| Solicitação de estorno | `compras_solicitar_estorno` | Confirmada, sem idempotência | Criar jornada e validar duplicidade de solicitação |
| Decisão de estorno | `compras_aprovar_estorno` | Confirmada, sem idempotência | Criar jornada para aprovação/rejeição |
| Correção/substituição de itens | RPCs confirmadas | Confirmada; conflito de versão ainda aberto | Fechar uso de `pedidos.versao` |
| Relatórios | `compras_relatorio` e catálogo de relatórios | Confirmados | Definir envelope paginado e separar indicadores de listas |
| Exportação | `compras_iniciar_exportacao_auditada` / `finalizar` | Confirmada, com auditoria | Criar serviço de autorização e geração do arquivo |
| Auditoria | views e tabelas de auditoria | Confirmada | Definir visão autorizada do módulo |
| Notificações | `compras_notificacoes` e RPCs de leitura | Confirmada | Conectar próximas ações e alertas |
| Alertas de saldo | saldos, reservas e notificações | Dados disponíveis; consulta canônica não fechada | Criar view/RPC server-side |
| Alertas de atraso | view de pedidos/entregas | Dados disponíveis; consulta canônica não fechada | Criar filtro server-side por data e pendência |
| Ocorrências bloqueantes | `pedidos_ocorrencias.bloqueante`, status e prazo | Dados disponíveis | Criar fila autorizada com próxima ação |
| Persistência da jornada | Nenhuma tabela `compras_jornadas` encontrada | Ausente | Criar migration somente após aprovação do contrato |
| Idempotência transversal | Existe infraestrutura interna para algumas RPCs | Parcial | Padronizar `request_id` no serviço frontend e wrappers necessários |
| Sincronização repo/banco | RPCs remotas não estão todas nas migrations locais | Divergente | Recuperar/registrar migrations antes de novas alterações de backend |

## Decisões fechadas

O banco remoto já possui operações para criação, edição, devolução, resolução de ocorrência, conciliação, estorno, relatórios e exportação. Essas operações não devem ser recriadas no frontend nem duplicadas em novas RPCs sem necessidade.

A entrega e o encerramento devem usar as variantes idempotentes já disponíveis. O frontend atual deve deixar de chamar `compras_registrar_entrega` e `compras_encerrar_pedido` diretamente quando a jornada da Fase 1 for implementada.

A camada de jornada será uma nova camada de orquestração. Ela não substituirá as tabelas de pedidos nem o CRUD de retaguarda, e não moverá regras de saldo ou autorização para TypeScript.

## Pendências que exigem decisão antes do código

### Persistência do contexto

Criar uma tabela `compras_jornadas` com `journey_id`, `municipio_id`, `usuario_id`, `type`, `origin`, `step`, `ids`, `data`, `status`, `expires_at`, `events`, `error`, `created_at` e `updated_at`; ou aprovar outra estratégia que sobreviva a recarregamento e retomada da sessão. A política RLS deve limitar leitura e atualização ao usuário e ao escopo municipal autorizados.

### Idempotência

As operações sem variante idempotente precisam de uma decisão: criar wrappers com `p_request_id`, adicionar idempotência diretamente às RPCs existentes ou bloquear repetição no backend por outra chave de negócio. O bloqueio somente no frontend não é suficiente.

### Liberação de reserva

Criar uma RPC pública transacional que valide pedido, item, estado, quantidade, escopo e motivo. A operação deve atualizar `pedidos_reservas`, registrar `liberada_em` e `motivo_liberacao`, atualizar efeitos de saldo quando aplicável e gravar evento.

### Previsão de entrega

A RPC atual atualiza a data por município, mas o contrato da jornada exige validação de papel, estado elegível, justificativa quando necessária e evento com data anterior e nova. A operação precisa ser endurecida antes da liberação na interface.

### Fonte versionada do backend

O projeto remoto possui funções não presentes nas migrations versionadas localmente. O próximo trabalho de backend deve importar ou recriar, de forma rastreável, as definições necessárias no repositório. Não aplicar alterações destrutivas nem sobrescrever funções remotas sem preservar o comportamento confirmado.

## Gate para iniciar a Fase 1

A Fase 1 pode começar pela modelagem TypeScript e testes puros da máquina de estados. A migration de persistência, o wrapper de idempotência, o hardening de previsão e a operação de liberação de reserva precisam de decisão aprovada antes de qualquer jornada gravável ser publicada.

## Evidências consultadas

- `docs/jornadas-operacionais-compras-ondas-1-4.md`;
- `src/components/compras/ComprasModule.tsx`;
- `src/components/compras/comprasReadService.ts`;
- `supabase/migrations/202612141900_compras_operational_journeys_catalog.sql`;
- catálogo `public.municipal_module_tasks` no projeto Supabase `qgkjnzcqjhhqdgxmvtew`;
- catálogo de funções `pg_proc` e colunas do modelo operacional no mesmo projeto.

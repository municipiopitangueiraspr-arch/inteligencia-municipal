-- Catálogo de jornadas operacionais do módulo Atas, Saldos e Pedidos.
-- Idempotente: pode ser aplicado após os cadastros já existentes sem duplicar tarefas.

INSERT INTO public.municipal_module_tasks
  (id, module_id, label, description, operation, risk, is_active, sort_order, version, created_at, updated_at)
VALUES
  -- Onda 1 — Operação diária
  ('compras.saldos.consultar', 'compras', 'Consultar saldos', 'Consultar saldos disponíveis por ata, item e unidade autorizada.', 'read', 'consulta', true, 10, 1, now(), now()),
  ('compras.pedidos.criar_rascunho', 'compras', 'Criar pedido', 'Criar um pedido em rascunho com os itens e quantidades solicitados.', 'write', 'gravacao', true, 20, 1, now(), now()),
  ('compras.pedidos.editar_rascunho', 'compras', 'Editar rascunho', 'Editar os dados e itens de um pedido próprio enquanto ele estiver em rascunho.', 'write', 'gravacao', true, 30, 1, now(), now()),
  ('compras.pedidos.enviar_aprovacao', 'compras', 'Enviar pedido para aprovação', 'Enviar um pedido próprio, validado e completo, para análise e aprovação.', 'status', 'status', true, 40, 1, now(), now()),
  ('compras.pedidos.aprovar', 'compras', 'Aprovar pedido', 'Aprovar pedido dentro da unidade e do escopo autorizados, após validação das reservas.', 'sensitive', 'sensivel', true, 50, 1, now(), now()),
  ('compras.pedidos.rejeitar', 'compras', 'Rejeitar pedido', 'Rejeitar pedido em análise com justificativa obrigatória.', 'sensitive', 'sensivel', true, 60, 1, now(), now()),
  ('compras.pedidos.devolver_ajuste', 'compras', 'Devolver pedido para ajuste', 'Devolver pedido ao solicitante para correção, informando a justificativa.', 'sensitive', 'sensivel', true, 70, 1, now(), now()),
  ('compras.pedidos.registrar_entrega', 'compras', 'Registrar entrega parcial ou final', 'Registrar entrega parcial ou final de pedido aprovado, com itens, quantidades, data e recebimento.', 'sensitive', 'sensivel', true, 80, 1, now(), now()),
  ('compras.pedidos.acompanhar_pendentes', 'compras', 'Acompanhar pedidos pendentes', 'Consultar pedidos pendentes, entregas parciais, atrasos e próximos passos dentro do escopo autorizado.', 'read', 'consulta', true, 90, 1, now(), now()),

  -- Onda 2 — Controle operacional
  ('compras.pedidos.registrar_ocorrencia', 'compras', 'Registrar ocorrência', 'Registrar divergência, avaria, atraso ou outra ocorrência vinculada ao pedido ou à entrega.', 'write', 'gravacao', true, 100, 1, now(), now()),
  ('compras.pedidos.resolver_ocorrencia', 'compras', 'Resolver ocorrência', 'Registrar a resolução de uma ocorrência e liberar o fluxo quando não houver mais bloqueio.', 'sensitive', 'sensivel', true, 110, 1, now(), now()),
  ('compras.pedidos.atualizar_previsao_entrega', 'compras', 'Atualizar previsão de entrega', 'Atualizar a data prevista de entrega de um pedido conforme regra e justificativa operacional.', 'status', 'status', true, 120, 1, now(), now()),
  ('compras.pedidos.encerrar', 'compras', 'Encerrar pedido', 'Encerrar pedido após o cumprimento das entregas e a conciliação necessária.', 'sensitive', 'sensivel', true, 130, 1, now(), now()),
  ('compras.pedidos.consultar_eventos_historico', 'compras', 'Consultar eventos e histórico', 'Consultar a linha do tempo de estados, decisões, entregas, ocorrências e demais eventos do pedido.', 'read', 'consulta', true, 140, 1, now(), now()),
  ('compras.pedidos.conciliar_consumo', 'compras', 'Conciliar consumo', 'Conciliar consumo com pedido, item e entrega, atualizando o saldo conforme regra do domínio.', 'sensitive', 'sensivel', true, 150, 1, now(), now()),
  ('compras.entregas.consultar_atrasadas', 'compras', 'Consultar entregas atrasadas', 'Consultar pedidos e entregas cuja previsão foi ultrapassada e que permanecem pendentes.', 'read', 'consulta', true, 160, 1, now(), now()),

  -- Onda 3 — Operações sensíveis
  ('compras.saldos.ajustar', 'compras', 'Ajustar saldo', 'Ajustar saldo de item de ata com justificativa, registro do saldo anterior e auditoria.', 'sensitive', 'sensivel', true, 200, 1, now(), now()),
  ('compras.saldos.liberar_reserva', 'compras', 'Liberar saldo reservado', 'Liberar reserva de saldo vinculada a pedido conforme estado e regra do domínio.', 'sensitive', 'sensivel', true, 210, 1, now(), now()),
  ('compras.pedidos.solicitar_devolucao', 'compras', 'Solicitar devolução de pedido', 'Solicitar devolução de pedido com justificativa, itens e quantidades.', 'sensitive', 'sensivel', true, 220, 1, now(), now()),
  ('compras.pedidos.responder_devolucao', 'compras', 'Responder devolução de pedido', 'Aceitar ou contestar devolução do próprio pedido com resposta justificada.', 'sensitive', 'sensivel', true, 230, 1, now(), now()),
  ('compras.pedidos.solicitar_estorno', 'compras', 'Solicitar estorno de pedido', 'Solicitar estorno formal de pedido com itens, quantidades, valores e justificativa.', 'sensitive', 'sensivel', true, 240, 1, now(), now()),
  ('compras.pedidos.decidir_estorno', 'compras', 'Decidir estorno de pedido', 'Aprovar, rejeitar ou cancelar estorno dentro do escopo autorizado.', 'sensitive', 'sensivel', true, 250, 1, now(), now()),
  ('compras.pedidos.corrigir_itens', 'compras', 'Corrigir ou substituir itens do pedido', 'Corrigir ou substituir itens de pedido devolvido ou em aprovação, preservando validações e histórico.', 'sensitive', 'sensivel', true, 260, 1, now(), now()),

  -- Onda 4 — Governança e escala
  ('compras.relatorios.saldos.consultar', 'compras', 'Consultar relatório de saldos', 'Consultar relatório paginado de saldos, reservas, consumos e divergências por filtros autorizados.', 'read', 'consulta', true, 300, 1, now(), now()),
  ('compras.relatorios.pedidos.consultar', 'compras', 'Consultar relatório de pedidos', 'Consultar indicadores e relatório de pedidos por período, unidade, situação e fornecedor autorizado.', 'read', 'consulta', true, 310, 1, now(), now()),
  ('compras.relatorios.entregas.consultar', 'compras', 'Consultar relatório de entregas', 'Consultar entregas realizadas, pendentes, parciais e atrasadas com paginação server-side.', 'read', 'consulta', true, 320, 1, now(), now()),
  ('compras.relatorios.exportar', 'compras', 'Exportar relatório autorizado', 'Exportar dados autorizados do módulo com filtros, escopo, registro do solicitante e auditoria.', 'export', 'saida_dados', true, 330, 1, now(), now()),
  ('compras.auditoria.consultar', 'compras', 'Consultar auditoria do módulo', 'Consultar eventos e operações auditáveis de saldos, pedidos, entregas e decisões.', 'read', 'consulta', true, 340, 1, now(), now()),
  ('compras.alertas.saldos_insuficientes', 'compras', 'Consultar alertas de saldo insuficiente', 'Identificar itens cujo saldo disponível não atende reservas, pedidos ou demandas autorizadas.', 'read', 'consulta', true, 350, 1, now(), now()),
  ('compras.alertas.atrasos', 'compras', 'Consultar alertas de atraso', 'Identificar pedidos e entregas com previsão ultrapassada e quantidade pendente.', 'read', 'consulta', true, 360, 1, now(), now()),
  ('compras.alertas.ocorrencias_bloqueantes', 'compras', 'Consultar ocorrências bloqueantes', 'Identificar ocorrências abertas que impedem aprovação, entrega, conciliação ou encerramento.', 'read', 'consulta', true, 370, 1, now(), now())
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  operation = EXCLUDED.operation,
  risk = EXCLUDED.risk,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order,
  version = EXCLUDED.version,
  updated_at = now();

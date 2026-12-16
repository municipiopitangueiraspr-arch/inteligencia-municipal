-- Permite eventos semânticos específicos da fila mantendo INSERT/UPDATE/DELETE legados.
alter table public.compras_eventos_auditoria drop constraint if exists compras_eventos_auditoria_operacao_check;
alter table public.compras_eventos_auditoria add constraint compras_eventos_auditoria_operacao_check
  check (operacao = any (array[
    'INSERT', 'UPDATE', 'DELETE',
    'ALERTA_CRIADO', 'ALERTA_REABERTO', 'ALERTA_MARCADO_LIDO',
    'ALERTA_RESOLVIDO_MANUALMENTE', 'ALERTA_RESOLVIDO_AUTOMATICAMENTE'
  ]::text[]));

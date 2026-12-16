-- Completa a trilha dos alertas criados pelo primeiro sweep antes da auditoria existir.
-- A origem é marcada como backfill para não confundir com uma criação em tempo real.
insert into public.compras_eventos_auditoria
  (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo)
select a.municipio_id,
       'compras_alertas',
       a.id,
       'ALERTA_CRIADO',
       null,
       a.created_at,
       null,
       jsonb_build_object(
         'tipo', a.tipo,
         'entidade', a.entidade,
         'entidade_id', a.entidade_id,
         'severidade', a.severidade,
         'status', a.status,
         'origem', 'backfill_auditoria_fila'
       )
from public.compras_alertas a
where not exists (
  select 1
  from public.compras_eventos_auditoria e
  where e.entidade = 'compras_alertas'
    and e.entidade_id = a.id
    and e.operacao = 'ALERTA_CRIADO'
);

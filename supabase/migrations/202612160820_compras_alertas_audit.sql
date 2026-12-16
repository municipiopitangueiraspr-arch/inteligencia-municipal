-- Auditoria transacional da fila persistente de alertas de compras.
-- Payloads ficam acessíveis apenas pela leitura administrativa já protegida da trilha.

create or replace function public.compras_processar_fila_alertas()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, pg_temp
as $function$
declare
  c record;
  a public.compras_alertas%rowtype;
  v_id uuid;
  v_old_status text;
  v_detected integer := 0;
  v_resolved integer := 0;
begin
  create temporary table tmp_compras_alert_candidates (
    municipio_id uuid not null,
    tipo text not null,
    entidade text not null,
    entidade_id text not null,
    severidade text not null,
    titulo text not null,
    mensagem text not null,
    chave_deduplicacao text primary key
  ) on commit drop;

  insert into tmp_compras_alert_candidates
  select i.municipio_id, 'SALDO_INSUFICIENTE', 'itens_ata', i.id::text, 'ALTA',
         'Saldo insuficiente na ata',
         format('O item %s da ata %s está sem saldo utilizável (%s de %s contratado).', i.descricao, i.ata_id, i.saldo_quantidade, i.quantidade_contratada),
         format('SALDO_INSUFICIENTE:%s:%s', i.municipio_id, i.id)
  from public.itens_ata i where i.saldo_quantidade <= 0 on conflict do nothing;

  insert into tmp_compras_alert_candidates
  select p.municipio_id, 'ENTREGA_ATRASADA', 'pedidos', p.id::text, 'ALTA',
         'Entrega de pedido atrasada',
         format('O pedido %s tinha previsão de entrega em %s e ainda não está encerrado, cancelado ou rejeitado.', p.numero_pedido, p.data_prevista_entrega),
         format('ENTREGA_ATRASADA:%s:%s', p.municipio_id, p.id)
  from public.pedidos p
  where p.data_prevista_entrega < current_date
    and coalesce(p.status_aprovacao, '') not in ('ENCERRADO', 'CANCELADO', 'REJEITADO')
  on conflict do nothing;

  insert into tmp_compras_alert_candidates
  select o.municipio_id, 'OCORRENCIA_BLOQUEANTE', 'pedidos_ocorrencias', o.id::text, o.severidade,
         'Ocorrência bloqueante pendente',
         format('A ocorrência %s do pedido %s continua bloqueante e não resolvida: %s', o.tipo, o.pedido_id, o.descricao),
         format('OCORRENCIA_BLOQUEANTE:%s:%s', o.municipio_id, o.id)
  from public.pedidos_ocorrencias o where o.bloqueante = true and o.resolvida = false on conflict do nothing;

  for c in select * from tmp_compras_alert_candidates loop
    v_id := null;
    insert into public.compras_alertas
      (municipio_id, tipo, entidade, entidade_id, severidade, titulo, mensagem, status, chave_deduplicacao, detectado_em, updated_at)
    values (c.municipio_id, c.tipo, c.entidade, c.entidade_id, c.severidade, c.titulo, c.mensagem, 'ABERTA', c.chave_deduplicacao, clock_timestamp(), clock_timestamp())
    on conflict (chave_deduplicacao) do nothing
    returning id into v_id;

    if v_id is not null then
      insert into public.compras_eventos_auditoria
        (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo)
      values
        (c.municipio_id, 'compras_alertas', v_id, 'ALERTA_CRIADO', null, clock_timestamp(), null,
         jsonb_build_object('tipo', c.tipo, 'entidade', c.entidade, 'entidade_id', c.entidade_id, 'severidade', c.severidade, 'status', 'ABERTA', 'origem', 'processador_assincrono'));
      v_detected := v_detected + 1;
    else
      select status into v_old_status from public.compras_alertas where chave_deduplicacao = c.chave_deduplicacao for update;
      update public.compras_alertas
      set severidade = c.severidade, titulo = c.titulo, mensagem = c.mensagem,
          status = case when status in ('RESOLVIDA', 'RESOLVIDA_SISTEMA') then 'ABERTA' else status end,
          resolvido_em = case when status in ('RESOLVIDA', 'RESOLVIDA_SISTEMA') then null else resolvido_em end,
          detectado_em = clock_timestamp(), updated_at = clock_timestamp()
      where chave_deduplicacao = c.chave_deduplicacao
      returning id into v_id;
      if v_old_status in ('RESOLVIDA', 'RESOLVIDA_SISTEMA') then
        insert into public.compras_eventos_auditoria
          (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo)
        values
          (c.municipio_id, 'compras_alertas', v_id, 'ALERTA_REABERTO', null, clock_timestamp(),
           jsonb_build_object('status', v_old_status), jsonb_build_object('status', 'ABERTA', 'origem', 'processador_assincrono'));
      end if;
    end if;
  end loop;

  for a in
    update public.compras_alertas x
    set status = 'RESOLVIDA_SISTEMA', resolvido_em = coalesce(x.resolvido_em, clock_timestamp()), updated_at = clock_timestamp()
    where x.status in ('ABERTA', 'LIDA')
      and not exists (select 1 from tmp_compras_alert_candidates z where z.chave_deduplicacao = x.chave_deduplicacao)
    returning x.*
  loop
    insert into public.compras_eventos_auditoria
      (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo)
    values
      (a.municipio_id, 'compras_alertas', a.id, 'ALERTA_RESOLVIDO_AUTOMATICAMENTE', null, clock_timestamp(),
       jsonb_build_object('status', 'ABERTA', 'tipo', a.tipo, 'chave_deduplicacao', a.chave_deduplicacao),
       jsonb_build_object('status', 'RESOLVIDA_SISTEMA', 'origem', 'processador_assincrono'));
    v_resolved := v_resolved + 1;
  end loop;

  return jsonb_build_object('detectados', v_detected, 'resolvidos_sistema', v_resolved, 'processado_em', clock_timestamp());
end;
$function$;

create or replace function public.compras_marcar_alerta_lida(p_alerta_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, pg_temp
as $function$
declare
  a public.compras_alertas%rowtype;
  v_usuario integer := app_private.current_user_id();
begin
  select * into a from public.compras_alertas where id = p_alerta_id and app_private.has_municipio_access(municipio_id) and status in ('ABERTA', 'LIDA') for update;
  if not found then raise exception using errcode = '42501', message = 'Alerta inexistente, resolvido ou fora do escopo autorizado.'; end if;
  update public.compras_alertas set status = 'LIDA', lido_em = coalesce(lido_em, clock_timestamp()), updated_at = clock_timestamp() where id = a.id;
  insert into public.compras_eventos_auditoria
    (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo)
  values
    (a.municipio_id, 'compras_alertas', a.id, 'ALERTA_MARCADO_LIDO', v_usuario, clock_timestamp(),
     jsonb_build_object('status', a.status), jsonb_build_object('status', 'LIDA', 'lido_em', clock_timestamp()));
  return a.id;
end;
$function$;

create or replace function public.compras_resolver_alerta(p_alerta_id uuid, p_observacao text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, pg_temp
as $function$
declare
  a public.compras_alertas%rowtype;
  v_usuario integer := app_private.current_user_id();
  v_now timestamptz := clock_timestamp();
begin
  if length(btrim(coalesce(p_observacao, ''))) < 8 then
    raise exception using errcode = '22023', message = 'Informe uma observação de resolução com pelo menos 8 caracteres.';
  end if;
  select * into a from public.compras_alertas where id = p_alerta_id and app_private.has_municipio_access(municipio_id) and status in ('ABERTA', 'LIDA') for update;
  if not found then raise exception using errcode = '42501', message = 'Alerta inexistente, resolvido ou fora do escopo autorizado.'; end if;
  update public.compras_alertas set status = 'RESOLVIDA', resolvido_em = v_now, resolvido_por = v_usuario, updated_at = v_now where id = a.id;
  insert into public.compras_eventos_auditoria
    (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo)
  values
    (a.municipio_id, 'compras_alertas', a.id, 'ALERTA_RESOLVIDO_MANUALMENTE', v_usuario, v_now,
     jsonb_build_object('status', a.status, 'tipo', a.tipo),
     jsonb_build_object('status', 'RESOLVIDA', 'observacao', btrim(p_observacao), 'resolvido_em', v_now));
  return a.id;
end;
$function$;

revoke all on function public.compras_processar_fila_alertas() from public;
grant execute on function public.compras_processar_fila_alertas() to service_role;
revoke all on function public.compras_marcar_alerta_lida(uuid) from public;
revoke all on function public.compras_resolver_alerta(uuid, text) from public;
grant execute on function public.compras_marcar_alerta_lida(uuid) to authenticated;
grant execute on function public.compras_resolver_alerta(uuid, text) to authenticated;

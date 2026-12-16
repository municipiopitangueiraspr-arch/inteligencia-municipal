-- Fila persistente e assíncrona de alertas operacionais de compras.
-- O processador é idempotente: a chave de deduplicação identifica a condição
-- por município e entidade; condições desaparecidas são resolvidas pelo sistema.

create table if not exists public.compras_alertas (
  id uuid primary key default gen_random_uuid(),
  municipio_id uuid not null,
  tipo text not null check (tipo in ('SALDO_INSUFICIENTE', 'ENTREGA_ATRASADA', 'OCORRENCIA_BLOQUEANTE')),
  entidade text not null,
  entidade_id text not null,
  severidade text not null default 'ALTA' check (severidade in ('CRITICA', 'ALTA', 'MEDIA', 'BAIXA')),
  titulo text not null,
  mensagem text not null,
  status text not null default 'ABERTA' check (status in ('ABERTA', 'LIDA', 'RESOLVIDA', 'RESOLVIDA_SISTEMA')),
  chave_deduplicacao text not null,
  detectado_em timestamptz not null default clock_timestamp(),
  lido_em timestamptz,
  resolvido_em timestamptz,
  resolvido_por integer,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (chave_deduplicacao)
);

create index if not exists compras_alertas_municipio_status_idx
  on public.compras_alertas (municipio_id, status, severidade, detectado_em desc);
create index if not exists compras_alertas_municipio_tipo_idx
  on public.compras_alertas (municipio_id, tipo, detectado_em desc);

alter table public.compras_alertas enable row level security;
alter table public.compras_alertas force row level security;

drop policy if exists compras_alertas_select on public.compras_alertas;
create policy compras_alertas_select on public.compras_alertas
  for select to authenticated
  using (app_private.has_municipio_access(municipio_id));

-- Escritas passam pelas RPCs abaixo ou pelo processador SECURITY DEFINER.
drop policy if exists compras_alertas_no_direct_write on public.compras_alertas;
create policy compras_alertas_no_direct_write on public.compras_alertas
  for all to authenticated
  using (false)
  with check (false);

create or replace function public.compras_processar_fila_alertas()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, pg_temp
as $function$
declare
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
    (municipio_id, tipo, entidade, entidade_id, severidade, titulo, mensagem, chave_deduplicacao)
  select i.municipio_id, 'SALDO_INSUFICIENTE', 'itens_ata', i.id::text, 'ALTA',
         'Saldo insuficiente na ata',
         format('O item %s da ata %s está sem saldo utilizável (%s de %s contratado).', i.descricao, i.ata_id, i.saldo_quantidade, i.quantidade_contratada),
         format('SALDO_INSUFICIENTE:%s:%s', i.municipio_id, i.id)
  from public.itens_ata i
  where i.saldo_quantidade <= 0
  on conflict (chave_deduplicacao) do nothing;

  insert into tmp_compras_alert_candidates
    (municipio_id, tipo, entidade, entidade_id, severidade, titulo, mensagem, chave_deduplicacao)
  select p.municipio_id, 'ENTREGA_ATRASADA', 'pedidos', p.id::text, 'ALTA',
         'Entrega de pedido atrasada',
         format('O pedido %s tinha previsão de entrega em %s e ainda não está encerrado, cancelado ou rejeitado.', p.numero_pedido, p.data_prevista_entrega),
         format('ENTREGA_ATRASADA:%s:%s', p.municipio_id, p.id)
  from public.pedidos p
  where p.data_prevista_entrega < current_date
    and coalesce(p.status_aprovacao, '') not in ('ENCERRADO', 'CANCELADO', 'REJEITADO')
  on conflict (chave_deduplicacao) do nothing;

  insert into tmp_compras_alert_candidates
    (municipio_id, tipo, entidade, entidade_id, severidade, titulo, mensagem, chave_deduplicacao)
  select o.municipio_id, 'OCORRENCIA_BLOQUEANTE', 'pedidos_ocorrencias', o.id::text, o.severidade,
         'Ocorrência bloqueante pendente',
         format('A ocorrência %s do pedido %s continua bloqueante e não resolvida: %s', o.tipo, o.pedido_id, o.descricao),
         format('OCORRENCIA_BLOQUEANTE:%s:%s', o.municipio_id, o.id)
  from public.pedidos_ocorrencias o
  where o.bloqueante = true and o.resolvida = false
  on conflict (chave_deduplicacao) do nothing;

  insert into public.compras_alertas
    (municipio_id, tipo, entidade, entidade_id, severidade, titulo, mensagem, status, chave_deduplicacao, detectado_em, updated_at)
  select c.municipio_id, c.tipo, c.entidade, c.entidade_id, c.severidade, c.titulo, c.mensagem,
         'ABERTA', c.chave_deduplicacao, clock_timestamp(), clock_timestamp()
  from tmp_compras_alert_candidates c
  on conflict (chave_deduplicacao) do update
    set municipio_id = excluded.municipio_id,
        tipo = excluded.tipo,
        entidade = excluded.entidade,
        entidade_id = excluded.entidade_id,
        severidade = excluded.severidade,
        titulo = excluded.titulo,
        mensagem = excluded.mensagem,
        status = case when public.compras_alertas.status in ('RESOLVIDA', 'RESOLVIDA_SISTEMA') then 'ABERTA' else public.compras_alertas.status end,
        resolvido_em = case when public.compras_alertas.status in ('RESOLVIDA', 'RESOLVIDA_SISTEMA') then null else public.compras_alertas.resolvido_em end,
        detectado_em = clock_timestamp(),
        updated_at = clock_timestamp();
  get diagnostics v_detected = row_count;

  update public.compras_alertas a
  set status = 'RESOLVIDA_SISTEMA', resolvido_em = coalesce(a.resolvido_em, clock_timestamp()), updated_at = clock_timestamp()
  where a.status in ('ABERTA', 'LIDA')
    and not exists (select 1 from tmp_compras_alert_candidates c where c.chave_deduplicacao = a.chave_deduplicacao);
  get diagnostics v_resolved = row_count;

  return jsonb_build_object('detectados', v_detected, 'resolvidos_sistema', v_resolved, 'processado_em', clock_timestamp());
end;
$function$;

revoke all on function public.compras_processar_fila_alertas() from public;
grant execute on function public.compras_processar_fila_alertas() to service_role;

create or replace function public.compras_marcar_alerta_lida(p_alerta_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, pg_temp
as $function$
declare
  v_id uuid;
begin
  update public.compras_alertas
  set status = case when status = 'ABERTA' then 'LIDA' else status end,
      lido_em = coalesce(lido_em, clock_timestamp()),
      updated_at = clock_timestamp()
  where id = p_alerta_id
    and app_private.has_municipio_access(municipio_id)
    and status in ('ABERTA', 'LIDA')
  returning id into v_id;
  if v_id is null then raise exception using errcode = '42501', message = 'Alerta inexistente, resolvido ou fora do escopo autorizado.'; end if;
  return v_id;
end;
$function$;

create or replace function public.compras_resolver_alerta(p_alerta_id uuid, p_observacao text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, pg_temp
as $function$
declare
  v_id uuid;
  v_usuario integer := app_private.current_user_id();
begin
  if length(btrim(coalesce(p_observacao, ''))) < 8 then
    raise exception using errcode = '22023', message = 'Informe uma observação de resolução com pelo menos 8 caracteres.';
  end if;
  update public.compras_alertas
  set status = 'RESOLVIDA', resolvido_em = clock_timestamp(), resolvido_por = v_usuario, updated_at = clock_timestamp(), mensagem = mensagem || ' | Resolução: ' || btrim(p_observacao)
  where id = p_alerta_id
    and app_private.has_municipio_access(municipio_id)
    and status in ('ABERTA', 'LIDA')
  returning id into v_id;
  if v_id is null then raise exception using errcode = '42501', message = 'Alerta inexistente, resolvido ou fora do escopo autorizado.'; end if;
  return v_id;
end;
$function$;

revoke all on function public.compras_marcar_alerta_lida(uuid) from public;
revoke all on function public.compras_resolver_alerta(uuid, text) from public;
grant execute on function public.compras_marcar_alerta_lida(uuid) to authenticated;
grant execute on function public.compras_resolver_alerta(uuid, text) to authenticated;

-- pg_cron executa o sweep sem depender da abertura da interface.
do $cron$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'compras-processar-fila-alertas';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;
  perform cron.schedule('compras-processar-fila-alertas', '*/5 * * * *', $$select public.compras_processar_fila_alertas();$$);
end;
$cron$;

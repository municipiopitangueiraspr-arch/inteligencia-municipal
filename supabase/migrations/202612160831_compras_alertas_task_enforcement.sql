-- Enforcement das tarefas específicas nas operações da fila.
create or replace function public.compras_marcar_alerta_lida(p_alerta_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, app_private, auth
as $function$
declare a public.compras_alertas%rowtype; v_usuario integer := app_private.current_user_id();
begin
  if not public.municipal_user_has_task('compras.alertas.marcar_lida') then raise exception using errcode = '42501', message = 'A tarefa de marcar alertas como lidos não foi concedida.'; end if;
  select * into a from public.compras_alertas where id = p_alerta_id and app_private.has_municipio_access(municipio_id) and status in ('ABERTA', 'LIDA') for update;
  if not found then raise exception using errcode = '42501', message = 'Alerta inexistente, resolvido ou fora do escopo autorizado.'; end if;
  update public.compras_alertas set status = 'LIDA', lido_em = coalesce(lido_em, clock_timestamp()), updated_at = clock_timestamp() where id = a.id;
  insert into public.compras_eventos_auditoria (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo) values (a.municipio_id, 'compras_alertas', a.id, 'ALERTA_MARCADO_LIDO', v_usuario, clock_timestamp(), jsonb_build_object('status', a.status), jsonb_build_object('status', 'LIDA', 'lido_em', clock_timestamp()));
  return a.id;
end;
$function$;

create or replace function public.compras_resolver_alerta(p_alerta_id uuid, p_observacao text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, app_private, auth
as $function$
declare a public.compras_alertas%rowtype; v_usuario integer := app_private.current_user_id(); v_now timestamptz := clock_timestamp();
begin
  if not public.municipal_user_has_task('compras.alertas.resolver') then raise exception using errcode = '42501', message = 'A tarefa de resolver alertas não foi concedida.'; end if;
  if length(btrim(coalesce(p_observacao, ''))) < 8 then raise exception using errcode = '22023', message = 'Informe uma observação de resolução com pelo menos 8 caracteres.'; end if;
  select * into a from public.compras_alertas where id = p_alerta_id and app_private.has_municipio_access(municipio_id) and status in ('ABERTA', 'LIDA') for update;
  if not found then raise exception using errcode = '42501', message = 'Alerta inexistente, resolvido ou fora do escopo autorizado.'; end if;
  update public.compras_alertas set status = 'RESOLVIDA', resolvido_em = v_now, resolvido_por = v_usuario, updated_at = v_now where id = a.id;
  insert into public.compras_eventos_auditoria (municipio_id, entidade, entidade_id, operacao, ator_id, ocorrido_em, registro_anterior, registro_novo) values (a.municipio_id, 'compras_alertas', a.id, 'ALERTA_RESOLVIDO_MANUALMENTE', v_usuario, v_now, jsonb_build_object('status', a.status, 'tipo', a.tipo), jsonb_build_object('status', 'RESOLVIDA', 'observacao', btrim(p_observacao), 'resolvido_em', v_now));
  return a.id;
end;
$function$;

drop policy if exists compras_alertas_select on public.compras_alertas;
create policy compras_alertas_select on public.compras_alertas for select to authenticated
using (app_private.has_municipio_access(municipio_id) and (public.municipal_user_has_task('compras.alertas.consultar') or (tipo = 'SALDO_INSUFICIENTE' and public.municipal_user_has_task('compras.alertas.saldos_insuficientes')) or (tipo = 'ENTREGA_ATRASADA' and public.municipal_user_has_task('compras.alertas.atrasos')) or (tipo = 'OCORRENCIA_BLOQUEANTE' and public.municipal_user_has_task('compras.alertas.ocorrencias_bloqueantes'))));

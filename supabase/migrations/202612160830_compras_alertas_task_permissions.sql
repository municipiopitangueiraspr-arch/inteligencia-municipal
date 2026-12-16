-- Permissões granulares da fila de alertas.
-- Uma atribuição recebe tarefas explicitamente; possuir o módulo compras não concede
-- automaticamente leitura ou alteração da fila.

insert into public.municipal_module_tasks
  (id, module_id, label, description, operation, risk, is_active, sort_order, version, created_at, updated_at)
values
  ('compras.alertas.consultar', 'compras', 'Consultar fila de alertas', 'Consultar alertas persistidos de saldo, atraso e ocorrência dentro do município autorizado.', 'read', 'consulta', true, 351, 1, now(), now()),
  ('compras.alertas.marcar_lida', 'compras', 'Marcar alerta como lido', 'Registrar que o operador tomou ciência de um alerta da fila.', 'status', 'status', true, 352, 1, now(), now()),
  ('compras.alertas.resolver', 'compras', 'Resolver alerta', 'Resolver alerta persistido com observação obrigatória e trilha de auditoria.', 'sensitive', 'sensivel', true, 353, 1, now(), now())
on conflict (id) do update set label = excluded.label, description = excluded.description, operation = excluded.operation, risk = excluded.risk, is_active = excluded.is_active, sort_order = excluded.sort_order, version = excluded.version, updated_at = now();

create table if not exists public.municipal_assignment_tasks (
  assignment_id uuid not null references public.municipal_user_assignments(id) on delete cascade,
  task_id text not null references public.municipal_module_tasks(id) on delete restrict,
  active boolean not null default true,
  valid_from date not null default current_date,
  valid_until date,
  granted_by integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (assignment_id, task_id),
  check (valid_until is null or valid_until >= valid_from)
);
create index if not exists municipal_assignment_tasks_active_idx on public.municipal_assignment_tasks (assignment_id, task_id) where active;
alter table public.municipal_assignment_tasks enable row level security;
alter table public.municipal_assignment_tasks force row level security;
revoke all on table public.municipal_assignment_tasks from public, anon, authenticated;

create or replace function public.municipal_user_has_task(p_task_id text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select auth.uid() is not null and (
    public.municipal_governance_is_admin()
    or exists (
      select 1
      from public.municipal_user_assignments a
      join public.usuarios u on u.id = a.user_id
      join public.municipal_roles r on r.id = a.role_id
      join public.municipal_org_units o on o.id = a.org_unit_id
      join public.municipal_assignment_modules am on am.assignment_id = a.id
      join public.municipal_module_tasks t on t.id = p_task_id and t.module_id = am.module_id and t.is_active
      join public.municipal_assignment_tasks at on at.assignment_id = a.id and at.task_id = t.id
      where u.uuid = auth.uid()
        and u.ativo
        and a.active
        and r.is_active
        and o.is_active
        and am.module_id = t.module_id
        and at.active
        and current_date between a.valid_from and coalesce(a.valid_until, current_date)
        and current_date between at.valid_from and coalesce(at.valid_until, current_date)
    )
  );
$$;
revoke all on function public.municipal_user_has_task(text) from public, anon;
grant execute on function public.municipal_user_has_task(text) to authenticated;

create or replace function public.municipal_governance_save_task_grants(p_assignment_id uuid, p_task_ids text[])
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_task_ids text[] := coalesce(p_task_ids, array[]::text[]);
  v_assignment public.municipal_user_assignments%rowtype;
  v_granted_by integer;
  v_invalid text[];
begin
  if not public.municipal_governance_is_admin() then
    raise exception using errcode = '42501', message = 'Apenas administradores podem conceder tarefas.';
  end if;
  select * into v_assignment from public.municipal_user_assignments where id = p_assignment_id and active for update;
  if not found then raise exception using errcode = '22023', message = 'Atribuição ativa não encontrada.'; end if;
  select u.id into v_granted_by from public.usuarios u where u.uuid = auth.uid() limit 1;
  select array_agg(x.task_id order by x.task_id) into v_invalid
  from unnest(v_task_ids) x(task_id)
  where not exists (
    select 1 from public.municipal_module_tasks t
    join public.municipal_assignment_modules am on am.assignment_id = p_assignment_id and am.module_id = t.module_id
    where t.id = x.task_id and t.is_active
  );
  if v_invalid is not null then raise exception using errcode = '23514', message = 'Uma ou mais tarefas não pertencem a um módulo da atribuição.', detail = array_to_string(v_invalid, ','); end if;

  update public.municipal_assignment_tasks at
  set active = false, updated_at = now()
  where at.assignment_id = p_assignment_id
    and at.task_id like 'compras.%'
    and not (at.task_id = any(v_task_ids));

  insert into public.municipal_assignment_tasks (assignment_id, task_id, active, valid_from, valid_until, granted_by, updated_at)
  select p_assignment_id, x.task_id, true, current_date, null, v_granted_by, now()
  from unnest(v_task_ids) x(task_id)
  on conflict (assignment_id, task_id) do update
    set active = true, valid_until = null, granted_by = excluded.granted_by, updated_at = now();

  return jsonb_build_object('assignment_id', p_assignment_id, 'task_ids', to_jsonb(v_task_ids));
end;
$function$;
revoke all on function public.municipal_governance_save_task_grants(uuid, text[]) from public, anon;
grant execute on function public.municipal_governance_save_task_grants(uuid, text[]) to authenticated;

-- Consultas de fila exigem a tarefa de consulta; escritas usam suas tarefas próprias.
drop policy if exists compras_alertas_select on public.compras_alertas;
create policy compras_alertas_select on public.compras_alertas
  for select to authenticated
  using (
    app_private.has_municipio_access(municipio_id)
    and public.municipal_user_has_task('compras.alertas.consultar')
  );

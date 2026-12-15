-- Onda 4: leituras paginadas e agregadas no servidor para atas e saldos.
-- Sem mutação de dados operacionais; o escopo vem exclusivamente da sessão autenticada.

CREATE OR REPLACE FUNCTION public.compras_onda4_atas_pagina(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 25,
  p_busca text DEFAULT NULL,
  p_situacao text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'app_private'
AS $function$
DECLARE
  v_tenant uuid := app_private.current_municipio_id();
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := greatest(1, least(coalesce(p_page_size, 25), 100));
  v_offset bigint;
  v_search text := nullif(btrim(p_busca), '');
  v_situation text := nullif(btrim(p_situacao), '');
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT app_private.has_municipio_access(v_tenant) THEN
    RAISE EXCEPTION 'Usuário não autorizado a consultar atas no escopo municipal' USING ERRCODE = '42501';
  END IF;

  v_offset := (v_page - 1)::bigint * v_page_size;

  WITH item_balances AS (
    SELECT
      i.id,
      i.ata_id,
      i.municipio_id,
      i.quantidade_contratada,
      i.saldo_quantidade,
      i.saldo_valor,
      coalesce(sum(r.quantidade) FILTER (WHERE upper(coalesce(r.status, '')) = 'ATIVA'), 0)::numeric AS quantidade_reservada
    FROM public.itens_ata i
    LEFT JOIN public.pedidos_reservas r
      ON r.item_ata_id = i.id
      AND r.municipio_id = i.municipio_id
    WHERE i.municipio_id = v_tenant
    GROUP BY i.id, i.ata_id, i.municipio_id, i.quantidade_contratada, i.saldo_quantidade, i.saldo_valor
  ), item_summary AS (
    SELECT
      ib.ata_id,
      count(*)::integer AS itens,
      coalesce(sum(ib.saldo_valor), 0)::numeric AS saldo_valor,
      coalesce(sum(ib.saldo_quantidade), 0)::numeric AS saldo_quantidade,
      coalesce(sum(ib.quantidade_contratada), 0)::numeric AS quantidade_contratada,
      count(*) FILTER (
        WHERE (coalesce(ib.saldo_quantidade, 0) - ib.quantidade_reservada) <= 0
          OR (coalesce(ib.saldo_quantidade, 0) - ib.quantidade_reservada) <= coalesce(ib.quantidade_contratada, 0) * 0.1
      )::integer AS criticos
    FROM item_balances ib
    GROUP BY ib.ata_id
  ), filtered AS MATERIALIZED (
    SELECT
      a.id,
      a.municipio_id,
      a.numero_ata,
      a.objeto,
      a.valor_global,
      a.data_inicio_vigencia,
      a.data_fim_vigencia,
      a.situacao,
      a.processo_compras_id,
      coalesce(s.itens, 0) AS itens,
      coalesce(s.saldo_valor, 0) AS saldo_valor,
      coalesce(s.saldo_quantidade, 0) AS saldo_quantidade,
      coalesce(s.quantidade_contratada, 0) AS quantidade_contratada,
      coalesce(s.criticos, 0) AS criticos
    FROM public.atas a
    LEFT JOIN item_summary s ON s.ata_id = a.id
    WHERE a.municipio_id = v_tenant
      AND (v_situation IS NULL OR upper(coalesce(a.situacao, '')) = upper(v_situation))
      AND (v_search IS NULL OR position(lower(v_search) IN lower(concat_ws(' ', a.numero_ata, a.numero_contratacao, a.processo_administrativo, a.numero_pregao, a.objeto))) > 0)
  ), page_rows AS (
    SELECT *
    FROM filtered
    ORDER BY data_inicio_vigencia ASC NULLS LAST, id ASC
    OFFSET v_offset
    LIMIT v_page_size
  )
  SELECT
    (SELECT count(*) FROM filtered),
    coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM page_rows x), '[]'::jsonb)
  INTO v_total, v_rows;

  RETURN jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_page_size,
    'page_count', greatest(1, ceil(v_total::numeric / v_page_size)::bigint),
    'has_previous', v_page > 1,
    'has_next', v_page < greatest(1, ceil(v_total::numeric / v_page_size)::bigint)
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.compras_onda4_saldos_pagina(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 25,
  p_busca text DEFAULT NULL,
  p_ata_id integer DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'app_private'
AS $function$
DECLARE
  v_tenant uuid := app_private.current_municipio_id();
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := greatest(1, least(coalesce(p_page_size, 25), 100));
  v_offset bigint;
  v_search text := nullif(btrim(p_busca), '');
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT app_private.has_municipio_access(v_tenant) THEN
    RAISE EXCEPTION 'Usuário não autorizado a consultar saldos no escopo municipal' USING ERRCODE = '42501';
  END IF;

  v_offset := (v_page - 1)::bigint * v_page_size;

  WITH filtered AS MATERIALIZED (
    SELECT
      i.municipio_id,
      i.id AS item_ata_id,
      i.ata_id,
      i.descricao,
      coalesce(i.quantidade_contratada, 0)::numeric AS quantidade_contratada,
      coalesce(i.saldo_quantidade, 0)::numeric AS saldo_quantidade,
      coalesce(i.saldo_valor, 0)::numeric AS saldo_valor,
      coalesce(sum(r.quantidade) FILTER (WHERE upper(coalesce(r.status, '')) = 'ATIVA'), 0)::numeric AS quantidade_reservada
    FROM public.itens_ata i
    LEFT JOIN public.pedidos_reservas r
      ON r.item_ata_id = i.id
      AND r.municipio_id = i.municipio_id
    WHERE i.municipio_id = v_tenant
      AND (p_ata_id IS NULL OR i.ata_id = p_ata_id)
      AND (v_search IS NULL OR position(lower(v_search) IN lower(coalesce(i.descricao, ''))) > 0)
    GROUP BY i.municipio_id, i.id, i.ata_id, i.descricao, i.quantidade_contratada, i.saldo_quantidade, i.saldo_valor
  ), page_rows AS (
    SELECT
      municipio_id,
      item_ata_id,
      ata_id,
      descricao,
      quantidade_contratada,
      saldo_quantidade,
      saldo_valor,
      quantidade_reservada,
      saldo_quantidade - quantidade_reservada AS quantidade_utilizavel
    FROM filtered
    ORDER BY ata_id ASC, item_ata_id ASC
    OFFSET v_offset
    LIMIT v_page_size
  )
  SELECT
    (SELECT count(*) FROM filtered),
    coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM page_rows x), '[]'::jsonb)
  INTO v_total, v_rows;

  RETURN jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_page_size,
    'page_count', greatest(1, ceil(v_total::numeric / v_page_size)::bigint),
    'has_previous', v_page > 1,
    'has_next', v_page < greatest(1, ceil(v_total::numeric / v_page_size)::bigint)
  );
END
$function$;

REVOKE ALL ON FUNCTION public.compras_onda4_atas_pagina(integer, integer, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.compras_onda4_saldos_pagina(integer, integer, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compras_onda4_atas_pagina(integer, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compras_onda4_saldos_pagina(integer, integer, text, integer) TO authenticated;

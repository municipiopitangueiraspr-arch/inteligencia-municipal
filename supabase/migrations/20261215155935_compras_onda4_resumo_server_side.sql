-- Onda 4: separa indicadores agregados das listas paginadas e remove snapshots do cliente.
-- Função somente de leitura; todas as relações são restringidas ao município da sessão.

CREATE OR REPLACE FUNCTION public.compras_onda4_resumo()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'app_private'
AS $function$
DECLARE
  v_tenant uuid := app_private.current_municipio_id();
  v_result jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT app_private.has_municipio_access(v_tenant) THEN
    RAISE EXCEPTION 'Usuário não autorizado a consultar os indicadores de Compras' USING ERRCODE = '42501';
  END IF;

  WITH item_balances AS MATERIALIZED (
    SELECT
      i.id,
      i.ata_id,
      i.municipio_id,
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
    GROUP BY i.id, i.ata_id, i.municipio_id, i.descricao, i.quantidade_contratada, i.saldo_quantidade, i.saldo_valor
  ), item_stats AS (
    SELECT
      count(*)::bigint AS itens,
      count(*) FILTER (
        WHERE (ib.saldo_quantidade - ib.quantidade_reservada) <= 0
          OR (ib.saldo_quantidade - ib.quantidade_reservada) <= ib.quantidade_contratada * 0.1
      )::bigint AS criticos,
      coalesce(sum(ib.saldo_valor), 0)::numeric AS valor_disponivel,
      coalesce(sum(ib.quantidade_contratada), 0)::numeric AS quantidade_contratada,
      coalesce(sum(ib.saldo_quantidade - ib.quantidade_reservada), 0)::numeric AS quantidade_utilizavel
    FROM item_balances ib
  ), consumption_rows AS (
    SELECT
      ib.descricao,
      greatest(ib.quantidade_contratada - ib.saldo_quantidade, 0)::numeric AS consumida,
      ib.quantidade_contratada AS contratada,
      CASE WHEN ib.quantidade_contratada > 0 THEN least(greatest(ib.quantidade_contratada - ib.saldo_quantidade, 0) / ib.quantidade_contratada * 100, 100) ELSE 0 END::numeric AS percentual
    FROM item_balances ib
    WHERE greatest(ib.quantidade_contratada - ib.saldo_quantidade, 0) > 0
    ORDER BY consumida DESC, ib.ata_id, ib.id
    LIMIT 8
  ), ata_stats AS (
    SELECT
      count(*)::bigint AS total,
      count(*) FILTER (WHERE upper(coalesce(a.situacao, '')) IN ('ATIVA', 'VIGENTE'))::bigint AS vigentes,
      count(*) FILTER (WHERE a.data_fim_vigencia >= current_date AND a.data_fim_vigencia <= current_date + 30)::bigint AS proximos_vencimento
    FROM public.atas a
    WHERE a.municipio_id = v_tenant
  ), recent_atas AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id::text,
      'numero', a.numero_ata,
      'objeto', coalesce(a.objeto, 'Objeto não informado'),
      'status', coalesce(a.situacao, 'ATIVA'),
      'prioridade', 'ATA',
      'valor_estimado', a.valor_global,
      'created_at', a.created_at
    ) ORDER BY a.created_at DESC, a.id DESC), '[]'::jsonb) AS rows
    FROM (
      SELECT id, numero_ata, objeto, situacao, valor_global, created_at
      FROM public.atas
      WHERE municipio_id = v_tenant
      ORDER BY created_at DESC, id DESC
      LIMIT 6
    ) a
  ), requested_by_order AS (
    SELECT ip.municipio_id, ip.pedido_id, coalesce(sum(ip.quantidade_solicitada), 0)::numeric AS quantidade_solicitada
    FROM public.itens_pedido ip
    WHERE ip.municipio_id = v_tenant
    GROUP BY ip.municipio_id, ip.pedido_id
  ), delivered_by_order AS (
    SELECT di.municipio_id, di.pedido_id, coalesce(sum(di.quantidade), 0)::numeric AS quantidade_entregue
    FROM public.pedidos_entregas_itens di
    WHERE di.municipio_id = v_tenant
    GROUP BY di.municipio_id, di.pedido_id
  ), delivery_counts AS (
    SELECT e.municipio_id, e.pedido_id, count(DISTINCT e.id)::bigint AS entregas_registradas
    FROM public.pedidos_entregas e
    WHERE e.municipio_id = v_tenant
    GROUP BY e.municipio_id, e.pedido_id
  ), orders AS MATERIALIZED (
    SELECT
      p.id,
      p.numero_pedido,
      p.status,
      p.status_aprovacao,
      p.data_solicitacao,
      p.created_at,
      coalesce(p.estado_fluxo, p.status_aprovacao, p.status, 'SEM_SITUACAO') AS estado,
      coalesce(r.quantidade_solicitada, 0)::numeric AS quantidade_solicitada,
      coalesce(d.quantidade_entregue, 0)::numeric AS quantidade_entregue,
      (coalesce(r.quantidade_solicitada, 0) - coalesce(d.quantidade_entregue, 0))::numeric AS quantidade_pendente,
      coalesce(c.entregas_registradas, 0)::bigint AS entregas_registradas
    FROM public.pedidos p
    LEFT JOIN requested_by_order r ON r.municipio_id = p.municipio_id AND r.pedido_id = p.id
    LEFT JOIN delivered_by_order d ON d.municipio_id = p.municipio_id AND d.pedido_id = p.id
    LEFT JOIN delivery_counts c ON c.municipio_id = p.municipio_id AND c.pedido_id = p.id
    WHERE p.municipio_id = v_tenant
  ), order_stats AS (
    SELECT
      count(*)::bigint AS total,
      count(*) FILTER (WHERE quantidade_pendente > 0)::bigint AS pendentes_entrega,
      count(*) FILTER (WHERE upper(estado) ~ '(ENVI|ANALISE|PENDENTE)')::bigint AS aguardando_decisao,
      coalesce(sum(quantidade_pendente) FILTER (WHERE quantidade_pendente > 0), 0)::numeric AS quantidade_pendente
    FROM orders
  ), order_states AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('label', estado, 'total', total) ORDER BY total DESC, estado), '[]'::jsonb) AS rows
    FROM (
      SELECT estado, count(*)::bigint AS total
      FROM orders
      GROUP BY estado
    ) s
  ), pending_orders AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'pedido_id', q.id,
      'numero_pedido', q.numero_pedido,
      'status', q.status,
      'status_aprovacao', q.status_aprovacao,
      'quantidade_pendente', q.quantidade_pendente,
      'entregas_registradas', q.entregas_registradas
    ) ORDER BY q.data_solicitacao DESC NULLS LAST, q.id DESC), '[]'::jsonb) AS rows
    FROM (
      SELECT * FROM orders WHERE quantidade_pendente > 0
      ORDER BY data_solicitacao DESC NULLS LAST, id DESC
      LIMIT 6
    ) q
  )
  SELECT jsonb_build_object(
    'summary', jsonb_build_object(
      'processos', a.total,
      'demandas', a.total,
      'pedidosPendentes', o.aguardando_decisao,
      'entregasPendentes', o.pendentes_entrega,
      'itensCriticos', i.criticos
    ),
    'recentDemands', ra.rows,
    'pendingDeliveries', po.rows,
    'reports', jsonb_build_object(
      'contratos', jsonb_build_object('total', a.total, 'vigentes', a.vigentes, 'proximosVencimento', a.proximos_vencimento),
      'saldos', jsonb_build_object(
        'itens', i.itens,
        'criticos', i.criticos,
        'valorDisponivel', i.valor_disponivel,
        'percentualDisponivel', CASE WHEN i.quantidade_contratada > 0 THEN i.quantidade_utilizavel / i.quantidade_contratada * 100 ELSE 0 END
      ),
      'pedidos', jsonb_build_object('total', o.total, 'pendentesEntrega', o.pendentes_entrega, 'aguardandoDecisao', o.aguardando_decisao, 'porSituacao', os.rows),
      'entregas', jsonb_build_object('pendentes', o.pendentes_entrega, 'quantidadePendente', o.quantidade_pendente),
      'consumo', coalesce((SELECT jsonb_agg(jsonb_build_object('descricao', c.descricao, 'consumida', c.consumida, 'contratada', c.contratada, 'percentual', c.percentual) ORDER BY c.consumida DESC) FROM consumption_rows c), '[]'::jsonb),
      'execucao', jsonb_build_object('eventos', 0, 'comEmpenho', 0, 'pagos', 0)
    )
  ) INTO v_result
  FROM ata_stats a
  CROSS JOIN item_stats i
  CROSS JOIN order_stats o
  CROSS JOIN recent_atas ra
  CROSS JOIN pending_orders po
  CROSS JOIN order_states os;

  RETURN v_result;
END
$function$;

REVOKE ALL ON FUNCTION public.compras_onda4_resumo() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compras_onda4_resumo() TO authenticated;

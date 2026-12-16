import { supabase } from '../../lib/supabase'

export type ComprasDashboardSummary = {
  processos: number
  demandas: number
  pedidosPendentes: number
  entregasPendentes: number
  itensCriticos: number
}

export type ComprasAccessContext = {
  municipalityId: string | null
  role: 'admin' | 'gestor' | 'prefeito' | 'operador' | 'consulta'
  scopeLabel: string
}

export type ComprasRecentDemand = {
  id: string
  numero: string | null
  objeto: string
  status: string
  prioridade: string
  valor_estimado: number | null
  created_at: string
}

export type ComprasPendingDelivery = {
  pedido_id: number
  numero_pedido: string | null
  status: string | null
  status_aprovacao: string | null
  quantidade_pendente: number | null
  entregas_registradas: number | null
}

export type ComprasAta = {
  id: string
  ata_id: number | null
  numero: string | null
  objeto: string | null
  valor_inicial: number | null
  valor_atual: number | null
  vigencia_inicio: string | null
  vigencia_fim: string | null
  situacao: string | null
  processo_id: string | null
}

export type ComprasBalanceItem = {
  municipio_id: string
  item_ata_id: number
  ata_id: number
  descricao: string
  quantidade_contratada: number
  saldo_quantidade: number
  saldo_valor: number
  quantidade_reservada: number
  quantidade_utilizavel: number
}

export type ComprasAtaSummary = ComprasAta & {
  itens: number
  saldoValor: number
  saldoQuantidade: number
  quantidadeContratada: number
  criticos: number
}

export type ComprasOrder = {
  municipio_id: string
  pedido_id: number
  numero_pedido: string | null
  status: string | null
  status_aprovacao: string | null
  data_solicitacao: string | null
  quantidade_solicitada: number
  quantidade_entregue: number
  quantidade_pendente: number
  entregas_registradas: number
}

export type ComprasContractExecution = {
  id: string
  contrato_id: string
  tipo: string
  status: string
  ocorrido_em: string
  descricao: string | null
  quantidade: number | null
  unidade_medida: string | null
  empenho_numero: string | null
  pagamento_status: string | null
  valor_anterior: number | null
  valor_novo: number | null
}

export type ComprasOrderItem = {
  id: number
  item_ata_id: number
  lote_numero: string | null
  quantidade_solicitada: number
  valor_unitario: number | null
  valor_total: number | null
}

export type ComprasOrderEvent = {
  id: number
  evento: string
  status_anterior: string | null
  status_novo: string | null
  justificativa: string | null
  ocorrido_em: string
  metadados: Record<string, unknown> | null
}

export type ComprasDelivery = {
  id: string
  numero: number
  data_entrega: string
  tipo: string
  documento_referencia: string | null
  observacao: string | null
}

export type ComprasOccurrence = {
  id: number
  tipo: string
  severidade: string
  descricao: string
  resolvida: boolean
  created_at: string
  bloqueante: boolean
  resolucao: string | null
}

export type ComprasReservation = { id: string; item_pedido_id: number; item_ata_id: number; quantidade: number; valor: number; status: string; criada_em: string; liberada_em: string | null; motivo_liberacao: string | null }
export type ComprasReturn = { id: string; status: string; justificativa: string; resposta_justificativa: string | null; criado_em: string; itens: { item_pedido_id: number; quantidade_original: number; quantidade_sugerida: number }[] }
export type ComprasRefund = { id: number; status: string; justificativa: string; solicitado_em: string; decidido_em: string | null; observacao_decisao: string | null; itens: { item_pedido_id: number; item_ata_id: number; quantidade: number; valor_unitario: number; valor_total: number | null }[] }
export type ComprasDeliveryItem = { id: string; entrega_id: string; item_pedido_id: number; quantidade: number }

export type ComprasReportData = {
  contratos: { total: number; vigentes: number; proximosVencimento: number }
  saldos: { itens: number; criticos: number; valorDisponivel: number; percentualDisponivel: number }
  pedidos: { total: number; pendentesEntrega: number; aguardandoDecisao: number; porSituacao: { label: string; total: number }[] }
  entregas: { pendentes: number; quantidadePendente: number }
  consumo: { descricao: string; consumida: number; contratada: number; percentual: number }[]
  execucao: { eventos: number; comEmpenho: number; pagos: number }
}

export type ComprasReportPage = { report: string; rows: Record<string, unknown>[]; total: number; offset: number; limit: number; truncated: boolean; summary: Record<string, unknown>[] }

export type ComprasAlertCategory = 'saldo' | 'atraso' | 'ocorrencia'
export type ComprasAlert = { id: string; category: ComprasAlertCategory; title: string; detail: string; severity: string; date: string | null; pedidoId: number | null; occurrenceId: number | null }

export type ComprasPageResult<T> = {
  rows: T[]
  page: number
  pageSize: number
  total: number
  pageCount: number
  hasPrevious: boolean
  hasNext: boolean
}

export type ComprasDetailPage<T> = {
  rows: T[]
  page: number
  pageSize: number
  total: number
  pageCount: number
  hasPrevious: boolean
  hasNext: boolean
}

export type ComprasOrderDetail = {
  pedido_id: number
  municipio_id: string
  numero_pedido: string | null
  status: string | null
  status_aprovacao: string | null
  data_solicitacao: string | null
  numero_requisicao: string | null
  observacoes: string | null
  justificativa: string | null
  local_entrega: string | null
  valor_total: number | null
  ata_id: number | null
  unidade_id: string | null
  unidade_organizacional_id: string | null
  data_aprovacao: string | null
  observacao_aprovacao: string | null
  created_at: string
  updated_at: string
  items: ComprasOrderItem[]
  events: ComprasOrderEvent[]
  deliveries: ComprasDelivery[]
  occurrences: ComprasOccurrence[]
  reservations: ComprasReservation[]
  returns: ComprasReturn[]
  refunds: ComprasRefund[]
  deliveryItems: ComprasDeliveryItem[]
  data_prevista_entrega: string | null
  pagination: {
    items: ComprasDetailPage<ComprasOrderItem>
    events: ComprasDetailPage<ComprasOrderEvent>
    deliveries: ComprasDetailPage<ComprasDelivery>
    occurrences: ComprasDetailPage<ComprasOccurrence>
  }
}

function normalizePage<T>(value: unknown, fallbackPage: number, fallbackPageSize: number): ComprasPageResult<T> {
  const data = value as Partial<ComprasPageResult<T>> | null
  if (!data || !Array.isArray(data.rows)) throw new Error('O backend retornou uma página inválida.')
  const page = Math.max(1, Number(data.page || fallbackPage))
  const pageSize = Math.max(1, Math.min(100, Number(data.pageSize || fallbackPageSize)))
  const total = Math.max(0, Number(data.total || 0))
  const pageCount = Math.max(1, Number(data.pageCount || Math.ceil(total / pageSize)))
  return { rows: data.rows, page, pageSize, total, pageCount, hasPrevious: Boolean(data.hasPrevious ?? page > 1), hasNext: Boolean(data.hasNext ?? page < pageCount) }
}

export type ComprasReadResult = {
  summary: ComprasDashboardSummary
  recentDemands: ComprasRecentDemand[]
  pendingDeliveries: ComprasPendingDelivery[]
}

function normalizeRole(roleLabel: string, isAdministrator: boolean): ComprasAccessContext['role'] {
  if (isAdministrator || /admin/i.test(roleLabel)) return 'admin'
  if (/prefeito/i.test(roleLabel)) return 'prefeito'
  if (/gestor|secret/i.test(roleLabel)) return 'gestor'
  if (/operador|administrativo|solicit/i.test(roleLabel)) return 'operador'
  return 'consulta'
}

export function resolveComprasAccess(
  accessContext: { isAdministrator: boolean; foundation: { municipality: { id: string } | null } | null; assignments: { roleLabel: string; orgUnitName: string }[] },
): ComprasAccessContext {
  const assignment = accessContext.assignments[0]
  return {
    municipalityId: accessContext.foundation?.municipality?.id || null,
    role: normalizeRole(assignment?.roleLabel || '', accessContext.isAdministrator),
    scopeLabel: assignment?.orgUnitName || 'Escopo municipal autorizado',
  }
}

export async function loadComprasDashboard(municipalityId: string | null): Promise<ComprasReadResult> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const result = await supabase.rpc('compras_onda4_resumo')
  if (result.error) throw new Error(result.error.message)
  const data = result.data as Record<string, unknown>
  return {
    summary: data.summary as ComprasDashboardSummary,
    recentDemands: (Array.isArray(data.recentDemands) ? data.recentDemands : []) as ComprasRecentDemand[],
    pendingDeliveries: (Array.isArray(data.pendingDeliveries) ? data.pendingDeliveries : []) as ComprasPendingDelivery[],
  }
}

export async function loadComprasAtas(municipalityId: string | null, search = '', situation = '', page = 1, pageSize = 25): Promise<ComprasPageResult<ComprasAtaSummary>> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const result = await supabase.rpc('compras_onda4_atas_pagina', { p_page: page, p_page_size: pageSize, p_busca: search.trim() || null, p_situacao: situation || null })
  if (result.error) throw new Error(result.error.message)
  const envelope = result.data as Record<string, unknown>
  const rawPage = normalizePage<Record<string, unknown>>({ rows: envelope.rows, page: envelope.page, pageSize: envelope.page_size, total: envelope.total, pageCount: envelope.page_count, hasPrevious: envelope.has_previous, hasNext: envelope.has_next }, page, pageSize)
  const rows = rawPage.rows.map((row) => ({ id: String(row.id), ata_id: Number(row.id), numero: row.numero_ata as string | null, objeto: row.objeto as string | null, valor_inicial: row.valor_global == null ? null : Number(row.valor_global), valor_atual: row.valor_global == null ? null : Number(row.valor_global), vigencia_inicio: row.data_inicio_vigencia as string | null, vigencia_fim: row.data_fim_vigencia as string | null, situacao: row.situacao as string | null, processo_id: row.processo_compras_id as string | null, itens: Number(row.itens || 0), saldoValor: Number(row.saldo_valor || 0), saldoQuantidade: Number(row.saldo_quantidade || 0), quantidadeContratada: Number(row.quantidade_contratada || 0), criticos: Number(row.criticos || 0) }))
  return { ...rawPage, rows }
}

export async function loadComprasBalances(municipalityId: string | null, search = '', ataId = '', page = 1, pageSize = 25): Promise<ComprasPageResult<ComprasBalanceItem>> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const parsedAtaId = ataId.trim() ? Number(ataId) : null
  if (parsedAtaId !== null && (!Number.isInteger(parsedAtaId) || parsedAtaId < 1)) throw new Error('Informe um ID de ata válido.')
  const result = await supabase.rpc('compras_onda4_saldos_pagina', { p_page: page, p_page_size: pageSize, p_busca: search.trim() || null, p_ata_id: parsedAtaId })
  if (result.error) throw new Error(result.error.message)
  const envelope = result.data as Record<string, unknown>
  const rawPage = normalizePage<Record<string, unknown>>({ rows: envelope.rows, page: envelope.page, pageSize: envelope.page_size, total: envelope.total, pageCount: envelope.page_count, hasPrevious: envelope.has_previous, hasNext: envelope.has_next }, page, pageSize)
  const rows = rawPage.rows.map((row) => ({ municipio_id: String(row.municipio_id), item_ata_id: Number(row.item_ata_id), ata_id: Number(row.ata_id), descricao: String(row.descricao || ''), quantidade_contratada: Number(row.quantidade_contratada || 0), saldo_quantidade: Number(row.saldo_quantidade || 0), saldo_valor: Number(row.saldo_valor || 0), quantidade_reservada: Number(row.quantidade_reservada || 0), quantidade_utilizavel: Number(row.quantidade_utilizavel || 0) }))
  return { ...rawPage, rows }
}

export async function loadComprasOrders(municipalityId: string | null, search = '', status = '', page = 1, pageSize = 25, pendingOnly = false): Promise<ComprasPageResult<ComprasOrder>> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const safePage = Math.max(1, Math.trunc(page))
  const safePageSize = Math.max(1, Math.min(100, Math.trunc(pageSize)))
  let query = supabase.from('compras_vw_pedidos_entregas').select('municipio_id,pedido_id,numero_pedido,status,status_aprovacao,data_solicitacao,quantidade_solicitada,quantidade_entregue,quantidade_pendente,entregas_registradas', { count: 'exact' }).eq('municipio_id', municipalityId).order('data_solicitacao', { ascending: false }).range((safePage - 1) * safePageSize, safePage * safePageSize - 1)
  if (status) query = query.eq('status', status)
  if (search.trim()) query = query.ilike('numero_pedido', `%${search.trim()}%`)
  if (pendingOnly) query = query.gt('quantidade_pendente', 0)
  const result = await query
  if (result.error) throw new Error(result.error.message)
  const total = result.count || 0
  const pageCount = Math.max(1, Math.ceil(total / safePageSize))
  return { rows: (result.data || []) as ComprasOrder[], page: safePage, pageSize: safePageSize, total, pageCount, hasPrevious: safePage > 1, hasNext: safePage < pageCount }
}

export async function loadComprasContractExecutions(municipalityId: string | null, search = '', page = 1, pageSize = 25): Promise<ComprasPageResult<ComprasContractExecution>> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const safePage = Math.max(1, Math.trunc(page))
  const safePageSize = Math.max(1, Math.min(100, Math.trunc(pageSize)))
  let query = supabase.from('compras_execucoes_contratuais').select('id,contrato_id,tipo,status,ocorrido_em,descricao,quantidade,unidade_medida,empenho_numero,pagamento_status,valor_anterior,valor_novo', { count: 'exact' }).order('ocorrido_em', { ascending: false }).range((safePage - 1) * safePageSize, safePage * safePageSize - 1)
  query = query.eq('municipio_id', municipalityId)
  if (search.trim()) {
    const term = search.trim().replace(/[,%()"\\]/g, ' ')
    query = query.or(`descricao.ilike.%${term}%,empenho_numero.ilike.%${term}%`)
  }
  const result = await query
  if (result.error) throw new Error(result.error.message)
  const total = result.count || 0
  const pageCount = Math.max(1, Math.ceil(total / safePageSize))
  return { rows: (result.data || []) as ComprasContractExecution[], page: safePage, pageSize: safePageSize, total, pageCount, hasPrevious: safePage > 1, hasNext: safePage < pageCount }
}

export async function loadComprasOrderDetail(
  municipalityId: string | null,
  pedidoId: number,
  pages: Partial<Record<'items' | 'events' | 'deliveries' | 'occurrences', number>> = {},
  pageSize = 25,
): Promise<ComprasOrderDetail> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  const safePageSize = Math.max(1, Math.min(100, Math.trunc(pageSize)))
  const page = (key: keyof typeof pages) => Math.max(1, Math.trunc(pages[key] || 1))
  let orderQuery = supabase.from('pedidos').select('id,municipio_id,numero_pedido,numero_requisicao,ata_id,status,status_aprovacao,data_solicitacao,data_prevista_entrega,observacoes,justificativa,local_entrega,valor_total,unidade_id,unidade_organizacional_id,data_aprovacao,observacao_aprovacao,created_at,updated_at').eq('id', pedidoId)
  const itemsQuery = supabase.from('itens_pedido').select('id,item_ata_id,lote_numero,quantidade_solicitada,valor_unitario,valor_total', { count: 'exact' }).eq('pedido_id', pedidoId).order('id', { ascending: true }).range((page('items') - 1) * safePageSize, page('items') * safePageSize - 1)
  const eventsQuery = supabase.from('pedidos_eventos').select('id,evento,status_anterior,status_novo,justificativa,ocorrido_em,metadados', { count: 'exact' }).eq('pedido_id', pedidoId).order('ocorrido_em', { ascending: false }).order('id', { ascending: false }).range((page('events') - 1) * safePageSize, page('events') * safePageSize - 1)
  const deliveriesQuery = supabase.from('pedidos_entregas').select('id,numero,data_entrega,tipo,documento_referencia,observacao', { count: 'exact' }).eq('pedido_id', pedidoId).order('numero', { ascending: false }).range((page('deliveries') - 1) * safePageSize, page('deliveries') * safePageSize - 1)
  const occurrencesQuery = supabase.from('pedidos_ocorrencias').select('id,tipo,severidade,descricao,resolvida,bloqueante,resolucao,created_at', { count: 'exact' }).eq('pedido_id', pedidoId).order('created_at', { ascending: false }).order('id', { ascending: false }).range((page('occurrences') - 1) * safePageSize, page('occurrences') * safePageSize - 1)
  const reservationsQuery = supabase.from('pedidos_reservas').select('id,item_pedido_id,item_ata_id,quantidade,valor,status,criada_em,liberada_em,motivo_liberacao').eq('pedido_id', pedidoId).order('criada_em', { ascending: false }).limit(100)
  const returnsQuery = supabase.from('pedidos_devolucoes').select('id,status,justificativa,resposta_justificativa,criado_em,pedidos_devolucoes_itens(item_pedido_id,quantidade_original,quantidade_sugerida)').eq('pedido_id', pedidoId).order('criado_em', { ascending: false }).limit(20)
  const refundsQuery = supabase.from('pedidos_estornos').select('id,status,justificativa,solicitado_em,decidido_em,observacao_decisao,pedidos_estornos_itens(item_pedido_id,item_ata_id,quantidade,valor_unitario,valor_total)').eq('pedido_id', pedidoId).order('solicitado_em', { ascending: false }).limit(20)
  const deliveryItemsQuery = supabase.from('pedidos_entregas_itens').select('id,entrega_id,item_pedido_id,quantidade').eq('pedido_id', pedidoId).limit(200)
  if (municipalityId) orderQuery = orderQuery.eq('municipio_id', municipalityId)
  const [order, items, events, deliveries, occurrences, reservations, returns, refunds, deliveryItems] = await Promise.all([orderQuery.limit(1).maybeSingle(), itemsQuery, eventsQuery, deliveriesQuery, occurrencesQuery, reservationsQuery, returnsQuery, refundsQuery, deliveryItemsQuery])
  const failure = [order.error, items.error, events.error, deliveries.error, occurrences.error, reservations.error, returns.error, refunds.error, deliveryItems.error].find(Boolean)
  if (failure) throw new Error(failure.message)
  if (!order.data) throw new Error('Pedido não encontrado ou fora do escopo autorizado.')
  const detailPage = <T,>(result: { data: T[] | null; count: number | null }, requestedPage: number): ComprasDetailPage<T> => {
    const total = result.count || 0
    const pageCount = Math.max(1, Math.ceil(total / safePageSize))
    return { rows: result.data || [], page: requestedPage, pageSize: safePageSize, total, pageCount, hasPrevious: requestedPage > 1, hasNext: requestedPage < pageCount }
  }
  const itemPage = detailPage(items, page('items'))
  const eventPage = detailPage(events, page('events'))
  const deliveryPage = detailPage(deliveries, page('deliveries'))
  const occurrencePage = detailPage(occurrences, page('occurrences'))
  return { ...(order.data as unknown as Omit<ComprasOrderDetail, 'pedido_id' | 'items' | 'events' | 'deliveries' | 'occurrences' | 'pagination' | 'reservations' | 'returns' | 'refunds' | 'deliveryItems'>), pedido_id: Number(order.data.id), data_prevista_entrega: (order.data as { data_prevista_entrega?: string | null }).data_prevista_entrega || null, items: itemPage.rows as ComprasOrderItem[], events: eventPage.rows as ComprasOrderEvent[], deliveries: deliveryPage.rows as ComprasDelivery[], occurrences: occurrencePage.rows as ComprasOccurrence[], reservations: (reservations.data || []) as ComprasReservation[], returns: (returns.data || []).map((row) => ({ ...row, itens: (row as { pedidos_devolucoes_itens?: unknown[] }).pedidos_devolucoes_itens || [] })) as ComprasReturn[], refunds: (refunds.data || []).map((row) => ({ ...row, itens: (row as { pedidos_estornos_itens?: unknown[] }).pedidos_estornos_itens || [] })) as ComprasRefund[], deliveryItems: (deliveryItems.data || []) as ComprasDeliveryItem[], pagination: { items: itemPage, events: eventPage, deliveries: deliveryPage, occurrences: occurrencePage } }
}

export async function executeComprasOrderAction(action: 'enviar' | 'aprovar' | 'rejeitar' | 'cancelar' | 'encerrar', pedidoId: number, justification = '') {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  const rpcByAction = { enviar: 'compras_enviar_pedido_aprovacao', aprovar: 'compras_aprovar_pedido', rejeitar: 'compras_rejeitar_pedido', cancelar: 'compras_cancelar_pedido', encerrar: 'compras_encerrar_pedido_idempotente' } as const
  const rpc = rpcByAction[action]
  const requestId = action === 'encerrar' ? crypto.randomUUID() : undefined
  const args = action === 'rejeitar' ? { p_pedido_id: pedidoId, p_justificativa: justification } : action === 'cancelar' ? { p_pedido_id: pedidoId, p_justificativa: justification } : action === 'encerrar' ? { p_pedido_id: pedidoId, p_observacao: justification, p_request_id: requestId } : { p_pedido_id: pedidoId }
  const result = await supabase.rpc(rpc, args)
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export async function executeComprasDelivery(pedidoId: number, items: { item_pedido_id: number; quantidade: number; observacao?: string }[], tipo: 'PARCIAL' | 'FINAL', dataEntrega: string, documento: string, observacao: string) {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  const result = await supabase.rpc('compras_registrar_entrega_idempotente', { p_pedido_id: pedidoId, p_itens: items, p_tipo: tipo, p_data_entrega: dataEntrega, p_documento: documento || null, p_observacao: observacao || null, p_ocorrencia: null, p_request_id: crypto.randomUUID() })
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export async function executeComprasOccurrence(pedidoId: number, tipo: string, descricao: string, severidade: string, entregaId: string | null) {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  const result = await supabase.rpc('compras_registrar_ocorrencia', { p_pedido_id: pedidoId, p_tipo: tipo, p_descricao: descricao, p_severidade: severidade, p_entrega_id: entregaId })
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export async function loadComprasReports(municipalityId: string | null): Promise<ComprasReportData> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const client = supabase
  const executionCountQuery = () => client.from('compras_execucoes_contratuais').select('id', { count: 'exact', head: true }).eq('municipio_id', municipalityId)
  const [result, executionEvents, eventsWithCommitment, paidEvents] = await Promise.all([
    client.rpc('compras_onda4_resumo'),
    executionCountQuery(),
    executionCountQuery().not('empenho_numero', 'is', null),
    executionCountQuery().or('pagamento_status.ilike.%pago%,pagamento_status.ilike.%liquidado%'),
  ])
  const failure = [result.error, executionEvents.error, eventsWithCommitment.error, paidEvents.error].find(Boolean)
  if (failure) throw new Error(failure.message)
  const payload = result.data as Record<string, unknown>
  const report = payload.reports as Record<string, unknown>
  const contratos = report.contratos as Record<string, unknown>
  const saldos = report.saldos as Record<string, unknown>
  const pedidos = report.pedidos as Record<string, unknown>
  const entregas = report.entregas as Record<string, unknown>
  const consumo = (Array.isArray(report.consumo) ? report.consumo : []).map((value) => {
    const row = value as Record<string, unknown>
    return { descricao: String(row.descricao || ''), consumida: Number(row.consumida || 0), contratada: Number(row.contratada || 0), percentual: Number(row.percentual || 0) }
  })
  const porSituacao = (Array.isArray(pedidos.porSituacao) ? pedidos.porSituacao : []).map((value) => {
    const row = value as Record<string, unknown>
    return { label: String(row.label || 'SEM_SITUACAO'), total: Number(row.total || 0) }
  })
  return {
    contratos: { total: Number(contratos.total || 0), vigentes: Number(contratos.vigentes || 0), proximosVencimento: Number(contratos.proximosVencimento || 0) },
    saldos: { itens: Number(saldos.itens || 0), criticos: Number(saldos.criticos || 0), valorDisponivel: Number(saldos.valorDisponivel || 0), percentualDisponivel: Number(saldos.percentualDisponivel || 0) },
    pedidos: { total: Number(pedidos.total || 0), pendentesEntrega: Number(pedidos.pendentesEntrega || 0), aguardandoDecisao: Number(pedidos.aguardandoDecisao || 0), porSituacao },
    entregas: { pendentes: Number(entregas.pendentes || 0), quantidadePendente: Number(entregas.quantidadePendente || 0) },
    consumo,
    execucao: { eventos: executionEvents.count || 0, comEmpenho: eventsWithCommitment.count || 0, pagos: paidEvents.count || 0 },
  }
}

export function isCriticalBalance(item: Pick<ComprasBalanceItem, 'quantidade_contratada' | 'saldo_quantidade' | 'quantidade_utilizavel'>) {
  const available = Number(item.quantidade_utilizavel ?? item.saldo_quantidade ?? 0)
  return available <= 0 || available <= Number(item.quantidade_contratada || 0) * 0.1
}

export async function loadComprasReportPage(municipalityId: string | null, report: string, filters: { from?: string; to?: string; ataId?: string; orgaoId?: string }, offset = 0, limit = 100): Promise<ComprasReportPage> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const ataId = filters.ataId?.trim() ? Number(filters.ataId) : null
  const orgaoId = filters.orgaoId?.trim() ? Number(filters.orgaoId) : null
  if (ataId !== null && (!Number.isInteger(ataId) || ataId < 1)) throw new Error('Informe um ID de ata válido.')
  if (orgaoId !== null && (!Number.isInteger(orgaoId) || orgaoId < 1)) throw new Error('Informe um ID de órgão válido.')
  const result = await supabase.rpc('compras_relatorio_pagina', { p_relatorio: report, p_periodo_inicio: filters.from || null, p_periodo_fim: filters.to || null, p_ata_id: ataId, p_orgao_id: orgaoId, p_offset: Math.max(0, offset), p_limite: Math.min(100, Math.max(1, limit)) })
  if (result.error) throw new Error(result.error.message)
  const envelope = result.data as Record<string, unknown>
  return { report, rows: (Array.isArray(envelope.linhas) ? envelope.linhas : []) as Record<string, unknown>[], total: Number(envelope.total_linhas || 0), offset: Number(envelope.offset_aplicado || 0), limit: Number(envelope.limite_aplicado || limit), truncated: Boolean(envelope.truncado), summary: (Array.isArray(envelope.resumo) ? envelope.resumo : []) as Record<string, unknown>[] }
}

export async function loadComprasReportCatalog(municipalityId: string | null): Promise<{ id: string; title: string }[]> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const result = await supabase.rpc('compras_relatorios_catalogo')
  if (result.error) throw new Error(result.error.message)
  const payload = result.data as { relatorios?: unknown[] }
  return (payload.relatorios || []).map((item) => { const row = item as Record<string, unknown>; return { id: String(row.id || ''), title: String(row.titulo || row.title || row.id || '') } }).filter((item) => item.id)
}

export async function loadComprasAlertPage(municipalityId: string | null, category: ComprasAlertCategory, page = 1, pageSize = 25): Promise<ComprasPageResult<ComprasAlert>> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const safePage = Math.max(1, Math.trunc(page))
  const safePageSize = Math.min(100, Math.max(1, Math.trunc(pageSize)))
  const from = (safePage - 1) * safePageSize
  const to = safePage * safePageSize - 1
  if (category === 'saldo') {
    const result = await supabase.from('itens_ata').select('id,ata_id,descricao,saldo_quantidade,quantidade_contratada', { count: 'exact' }).eq('municipio_id', municipalityId).lte('saldo_quantidade', 0).order('id').range(from, to)
    if (result.error) throw new Error(result.error.message)
    const total = result.count || 0
    return { rows: (result.data || []).map((row) => ({ id: `saldo-${row.id}`, category, title: `Item ${row.id} · ata ${row.ata_id}`, detail: `${row.descricao || 'Item sem descrição'} · saldo ${row.saldo_quantidade} de ${row.quantidade_contratada} contratado`, severity: 'ALTA', date: null, pedidoId: null, occurrenceId: null })), page: safePage, pageSize: safePageSize, total, pageCount: Math.max(1, Math.ceil(total / safePageSize)), hasPrevious: safePage > 1, hasNext: safePage < Math.max(1, Math.ceil(total / safePageSize)) }
  }
  if (category === 'ocorrencia') {
    const result = await supabase.from('pedidos_ocorrencias').select('id,pedido_id,tipo,severidade,descricao,created_at', { count: 'exact' }).eq('municipio_id', municipalityId).eq('resolvida', false).eq('bloqueante', true).order('created_at', { ascending: false }).range(from, to)
    if (result.error) throw new Error(result.error.message)
    const total = result.count || 0
    return { rows: (result.data || []).map((row) => ({ id: `ocorrencia-${row.id}`, category, title: `${row.tipo} · pedido ${row.pedido_id}`, detail: row.descricao, severity: row.severidade, date: row.created_at, pedidoId: row.pedido_id, occurrenceId: row.id })), page: safePage, pageSize: safePageSize, total, pageCount: Math.max(1, Math.ceil(total / safePageSize)), hasPrevious: safePage > 1, hasNext: safePage < Math.max(1, Math.ceil(total / safePageSize)) }
  }
  const result = await supabase.from('pedidos').select('id,numero_pedido,data_prevista_entrega,status_aprovacao,estado_fluxo', { count: 'exact' }).eq('municipio_id', municipalityId).not('data_prevista_entrega', 'is', null).lt('data_prevista_entrega', new Date().toISOString().slice(0, 10)).not('status_aprovacao', 'in', '(ENCERRADO,CANCELADO,REJEITADO)').order('data_prevista_entrega').range(from, to)
  if (result.error) throw new Error(result.error.message)
  const total = result.count || 0
  return { rows: (result.data || []).map((row) => ({ id: `atraso-${row.id}`, category, title: `Pedido ${row.numero_pedido || row.id}`, detail: `Previsão vencida em ${row.data_prevista_entrega} · estado ${row.estado_fluxo || row.status_aprovacao || 'não informado'}`, severity: 'ALTA', date: row.data_prevista_entrega, pedidoId: row.id, occurrenceId: null })), page: safePage, pageSize: safePageSize, total, pageCount: Math.max(1, Math.ceil(total / safePageSize)), hasPrevious: safePage > 1, hasNext: safePage < Math.max(1, Math.ceil(total / safePageSize)) }
}

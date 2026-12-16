import { supabase } from '../../lib/supabase'

type RpcResult = { data: unknown; error: { message: string } | null }
function client() { if (!supabase) throw new Error('O serviço de dados não está configurado.'); return supabase }
function requestId() { return crypto.randomUUID() }
async function call(name: string, args: Record<string, unknown>) { const result = await client().rpc(name, args) as RpcResult; if (result.error) throw new Error(result.error.message); return result.data }

export type OrderJourneyAta = { id: number; numero: string; objeto: string | null; fornecedorId: number | null }
export type OrderJourneySupplier = { id: number; name: string; cnpj: string }
export type OrderJourneyUnit = { id: string; name: string; sigla: string | null; legacyOrgaoId: number | null }
export type OrderJourneyOrgUnit = { id: string; name: string; code: string }
export type OrderJourneyItem = { id: number; ataId: number; description: string; unit: string; unitPrice: number; balance: number; lot: string | null }
export type OrderJourneyOptions = { atas: OrderJourneyAta[]; fornecedores: OrderJourneySupplier[]; unidades: OrderJourneyUnit[]; unidadesOrganizacionais: OrderJourneyOrgUnit[]; itens: OrderJourneyItem[] }

export async function loadOrderJourneyOptions(municipalityId: string | null, ataId?: number): Promise<OrderJourneyOptions> {
  if (!municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')
  const db = client()
  let itemQuery = db.from('itens_ata').select('id,ata_id,descricao,unidade_medida,valor_unitario,saldo_quantidade,lote_numero').eq('municipio_id', municipalityId).eq('situacao', 'DISPONIVEL').order('descricao').limit(500)
  if (ataId) itemQuery = itemQuery.eq('ata_id', ataId)
  const [atas, fornecedores, unidades, orgUnits, itens] = await Promise.all([
    db.from('atas').select('id,numero_ata,objeto,fornecedor_id').eq('municipio_id', municipalityId).in('situacao', ['ATIVA', 'PROXIMA']).order('numero_ata').limit(200),
    db.from('fornecedores').select('id,razao_social,nome_fantasia,cnpj').eq('municipio_id', municipalityId).eq('ativo', true).order('razao_social').limit(500),
    db.from('unidades_municipais').select('id,nome,sigla,legacy_orgao_id').eq('municipio_id', municipalityId).eq('ativo', true).order('nome').limit(200),
    db.from('unidades_organizacionais').select('id,nome,codigo').eq('municipio_id', municipalityId).eq('ativo', true).order('ordem').order('nome').limit(300),
    itemQuery,
  ])
  const failure = [atas.error, fornecedores.error, unidades.error, orgUnits.error, itens.error].find(Boolean)
  if (failure) throw new Error(failure.message)
  return {
    atas: (atas.data || []).map((row) => ({ id: row.id, numero: row.numero_ata, objeto: row.objeto, fornecedorId: row.fornecedor_id })),
    fornecedores: (fornecedores.data || []).map((row) => ({ id: row.id, name: row.nome_fantasia || row.razao_social, cnpj: row.cnpj })),
    unidades: (unidades.data || []).map((row) => ({ id: row.id, name: row.nome, sigla: row.sigla, legacyOrgaoId: row.legacy_orgao_id })),
    unidadesOrganizacionais: (orgUnits.data || []).map((row) => ({ id: row.id, name: row.nome, code: row.codigo })),
    itens: (itens.data || []).map((row) => ({ id: row.id, ataId: row.ata_id, description: row.descricao, unit: row.unidade_medida, unitPrice: Number(row.valor_unitario), balance: Number(row.saldo_quantidade), lot: row.lote_numero })),
  }
}

export function createDraftOrder(input: { number: string; ataId: number; orgaoId: number; fornecedorId: number; requestDate: string; unitId: string; orgUnitId: string; items: { item_ata_id: number; quantidade: number; lote_numero?: string | null }[]; requestNumber?: string; notes?: string; justification?: string; deliveryLocation?: string }) {
  return call('compras_criar_pedido_rascunho_com_itens', { p_numero_pedido: input.number, p_ata_id: input.ataId, p_orgao_solicitante_id: input.orgaoId, p_fornecedor_id: input.fornecedorId, p_data_solicitacao: input.requestDate, p_unidade_id: input.unitId, p_unidade_organizacional_id: input.orgUnitId, p_itens: input.items, p_numero_requisicao: input.requestNumber || null, p_observacoes: input.notes || null, p_justificativa: input.justification || null, p_local_entrega: input.deliveryLocation || null })
}
export function replaceDraftItems(pedidoId: number, items: { item_ata_id: number; quantidade: number; lote_numero?: string | null }[]) { return call('compras_substituir_itens_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items }) }
export function adjustBalance(itemAtaId: number, newBalance: number, justification: string) { return call('gestao_atas_ajustar_saldo_idempotente', { p_request_id: requestId(), p_item_ata_id: itemAtaId, p_saldo_novo: newBalance, p_justificativa: justification }) }
export function releaseReservation(reservationId: string, reason: string) { return call('compras_liberar_reserva_idempotente', { p_request_id: requestId(), p_reserva_id: reservationId, p_motivo: reason }) }
export function returnOrder(pedidoId: number, items: unknown[], justification: string) { return call('compras_devolver_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items, p_justificativa: justification }) }
export function answerReturn(pedidoId: number, accept: boolean, justification: string) { return call('compras_responder_devolucao_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_aceitar: accept, p_justificativa: justification }) }
export function requestRefund(pedidoId: number, items: unknown[], justification: string) { return call('compras_solicitar_estorno_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items, p_justificativa: justification }) }
export function decideRefund(estornoId: number, approve: boolean, observation: string) { return call('compras_aprovar_estorno_idempotente', { p_request_id: requestId(), p_estorno_id: estornoId, p_aprovar: approve, p_observacao: observation }) }
export function adjustOrderItems(pedidoId: number, items: unknown[], justification: string) { return call('compras_ajustar_itens_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items, p_justificativa: justification }) }
export function replaceOrderItems(pedidoId: number, items: unknown[]) { return call('compras_substituir_itens_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items }) }
export function reconcileConsumption(pedidoId: number, entries: unknown[], observation: string, consumptionDate: string) { return call('compras_conciliar_consumo_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_lancamentos: entries, p_observacao: observation, p_data_consumo: consumptionDate }) }
export function updateExpectedDelivery(pedidoId: number, date: string) { return call('compras_atualizar_data_prevista_entrega', { p_pedido_id: pedidoId, p_data_prevista_entrega: date }) }
export function resolveOccurrence(occurrenceId: number, resolution: string) { return call('compras_resolver_ocorrencia', { p_ocorrencia_id: occurrenceId, p_resolucao: resolution }) }
export function startAuditedExport(input: { report: string; format: 'CSV' | 'PDF'; from: string | null; to: string | null; filters: Record<string, unknown>; count: number }) { const requestId = requestIdValue(); return call('compras_iniciar_exportacao_auditada', { p_tipo_relatorio: input.report, p_formato: input.format, p_periodo_inicio: input.from, p_periodo_fim: input.to, p_filtros: input.filters, p_quantidade_registros: input.count, p_correlacao_id: requestId, p_request_id: requestId }).then((result) => ({ result, requestId })) }
export function finishAuditedExport(requestId: string, status: 'CONCLUIDA' | 'FALHOU') { return call('compras_finalizar_exportacao_auditada', { p_request_id: requestId, p_status: status }) }
export function markAlertRead(alertId: string) { return call('compras_marcar_alerta_lida', { p_alerta_id: alertId }) }
export function resolveAlert(alertId: string, observation: string) { return call('compras_resolver_alerta', { p_alerta_id: alertId, p_observacao: observation }) }

function requestIdValue() { return crypto.randomUUID() }

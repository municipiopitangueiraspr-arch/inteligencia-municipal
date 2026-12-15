import { supabase } from '../../lib/supabase'

type RpcResult = { data: unknown; error: { message: string } | null }

function client() {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  return supabase
}

function requestId() {
  return crypto.randomUUID()
}

async function call(name: string, args: Record<string, unknown>) {
  const result = await client().rpc(name, args) as RpcResult
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export function adjustBalance(itemAtaId: number, newBalance: number, justification: string) {
  return call('gestao_atas_ajustar_saldo_idempotente', { p_request_id: requestId(), p_item_ata_id: itemAtaId, p_saldo_novo: newBalance, p_justificativa: justification })
}

export function releaseReservation(reservationId: string, reason: string) {
  return call('compras_liberar_reserva_idempotente', { p_request_id: requestId(), p_reserva_id: reservationId, p_motivo: reason })
}

export function returnOrder(pedidoId: number, items: unknown[], justification: string) {
  return call('compras_devolver_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items, p_justificativa: justification })
}

export function answerReturn(pedidoId: number, accept: boolean, justification: string) {
  return call('compras_responder_devolucao_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_aceitar: accept, p_justificativa: justification })
}

export function requestRefund(pedidoId: number, items: unknown[], justification: string) {
  return call('compras_solicitar_estorno_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items, p_justificativa: justification })
}

export function decideRefund(estornoId: number, approve: boolean, observation: string) {
  return call('compras_aprovar_estorno_idempotente', { p_request_id: requestId(), p_estorno_id: estornoId, p_aprovar: approve, p_observacao: observation })
}

export function adjustOrderItems(pedidoId: number, items: unknown[], justification: string) {
  return call('compras_ajustar_itens_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items, p_justificativa: justification })
}

export function replaceOrderItems(pedidoId: number, items: unknown[]) {
  return call('compras_substituir_itens_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_itens: items })
}

export function reconcileConsumption(pedidoId: number, entries: unknown[], observation: string, consumptionDate: string) {
  return call('compras_conciliar_consumo_pedido_idempotente', { p_request_id: requestId(), p_pedido_id: pedidoId, p_lancamentos: entries, p_observacao: observation, p_data_consumo: consumptionDate })
}

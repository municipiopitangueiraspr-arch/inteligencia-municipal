import { useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import { answerReturn, decideRefund, reconcileConsumption, releaseReservation, resolveOccurrence, updateExpectedDelivery } from './comprasWriteService'
import type { ComprasOrderDetail, ComprasOccurrence, ComprasRefund, ComprasReservation } from './comprasReadService'
import { newJourneyContext } from './journeys/journeyTypes'
import { transitionJourney } from './journeys/journeyMachine'
import { saveJourney } from './journeys/journeyStore'

type Kind = 'occurrence' | 'expected-date' | 'reservation' | 'return-response' | 'refund-decision' | 'consumption'
type Props = { kind: Kind; detail: ComprasOrderDetail; occurrence?: ComprasOccurrence; reservation?: ComprasReservation; refund?: ComprasRefund; onDone: () => void; onCancel: () => void }

export function OrderOperationalJourneyPanel({ kind, detail, occurrence, reservation, refund, onDone, onCancel }: Props) {
  const [step, setStep] = useState<1 | 2>(1)
  const [text, setText] = useState('')
  const [choice, setChoice] = useState(true)
  const [date, setDate] = useState(detail.data_prevista_entrega || '')
  const [quantities, setQuantities] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const title = { occurrence: 'Resolver ocorrência', 'expected-date': 'Atualizar previsão de entrega', reservation: 'Liberar reserva', 'return-response': 'Responder devolução', 'refund-decision': 'Decidir estorno', consumption: 'Conciliar consumo' }[kind]
  const description = { occurrence: occurrence?.descricao || 'Ocorrência selecionada', 'expected-date': `Data atual: ${detail.data_prevista_entrega || 'não informada'}`, reservation: `Reserva ${reservation?.id || ''} · item ${reservation?.item_pedido_id || ''}`, 'return-response': 'Responder à devolução pendente do pedido', 'refund-decision': `Estorno ${refund?.id || ''} · ${refund?.justificativa || ''}`, consumption: 'Lançar o consumo efetivamente recebido' }[kind]
  const operationType = `compras.pedidos.${kind === 'expected-date' ? 'atualizar_previsao_entrega' : kind === 'reservation' ? 'liberar_reserva' : kind === 'return-response' ? 'responder_devolucao' : kind === 'refund-decision' ? 'decidir_estorno' : kind === 'consumption' ? 'conciliar_consumo' : 'resolver_ocorrencia'}`
  function entries() { return detail.items.map((item) => { const quantity = Number(quantities[item.id] || 0); const delivery = detail.deliveryItems.find((candidate) => candidate.item_pedido_id === item.id); return quantity > 0 && delivery ? { item_pedido_id: item.id, entrega_item_id: delivery.id, quantidade: quantity } : null }).filter(Boolean) }
  function validate() {
    if (kind === 'expected-date' && (!date || date < new Date().toISOString().slice(0, 10))) return 'Informe uma data prevista válida, hoje ou futura.'
    if (kind === 'consumption' && !entries().length) return 'Informe o consumo de pelo menos um item que possua entrega registrada.'
    if (kind !== 'expected-date' && kind !== 'consumption' && text.trim().length < 5) return 'Informe uma justificativa ou observação com pelo menos 5 caracteres.'
    return ''
  }
  async function submit() {
    const message = validate(); if (message) { setError(message); return }
    const data = { kind, text: text.trim(), choice, date, entries: entries(), occurrenceId: occurrence?.id, reservationId: reservation?.id, refundId: refund?.id }
    const context = newJourneyContext({ type: operationType, origin: 'compras.pedido.detalhe', step: 'confirmacao', ids: { pedidoId: detail.pedido_id, occurrenceId: occurrence?.id || null, reservationId: reservation?.id || null, refundId: refund?.id || null }, data })
    setSaving(true); setError('')
    try {
      const awaiting = transitionJourney(context, { type: 'request_confirmation', step: 'confirmacao' }); await saveJourney(awaiting)
      const confirmed = transitionJourney(awaiting, { type: 'confirm' }); await saveJourney(confirmed)
      let result: unknown
      if (kind === 'occurrence' && occurrence) result = await resolveOccurrence(occurrence.id, text.trim())
      if (kind === 'expected-date') result = await updateExpectedDelivery(detail.pedido_id, date)
      if (kind === 'reservation' && reservation) result = await releaseReservation(reservation.id, text.trim())
      if (kind === 'return-response') result = await answerReturn(detail.pedido_id, choice, text.trim())
      if (kind === 'refund-decision' && refund) result = await decideRefund(refund.id, choice, text.trim())
      if (kind === 'consumption') result = await reconcileConsumption(detail.pedido_id, entries(), text.trim(), new Date().toISOString().slice(0, 10))
      await saveJourney(transitionJourney(confirmed, { type: 'complete', step: 'resultado', data: { result } })); onDone()
    } catch (reason) { const message = reason instanceof Error ? reason.message : 'O backend recusou a operação.'; try { await saveJourney(transitionJourney(context, { type: 'fail', error: { message, nextAction: 'Revise os dados e tente novamente.' } })) } catch { /* preserva o erro */ }; setError(message) } finally { setSaving(false) }
  }
  const textLabel = kind === 'occurrence' ? 'Resolução' : kind === 'reservation' ? 'Motivo da liberação' : kind === 'return-response' ? 'Justificativa da resposta' : kind === 'refund-decision' ? 'Observação da decisão' : 'Observação'
  return <section className="compras-detail-panel"><div className="compras-detail-heading"><div><span className="compras-kicker">JORNADA OPERACIONAL</span><h3>{title}</h3><p>{description} · etapa {step} de 2.</p></div><button type="button" className="compras-secondary-button" onClick={onCancel}><ArrowLeft size={14} /> Cancelar</button></div><div className="compras-readonly-note"><ShieldCheck size={15} /><span>O backend continua responsável por escopo, estado, concorrência, quantidades e auditoria.</span></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{step === 1 && <div className="compras-operation-card"><h3>Coleta e validação</h3>{kind === 'expected-date' && <label><span>Nova data prevista</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>}{kind === 'return-response' && <label><span>Resposta</span><select value={choice ? 'accept' : 'contest'} onChange={(event) => setChoice(event.target.value === 'accept')}><option value="accept">Aceitar devolução e aplicar ajustes</option><option value="contest">Contestar devolução</option></select></label>}{kind === 'refund-decision' && <label><span>Decisão</span><select value={choice ? 'approve' : 'reject'} onChange={(event) => setChoice(event.target.value === 'approve')}><option value="approve">Aprovar estorno</option><option value="reject">Rejeitar estorno</option></select></label>}{kind === 'consumption' && <div className="compras-operation-grid">{detail.items.map((item) => <label key={item.id}><span>Item {item.item_ata_id} · recebido {detail.deliveryItems.filter((delivery) => delivery.item_pedido_id === item.id).reduce((sum, delivery) => sum + Number(delivery.quantidade), 0)}</span><input type="number" min="0" step="any" value={quantities[item.id] || ''} onChange={(event) => setQuantities((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Quantidade consumida" /></label>)}</div>}{kind !== 'expected-date' && kind !== 'consumption' && <label><span>{textLabel}</span><textarea rows={4} value={text} onChange={(event) => setText(event.target.value)} placeholder="Informe os fatos e a próxima ação…" /></label>}{kind === 'consumption' && <label><span>Observação</span><textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="Contextualize o consumo conciliado…" /></label>}<div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={onCancel}>Voltar</button><button type="button" className="compras-secondary-button primary" onClick={() => { const message = validate(); if (message) setError(message); else { setError(''); setStep(2) } }}>Revisar resumo</button></div></div>}{step === 2 && <div className="compras-operation-card"><h3>Resumo e confirmação explícita</h3><p><strong>{title}</strong> · pedido {detail.numero_pedido || detail.pedido_id}</p><p>{description}</p>{kind === 'expected-date' && <p>Data: <strong>{date}</strong></p>}{kind === 'return-response' && <p>Resposta: <strong>{choice ? 'Aceitar' : 'Contestar'}</strong></p>}{kind === 'refund-decision' && <p>Decisão: <strong>{choice ? 'Aprovar' : 'Rejeitar'}</strong></p>}{kind === 'consumption' && <p>Lançamentos: <strong>{entries().length}</strong> · data: hoje</p>}{text && <blockquote>{text}</blockquote>}<div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={() => setStep(1)}>Voltar e revisar</button><button type="button" className="compras-secondary-button primary" onClick={() => void submit()} disabled={saving}>{saving ? <RefreshCw className="compras-spin" size={14} /> : <CheckCircle2 size={14} />} {saving ? 'Processando…' : 'Confirmar e executar'}</button></div></div>}</section>
}

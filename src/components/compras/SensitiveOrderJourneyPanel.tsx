import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import { requestRefund, returnOrder } from './comprasWriteService'
import { saveJourney } from './journeys/journeyStore'
import { newJourneyContext, type JourneyContext } from './journeys/journeyTypes'
import { transitionJourney } from './journeys/journeyMachine'
import type { ComprasOrderDetail } from './comprasReadService'

type Kind = 'devolucao' | 'estorno'
type Props = { kind: Kind; detail: ComprasOrderDetail; onDone: () => void; onCancel: () => void }
type ItemDraft = { item_pedido_id: number; quantidade: number }

export function SensitiveOrderJourneyPanel({ kind, detail, onDone, onCancel }: Props) {
  const [items, setItems] = useState<ItemDraft[]>(() => detail.items.map((item) => ({ item_pedido_id: item.id, quantidade: Number(item.quantidade_solicitada || 0) })))
  const [justification, setJustification] = useState('')
  const [step, setStep] = useState<1 | 2>(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [journey, setJourney] = useState<JourneyContext | null>(null)
  const title = kind === 'devolucao' ? 'Solicitar devolução material' : 'Solicitar estorno'

  const selectedItems = useMemo(() => items.filter((item) => Number.isFinite(item.quantidade) && item.quantidade > 0), [items])
  const estimatedValue = useMemo(() => selectedItems.reduce((sum, selected) => {
    const source = detail.items.find((item) => item.id === selected.item_pedido_id)
    return sum + selected.quantidade * Number(source?.valor_unitario || 0)
  }, 0), [detail.items, selectedItems])

  function updateItem(index: number, value: string) {
    const quantidade = Number(value)
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantidade: Number.isFinite(quantidade) ? quantidade : 0 } : item))
  }

  function validate() {
    if (!selectedItems.length) return 'Selecione ao menos um item com quantidade positiva.'
    if (selectedItems.some((selected) => selected.quantidade > Number(detail.items.find((item) => item.id === selected.item_pedido_id)?.quantidade_solicitada || 0))) return 'A quantidade não pode superar o item autorizado no pedido.'
    if (justification.trim().length < 5) return 'Informe uma justificativa com pelo menos 5 caracteres.'
    return ''
  }

  async function submit() {
    const message = validate()
    if (message) { setError(message); return }
    const context = journey || newJourneyContext({
      type: `compras.pedidos.${kind === 'devolucao' ? 'solicitar_devolucao' : 'solicitar_estorno'}`,
      origin: 'compras.pedido.detalhe',
      step: 'confirmacao',
      ids: { pedidoId: detail.pedido_id },
      data: { items: selectedItems, justification: justification.trim(), estimatedValue },
    })
    setSaving(true); setError('')
    try {
      const awaiting = transitionJourney(context, { type: 'request_confirmation', step: 'confirmacao', data: { items: selectedItems, justification: justification.trim(), estimatedValue } })
      setJourney(await saveJourney(awaiting))
      const confirmed = transitionJourney(awaiting, { type: 'confirm' })
      setJourney(await saveJourney(confirmed))
      const result = kind === 'devolucao'
        ? await returnOrder(detail.pedido_id, selectedItems, justification.trim())
        : await requestRefund(detail.pedido_id, selectedItems, justification.trim())
      const completed = transitionJourney(confirmed, { type: 'complete', step: 'resultado', data: { result } })
      await saveJourney(completed)
      onDone()
    } catch (reason) {
      const detailMessage = reason instanceof Error ? reason.message : `Não foi possível ${kind === 'devolucao' ? 'solicitar a devolução' : 'solicitar o estorno'}.`
      try { await saveJourney(transitionJourney(context, { type: 'fail', error: { message: detailMessage, nextAction: 'Revise o escopo e tente novamente.' } })) } catch { /* mantém o erro operacional */ }
      setError(detailMessage)
    } finally { setSaving(false) }
  }

  return <section className="compras-detail-panel">
    <div className="compras-detail-heading"><div><span className="compras-kicker">JORNADA SENSÍVEL</span><h3>{title}</h3><p>Etapa {step} de 2 · a operação será auditada pelo backend.</p></div><button className="compras-secondary-button" type="button" onClick={onCancel}><ArrowLeft size={14} /> Cancelar</button></div>
    <div className="compras-readonly-note"><ShieldCheck size={15} /><span>O backend revalida estado, escopo, itens e valores. {kind === 'estorno' ? 'O valor final será recalculado a partir dos itens autorizados.' : 'A devolução não substitui a devolução para ajuste.'}</span></div>
    {error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}
    {step === 1 && <div className="compras-operation-card"><h3>Itens e quantidades</h3>{detail.items.map((item, index) => <label className="compras-operation-grid" key={item.id}><span>Item {item.item_ata_id} · pedido {Number(item.quantidade_solicitada).toLocaleString('pt-BR')} unidade(s)</span><input type="number" min="0" step="any" value={items[index]?.quantidade || 0} onChange={(event) => updateItem(index, event.target.value)} /></label>)}<div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={onCancel}>Voltar</button><button type="button" className="compras-secondary-button primary" onClick={() => { const message = validate(); if (message) setError(message); else { setError(''); setStep(2) } }}>Revisar resumo</button></div></div>}
    {step === 2 && <div className="compras-operation-card"><h3>Justificativa e confirmação</h3><p>{selectedItems.length} item(ns) selecionado(s) · valor estimado {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(estimatedValue)}</p><label className="compras-justification"><span>Justificativa obrigatória</span><textarea rows={4} value={justification} onChange={(event) => setJustification(event.target.value)} placeholder="Explique o motivo da operação…" /></label><div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={() => setStep(1)}>Voltar</button><button type="button" className="compras-secondary-button primary" onClick={() => void submit()} disabled={saving}>{saving ? <RefreshCw className="compras-spin" size={14} /> : <CheckCircle2 size={14} />} {saving ? 'Processando…' : `Confirmar ${kind === 'devolucao' ? 'devolução' : 'estorno'}`}</button></div></div>}
  </section>
}

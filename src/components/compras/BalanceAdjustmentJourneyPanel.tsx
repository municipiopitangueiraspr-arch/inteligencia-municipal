import { useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import { adjustBalance } from './comprasWriteService'
import { saveJourney } from './journeys/journeyStore'
import { newJourneyContext } from './journeys/journeyTypes'
import { transitionJourney } from './journeys/journeyMachine'
import type { ComprasBalanceItem } from './comprasReadService'

type Props = { item: ComprasBalanceItem; onDone: () => void; onCancel: () => void }

export function BalanceAdjustmentJourneyPanel({ item, onDone, onCancel }: Props) {
  const [newBalance, setNewBalance] = useState(String(item.saldo_quantidade))
  const [justification, setJustification] = useState('')
  const [step, setStep] = useState<1 | 2>(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function validate() {
    const value = Number(newBalance)
    if (!Number.isFinite(value) || value < 0) return 'Informe um saldo novo maior ou igual a zero.'
    if (justification.trim().length < 5) return 'Informe uma justificativa com pelo menos 5 caracteres.'
    return ''
  }

  async function submit() {
    const message = validate()
    if (message) { setError(message); return }
    const context = newJourneyContext({ type: 'compras.saldos.ajustar', origin: 'compras.saldos.lista', step: 'confirmacao', ids: { itemAtaId: item.item_ata_id, ataId: item.ata_id }, data: { saldoAnterior: item.saldo_quantidade, saldoNovo: Number(newBalance), justificativa: justification.trim() } })
    setSaving(true); setError('')
    try {
      const awaiting = transitionJourney(context, { type: 'request_confirmation', step: 'confirmacao' })
      await saveJourney(awaiting)
      const confirmed = transitionJourney(awaiting, { type: 'confirm' })
      await saveJourney(confirmed)
      const result = await adjustBalance(item.item_ata_id, Number(newBalance), justification.trim())
      await saveJourney(transitionJourney(confirmed, { type: 'complete', step: 'resultado', data: { result } }))
      onDone()
    } catch (reason) {
      const detailMessage = reason instanceof Error ? reason.message : 'O backend recusou o ajuste de saldo.'
      try { await saveJourney(transitionJourney(context, { type: 'fail', error: { message: detailMessage, nextAction: 'Revise o saldo e tente novamente.' } })) } catch { /* mantém o erro original */ }
      setError(detailMessage)
    } finally { setSaving(false) }
  }

  return <section className="compras-detail-panel"><div className="compras-detail-heading"><div><span className="compras-kicker">JORNADA SENSÍVEL</span><h3>Ajustar saldo do item</h3><p>Etapa {step} de 2 · alteração auditada e protegida por chave de requisição.</p></div><button className="compras-secondary-button" type="button" onClick={onCancel}><ArrowLeft size={14} /> Cancelar</button></div><div className="compras-readonly-note"><ShieldCheck size={15} /><span>O backend revalida concorrência, autorização, reservas e impacto no saldo antes de gravar.</span></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{step === 1 && <div className="compras-operation-card"><h3>Saldo atual e novo saldo</h3><p>Ata {item.ata_id} · item {item.item_ata_id} · {item.descricao}</p><div className="compras-operation-grid"><label><span>Saldo atual</span><input value={item.saldo_quantidade} disabled /></label><label><span>Novo saldo</span><input type="number" min="0" step="any" value={newBalance} onChange={(event) => setNewBalance(event.target.value)} /></label></div><div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={onCancel}>Voltar</button><button type="button" className="compras-secondary-button primary" onClick={() => { const message = validate(); if (message && !message.includes('justificativa')) setError(message); else { setError(''); setStep(2) } }}>Revisar resumo</button></div></div>}{step === 2 && <div className="compras-operation-card"><h3>Justificativa e confirmação</h3><p>Saldo: {Number(item.saldo_quantidade).toLocaleString('pt-BR')} → {Number(newBalance).toLocaleString('pt-BR')}</p><label className="compras-justification"><span>Justificativa obrigatória</span><textarea rows={4} value={justification} onChange={(event) => setJustification(event.target.value)} placeholder="Explique a origem da divergência…" /></label><div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={() => setStep(1)}>Voltar</button><button type="button" className="compras-secondary-button primary" onClick={() => void submit()} disabled={saving}>{saving ? <RefreshCw className="compras-spin" size={14} /> : <CheckCircle2 size={14} />} {saving ? 'Processando…' : 'Confirmar ajuste'}</button></div></div>}</section>
}

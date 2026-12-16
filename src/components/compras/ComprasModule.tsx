import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ClipboardList,
  FileText,
  FileDown,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  RefreshCw,
  Search,
  ShieldCheck,
  Settings2,
  Truck,
} from 'lucide-react'
import type { MunicipalAccessContextValue } from '../../auth/MunicipalAccessContext'
import { loadComprasAuditPage, type ComprasAuditEvent, type ComprasAuditPage } from './comprasGovernanceService'
import {
  loadComprasDashboard,
  loadComprasAtas,
  loadComprasBalances,
  loadComprasContractExecutions,
  loadComprasOrderDetail,
  loadComprasOrders,
  loadComprasReports,
  loadComprasReportCatalog,
  loadComprasReportPage,
  loadComprasAlertPage,
  executeComprasOrderAction,
  executeComprasDelivery,
  executeComprasOccurrence,
  isCriticalBalance,
  resolveComprasAccess,
  type ComprasAtaSummary,
  type ComprasBalanceItem,
  type ComprasContractExecution,
  type ComprasDashboardSummary,
  type ComprasOrderDetail,
  type ComprasReportData,
  type ComprasOrder,
  type ComprasPendingDelivery,
  type ComprasPageResult,
  type ComprasRecentDemand,
  type ComprasAlert,
  type ComprasAlertCategory,
} from './comprasReadService'
import { newJourneyContext } from './journeys/journeyTypes'
import { transitionJourney } from './journeys/journeyMachine'
import { loadActiveJourney, saveJourney } from './journeys/journeyStore'
import type { JourneyContext } from './journeys/journeyTypes'
import { OrderJourneyPanel } from './OrderJourneyPanel'
import { SensitiveOrderJourneyPanel } from './SensitiveOrderJourneyPanel'
import { startAuditedExport, finishAuditedExport, markAlertRead, resolveAlert } from './comprasWriteService'
import { BalanceAdjustmentJourneyPanel } from './BalanceAdjustmentJourneyPanel'
import { OrderOperationalJourneyPanel } from './OrderOperationalJourneyPanel'
import './ComprasModule.css'

type ComprasView = 'overview' | 'atas' | 'demandas' | 'pedidos' | 'aprovacoes' | 'saldos' | 'empenhos' | 'entregas' | 'alertas' | 'relatorios' | 'governanca'
type ComprasProps = { userEmail?: string; accessContext: MunicipalAccessContextValue; onBack: () => void; onLogout: () => void }

type NavItem = { id: ComprasView; label: string; icon: typeof LayoutDashboard; section: string }

const navItems: NavItem[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard, section: 'CENTRO DE DECISÃO' },
  { id: 'atas', label: 'Atas vigentes', icon: FileText, section: 'CATÁLOGO E CONTRATOS' },
  { id: 'saldos', label: 'Saldos e consumo', icon: Boxes, section: 'CATÁLOGO E CONTRATOS' },
  { id: 'demandas', label: 'Minhas demandas', icon: ClipboardList, section: 'OPERAÇÃO' },
  { id: 'pedidos', label: 'Pedidos da secretaria', icon: PackageCheck, section: 'OPERAÇÃO' },
  { id: 'aprovacoes', label: 'Central de aprovações', icon: CheckCircle2, section: 'OPERAÇÃO' },
  { id: 'entregas', label: 'Entregas', icon: Truck, section: 'OPERAÇÃO' },
  { id: 'alertas', label: 'Filas de alertas', icon: Bell, section: 'OPERAÇÃO' },
  { id: 'empenhos', label: 'Controle de empenhos', icon: FileText, section: 'GESTÃO' },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3, section: 'GESTÃO' },
  { id: 'governanca', label: 'Governança', icon: Settings2, section: 'ADMINISTRAÇÃO' },
]

function formatMoney(value: number | null | undefined) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0))
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(value))
}

function statusLabel(value: string | null | undefined) {
  return String(value || 'sem situação').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function ComprasModule({ userEmail, accessContext, onBack, onLogout }: ComprasProps) {
  const [view, setView] = useState<ComprasView>('overview')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<ComprasDashboardSummary | null>(null)
  const [recentDemands, setRecentDemands] = useState<ComprasRecentDemand[]>([])
  const [pendingDeliveries, setPendingDeliveries] = useState<ComprasPendingDelivery[]>([])
  const [activeJourney, setActiveJourney] = useState<JourneyContext | null>(null)
  const [journeyNotice, setJourneyNotice] = useState('')

  const access = useMemo(() => resolveComprasAccess(accessContext), [accessContext])
  const canOperate = access.role === 'admin' || access.role === 'gestor' || access.role === 'operador'
  const visibleNavItems = navItems.filter((item) => item.id !== 'governanca' || access.role === 'admin')

  const loadDashboard = useCallback(async () => {
    setError('')
    try {
      const result = await loadComprasDashboard(access.municipalityId)
      setSummary(result.summary)
      setRecentDemands(result.recentDemands)
      setPendingDeliveries(result.pendingDeliveries)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o painel de compras.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [access.municipalityId])

  useEffect(() => { void loadDashboard() }, [loadDashboard])

  useEffect(() => {
    let mounted = true
    void loadActiveJourney().then((journey) => {
      if (mounted && journey && !['completed', 'cancelled', 'expired'].includes(journey.status)) setActiveJourney(journey)
    }).catch((reason) => {
      if (mounted) setJourneyNotice(reason instanceof Error ? reason.message : 'Não foi possível verificar jornadas em andamento.')
    })
    return () => { mounted = false }
  }, [])

  async function refresh() {
    setRefreshing(true)
    await loadDashboard()
  }

  const initials = (userEmail || 'U').slice(0, 2).toUpperCase()
  const currentLabel = navItems.find((item) => item.id === view)?.label || 'Visão geral'

  return <div className="compras-shell">
    <aside className="compras-sidebar">
      <div className="compras-sidebar-top">
        <button className="compras-back" type="button" onClick={onBack}><ArrowLeft size={16} /> Voltar ao painel</button>
        <div className="compras-brand"><span className="compras-brand-icon"><PackageCheck size={20} /></span><div><strong>Atas, Saldos e Pedidos</strong><small>Administração e Finanças</small></div></div>
      </div>
      {Array.from(new Set(visibleNavItems.map((item) => item.section))).map((section) => <div key={section} className="compras-nav-section"><span>{section}</span><nav>{visibleNavItems.filter((item) => item.section === section).map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`compras-nav-item ${view === id ? 'active' : ''}`} onClick={() => setView(id)}><Icon size={17} />{label}{id === 'pedidos' && (summary?.pedidosPendentes || 0) > 0 && <b>{summary?.pedidosPendentes}</b>}</button>)}</nav></div>)}
      <div className="compras-sidebar-bottom"><div className="compras-user-chip"><span>{initials}</span><div><strong>{userEmail || 'Usuário autenticado'}</strong><small>{statusLabel(access.role)} · {access.scopeLabel}</small></div></div><button className="compras-logout" type="button" onClick={onLogout}><LogOut size={16} /> Sair do sistema</button></div>
    </aside>
    <main className="compras-main">
      <header className="compras-header"><div><span className="compras-kicker">MÓDULO TRANSVERSAL · COMPRAS MUNICIPAIS</span><h1>{currentLabel}</h1><p>{access.scopeLabel} · regras e autorizações aplicadas pelo backend do módulo.</p></div><div className="compras-header-actions"><button type="button" className="compras-icon-button" aria-label="Pesquisar no módulo"><Search size={18} /></button><button type="button" className="compras-icon-button" aria-label="Notificações"><Bell size={18} /></button><button type="button" className="compras-icon-button" aria-label="Atualizar dados" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? <RefreshCw className="compras-spin" size={18} /> : <RefreshCw size={18} />}</button><span className="compras-protected"><ShieldCheck size={15} /> Dados protegidos</span></div></header>
      <div className="compras-content">
        {journeyNotice && <div className="compras-error" role="alert"><AlertTriangle size={16} />{journeyNotice}</div>}
        {activeJourney && <div className="compras-readonly-note compras-resume-banner"><ShieldCheck size={16} /><span>Existe uma jornada em andamento: <strong>{activeJourney.type}</strong> · etapa {activeJourney.step}.</span><button type="button" onClick={() => { setView('pedidos'); setJourneyNotice('A jornada foi carregada. Abra a ação correspondente para continuar com os dados persistidos.') }}>Retomar jornada</button><button type="button" onClick={() => { void saveJourney(transitionJourney(activeJourney, { type: 'cancel', reason: 'Descartada pelo operador.' })).then(() => setActiveJourney(null)).catch((reason) => setJourneyNotice(reason instanceof Error ? reason.message : 'Não foi possível cancelar a jornada.')) }}>Descartar</button></div>}
        {view === 'overview' ? <Overview summary={summary} recentDemands={recentDemands} pendingDeliveries={pendingDeliveries} loading={loading} error={error} onRefresh={() => void refresh()} canOperate={canOperate} onNavigate={setView} /> : view === 'atas' ? <AtasPage municipalityId={access.municipalityId} canOperate={canOperate} /> : view === 'saldos' ? <SaldosPage municipalityId={access.municipalityId} canOperate={canOperate} /> : view === 'pedidos' ? <PedidosPage municipalityId={access.municipalityId} canOperate={canOperate} role={access.role} resumeJourney={activeJourney} /> : view === 'aprovacoes' ? <PedidosPage municipalityId={access.municipalityId} canOperate={canOperate} role={access.role} initialStatus="ENVIADO" approvalsOnly /> : view === 'entregas' ? <PedidosPage municipalityId={access.municipalityId} canOperate={canOperate} role={access.role} deliveriesOnly /> : view === 'alertas' ? <AlertasPage municipalityId={access.municipalityId} /> : view === 'relatorios' ? <RelatoriosPage municipalityId={access.municipalityId} canOperate={canOperate} /> : view === 'empenhos' ? <EmpenhosPage municipalityId={access.municipalityId} /> : view === 'governanca' ? <AuditoriaPage municipalityId={access.municipalityId} /> : <PlaceholderView view={view} canOperate={canOperate} />}
      </div>
    </main>
  </div>
}

function Overview({ summary, recentDemands, pendingDeliveries, loading, error, onRefresh, canOperate, onNavigate }: { summary: ComprasDashboardSummary | null; recentDemands: ComprasRecentDemand[]; pendingDeliveries: ComprasPendingDelivery[]; loading: boolean; error: string; onRefresh: () => void; canOperate: boolean; onNavigate: (view: ComprasView) => void }) {
  if (loading) return <div className="compras-loading" role="status"><RefreshCw className="compras-spin" size={19} /> Carregando dados autorizados do módulo…</div>
  return <section className="compras-page-section"><div className="compras-hero"><div><span className="compras-hero-kicker">CENTRO DE DECISÃO</span><h2>Atas, saldos e pedidos em um único ambiente.</h2><p>Consulte atas, acompanhe saldos e conduza pedidos da sua secretaria sem sair da Inteligência Municipal.</p></div><div className="compras-hero-mark"><PackageCheck size={43} /></div></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} /><span>Não foi possível atualizar todos os indicadores. {error}</span><button type="button" onClick={onRefresh}>Tentar novamente</button></div>}<div className="compras-metrics"><Metric icon={FileText} label="Atas cadastradas" value={summary?.processos || 0} tone="blue" /><Metric icon={ClipboardList} label="Atas recentes" value={summary?.demandas || 0} tone="green" /><Metric icon={AlertTriangle} label="Pedidos aguardando ação" value={summary?.pedidosPendentes || 0} tone="amber" /><Metric icon={Truck} label="Entregas pendentes" value={summary?.entregasPendentes || 0} tone="violet" /></div><div className="compras-overview-grid"><section className="compras-panel"><div className="compras-panel-heading"><div><span className="compras-kicker">ACOMPANHAMENTO</span><h3>Atas recentes</h3></div><button type="button" onClick={() => onNavigate('demandas')}>Ver todas</button></div>{recentDemands.length ? <div className="compras-list">{recentDemands.map((demand) => <article key={demand.id} className="compras-list-row"><span className="compras-list-icon"><ClipboardList size={16} /></span><div><strong>{demand.numero || 'Demanda sem número'} · {demand.objeto}</strong><small>{formatDate(demand.created_at)} · {statusLabel(demand.status)} · {formatMoney(demand.valor_estimado)}</small></div><span className="compras-status">{statusLabel(demand.prioridade)}</span></article>)}</div> : <EmptyState title="Nenhuma demanda recente" text="As atas e registros recentes aparecerão aqui." />}</section><section className="compras-panel"><div className="compras-panel-heading"><div><span className="compras-kicker">EXECUÇÃO</span><h3>Entregas pendentes</h3></div><button type="button" onClick={() => onNavigate('entregas')}>Acompanhar</button></div>{pendingDeliveries.length ? <div className="compras-list">{pendingDeliveries.map((delivery) => <article key={`${delivery.pedido_id}-${delivery.numero_pedido}`} className="compras-list-row"><span className="compras-list-icon amber"><Truck size={16} /></span><div><strong>Pedido {delivery.numero_pedido || delivery.pedido_id}</strong><small>{statusLabel(delivery.status_aprovacao || delivery.status)} · {Number(delivery.quantidade_pendente || 0).toLocaleString('pt-BR')} item(ns) pendente(s)</small></div><span className="compras-status warning">{delivery.entregas_registradas || 0} entrega(s)</span></article>)}</div> : <EmptyState title="Nenhuma entrega pendente" text="O backend não retornou pendências de entrega para este escopo." />}</section></div><section className="compras-next-action"><div><span className="compras-kicker">PRÓXIMA AÇÃO</span><h3>{canOperate ? 'Consulte uma ata ou inicie uma demanda.' : 'Acompanhe as informações do seu escopo.'}</h3><p>{canOperate ? 'As validações de saldo, unidade e autorização serão feitas pelo backend antes de qualquer gravação.' : 'Seu perfil está em modo de consulta. As operações ficam bloqueadas, mas o histórico permanece disponível.'}</p></div><div className="compras-quick-actions"><button type="button" onClick={() => onNavigate('atas')}><FileText size={16} /> Consultar atas</button>{canOperate && <button type="button" className="primary" onClick={() => onNavigate('demandas')}><ClipboardList size={16} /> Ver demandas</button>}</div></section></section>
}

function Metric({ icon: Icon, label, value, tone }: { icon: typeof FileText; label: string; value: number; tone: string }) { return <article className="compras-metric"><span className={`compras-metric-icon ${tone}`}><Icon size={19} /></span><div><span>{label}</span><strong>{value.toLocaleString('pt-BR')}</strong><small>Leitura no backend de Gestão de Atas</small></div></article> }
function EmptyState({ title, text }: { title: string; text: string }) { return <div className="compras-empty"><CheckCircle2 size={22} /><strong>{title}</strong><p>{text}</p></div> }
function PlaceholderView({ view, canOperate }: { view: ComprasView; canOperate: boolean }) { const labels: Record<ComprasView, string> = { overview: 'Visão geral', atas: 'Atas vigentes', demandas: 'Minhas demandas', pedidos: 'Pedidos da secretaria', aprovacoes: 'Central de aprovações', saldos: 'Saldos e consumo', empenhos: 'Controle de empenhos', entregas: 'Entregas', alertas: 'Filas de alertas', relatorios: 'Relatórios', governanca: 'Governança' }; return <section className="compras-placeholder"><span className="compras-placeholder-icon"><PackageCheck size={28} /></span><span className="compras-kicker">FASE 6 · RELATÓRIOS GERENCIAIS</span><h2>{labels[view]}</h2><p>O shell, o contexto municipal, o controle de perfil e a leitura inicial canônica já estão preparados. Esta tela será implementada na fase operacional correspondente.</p><span className="compras-placeholder-note">{canOperate ? 'As ações serão conectadas exclusivamente às RPCs oficiais do backend.' : 'Seu perfil poderá consultar esta área quando o conteúdo for liberado.'}</span></section> }

function AlertasPage({ municipalityId }: { municipalityId: string | null }) {
  const [category, setCategory] = useState<ComprasAlertCategory>('saldo')
  const [result, setResult] = useState<ComprasPageResult<ComprasAlert> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const pageSize = 25
  const labels: Record<ComprasAlertCategory, string> = { saldo: 'Saldo insuficiente', atraso: 'Entregas atrasadas', ocorrencia: 'Ocorrências bloqueantes' }
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setResult(await loadComprasAlertPage(municipalityId, category, pageNumber, pageSize)) } catch (reason) { setResult(null); setError(reason instanceof Error ? reason.message : 'Não foi possível consultar a fila de alertas.') } finally { setLoading(false) }
  }, [municipalityId, category, pageNumber])
  useEffect(() => { void load() }, [load])
  async function handleAlertAction(row: ComprasAlert, action: 'read' | 'resolve') {
    if (action === 'resolve') {
      const observation = window.prompt('Informe a observação da resolução (mínimo de 8 caracteres):')
      if (!observation || !window.confirm('Confirmar a resolução deste alerta?')) return
      setActionLoading(row.id)
      try { await resolveAlert(row.id, observation); await load() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível resolver o alerta.') } finally { setActionLoading(null) }
      return
    }
    setActionLoading(row.id)
    try { await markAlertRead(row.id); await load() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível marcar o alerta como lido.') } finally { setActionLoading(null) }
  }
  return <section className="compras-page-section"><div className="compras-page-heading"><div><span className="compras-kicker">GOVERNANÇA E ESCALA</span><h2>Filas de alertas</h2><p>Fila persistida pelo backend, deduplicada por condição e processada automaticamente a cada cinco minutos.</p></div><button className="compras-secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'compras-spin' : ''} /> Atualizar</button></div><div className="compras-filter-bar"><label><span>Fila</span><select aria-label="Tipo de fila de alertas" value={category} onChange={(event) => { setPageNumber(1); setCategory(event.target.value as ComprasAlertCategory) }}><option value="saldo">Saldo insuficiente</option><option value="atraso">Entregas atrasadas</option><option value="ocorrencia">Ocorrências bloqueantes</option></select></label></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}<button type="button" onClick={() => void load()}>Tentar novamente</button></div>}{loading ? <div className="compras-loading" role="status"><RefreshCw className="compras-spin" size={19} /> Consultando fila persistida…</div> : result && <><p className="compras-audit-count" aria-live="polite">{result.total.toLocaleString('pt-BR')} alerta(s) em “{labels[category]}” · página {result.page} de {result.pageCount}</p><div className="compras-table-panel"><table className="compras-table"><thead><tr><th>Alerta</th><th>Detalhe</th><th>Severidade</th><th>Status</th><th>Referência</th><th>Ação</th></tr></thead><tbody>{result.rows.map((row) => <tr key={row.id}><td><strong>{row.title}</strong></td><td>{row.detail}</td><td><span className="compras-status warning">{statusLabel(row.severity)}</span></td><td>{statusLabel(row.status)}</td><td>{row.pedidoId ? `Pedido ${row.pedidoId}` : row.occurrenceId ? `Ocorrência ${row.occurrenceId}` : '—'}</td><td><div className="compras-quick-actions">{row.status === 'ABERTA' && <button className="compras-link-button" type="button" disabled={actionLoading === row.id} onClick={() => void handleAlertAction(row, 'read')}>Marcar lido</button>}<button className="compras-link-button" type="button" disabled={actionLoading === row.id} onClick={() => void handleAlertAction(row, 'resolve')}>Resolver</button></div></td></tr>)}</tbody></table>{!result.rows.length && <EmptyState title="Fila vazia" text="O backend não retornou alertas ativos para esta fila e escopo." />}</div><PageControls result={result} onPageChange={setPageNumber} /></>}</section>
}

function AuditoriaPage({ municipalityId }: { municipalityId: string | null }) {
  const [page, setPage] = useState<ComprasAuditPage | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [entity, setEntity] = useState('')
  const [operation, setOperation] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pageSize = 25
  const load = useCallback(async () => {
    if (!municipalityId) { setError('O escopo municipal autorizado não está disponível.'); setPage(null); return }
    setLoading(true)
    setError('')
    try {
      setPage(await loadComprasAuditPage({ municipalityId, page: pageNumber, pageSize, entity, operation, from, to }))
    } catch (reason) {
      setPage(null)
      setError(reason instanceof Error ? reason.message : 'Não foi possível consultar a auditoria autorizada.')
    } finally {
      setLoading(false)
    }
  }, [municipalityId, pageNumber, entity, operation, from, to])
  useEffect(() => { void load() }, [load])
  const totalPages = Math.max(1, Math.ceil((page?.total || 0) / pageSize))
  const changeFilter = (setter: (value: string) => void, value: string) => { setPageNumber(1); setter(value) }
  return <section className="compras-page-section">
    <div className="compras-page-heading"><div><span className="compras-kicker">ONDA 5 · CONFIANÇA E AUDITORIA</span><h2>Auditoria do módulo</h2><p>Eventos registrados pelo backend, filtrados no servidor e limitados ao escopo municipal autorizado.</p></div><button className="compras-secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'compras-spin' : ''} /> Atualizar</button></div>
    <div className="compras-filter-bar" style={{ margin: '16px 0' }}>
      <label><span>Entidade exata</span><input aria-label="Filtrar auditoria por entidade" value={entity} onChange={(event) => changeFilter(setEntity, event.target.value)} placeholder="Ex.: compras_processos" /></label>
      <label><span>Operação</span><input aria-label="Filtrar auditoria por operação" value={operation} onChange={(event) => changeFilter(setOperation, event.target.value)} placeholder="Ex.: aprovar, ajustar…" /></label>
      <label><span>De</span><input aria-label="Data inicial da auditoria" type="date" value={from} onChange={(event) => changeFilter(setFrom, event.target.value)} /></label>
      <label><span>Até</span><input aria-label="Data final da auditoria" type="date" value={to} onChange={(event) => changeFilter(setTo, event.target.value)} /></label>
    </div>
    {error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}<button type="button" onClick={() => void load()}>Tentar novamente</button></div>}
    {loading ? <div className="compras-loading" role="status"><RefreshCw className="compras-spin" size={19} /> Consultando eventos autorizados…</div> : page && <>
      <p className="compras-audit-count" aria-live="polite">{page.total.toLocaleString('pt-BR')} evento(s) no resultado · página {page.page} de {totalPages}</p>
      <div className="compras-table-panel"><table className="compras-table"><thead><tr><th>Data e hora</th><th>Entidade</th><th>Registro</th><th>Operação</th><th>Ator (ID)</th></tr></thead><tbody>{page.rows.map((event: ComprasAuditEvent) => <tr key={event.id}><td>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(event.ocorrido_em))}</td><td>{statusLabel(event.entidade)}</td><td>{event.entidade_id || '—'}</td><td><strong>{statusLabel(event.operacao)}</strong></td><td>{event.ator_id ?? '—'}</td></tr>)}</tbody></table>{page.rows.length === 0 && <EmptyState title="Nenhum evento encontrado" text="Não há eventos de auditoria para os filtros e o escopo selecionados." />}</div>
      <div className="compras-audit-pagination"><button className="compras-secondary-button" type="button" disabled={pageNumber <= 1} onClick={() => setPageNumber((value) => Math.max(1, value - 1))}>Anterior</button><span>Página {pageNumber} · {page.total.toLocaleString('pt-BR')} registros</span><button className="compras-secondary-button" type="button" disabled={pageNumber >= totalPages} onClick={() => setPageNumber((value) => Math.min(totalPages, value + 1))}>Próxima</button></div>
    </>}
    <div className="compras-readonly-note" style={{ marginTop: 16 }}><ShieldCheck size={16} /><span>Os payloads anteriores/novos foram omitidos para reduzir exposição de dados. A consulta de auditoria não altera registros nem substitui a homologação autenticada.</span></div>
  </section>
}

function AtasPage({ municipalityId, canOperate }: { municipalityId: string | null; canOperate: boolean }) {
  const [result, setResult] = useState<ComprasPageResult<ComprasAtaSummary> | null>(null)
  const [search, setSearch] = useState('')
  const [situation, setSituation] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const pageSize = 25
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setResult(await loadComprasAtas(municipalityId, search, situation, pageNumber, pageSize)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível consultar as atas canônicas.') } finally { setLoading(false) }
  }, [municipalityId, search, situation, pageNumber])
  useEffect(() => { void load() }, [load])
  const rows = result?.rows || []
  return <section className="compras-page-section"><div className="compras-page-heading"><div><span className="compras-kicker">CATÁLOGO E CONTRATOS</span><h2>Atas vigentes</h2><p>Consulta paginada das atas e dos saldos agregados no backend.</p></div><button className="compras-secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'compras-spin' : ''} /> Atualizar</button></div><div className="compras-filter-bar"><label><Search size={15} /><input value={search} onChange={(event) => { setPageNumber(1); setSearch(event.target.value) }} placeholder="Buscar por número ou objeto" /></label><select aria-label="Filtrar situação" value={situation} onChange={(event) => { setPageNumber(1); setSituation(event.target.value) }}><option value="">Todas as situações</option><option value="ATIVA">Ativa</option><option value="VIGENTE">Vigente</option><option value="ENCERRADA">Encerrada</option></select></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{loading ? <div className="compras-loading"><RefreshCw className="compras-spin" size={19} /> Consultando contratos autorizados…</div> : <><div className="compras-table-panel"><table className="compras-table"><thead><tr><th>Ata / contrato</th><th>Vigência</th><th>Situação</th><th>Itens</th><th>Saldo estimado</th><th>Ação</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><strong>{row.numero || 'Sem número'}</strong><small>{row.objeto || 'Objeto não informado'}</small></td><td>{row.vigencia_inicio ? formatDate(row.vigencia_inicio) : '—'} a {row.vigencia_fim ? formatDate(row.vigencia_fim) : '—'}</td><td><span className="compras-status">{statusLabel(row.situacao)}</span></td><td>{row.itens.toLocaleString('pt-BR')} <small>{row.criticos ? `${row.criticos} crítico(s)` : 'sem alerta'}</small></td><td><strong>{formatMoney(row.saldoValor)}</strong><small>{row.saldoQuantidade.toLocaleString('pt-BR')} unidade(s)</small></td><td><button className="compras-link-button" type="button">Ver detalhes</button></td></tr>)}</tbody></table>{!rows.length && <div className="compras-empty compras-empty-large"><FileText size={24} /><strong>Nenhuma ata encontrada</strong><p>O backend do módulo não retornou atas para os filtros informados.</p>{canOperate && <span className="compras-placeholder-note">O cadastro será conectado somente após a RPC oficial de criação/gestão de contratos.</span>}</div>}</div>{result && <PageControls result={result} onPageChange={setPageNumber} />}</>}</section>
}

function SaldosPage({ municipalityId, canOperate }: { municipalityId: string | null; canOperate: boolean }) {
  const [result, setResult] = useState<ComprasPageResult<ComprasBalanceItem> | null>(null)
  const [search, setSearch] = useState('')
  const [ataId, setAtaId] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedBalance, setSelectedBalance] = useState<ComprasBalanceItem | null>(null)
  const pageSize = 25
  const load = useCallback(async () => { setLoading(true); setError(''); try { setResult(await loadComprasBalances(municipalityId, search, ataId, pageNumber, pageSize)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível consultar os saldos canônicos.') } finally { setLoading(false) } }, [municipalityId, search, ataId, pageNumber])
  useEffect(() => { void load() }, [load])
  const rows = result?.rows || []
  const totalContracted = rows.reduce((sum, row) => sum + Number(row.quantidade_contratada || 0), 0)
  const totalAvailable = rows.reduce((sum, row) => sum + Number(row.quantidade_utilizavel ?? row.saldo_quantidade ?? 0), 0)
  const critical = rows.filter(isCriticalBalance).length
  if (selectedBalance) return <BalanceAdjustmentJourneyPanel item={selectedBalance} onDone={() => { setSelectedBalance(null); void load() }} onCancel={() => setSelectedBalance(null)} />
  return <section className="compras-page-section"><div className="compras-page-heading"><div><span className="compras-kicker">CATÁLOGO E CONTRATOS</span><h2>Saldos e consumo</h2><p>Disponibilidade física e financeira dos itens das atas, paginada no servidor.</p></div><button className="compras-secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'compras-spin' : ''} /> Atualizar</button></div><div className="compras-balance-metrics"><Metric icon={Boxes} label="Itens no filtro" value={result?.total || 0} tone="blue" /><Metric icon={PackageCheck} label="Contratado nesta página" value={totalContracted} tone="green" /><Metric icon={CheckCircle2} label="Utilizável nesta página" value={totalAvailable} tone="violet" /><Metric icon={AlertTriangle} label="Críticos nesta página" value={critical} tone="amber" /></div><div className="compras-filter-bar"><label><Search size={15} /><input value={search} onChange={(event) => { setPageNumber(1); setSearch(event.target.value) }} placeholder="Buscar item por descrição" /></label><label><span>Ata (ID)</span><input aria-label="Filtrar por ID da ata" type="number" min="1" value={ataId} onChange={(event) => { setPageNumber(1); setAtaId(event.target.value) }} placeholder="Todas" /></label></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{loading ? <div className="compras-loading"><RefreshCw className="compras-spin" size={19} /> Consultando saldos das atas…</div> : <><div className="compras-table-panel"><table className="compras-table compras-balance-table"><thead><tr><th>Ata / item</th><th>Contratado</th><th>Reservado</th><th>Saldo atual</th><th>Utilizável</th><th>Valor do saldo</th><th>Situação</th>{canOperate && <th>Ação</th>}</tr></thead><tbody>{rows.map((row) => { const criticalRow = isCriticalBalance(row); return <tr key={`${row.ata_id}-${row.item_ata_id}`}><td><strong>Ata {row.ata_id} · item {row.item_ata_id}</strong><small>{row.descricao}</small></td><td>{Number(row.quantidade_contratada).toLocaleString('pt-BR')}</td><td>{Number(row.quantidade_reservada).toLocaleString('pt-BR')}</td><td>{Number(row.saldo_quantidade).toLocaleString('pt-BR')}</td><td><strong>{Number(row.quantidade_utilizavel).toLocaleString('pt-BR')}</strong></td><td>{formatMoney(row.saldo_valor)}</td><td><span className={`compras-status ${criticalRow ? 'warning' : ''}`}>{criticalRow ? 'Crítico' : 'Disponível'}</span></td>{canOperate && <td><button className="compras-link-button" type="button" onClick={() => setSelectedBalance(row)}>Ajustar saldo</button></td>}</tr>})}</tbody></table>{!rows.length && <div className="compras-empty compras-empty-large"><Boxes size={24} /><strong>Nenhum saldo encontrado</strong><p>Nenhum item de ata foi retornado para os filtros informados.</p></div>}</div>{result && <PageControls result={result} onPageChange={setPageNumber} />}</>}</section>
}

function PedidosPage({ municipalityId, canOperate, role, resumeJourney, initialStatus = '', approvalsOnly = false, deliveriesOnly = false }: { municipalityId: string | null; canOperate: boolean; role: string; resumeJourney?: JourneyContext | null; initialStatus?: string; approvalsOnly?: boolean; deliveriesOnly?: boolean }) {
  const [result, setResult] = useState<ComprasPageResult<ComprasOrder> | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState(initialStatus)
  const [pageNumber, setPageNumber] = useState(1)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<ComprasOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [journey, setJourney] = useState<'create' | 'edit' | null>(null)
  const pageSize = 25
  useEffect(() => {
    if (resumeJourney?.type === 'compras.pedidos.criar_rascunho') setJourney('create')
  }, [resumeJourney])
  const load = useCallback(async () => { setLoading(true); setError(''); try { setResult(await loadComprasOrders(municipalityId, search, status, pageNumber, pageSize, deliveriesOnly)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível consultar os pedidos canônicos.') } finally { setLoading(false) } }, [municipalityId, search, status, pageNumber, deliveriesOnly])
  useEffect(() => { void load() }, [load])
  const openDetail = useCallback(async (pedidoId: number, pages: Partial<Record<'items' | 'events' | 'deliveries' | 'occurrences', number>> = {}) => { setSelectedId(pedidoId); setDetailLoading(true); setError(''); try { setDetail(await loadComprasOrderDetail(municipalityId, pedidoId, pages)) } catch (reason) { setDetail(null); setError(reason instanceof Error ? reason.message : 'Não foi possível abrir o pedido.') } finally { setDetailLoading(false) } }, [municipalityId])
  const rows = result?.rows || []
  if (journey === 'create') return <OrderJourneyPanel municipalityId={municipalityId} resumeJourney={resumeJourney} onDone={() => { setJourney(null); void load() }} onCancel={() => setJourney(null)} />
  if (journey === 'edit' && detail) return <OrderJourneyPanel municipalityId={municipalityId} detail={detail} onDone={() => { setJourney(null); void load(); void openDetail(detail.pedido_id) }} onCancel={() => setJourney(null)} />
  const pending = rows.filter((row) => Number(row.quantidade_pendente || 0) > 0).length
  const delivered = rows.reduce((sum, row) => sum + Number(row.quantidade_entregue || 0), 0)
  const requested = rows.reduce((sum, row) => sum + Number(row.quantidade_solicitada || 0), 0)
  return <section className="compras-page-section"><div className="compras-page-heading"><div><span className="compras-kicker">{deliveriesOnly ? 'FASE 5 · ENTREGAS' : 'FASE 4 · FLUXO DE DECISÃO'}</span><h2>{deliveriesOnly ? 'Entregas pendentes' : approvalsOnly ? 'Central de aprovações' : 'Pedidos da secretaria'}</h2><p>{deliveriesOnly ? 'Acompanhe pedidos pendentes e registre entregas parciais ou finais.' : approvalsOnly ? 'Fila de pedidos enviados para decisão no escopo autorizado.' : 'Consulte o pedido, acompanhe o histórico e execute somente as decisões permitidas pelo backend.'}</p></div><div className="compras-quick-actions">{canOperate && !approvalsOnly && !deliveriesOnly && <button className="compras-secondary-button primary" type="button" onClick={() => setJourney('create')}><ClipboardList size={14} /> Criar pedido</button>}<button className="compras-secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'compras-spin' : ''} /> Atualizar</button></div></div><div className="compras-balance-metrics"><Metric icon={PackageCheck} label="Pedidos no filtro" value={result?.total || 0} tone="blue" /><Metric icon={AlertTriangle} label="Com pendência nesta página" value={pending} tone="amber" /><Metric icon={ClipboardList} label="Solicitada nesta página" value={requested} tone="green" /><Metric icon={CheckCircle2} label="Entregue nesta página" value={delivered} tone="violet" /></div><div className="compras-filter-bar"><label><Search size={15} /><input value={search} onChange={(event) => { setPageNumber(1); setSearch(event.target.value) }} placeholder="Buscar pelo número do pedido" /></label><select aria-label="Filtrar pedidos por situação" value={status} onChange={(event) => { setPageNumber(1); setStatus(event.target.value) }}><option value="">Todas as situações</option><option value="RASCUNHO">Rascunho</option><option value="ENVIADO">Enviado</option><option value="APROVADO">Aprovado</option><option value="EM_EXECUCAO">Em execução</option><option value="ENCERRADO">Encerrado</option><option value="CANCELADO">Cancelado</option></select></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{loading ? <div className="compras-loading"><RefreshCw className="compras-spin" size={19} /> Consultando pedidos do módulo…</div> : <><div className="compras-table-panel"><table className="compras-table compras-orders-table"><thead><tr><th>Pedido</th><th>Solicitação</th><th>Situação</th><th>Quantidade</th><th>Entregue</th><th>Pendente</th><th>Decisão</th></tr></thead><tbody>{rows.map((row) => <tr key={row.pedido_id}><td><strong>{row.numero_pedido || `Pedido ${row.pedido_id}`}</strong><small>ID interno {row.pedido_id}</small></td><td>{row.data_solicitacao ? formatDate(row.data_solicitacao) : '—'}</td><td><span className="compras-status">{statusLabel(row.status_aprovacao || row.status)}</span><small>{statusLabel(row.status)}</small></td><td>{Number(row.quantidade_solicitada).toLocaleString('pt-BR')}</td><td>{Number(row.quantidade_entregue).toLocaleString('pt-BR')}</td><td><strong>{Number(row.quantidade_pendente).toLocaleString('pt-BR')}</strong></td><td><button className="compras-link-button" type="button" onClick={() => void openDetail(row.pedido_id)}>Abrir pedido</button></td></tr>)}</tbody></table>{!rows.length && <div className="compras-empty compras-empty-large"><PackageCheck size={24} /><strong>Nenhum pedido encontrado</strong><p>Nenhum pedido foi retornado para o escopo e filtros informados.</p></div>}</div>{result && <PageControls result={result} onPageChange={setPageNumber} />}</>}{selectedId && (detailLoading ? <div className="compras-loading"><RefreshCw className="compras-spin" size={19} /> Carregando detalhe e histórico…</div> : detail ? <><div className="compras-quick-actions">{canOperate && /RASCUNHO|DEVOLVIDO_AJUSTE/.test(`${detail.status || ''} ${detail.status_aprovacao || ''}`.toUpperCase()) && <button className="compras-secondary-button primary" type="button" onClick={() => setJourney('edit')}>Editar itens do pedido</button>}</div><OrderDecisionPanel detail={detail} municipalityId={municipalityId} canOperate={canOperate} role={role} onUpdated={() => { void load(); void openDetail(detail.pedido_id) }} onPageChange={(section, page) => { void openDetail(detail.pedido_id, { [section]: page }) }} onClose={() => { setSelectedId(null); setDetail(null) }} /></> : null)}</section>
}

function PageControls<T>({ result, onPageChange }: { result: ComprasPageResult<T>; onPageChange: (page: number) => void }) {
  return <div className="compras-audit-pagination" role="navigation" aria-label="Paginação dos resultados"><button className="compras-secondary-button" type="button" disabled={!result.hasPrevious} onClick={() => onPageChange(result.page - 1)}>Anterior</button><span>{result.total.toLocaleString('pt-BR')} registro(s) · página {result.page} de {result.pageCount}</span><button className="compras-secondary-button" type="button" disabled={!result.hasNext} onClick={() => onPageChange(result.page + 1)}>Próxima</button></div>
}

function OrderDecisionPanel({ detail, canOperate, role, onUpdated, onPageChange, onClose }: { detail: ComprasOrderDetail; municipalityId: string | null; canOperate: boolean; role: string; onUpdated: () => void; onPageChange: (section: 'items' | 'events' | 'deliveries' | 'occurrences', page: number) => void; onClose: () => void }) {
  const [justification, setJustification] = useState('')
  const [executing, setExecuting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [deliveryType, setDeliveryType] = useState<'PARCIAL' | 'FINAL'>('PARCIAL')
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10))
  const [deliveryDocument, setDeliveryDocument] = useState('')
  const [deliveryObservation, setDeliveryObservation] = useState('')
  const [deliveryQuantities, setDeliveryQuantities] = useState<Record<number, string>>({})
  const [occurrenceType, setOccurrenceType] = useState('DIVERGENCIA')
  const [occurrenceSeverity, setOccurrenceSeverity] = useState('NORMAL')
  const [occurrenceDescription, setOccurrenceDescription] = useState('')
  const [sensitiveJourney, setSensitiveJourney] = useState<'devolucao' | 'estorno' | null>(null)
  const [operationalJourney, setOperationalJourney] = useState<{ kind: 'occurrence' | 'expected-date' | 'reservation' | 'return-response' | 'refund-decision' | 'consumption'; occurrence?: ComprasOrderDetail['occurrences'][number]; reservation?: ComprasOrderDetail['reservations'][number]; refund?: ComprasOrderDetail['refunds'][number] } | null>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<string | null>(null)
  const [pendingExecution, setPendingExecution] = useState<(() => Promise<void>) | null>(null)
  const [pendingCancellation, setPendingCancellation] = useState<(() => Promise<void>) | null>(null)
  const manager = role === 'admin' || role === 'gestor'
  const state = `${detail.status || ''} ${detail.status_aprovacao || ''}`.toUpperCase()
  const canSend = canOperate && /RASCUNHO/.test(state)
  const canApprove = manager && /ENVI|ANALISE|PENDENTE/.test(state) && !/APROV/.test(state)
  const canCancel = canOperate && !/ENCERR|CANCEL|REJEIT/.test(state)
  const canClose = manager && /PRONTO|EXECUCAO|ENTREG/.test(state)
  const canReceive = manager && /APROV/.test(state)
  if (sensitiveJourney) return <SensitiveOrderJourneyPanel kind={sensitiveJourney} detail={detail} onDone={() => { setSensitiveJourney(null); onUpdated() }} onCancel={() => setSensitiveJourney(null)} />
  if (operationalJourney) return <OrderOperationalJourneyPanel kind={operationalJourney.kind} detail={detail} occurrence={operationalJourney.occurrence} reservation={operationalJourney.reservation} refund={operationalJourney.refund} onDone={() => { setOperationalJourney(null); onUpdated() }} onCancel={() => setOperationalJourney(null)} />
  async function askConfirmation(label: string, journey: JourneyContext, execute: (confirmed: JourneyContext) => Promise<void>) {
    const awaiting = transitionJourney(journey, { type: 'request_confirmation', step: 'confirmacao' })
    await saveJourney(awaiting)
    setPendingConfirmation(label)
    setPendingCancellation(async () => { await saveJourney(transitionJourney(awaiting, { type: 'cancel', reason: 'Confirmação recusada pelo operador.' })); setPendingConfirmation(null); setPendingExecution(null); setPendingCancellation(null) })
    setPendingExecution(async () => {
      setExecuting(true); setActionError('')
      try { const confirmed = transitionJourney(awaiting, { type: 'confirm' }); await saveJourney(confirmed); await execute(confirmed); await saveJourney(transitionJourney(confirmed, { type: 'complete', step: 'resultado' })); onUpdated() }
      catch (reason) { const message = reason instanceof Error ? reason.message : 'O backend recusou a ação.'; try { await saveJourney(transitionJourney(journey, { type: 'fail', error: { message, nextAction: 'Revise os dados e tente novamente.' } })) } catch { /* preserva o erro */ }; setActionError(message) }
      finally { setExecuting(false); setPendingConfirmation(null); setPendingExecution(null); setPendingCancellation(null) }
    })
  }
  async function run(action: 'enviar' | 'aprovar' | 'rejeitar' | 'cancelar' | 'encerrar') {
    const requiresText = action === 'rejeitar' || action === 'cancelar' || action === 'encerrar'
    if (requiresText && justification.trim().length < 5) { setActionError('Informe uma justificativa com pelo menos 5 caracteres.'); return }
    const journey = newJourneyContext({ type: `compras.pedidos.${action}`, origin: 'compras.pedido.detalhe', step: 'confirmacao', ids: { pedidoId: detail.pedido_id }, data: { action, justification: justification.trim() } })
    try { await askConfirmation(`Confirmar ${statusLabel(action)} para o pedido ${detail.numero_pedido || detail.pedido_id}?`, journey, async () => { await executeComprasOrderAction(action, detail.pedido_id, justification.trim()); setJustification('') }) } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Não foi possível preparar a confirmação.') }
  }
  async function registerDelivery() {
    const items = detail.items.map((item) => ({ item_pedido_id: item.id, quantidade: Number(deliveryQuantities[item.id] || 0) })).filter((item) => item.quantidade > 0)
    if (!items.length) { setActionError('Informe a quantidade recebida de pelo menos um item.'); return }
    if (!deliveryDate || deliveryDate > new Date().toISOString().slice(0, 10)) { setActionError('A data da entrega não pode ser futura.'); return }
    const journey = newJourneyContext({ type: 'compras.pedidos.registrar_entrega', origin: 'compras.pedido.detalhe', step: 'confirmacao', ids: { pedidoId: detail.pedido_id }, data: { items, deliveryType, deliveryDate, deliveryDocument, deliveryObservation } })
    try { await askConfirmation(`Registrar entrega ${deliveryType === 'FINAL' ? 'final' : 'parcial'} do pedido ${detail.numero_pedido || detail.pedido_id}?`, journey, async () => { await executeComprasDelivery(detail.pedido_id, items, deliveryType, deliveryDate, deliveryDocument, deliveryObservation); setDeliveryQuantities({}); setDeliveryDocument(''); setDeliveryObservation('') }) } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Não foi possível preparar a confirmação.') }
  }
  async function registerOccurrence() {
    if (occurrenceDescription.trim().length < 5) { setActionError('Descreva a ocorrência com pelo menos 5 caracteres.'); return }
    const journey = newJourneyContext({ type: 'compras.pedidos.registrar_ocorrencia', origin: 'compras.pedido.detalhe', step: 'confirmacao', ids: { pedidoId: detail.pedido_id }, data: { occurrenceType, occurrenceSeverity, description: occurrenceDescription.trim() } })
    try { await askConfirmation('Registrar esta ocorrência no pedido?', journey, async () => { await executeComprasOccurrence(detail.pedido_id, occurrenceType, occurrenceDescription.trim(), occurrenceSeverity, null); setOccurrenceDescription('') }) } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Não foi possível preparar a confirmação.') }
  }
  if (pendingConfirmation && pendingExecution) return <section className="compras-detail-panel"><div className="compras-operation-card"><span className="compras-kicker">CONFIRMAÇÃO EXPLÍCITA</span><h3>Revise antes de executar</h3><p>{pendingConfirmation}</p><p>A operação será enviada ao backend somente após sua confirmação. O contexto ficará registrado para auditoria.</p><div className="compras-quick-actions"><button type="button" className="compras-secondary-button" onClick={() => { if (pendingCancellation) void pendingCancellation() }}>Cancelar operação</button><button type="button" className="compras-secondary-button primary" onClick={() => void pendingExecution()}>Confirmar e executar</button></div></div></section>
  return <section className="compras-detail-panel"><div className="compras-readonly-note"><ShieldCheck size={15} /><span>Itens, eventos, entregas e ocorrências são consultados separadamente no servidor, com paginação e escopo municipal autorizado.</span></div><div className="compras-detail-heading"><div><span className="compras-kicker">DETALHE E AUDITORIA</span><h3>{detail.numero_pedido || `Pedido ${detail.pedido_id}`}</h3><p>{statusLabel(detail.status_aprovacao || detail.status)} · atualizado em {formatDate(detail.updated_at)}</p></div><button className="compras-secondary-button" type="button" onClick={onClose}>Fechar detalhe</button></div><div className="compras-detail-grid"><div className="compras-detail-card"><span>Pedido</span><strong>{detail.justificativa || 'Justificativa não informada'}</strong><small>Local de entrega: {detail.local_entrega || 'Não informado'}</small><small>Requisição: {detail.numero_requisicao || 'Não informada'}</small><small>Valor total: {formatMoney(detail.valor_total)}</small></div><div className="compras-detail-card"><span>Itens do pedido</span>{detail.items.length ? detail.items.map((item) => <div className="compras-detail-item" key={item.id}><strong>Item {item.item_ata_id}</strong><small>{Number(item.quantidade_solicitada).toLocaleString('pt-BR')} unidade(s) · {formatMoney(item.valor_total)}</small></div>) : <small>Nenhum item detalhado no escopo autorizado.</small>}</div></div><div className="compras-decision-bar"><div><span className="compras-kicker">AÇÕES DISPONÍVEIS</span><p>As regras finais são avaliadas pelo backend. Justificativa é obrigatória para rejeitar, cancelar ou encerrar.</p></div><div className="compras-quick-actions">{canSend && <button type="button" onClick={() => void run('enviar')} disabled={executing}>Enviar para aprovação</button>}{canApprove && <><button type="button" className="primary" onClick={() => void run('aprovar')} disabled={executing}>Aprovar</button><button type="button" onClick={() => void run('rejeitar')} disabled={executing}>Rejeitar</button></>}{canCancel && <button type="button" onClick={() => void run('cancelar')} disabled={executing}>Cancelar</button>}{canClose && <button type="button" className="primary" onClick={() => void run('encerrar')} disabled={executing}>Encerrar</button>}{canOperate && <><button type="button" onClick={() => setSensitiveJourney('devolucao')} disabled={executing}>Solicitar devolução</button><button type="button" onClick={() => setSensitiveJourney('estorno')} disabled={executing}>Solicitar estorno</button><button type="button" onClick={() => setOperationalJourney({ kind: 'expected-date' })} disabled={executing}>Atualizar previsão</button></>}{manager && detail.occurrences.some((item) => !item.resolvida) && <button type="button" onClick={() => setOperationalJourney({ kind: 'occurrence', occurrence: detail.occurrences.find((item) => !item.resolvida) })} disabled={executing}>Resolver ocorrência</button>}{manager && detail.refunds.some((item) => item.status === 'SOLICITADO') && <button type="button" onClick={() => setOperationalJourney({ kind: 'refund-decision', refund: detail.refunds.find((item) => item.status === 'SOLICITADO') })} disabled={executing}>Decidir estorno</button>}{canOperate && detail.returns.some((item) => item.status === 'AGUARDANDO_SOLICITANTE') && <button type="button" onClick={() => setOperationalJourney({ kind: 'return-response' })} disabled={executing}>Responder devolução</button>}{manager && detail.reservations.some((item) => item.status === 'ATIVA') && <button type="button" onClick={() => setOperationalJourney({ kind: 'reservation', reservation: detail.reservations.find((item) => item.status === 'ATIVA') })} disabled={executing}>Liberar reserva</button>}{manager && /APROV/.test(state) && detail.deliveryItems.length > 0 && <button type="button" onClick={() => setOperationalJourney({ kind: 'consumption' })} disabled={executing}>Conciliar consumo</button>}{!canSend && !canApprove && !canCancel && !canClose && !canReceive && !canOperate && <span className="compras-placeholder-note">Nenhuma ação compatível com o estado e o perfil atual.</span>}</div></div>{(canApprove || canCancel || canClose) && <label className="compras-justification"><span>Justificativa ou observação da decisão</span><textarea value={justification} onChange={(event) => setJustification(event.target.value)} placeholder="Descreva o motivo da decisão quando necessário…" rows={3} /></label>}{canReceive && <div className="compras-operation-card"><div className="compras-panel-heading"><div><span className="compras-kicker">FASE 5 · RECEBIMENTO</span><h3>Registrar entrega</h3></div><span className="compras-status">{detail.deliveries.length} registrada(s)</span></div><div className="compras-operation-grid">{detail.items.map((item) => <label key={item.id}><span>Item {item.item_ata_id}</span><input type="number" min="0" step="any" value={deliveryQuantities[item.id] || ''} onChange={(event) => setDeliveryQuantities((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Quantidade recebida" /></label>)}<label><span>Tipo</span><select value={deliveryType} onChange={(event) => setDeliveryType(event.target.value as 'PARCIAL' | 'FINAL')}><option value="PARCIAL">Parcial</option><option value="FINAL">Final</option></select></label><label><span>Data</span><input type="date" value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} /></label><label><span>Documento</span><input value={deliveryDocument} onChange={(event) => setDeliveryDocument(event.target.value)} placeholder="NF, protocolo ou comprovante" /></label><label className="wide"><span>Observação</span><input value={deliveryObservation} onChange={(event) => setDeliveryObservation(event.target.value)} placeholder="Observação do recebimento" /></label></div><button type="button" className="compras-secondary-button" onClick={() => void registerDelivery()} disabled={executing}>Registrar entrega</button></div>}{canReceive && <div className="compras-operation-card"><div className="compras-panel-heading"><div><span className="compras-kicker">OCORRÊNCIAS</span><h3>Registrar ocorrência</h3></div><span className="compras-status warning">{detail.occurrences.filter((item) => !item.resolvida).length} aberta(s)</span></div><div className="compras-operation-grid"><label><span>Tipo</span><select value={occurrenceType} onChange={(event) => setOccurrenceType(event.target.value)}><option value="DIVERGENCIA">Divergência</option><option value="AVARIA">Avaria</option><option value="ATRASO">Atraso</option><option value="RECUSA">Recusa</option><option value="DEVOLUCAO">Devolução</option><option value="OUTRA">Outra</option></select></label><label><span>Severidade</span><select value={occurrenceSeverity} onChange={(event) => setOccurrenceSeverity(event.target.value)}><option value="NORMAL">Normal</option><option value="ALTA">Alta</option><option value="CRITICA">Crítica</option></select></label><label className="wide"><span>Descrição</span><textarea value={occurrenceDescription} onChange={(event) => setOccurrenceDescription(event.target.value)} rows={3} placeholder="Descreva o fato ocorrido…" /></label></div><button type="button" className="compras-secondary-button" onClick={() => void registerOccurrence()} disabled={executing}>Registrar ocorrência</button></div>}{actionError && <div className="compras-error" role="alert"><AlertTriangle size={16} />{actionError}</div>}<div className="compras-history-grid"><div className="compras-timeline"><div className="compras-panel-heading"><div><span className="compras-kicker">AUDITORIA</span><h3>Linha do tempo</h3></div><span className="compras-status">{detail.pagination.events.total} evento(s)</span></div>{detail.events.length ? detail.events.map((event) => <article className="compras-timeline-row" key={event.id}><span className="compras-timeline-dot" /><div><strong>{statusLabel(event.evento)} · {statusLabel(event.status_novo)}</strong><small>{formatDate(event.ocorrido_em)}{event.status_anterior ? ` · de ${statusLabel(event.status_anterior)}` : ''}</small>{event.justificativa && <p>{event.justificativa}</p>}</div></article>) : <div className="compras-empty"><CheckCircle2 size={20} /><strong>Nenhum evento registrado</strong><p>O histórico aparecerá aqui após a primeira movimentação.</p></div>}</div><div className="compras-timeline"><div className="compras-panel-heading"><div><span className="compras-kicker">ENTREGAS E OCORRÊNCIAS</span><h3>Histórico operacional</h3></div></div>{detail.deliveries.map((delivery) => <article className="compras-timeline-row" key={delivery.id}><span className="compras-timeline-dot" /><div><strong>Entrega {delivery.numero} · {statusLabel(delivery.tipo)}</strong><small>{formatDate(delivery.data_entrega)} · {delivery.documento_referencia || 'sem documento'}</small>{delivery.observacao && <p>{delivery.observacao}</p>}</div></article>)}{detail.occurrences.map((occurrence) => <article className="compras-timeline-row" key={occurrence.id}><span className="compras-timeline-dot" /><div><strong>{statusLabel(occurrence.tipo)} · {statusLabel(occurrence.severidade)}</strong><small>{formatDate(occurrence.created_at)} · {occurrence.resolvida ? 'Resolvida' : 'Aberta'}</small><p>{occurrence.descricao}</p></div></article>)}{!detail.deliveries.length && !detail.occurrences.length && <div className="compras-empty"><CheckCircle2 size={20} /><strong>Nenhum registro operacional</strong><p>Entregas e ocorrências aparecerão aqui.</p></div>}</div><DetailPagination label="Itens" result={detail.pagination.items} onPageChange={(page) => onPageChange('items', page)} /><DetailPagination label="Eventos" result={detail.pagination.events} onPageChange={(page) => onPageChange('events', page)} /><DetailPagination label="Entregas" result={detail.pagination.deliveries} onPageChange={(page) => onPageChange('deliveries', page)} /><DetailPagination label="Ocorrências" result={detail.pagination.occurrences} onPageChange={(page) => onPageChange('occurrences', page)} /></div></section>
}

function DetailPagination({ label, result, onPageChange }: { label: string; result: { page: number; pageSize: number; pageCount: number; total: number; hasPrevious: boolean; hasNext: boolean }; onPageChange: (page: number) => void }) {
  if (result.total <= result.pageSize) return null
  return <div className="compras-audit-pagination" role="navigation" aria-label={`Paginação de ${label}`}>
    <button className="compras-secondary-button" type="button" disabled={!result.hasPrevious} onClick={() => onPageChange(result.page - 1)}>Anterior</button>
    <span>{label}: {result.total.toLocaleString('pt-BR')} registro(s) · página {result.page} de {result.pageCount}</span>
    <button className="compras-secondary-button" type="button" disabled={!result.hasNext} onClick={() => onPageChange(result.page + 1)}>Próxima</button>
  </div>
}

function RelatoriosPage({ municipalityId, canOperate }: { municipalityId: string | null; canOperate: boolean }) {
  const [data, setData] = useState<ComprasReportData | null>(null)
  const [catalog, setCatalog] = useState<{ id: string; title: string }[]>([])
  const [report, setReport] = useState('PEDIDOS')
  const [page, setPage] = useState<{ rows: Record<string, unknown>[]; total: number; offset: number; limit: number; truncated: boolean } | null>(null)
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [ataId, setAtaId] = useState(''); const [orgaoId, setOrgaoId] = useState('')
  const [loading, setLoading] = useState(true); const [pageLoading, setPageLoading] = useState(false); const [exporting, setExporting] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('')
  const loadSummary = useCallback(async () => { try { setData(await loadComprasReports(municipalityId)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os indicadores.') } }, [municipalityId])
  const loadCatalog = useCallback(async () => { try { const values = await loadComprasReportCatalog(municipalityId); setCatalog(values); if (values.length && !values.some((item) => item.id === report)) setReport(values[0].id) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o catálogo de relatórios.') } }, [municipalityId, report])
  const loadPage = useCallback(async () => { setPageLoading(true); setError(''); try { const value = await loadComprasReportPage(municipalityId, report, { from, to, ataId, orgaoId }, page?.offset || 0, 100); setPage(value) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível consultar o relatório paginado.') } finally { setPageLoading(false) } }, [municipalityId, report, from, to, ataId, orgaoId, page?.offset])
  useEffect(() => { setLoading(true); void Promise.all([loadSummary(), loadCatalog()]).finally(() => setLoading(false)) }, [loadSummary, loadCatalog])
  useEffect(() => { if (catalog.length) void loadPage() }, [catalog, loadPage])
  function changePage(delta: number) { const next = Math.max(0, (page?.offset || 0) + delta * (page?.limit || 100)); setPage((current) => current ? { ...current, offset: next } : current); setTimeout(() => { void loadComprasReportPage(municipalityId, report, { from, to, ataId, orgaoId }, next, 100).then(setPage).catch((reason) => setError(reason instanceof Error ? reason.message : 'Não foi possível mudar de página.')) }, 0) }
  async function exportPage() {
    if (!canOperate || !page) return
    setExporting(true); setNotice('')
    const filters = { ata_id: ataId ? Number(ataId) : null, orgao_id: orgaoId ? Number(orgaoId) : null, limite_aplicado: page.limit, truncado: page.truncated }
    let audit: { requestId: string } | null = null
    try {
      const started = await startAuditedExport({ report, format: 'CSV', from: from || null, to: to || null, filters, count: page.rows.length }); audit = started
      const keys = Array.from(new Set(page.rows.flatMap((row) => Object.keys(row))))
      const csv = [keys, ...page.rows.map((row) => keys.map((key) => JSON.stringify(row[key] ?? '')))].map((row) => row.join(';')).join('\n')
      const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' })); link.download = `compras-${report.toLowerCase()}-pagina-${Math.floor(page.offset / page.limit) + 1}.csv`; link.click(); URL.revokeObjectURL(link.href)
      await finishAuditedExport(audit.requestId, 'CONCLUIDA'); setNotice('Exportação CSV concluída e registrada na auditoria.')
    } catch (reason) { if (audit) { try { await finishAuditedExport(audit.requestId, 'FALHOU') } catch { /* preserva erro original */ } }; setError(reason instanceof Error ? reason.message : 'Não foi possível concluir a exportação auditada.') } finally { setExporting(false) }
  }
  if (loading && !data) return <div className="compras-loading"><RefreshCw className="compras-spin" size={19} /> Consolidando dados autorizados…</div>
  if (!data) return <section className="compras-page-section"><div className="compras-error" role="alert"><AlertTriangle size={16} />{error || 'Não foi possível carregar os dados.'}</div></section>
  const maxConsumed = Math.max(...data.consumo.map((item) => item.percentual), 1)
  return <section className="compras-page-section"><div className="compras-page-heading"><div><span className="compras-kicker">FASE 6 · RELATÓRIOS GERENCIAIS</span><h2>Dashboards e relatórios paginados</h2><p>Filtros de período, ata e órgão são aplicados pelo contrato server-side oficial.</p></div><div className="compras-quick-actions"><button className="compras-secondary-button" type="button" onClick={() => { void loadSummary(); void loadPage() }} disabled={pageLoading}><RefreshCw size={14} /> Atualizar</button>{canOperate && <button className="compras-secondary-button primary" type="button" onClick={() => void exportPage()} disabled={exporting || !page}>{exporting ? <RefreshCw className="compras-spin" size={14} /> : <FileDown size={14} />} Exportar página CSV</button>}</div></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{notice && <div className="compras-readonly-note"><CheckCircle2 size={15} />{notice}</div>}<div className="compras-report-grid"><ReportCard label="Contratos vigentes" value={data.contratos.vigentes} detail={`${data.contratos.total} contrato(s) canônico(s) · ${data.contratos.proximosVencimento} próximo(s) do vencimento`} icon={FileText} tone="blue" /><ReportCard label="Itens de saldo" value={data.saldos.itens} detail={`${data.saldos.criticos} crítico(s) · ${data.saldos.percentualDisponivel.toFixed(1)}% disponível`} icon={Boxes} tone="amber" /><ReportCard label="Pedidos no escopo" value={data.pedidos.total} detail={`${data.pedidos.aguardandoDecisao} aguardando decisão · ${data.pedidos.pendentesEntrega} com entrega pendente`} icon={PackageCheck} tone="green" /><ReportCard label="Quantidade pendente" value={data.entregas.quantidadePendente} detail={`${data.entregas.pendentes} pedido(s) com pendência`} icon={Truck} tone="violet" /></div><div className="compras-filter-bar"><label><span>Relatório</span><select value={report} onChange={(event) => { setReport(event.target.value); setPage((current) => current ? { ...current, offset: 0 } : current) }}>{catalog.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label><span>De</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label><span>Até</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label><label><span>Ata ID</span><input type="number" min="1" value={ataId} onChange={(event) => setAtaId(event.target.value)} /></label><label><span>Órgão ID</span><input type="number" min="1" value={orgaoId} onChange={(event) => setOrgaoId(event.target.value)} /></label><button className="compras-secondary-button primary" type="button" onClick={() => { setPage((current) => current ? { ...current, offset: 0 } : current); setTimeout(() => void loadPage(), 0) }} disabled={pageLoading}>Aplicar filtros</button></div><div className="compras-table-panel"><div className="compras-panel-heading"><div><span className="compras-kicker">{report}</span><h3>Resultado paginado</h3></div><span className="compras-status">{page?.total || 0} registro(s)</span></div>{pageLoading ? <div className="compras-loading"><RefreshCw className="compras-spin" size={18} /> Consultando relatório…</div> : page?.rows.length ? <table className="compras-table"><thead><tr>{Object.keys(page.rows[0]).map((key) => <th key={key}>{statusLabel(key)}</th>)}</tr></thead><tbody>{page.rows.map((row, index) => <tr key={String(row.id || row.codigo || index)}>{Object.keys(page.rows[0]).map((key) => <td key={key}>{typeof row[key] === 'object' ? JSON.stringify(row[key]) : String(row[key] ?? '—')}</td>)}</tr>)}</tbody></table> : <div className="compras-empty compras-empty-large"><FileText size={24} /><strong>Nenhum registro encontrado</strong><p>Refine os filtros ou selecione outro relatório.</p></div>}{page && <div className="compras-audit-pagination"><button className="compras-secondary-button" type="button" disabled={page.offset <= 0 || pageLoading} onClick={() => changePage(-1)}>Anterior</button><span>Página {Math.floor(page.offset / page.limit) + 1} · {page.total.toLocaleString('pt-BR')} registro(s){page.truncated ? ' · janela parcial' : ''}</span><button className="compras-secondary-button" type="button" disabled={!page.truncated || page.offset + page.limit >= page.total || pageLoading} onClick={() => changePage(1)}>Próxima</button></div>}</div><div className="compras-report-columns"><section className="compras-report-panel"><div className="compras-panel-heading"><div><span className="compras-kicker">UTILIZAÇÃO</span><h3>Itens com maior consumo</h3></div></div>{data.consumo.length ? <div className="compras-bars">{data.consumo.map((item) => <div className="compras-bar-row" key={item.descricao}><div className="compras-bar-label"><strong>{item.descricao}</strong><small>{item.consumida.toLocaleString('pt-BR')} consumida(s) de {item.contratada.toLocaleString('pt-BR')} · {item.percentual.toFixed(1)}%</small></div><div className="compras-bar-track"><span style={{ width: `${Math.max((item.percentual / maxConsumed) * 100, 2)}%` }} /></div></div>)}</div> : <EmptyState title="Sem consumo registrado" text="A view de saldos não apresenta itens consumidos no momento." />}</section><section className="compras-report-panel"><div className="compras-panel-heading"><div><span className="compras-kicker">SALDOS</span><h3>Disponibilidade financeira</h3></div></div><div className="compras-report-highlight"><strong>{formatMoney(data.saldos.valorDisponivel)}</strong><span>valor agregado informado pela view operacional</span><div className="compras-progress"><i style={{ width: `${Math.min(data.saldos.percentualDisponivel, 100)}%` }} /></div><small>{data.saldos.percentualDisponivel.toFixed(1)}% da quantidade contratada disponível</small></div></section></div></section>
}

function ReportCard({ label, value, detail, icon: Icon, tone }: { label: string; value: number; detail: string; icon: typeof FileText; tone: string }) { return <article className="compras-report-card"><span className={`compras-metric-icon ${tone}`}><Icon size={19} /></span><div><span>{label}</span><strong>{value.toLocaleString('pt-BR')}</strong><small>{detail}</small></div></article> }

function EmpenhosPage({ municipalityId }: { municipalityId: string | null }) {
  const [result, setResult] = useState<ComprasPageResult<ComprasContractExecution> | null>(null)
  const [search, setSearch] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const pageSize = 25
  const load = useCallback(async () => { setLoading(true); setError(''); try { setResult(await loadComprasContractExecutions(municipalityId, search, pageNumber, pageSize)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível consultar a execução contratual canônica.') } finally { setLoading(false) } }, [municipalityId, search, pageNumber])
  useEffect(() => { void load() }, [load])
  const rows = result?.rows || []
  const withCommitment = rows.filter((row) => row.empenho_numero).length
  const paid = rows.filter((row) => /pago|liquidado/i.test(String(row.pagamento_status))).length
  return <section className="compras-page-section"><div className="compras-page-heading"><div><span className="compras-kicker">GESTÃO FINANCEIRA · LEITURA</span><h2>Controle de empenhos</h2><p>Consulta dos eventos canônicos de execução contratual no município autorizado.</p></div><button className="compras-secondary-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? 'compras-spin' : ''} /> Atualizar</button></div><div className="compras-balance-metrics"><Metric icon={FileText} label="Eventos encontrados" value={result?.total || 0} tone="blue" /><Metric icon={ClipboardList} label="Com empenho nesta página" value={withCommitment} tone="green" /><Metric icon={CheckCircle2} label="Pagos/liquidados nesta página" value={paid} tone="violet" /><Metric icon={AlertTriangle} label="Operações de gravação" value={0} tone="amber" /></div><div className="compras-readonly-note"><ShieldCheck size={16} /><span>Consulta somente leitura com escopo municipal aplicado. O backend não expõe operações para registrar, liquidar ou alterar empenhos; nenhuma operação financeira é simulada no frontend.</span></div><div className="compras-filter-bar"><label><Search size={15} /><input value={search} onChange={(event) => { setPageNumber(1); setSearch(event.target.value) }} placeholder="Buscar número do empenho ou descrição" /></label></div>{error && <div className="compras-error" role="alert"><AlertTriangle size={16} />{error}</div>}{loading ? <div className="compras-loading"><RefreshCw className="compras-spin" size={19} /> Consultando execução contratual…</div> : <><div className="compras-table-panel"><table className="compras-table compras-orders-table"><thead><tr><th>Ocorrido em</th><th>Contrato</th><th>Tipo / descrição</th><th>Empenho</th><th>Pagamento</th><th>Valor novo</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{formatDate(row.ocorrido_em)}</td><td><strong>{row.contrato_id.slice(0, 8)}…</strong><small>{statusLabel(row.status)}</small></td><td><strong>{statusLabel(row.tipo)}</strong><small>{row.descricao || 'Sem descrição'}</small></td><td>{row.empenho_numero || 'Não informado'}</td><td><span className="compras-status">{statusLabel(row.pagamento_status)}</span></td><td>{row.valor_novo == null ? '—' : formatMoney(row.valor_novo)}</td></tr>)}</tbody></table>{!rows.length && <div className="compras-empty compras-empty-large"><FileText size={24} /><strong>Nenhum evento canônico encontrado</strong><p>Nenhum evento de execução contratual foi retornado para o escopo e filtros informados.</p></div>}</div>{result && <PageControls result={result} onPageChange={setPageNumber} />}</>}</section>
}

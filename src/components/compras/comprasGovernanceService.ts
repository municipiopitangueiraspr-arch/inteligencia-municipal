import { supabase } from '../../lib/supabase'

export type ComprasAuditEvent = {
  id: string
  municipio_id: string
  entidade: string
  entidade_id: string | null
  operacao: string
  ator_id: number | null
  ocorrido_em: string
}

export type ComprasAuditPage = {
  rows: ComprasAuditEvent[]
  total: number
  page: number
  pageSize: number
}

export type ComprasAuditFilters = {
  municipalityId: string
  page: number
  pageSize?: number
  entity?: string
  operation?: string
  from?: string
  to?: string
}

const MAX_PAGE_SIZE = 100

export async function loadComprasAuditPage(filters: ComprasAuditFilters): Promise<ComprasAuditPage> {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  if (!filters.municipalityId) throw new Error('O escopo municipal autorizado não está disponível.')

  const page = Math.max(1, Math.floor(filters.page))
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(filters.pageSize || 25)))
  const from = (page - 1) * pageSize
  let query = supabase
    .from('compras_eventos_auditoria')
    .select('id,municipio_id,entidade,entidade_id,operacao,ator_id,ocorrido_em', { count: 'exact' })
    .eq('municipio_id', filters.municipalityId)
    .order('ocorrido_em', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + pageSize - 1)

  if (filters.entity?.trim()) query = query.eq('entidade', filters.entity.trim())
  if (filters.operation?.trim()) query = query.ilike('operacao', `%${filters.operation.trim()}%`)
  if (filters.from) query = query.gte('ocorrido_em', dateStart(filters.from))
  if (filters.to) query = query.lt('ocorrido_em', nextDateStart(filters.to))

  const result = await query
  if (result.error) throw new Error(result.error.message)
  return {
    rows: (result.data || []) as ComprasAuditEvent[],
    total: result.count || 0,
    page,
    pageSize,
  }
}

function nextDateStart(date: string): string {
  const value = new Date(dateStart(date))
  value.setUTCDate(value.getUTCDate() + 1)
  return value.toISOString()
}

function dateStart(date: string): string {
  return new Date(`${date}T00:00:00Z`).toISOString()
}

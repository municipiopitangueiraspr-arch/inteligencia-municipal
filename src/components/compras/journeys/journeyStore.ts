import { supabase } from '../../../lib/supabase'
import { isJourneyExpired, serializeJourney, type JourneyContext, type JourneyError, type JourneyStatus } from './journeyTypes'

const JOURNEY_STATUSES: JourneyStatus[] = ['active', 'awaiting_confirmation', 'completed', 'cancelled', 'expired', 'blocked']

function assertSupabase() {
  if (!supabase) throw new Error('O serviço de dados não está configurado.')
  return supabase
}

function parseJourney(value: unknown): JourneyContext | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const status = String(row.status || '') as JourneyStatus
  if (!JOURNEY_STATUSES.includes(status) || typeof row.journey_id !== 'string') throw new Error('O backend retornou uma jornada inválida.')
  return {
    journeyId: row.journey_id,
    type: String(row.type || ''),
    origin: String(row.origin || ''),
    step: String(row.step || ''),
    ids: (row.ids || {}) as JourneyContext['ids'],
    data: (row.data || {}) as Record<string, unknown>,
    status,
    expiresAt: String(row.expires_at || ''),
    events: (row.events || []) as JourneyContext['events'],
    error: row.error as JourneyError | undefined,
  }
}

export async function saveJourney(context: JourneyContext): Promise<JourneyContext> {
  const client = assertSupabase()
  const value = serializeJourney(context)
  const result = await client.rpc('compras_salvar_jornada', {
    p_journey_id: value.journeyId,
    p_type: value.type,
    p_origin: value.origin,
    p_step: value.step,
    p_ids: value.ids,
    p_data: value.data,
    p_status: value.status,
    p_expires_at: value.expiresAt,
    p_events: value.events,
    p_error: value.error || null,
  })
  if (result.error) throw new Error(result.error.message)
  return parseJourney(result.data) || value
}

export async function loadJourney(journeyId: string): Promise<JourneyContext | null> {
  const client = assertSupabase()
  const result = await client.rpc('compras_obter_jornada', { p_journey_id: journeyId })
  if (result.error) throw new Error(result.error.message)
  return parseJourney(result.data)
}

export async function loadActiveJourney(): Promise<JourneyContext | null> {
  const client = assertSupabase()
  const result = await client.rpc('compras_obter_jornada_ativa')
  if (result.error) throw new Error(result.error.message)
  return parseJourney(result.data)
}

export async function cancelJourney(context: JourneyContext, status: Extract<JourneyStatus, 'cancelled' | 'expired' | 'completed'> = 'cancelled'): Promise<JourneyContext> {
  const client = assertSupabase()
  const result = await client.rpc('compras_cancelar_jornada', { p_journey_id: context.journeyId, p_status: status })
  if (result.error) throw new Error(result.error.message)
  return parseJourney(result.data) || { ...context, status }
}

export async function persistIfActive(context: JourneyContext): Promise<JourneyContext> {
  if (['completed', 'cancelled', 'expired'].includes(context.status)) return context
  if (isJourneyExpired(context)) return saveJourney({ ...context, status: 'expired' })
  return saveJourney(context)
}

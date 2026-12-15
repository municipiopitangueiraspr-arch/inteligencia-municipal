export type JourneyStatus = 'active' | 'awaiting_confirmation' | 'completed' | 'cancelled' | 'expired' | 'blocked'

export type JourneyEvent = {
  type: string
  at: string
  data?: Record<string, unknown>
}

export type JourneyError = {
  code?: string
  message: string
  nextAction?: string
}

export type JourneyContext = {
  journeyId: string
  type: string
  origin: string
  step: string
  ids: Record<string, string | number | null>
  data: Record<string, unknown>
  status: JourneyStatus
  expiresAt: string
  events: JourneyEvent[]
  error?: JourneyError
}

export type JourneyTransition =
  | { type: 'advance'; step: string; data?: Record<string, unknown> }
  | { type: 'block'; step: string; error: JourneyError }
  | { type: 'request_confirmation'; step?: string; data?: Record<string, unknown> }
  | { type: 'confirm'; data?: Record<string, unknown> }
  | { type: 'complete'; step?: string; data?: Record<string, unknown> }
  | { type: 'fail'; error: JourneyError }
  | { type: 'cancel'; reason?: string }
  | { type: 'expire' }
  | { type: 'resume' }

export function newJourneyContext(input: {
  type: string
  origin?: string
  step: string
  ids?: Record<string, string | number | null>
  data?: Record<string, unknown>
  journeyId?: string
  expiresInMinutes?: number
  now?: Date
}): JourneyContext {
  const now = input.now || new Date()
  const expiresAt = new Date(now.getTime() + Math.max(1, input.expiresInMinutes || 30) * 60_000)
  const journeyId = input.journeyId || crypto.randomUUID()
  return {
    journeyId,
    type: input.type,
    origin: input.origin || 'compras',
    step: input.step,
    ids: input.ids || {},
    data: input.data || {},
    status: 'active',
    expiresAt: expiresAt.toISOString(),
    events: [{ type: 'journey_started', at: now.toISOString(), data: { step: input.step } }],
  }
}

export function isJourneyExpired(context: JourneyContext, now = new Date()): boolean {
  return new Date(context.expiresAt).getTime() <= now.getTime()
}

export function serializeJourney(context: JourneyContext): JourneyContext {
  return JSON.parse(JSON.stringify(context)) as JourneyContext
}

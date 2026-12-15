import { isJourneyExpired, type JourneyContext, type JourneyError, type JourneyTransition } from './journeyTypes'

function append(type: string, data?: Record<string, unknown>): JourneyEvent {
  return { type, at: new Date().toISOString(), data }
}

type JourneyEvent = JourneyContext['events'][number]

function withStatus(context: JourneyContext, status: JourneyContext['status'], event: JourneyEvent, patch: Partial<JourneyContext> = {}): JourneyContext {
  return { ...context, ...patch, status, error: patch.error, events: [...context.events, event] }
}

export function transitionJourney(context: JourneyContext, transition: JourneyTransition, now = new Date()): JourneyContext {
  if (isJourneyExpired(context, now) && !['cancel', 'expire'].includes(transition.type) && !['completed', 'cancelled', 'expired'].includes(context.status)) {
    return transitionJourney(context, { type: 'expire' }, now)
  }
  if (['completed', 'cancelled', 'expired'].includes(context.status) && transition.type !== 'resume') return context

  switch (transition.type) {
    case 'advance':
      return withStatus(context, 'active', append('step_advanced', { step: transition.step }), { step: transition.step, data: { ...context.data, ...(transition.data || {}) }, error: undefined })
    case 'block':
      return withStatus(context, 'blocked', append('journey_blocked', { step: transition.step, code: transition.error.code }), { step: transition.step, error: transition.error })
    case 'request_confirmation':
      return withStatus(context, 'awaiting_confirmation', append('confirmation_requested', { step: transition.step || context.step }), { step: transition.step || context.step, data: { ...context.data, ...(transition.data || {}) }, error: undefined })
    case 'confirm':
      return withStatus(context, 'active', append('confirmation_accepted'), { data: { ...context.data, ...(transition.data || {}) }, error: undefined })
    case 'complete':
      return withStatus(context, 'completed', append('journey_completed', { step: transition.step || context.step }), { step: transition.step || context.step, data: { ...context.data, ...(transition.data || {}) }, error: undefined })
    case 'fail':
      return withStatus(context, 'blocked', append('journey_failed', { code: transition.error.code }), { error: transition.error })
    case 'cancel':
      return withStatus(context, 'cancelled', append('journey_cancelled', { reason: transition.reason }), { error: undefined })
    case 'expire':
      return withStatus(context, 'expired', append('journey_expired'), { error: { code: 'JOURNEY_EXPIRED', message: 'A jornada expirou por inatividade.', nextAction: 'Inicie novamente a operação.' } })
    case 'resume':
      if (isJourneyExpired(context, now)) return transitionJourney(context, { type: 'expire' }, now)
      return withStatus(context, context.status === 'blocked' ? 'blocked' : 'active', append('journey_resumed'), { error: undefined })
  }
}

export function blockJourney(context: JourneyContext, message: string, nextAction: string, code = 'JOURNEY_BLOCKED'): JourneyContext {
  const error: JourneyError = { code, message, nextAction }
  return transitionJourney(context, { type: 'block', step: context.step, error })
}

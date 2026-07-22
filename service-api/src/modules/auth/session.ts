import type { PublicUser } from '@papyrus/auth'

/**
 * The shape the frontend's `sessionSchema` parses on register/login/me.
 * `subscription` stays null until service-payments is wired into the gateway;
 * `isSubscriber` already answers from the cached tier that service-auth
 * maintains, so gating works without a cross-service call.
 */
export interface Session {
  user: { id: string; email: string; createdAt: Date }
  subscription: null
  isSubscriber: boolean
}

export function toSession(user: PublicUser): Session {
  return {
    user: { id: user.id, email: user.email, createdAt: user.createdAt },
    subscription: null,
    isSubscriber: user.typeSubscription === 'PRO',
  }
}

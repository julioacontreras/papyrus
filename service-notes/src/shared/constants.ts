/**
 * Header the gateway sets after authenticating the caller. Part of the
 * internal HTTP contract: this service only ever reads it and trusts it.
 */
export const USER_ID_HEADER = 'x-user-id'

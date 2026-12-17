const STATE_ERRORS = new Set([
  'bad_oauth_state',
  'flow_state_already_used',
  'flow_state_expired',
  'flow_state_not_found',
  'bad_code_verifier',
  'bad_oauth_callback',
])

/**
 * Maps raw Supabase Auth OAuth error params to a message we can show on /login.
 * GoTrue sends these to our redirect URL (or the site URL when its flow state is gone).
 */
export const friendlyOAuthError = (
  error?: string | null,
  errorCode?: string | null
) => {
  const code = (errorCode || '').trim().toLowerCase()
  const err = (error || '').trim().toLowerCase()
  if (err === 'access_denied' || code === 'access_denied') {
    return 'Google sign-in was cancelled.'
  }
  if (STATE_ERRORS.has(code)) {
    return 'That sign-in attempt expired or was already used. Please try again.'
  }
  return 'Could not complete sign-in. Please try again.'
}

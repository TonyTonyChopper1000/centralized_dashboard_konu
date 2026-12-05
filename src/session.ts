/* Sign-in state, backed by Supabase Auth (email + password). Supabase keeps the session in this browser
   and refreshes it; the app shell listens for SIGN_OUT_EVENT to show the front door again. */
import { supabase } from './supabase'

export const SIGN_OUT_EVENT = 'konu:signout'

export type SignInResult = { ok: true } | { ok: false; message: string }

// is there a live session already (a reload, a returning visit)?
export async function hasSession() {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return !!data.session
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  if (!supabase) return { ok: false, message: 'Sign-in is not set up on this site yet. Ask the admin to add the Supabase settings.' }
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error) return { ok: true }
    const code = (error as { code?: string }).code
    if (code === 'email_not_confirmed') return { ok: false, message: 'This account’s email isn’t confirmed yet. Confirm it in Supabase, then try again.' }
    if (code === 'invalid_credentials' || error.status === 400) return { ok: false, message: 'That email and password don’t match. Check them and try again.' }
    if (error.status === 429) return { ok: false, message: 'Too many tries. Wait a minute, then try again.' }
    return { ok: false, message: 'Couldn’t reach the sign-in service. Check your connection and try again.' }
  } catch {
    return { ok: false, message: 'Couldn’t reach the sign-in service. Check your connection and try again.' }
  }
}

// leaving: show the front door straight away, and end the Supabase session in the background
export function signOut() {
  window.dispatchEvent(new Event(SIGN_OUT_EVENT))
  void supabase?.auth.signOut({ scope: 'local' })
}

// a session that ends elsewhere (expired, signed out in another tab) also returns to the front door
export function watchSession() {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') window.dispatchEvent(new Event(SIGN_OUT_EVENT))
  })
  return () => data.subscription.unsubscribe()
}

/* This tab's sign-in flag. A client-side gate only: nothing is sent anywhere and no password is kept.
   TODO(auth): replace with the company's identity provider. */
const KEY = 'konu.session.v1'

export const SIGN_OUT_EVENT = 'konu:signout'

export function isSignedIn() {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function markSignedIn() {
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    /* private mode: still let them in for this view */
  }
}

// leaving: forget this tab's session and tell the app shell to show the front door again
export function signOut() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* private mode: nothing was stored */
  }
  window.dispatchEvent(new Event(SIGN_OUT_EVENT))
}

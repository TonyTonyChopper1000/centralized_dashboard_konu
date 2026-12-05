import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Login from './Login.tsx'
import { SIGN_OUT_EVENT, hasSession, watchSession } from './session'

// the dashboard's code loads only after sign-in, so the front door appears fast
const App = lazy(() => import('./App.tsx'))
// fetch it in the background once the login has painted, so it is ready by the time sign-in finishes
window.setTimeout(() => void import('./App.tsx'), 1200)

// the dashboard mounts (and starts reading its sources) only after the front door
function Root() {
  const [inside, setInside] = useState<boolean | null>(null) // null: still reading the saved session
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    let live = true
    hasSession().then((ok) => live && setInside((v) => (v === null ? ok : v)))
    const stop = watchSession()
    return () => {
      live = false
      stop()
    }
  }, [])
  // signing out returns to the front door; the next sign-in starts on Today
  useEffect(() => {
    const out = () => {
      setInside(false)
      setFresh(false)
      if (window.location.hash && window.location.hash !== '#/') window.location.hash = '#/'
      window.scrollTo(0, 0)
    }
    window.addEventListener(SIGN_OUT_EVENT, out)
    return () => window.removeEventListener(SIGN_OUT_EVENT, out)
  }, [])
  if (inside === null) return null // a blink at most: the session is read from this browser
  if (!inside)
    return (
      <Login
        onEnter={() => {
          setFresh(true)
          setInside(true)
          window.scrollTo(0, 0)
        }}
      />
    )
  return (
    <Suspense fallback={null}>
      {fresh ? (
        <div className="app-enter">
          <App />
        </div>
      ) : (
        <App />
      )}
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

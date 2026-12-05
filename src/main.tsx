import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Login, { isSignedIn } from './Login.tsx'

// the dashboard mounts (and starts reading its sources) only after the front door
function Root() {
  const [inside, setInside] = useState(isSignedIn)
  const [fresh, setFresh] = useState(false)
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
  return fresh ? (
    <div className="app-enter">
      <App />
    </div>
  ) : (
    <App />
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

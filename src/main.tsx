import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { esDemo } from './config'
import './index.css'
import { registrarServiceWorker } from './lib/notificaciones'

// Al compartir un video desde Instagram o TikTok, el teléfono abre /compartir?url=...
// (la app instalada aparece en el menú "Compartir" de Android). La app usa rutas con #,
// así que se pasa a /#/compartir?url=... antes de arrancar.
if (location.pathname === '/compartir') history.replaceState(null, '', `/#/compartir${location.search}`)

// El service worker es el que muestra las notificaciones al teléfono (solo con datos reales).
if (!esDemo) registrarServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

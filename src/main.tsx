import { createRoot } from 'react-dom/client'

async function boot() {
  const App =
    location.hash === '#/core'
      ? (await import('./CoreCheck')).default
      : (await import('./ui/App')).default
  createRoot(document.getElementById('root')!).render(<App />)
}
void boot()

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initEnterpriseStorageMigration } from './utils/indexedDbStorage.ts'

// Initialize unlimited IndexedDB storage engine & auto-migration
initEnterpriseStorageMigration();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

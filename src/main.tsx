import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { ToolPage } from './pages/ToolPage'
import { pageFromPath } from './seo/pages'
import './index.css'

const page = pageFromPath(window.location.pathname)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {page ? <ToolPage page={page} /> : <App />}
  </React.StrictMode>,
)

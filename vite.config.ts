import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import catalog from './src/seo/catalog.json'

// jsPDF bundles optional dynamic imports for .html() and .addSvgAsImage()
// (html2canvas, dompurify, canvg). Our PDF export only uses .text() and .line(),
// so stubbing these saves ~388 KB of unused chunks in dist/assets.
function stubUnusedJsPdfDeps(): Plugin {
  const unused = new Set(['html2canvas', 'dompurify', 'canvg'])
  const virtualId = '\0virtual:unused-jspdf-dep'
  return {
    name: 'stub-unused-jspdf-deps',
    enforce: 'pre',
    resolveId(id) {
      if (unused.has(id)) return virtualId
      return null
    },
    load(id) {
      if (id === virtualId) return 'export default null;'
      return null
    },
  }
}

const toolInputs = Object.fromEntries(
  catalog.pages.map((page) => [page.slug, resolve(__dirname, `.${page.path}index.html`)]),
)

export default defineConfig({
  appType: 'mpa',
  plugins: [react(), stubUnusedJsPdfDeps()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        ...toolInputs,
      },
    },
  },
})

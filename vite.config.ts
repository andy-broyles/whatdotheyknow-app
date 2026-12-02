import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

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

export default defineConfig({
  plugins: [react(), stubUnusedJsPdfDeps()],
})
